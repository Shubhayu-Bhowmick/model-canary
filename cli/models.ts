import { providerLimits } from "../lib/canary/providers";

/**
 * Ask a provider what it will actually serve this key.
 *
 * Model ids rot, and this project has already been bitten twice: Groq retired
 * eight models from its free tier mid-build, and the Gemini roster entry was
 * written against a 2.5 id while the stable line had moved to 3.x. A target
 * pointing at a retired id returns 404 forever, which the runner treats as a
 * dead target — correct behaviour, but better to know before committing it.
 *
 * Free-tier availability also differs per account, so the only authoritative
 * answer comes from the key that will do the running.
 */
const ENDPOINTS: Record<string, { url: string; envKey: string }> = {
  groq: { url: "https://api.groq.com/openai/v1/models", envKey: "GROQ_API_KEY" },
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/models",
    envKey: "GEMINI_API_KEY",
  },
  cerebras: { url: "https://api.cerebras.ai/v1/models", envKey: "CEREBRAS_API_KEY" },
  mistral: { url: "https://api.mistral.ai/v1/models", envKey: "MISTRAL_API_KEY" },
};

export async function models(opts: { provider: string; filter?: string }) {
  const entry = ENDPOINTS[opts.provider];
  if (!entry) {
    console.error(
      `Unknown provider "${opts.provider}". Known: ${Object.keys(ENDPOINTS).join(", ")}`,
    );
    process.exit(1);
  }

  const key = process.env[entry.envKey];
  if (!key) {
    console.error(`${entry.envKey} is not set.`);
    process.exit(1);
  }

  const res = await fetch(entry.url, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) {
    console.error(`${res.status} ${res.statusText} from ${opts.provider}`);
    console.error((await res.text()).slice(0, 400));
    process.exit(1);
  }

  const body = (await res.json()) as { data?: Array<{ id?: string }> };
  const ids = (body.data ?? [])
    .map((m) => m.id ?? "")
    .filter(Boolean)
    .filter((id) => !opts.filter || id.includes(opts.filter))
    .sort();

  const limits = providerLimits(opts.provider);
  console.log(
    `\n${opts.provider} · ${ids.length} model(s) visible to this key\n` +
      `published limits: ${JSON.stringify(limits)}\n`,
  );
  for (const id of ids) console.log(`  ${id}`);
  console.log();
}
