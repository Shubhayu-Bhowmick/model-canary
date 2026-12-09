import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { withStrictSsl } from "./lib/db/connection";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL_UNPOOLED;

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  casing: "snake_case",
  // Schema operations need a direct connection; the pooler is for app queries.
  // Left empty rather than thrown on, so `drizzle-kit generate` — which never
  // connects — still works in CI without secrets.
  dbCredentials: { url: url ? withStrictSsl(url) : "" },
});
