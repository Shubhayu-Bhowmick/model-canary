import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * The dashboard's client: pooled, over HTTP.
 *
 * Neon's free tier autosuspends, so cold starts are real. The HTTP driver has
 * much better cold-start behaviour on serverless than a TCP pool, and the
 * dashboard only ever runs SELECTs — there is no mutation path in the web app
 * at all, which is why it needs no authentication.
 *
 * The nightly CLI uses a different client: see lib/db/client.node.ts.
 */
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

export const db = drizzle(neon(process.env.DATABASE_URL), {
  schema,
  casing: "snake_case",
});
