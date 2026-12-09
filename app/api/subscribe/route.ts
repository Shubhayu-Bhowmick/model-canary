import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { gt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { subscribers } from "@/lib/db/schema";

/**
 * The only write endpoint in the application.
 *
 * Everything else is read-only: the nightly CLI writes results to Postgres
 * directly from GitHub Actions, so the web app never needs a mutation path
 * for its own data and therefore needs no authentication. This route is the
 * single exception, and it writes to exactly one table.
 *
 * Addresses are stored as `pending`. Nothing is sent until there is a digest
 * to send, and the confirmation mail will carry the token minted here — a
 * list collected without confirmation is a list you cannot legitimately mail.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * A crude flood guard, sized for a project with no users.
 *
 * Proper per-IP limiting needs a shared store this deployment does not have,
 * and storing IPs to rate limit a mailing list is a worse trade than a global
 * cap. This stops someone filling the table in a loop; it is not a defence
 * against a determined attacker, and saying so is better than implying
 * otherwise.
 */
const MAX_SIGNUPS_PER_MINUTE = 20;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ message: "Expected a JSON body." }, { status: 400 });
  }

  const email =
    typeof payload === "object" && payload !== null && "email" in payload
      ? String((payload as { email: unknown }).email).trim().toLowerCase()
      : "";

  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json(
      { message: "That does not look like an email address." },
      { status: 422 },
    );
  }

  try {
    const db = getDb();

    const [recent] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(subscribers)
      .where(gt(subscribers.createdAt, new Date(Date.now() - 60_000)));

    if ((recent?.n ?? 0) >= MAX_SIGNUPS_PER_MINUTE) {
      return NextResponse.json(
        { message: "Too many signups just now. Try again in a minute." },
        { status: 429 },
      );
    }

    // Unique on email, so re-subscribing is a no-op rather than an error —
    // and the response is identical either way, so this endpoint cannot be
    // used to test whether an address is already on the list.
    //
    // Deliberately this also means an address that has unsubscribed stays
    // unsubscribed: a signup form is not a way to undo someone's opt-out,
    // and a suppression list that a stranger can clear by typing an address
    // is not a suppression list. The identical response is what keeps that
    // from leaking which case applies.
    await db
      .insert(subscribers)
      .values({ email, token: randomBytes(32).toString("base64url") })
      .onConflictDoNothing();

    return NextResponse.json(
      {
        message:
          "You're on the list. The first digest goes out once there is a baseline worth reporting.",
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { message: "Could not save that just now. Please try again later." },
      { status: 503 },
    );
  }
}
