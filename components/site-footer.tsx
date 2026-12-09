import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="relative z-10 mt-8 border-t border-rule/70 px-6 pb-14 pt-12 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <p className="max-w-2xl font-serif text-xl leading-relaxed text-ink-2">
          Canary reports that behaviour changed. It cannot tell you why a model
          changed, or whether the change is an improvement.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 text-sm text-ink-2">
          <Link href="/docs" className="hover:text-ink">Methodology</Link>
          <Link href="/docs/parameters" className="hover:text-ink">Alert parameters</Link>
          <Link href="/docs/limitations" className="hover:text-ink">Limitations</Link>
          <a
            href="https://github.com/Shubhayu-Bhowmick/model-canary"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-rule bg-raised px-4 py-2 font-semibold text-ink transition-colors hover:border-kraft"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2.5l2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.4l1.2-6.5L2.5 9.3l6.6-.9z" />
            </svg>
            Star on GitHub
          </a>
        </div>

        <p className="mt-8 text-xs text-ink-3">
          Results are produced by an automated run against public model
          endpoints. Not affiliated with any model provider.
        </p>
      </div>
    </footer>
  );
}
