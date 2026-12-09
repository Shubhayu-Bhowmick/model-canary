/**
 * Pin TLS verification explicitly on Postgres connection strings.
 *
 * `pg` currently treats sslmode=prefer, require and verify-ca as aliases for
 * verify-full. From pg v9 / pg-connection-string v3 they adopt libpq
 * semantics, which verify less. That means the same connection string would
 * silently get a weaker security posture on a dependency bump, with no code
 * change and no error — which is exactly the kind of invisible drift this
 * project exists to object to.
 *
 * Saying verify-full explicitly is a no-op today and prevents the regression
 * later. Neon serves publicly-trusted certificates, so full verification
 * succeeds.
 *
 * Only the TCP path needs this. The neon-http driver goes over HTTPS via
 * fetch, where the runtime handles verification.
 */
const ALIASED_MODES = new Set(["prefer", "require", "verify-ca"]);

export function withStrictSsl(connectionString: string): string {
  const url = new URL(connectionString);
  const mode = url.searchParams.get("sslmode");

  // Only rewrite the modes the deprecation notice names. An absent sslmode, or
  // an explicit `disable`/`verify-full`, is left exactly as the operator set it.
  if (mode !== null && ALIASED_MODES.has(mode)) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}
