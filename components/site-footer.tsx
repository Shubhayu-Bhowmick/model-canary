import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <p className="max-w-2xl font-serif text-lg leading-relaxed text-ink-2">
          Canary reports that behaviour changed. It cannot tell you why a model
          changed, or whether the change is an improvement.
        </p>

        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm text-ink-2">
          <Link href="/docs" className="hover:text-ink">
            Methodology
          </Link>
          <Link href="/docs/parameters" className="hover:text-ink">
            Alert parameters
          </Link>
          <Link href="/docs/limitations" className="hover:text-ink">
            Limitations
          </Link>
          <a
            href="https://github.com/Shubhayu-Bhowmick/model-canary"
            className="hover:text-ink"
          >
            GitHub
          </a>
        </div>

        <p className="mt-8 text-xs text-ink-3">
          Results are produced by an automated nightly run against public model
          endpoints. Not affiliated with any model provider.
        </p>
      </div>
    </footer>
  );
}
