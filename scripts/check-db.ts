/**
 * End-to-end proof that both connection paths work.
 *
 * Run after `npm run db:migrate`:   npm run db:check
 *
 * Checks the direct connection the nightly CLI uses and the pooled HTTP
 * connection the dashboard uses, confirms the schema is present, and
 * round-trips a row through `targets` so a write is actually proven rather
 * than assumed. Cleans up after itself.
 */
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";
import { withStrictSsl } from "../lib/db/connection";

config({ path: ".env.local" });

const EXPECTED_TABLES = [
  "cases",
  "corpus_versions",
  "drift_events",
  "judge_calibration",
  "run_targets",
  "runs",
  "samples",
  "scores",
  "series_points",
  "subscribers",
  "targets",
];

const results: { check: string; ok: boolean; detail: string }[] = [];

function record(check: string, ok: boolean, detail: string) {
  results.push({ check, ok, detail });
  console.log(`${ok ? "  ok  " : " FAIL "} ${check.padEnd(34)} ${detail}`);
}

async function main() {
  console.log("\nmodel-canary · database check\n");

  for (const name of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
    record(`env ${name}`, Boolean(process.env[name]), process.env[name] ? "set" : "missing");
  }
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL_UNPOOLED) {
    console.log("\nSet both in .env.local, then re-run.\n");
    process.exit(1);
  }

  const pooledHost = new URL(process.env.DATABASE_URL).host;
  const directHost = new URL(process.env.DATABASE_URL_UNPOOLED).host;
  record(
    "DATABASE_URL is pooled",
    pooledHost.includes("-pooler"),
    pooledHost.includes("-pooler") ? pooledHost : `${pooledHost} — expected a -pooler host`,
  );
  record(
    "DATABASE_URL_UNPOOLED is direct",
    !directHost.includes("-pooler"),
    !directHost.includes("-pooler") ? directHost : `${directHost} — should not contain -pooler`,
  );

  // ---- direct connection, as the nightly CLI uses it --------------------
  const pool = new Pool({
    connectionString: withStrictSsl(process.env.DATABASE_URL_UNPOOLED),
    connectionTimeoutMillis: 20_000,
  });

  try {
    const version = await pool.query<{ version: string }>("select version()");
    record("direct connect (pg)", true, version.rows[0].version.split(",")[0]);

    const tables = await pool.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public'",
    );
    const found = new Set(tables.rows.map((r) => r.table_name));
    const missing = EXPECTED_TABLES.filter((t) => !found.has(t));
    record(
      "schema present",
      missing.length === 0,
      missing.length === 0
        ? `${EXPECTED_TABLES.length} tables`
        : `missing: ${missing.join(", ")} — run npm run db:migrate`,
    );

    if (missing.length === 0) {
      await pool.query(
        `insert into targets (provider, model_id, role, label, pinned)
         values ('__check__', '__check__', 'control', 'connection check', true)
         on conflict do nothing`,
      );
      const readBack = await pool.query(
        "select id from targets where provider = '__check__'",
      );
      record("write + read back", readBack.rowCount === 1, `${readBack.rowCount} row`);
      await pool.query("delete from targets where provider = '__check__'");
      record("cleanup", true, "test row removed");
    }
  } catch (err) {
    record("direct connect (pg)", false, err instanceof Error ? err.message : String(err));
  } finally {
    await pool.end();
  }

  // ---- pooled HTTP connection, as the dashboard uses it -----------------
  try {
    const sql = neon(process.env.DATABASE_URL);
    const rows = (await sql`select count(*)::int as n from targets`) as { n: number }[];
    record("pooled connect (neon-http)", true, `targets has ${rows[0].n} rows`);
  } catch (err) {
    record(
      "pooled connect (neon-http)",
      false,
      err instanceof Error ? err.message : String(err),
    );
  }

  const failed = results.filter((r) => !r.ok);
  console.log(
    failed.length === 0
      ? `\nAll ${results.length} checks passed.\n`
      : `\n${failed.length} of ${results.length} checks failed.\n`,
  );
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
