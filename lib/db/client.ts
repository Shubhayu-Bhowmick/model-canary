import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * The dashboard's client: pooled, over HTTP.
 *
 * Neon's free tier autosuspends, so cold starts are real. The HTTP driver has
 * much better cold-start behaviour on serverless than a TCP pool, and the
 * dashboard only ever runs SELECTs — there is no mutation path in the web app,
 * which is why it needs no authentication.
 *
 * Constructed lazily on purpose. Throwing at module scope would break any
 * build that imports this without DATABASE_URL present — including CI, which
 * deliberately has no production credentials. Failing at call time instead
 * means the error surfaces where it can be handled, at request time.
 *
 * The nightly CLI uses a different client: see client.node.ts.
 */
let cached: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (!cached) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    cached = drizzle(neon(url), { schema, casing: "snake_case" });
  }
  return cached;
}
