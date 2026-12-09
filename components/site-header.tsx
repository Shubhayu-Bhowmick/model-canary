import Link from "next/link";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/docs", label: "Docs" },
  { href: "/docs/parameters", label: "Parameters" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-rule bg-paper/85 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="block h-3 w-3 rounded-full border-2 border-sage-deep bg-sage"
          />
          <span className="text-lg font-bold tracking-tight">canary</span>
        </Link>

        <nav className="flex items-center gap-1 sm:ml-4">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-chip px-3 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:bg-sage-tint hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <a
          href="https://github.com/Shubhayu-Bhowmick/model-canary"
          className="ml-auto rounded-chip border border-rule bg-raised px-3 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:border-rule-strong hover:text-ink"
        >
          Source
        </a>
      </div>
    </header>
  );
}
