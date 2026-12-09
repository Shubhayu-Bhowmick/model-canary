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

        <a
          href="https://github.com/Shubhayu-Bhowmick/model-canary"
          target="_blank"
          rel="noreferrer"
          className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-rule bg-raised px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-kraft"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 2.5l2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.4l1.2-6.5L2.5 9.3l6.6-.9z" />
          </svg>
          Star this on GitHub
        </a>

        <p className="mt-8 text-xs text-ink-3">
          Results are produced by an automated nightly run against public model
          endpoints. Not affiliated with any model provider.
        </p>
      </div>
    </footer>
  );
}
