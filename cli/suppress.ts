import { and, desc, eq, inArray } from "drizzle-orm";
import { db, closeDb } from "../lib/db/client.node";
import { driftEvents, targets } from "../lib/db/schema";

/**
 * Silence an event without pretending it resolved.
 *
 * `resolved` is a claim about the data: the series came back inside its band.
 * Suppression is a claim about the operator: we looked, we understand it, and
 * we do not want to be told again. Collapsing the two would quietly rewrite
 * the record of what the detector found, which is the one thing a drift log
 * must not do — so suppressed events keep their delta, p-value and cause, and
 * only stop surfacing.
 */
export async function suppress(opts: { event?: string; list?: boolean }) {
  if (opts.list || !opts.event) {
    const open = await db
      .select({
        id: driftEvents.id,
        label: targets.label,
        skill: driftEvents.skill,
        status: driftEvents.status,
        cause: driftEvents.cause,
        delta: driftEvents.delta,
      })
      .from(driftEvents)
      .innerJoin(targets, eq(targets.id, driftEvents.targetId))
      .where(inArray(driftEvents.status, ["watching", "confirmed"]))
      .orderBy(desc(driftEvents.openedAt));

    if (open.length === 0) {
      console.log("\n  No open events.\n");
    } else {
      console.log("\n  Open events:\n");
      for (const e of open) {
        console.log(
          `  ${e.id}  ${e.status.padEnd(9)} ${e.label} · ${e.skill}` +
            `  Δ${e.delta?.toFixed(3) ?? "—"}  cause=${e.cause}`,
        );
      }
      console.log(`\n  canary suppress --event <id>\n`);
    }
    await closeDb();
    return;
  }

  const updated = await db
    .update(driftEvents)
    .set({ status: "suppressed" })
    .where(
      and(
        eq(driftEvents.id, opts.event),
        inArray(driftEvents.status, ["watching", "confirmed"]),
      ),
    )
    .returning({ id: driftEvents.id });

  console.log(
    updated.length > 0
      ? `\n  Suppressed ${opts.event}. Its measurements are unchanged.\n`
      : `\n  No open event with id ${opts.event}.\n`,
  );
  await closeDb();
}
