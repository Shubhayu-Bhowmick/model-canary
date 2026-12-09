import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { withStrictSsl } from "./connection";
import * as schema from "./schema";

/**
 * The CLI's client: direct connection over TCP.
 *
 * `canary run` writes several hundred samples a night and wants real
 * interactive transactions, which the HTTP driver does not provide. This runs
 * in GitHub Actions where a short-lived TCP pool is fine.
 *
 * Call `closeDb()` before the process exits or the Actions job hangs waiting
 * on an open pool.
 */
if (!process.env.DATABASE_URL_UNPOOLED) {
  throw new Error("DATABASE_URL_UNPOOLED is not set");
}

const pool = new Pool({
  connectionString: withStrictSsl(process.env.DATABASE_URL_UNPOOLED),
  max: 4,
  // Neon autosuspends on the free tier; the first connection pays a cold start.
  connectionTimeoutMillis: 15_000,
});

export const db = drizzle(pool, { schema, casing: "snake_case" });

export async function closeDb() {
  await pool.end();
}
