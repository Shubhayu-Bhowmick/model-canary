"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/docs", label: "Methodology" },
  { href: "/docs/parameters", label: "Parameters" },
];

/**
 * Tabs welded to the top edge of the canvas, as the reference does.
 *
 * The active tab is raised and outlined, the rest sit flush — so the page
 * reads as one sheet in a set rather than a nav bar floating above content.
 */
export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="relative z-20 px-4 pt-4 sm:px-6">
      <div className="flex flex-wrap items-stretch gap-1.5">
        <Link
          href="/"
          className="mr-3 flex items-center gap-2.5 rounded-t-[16px] px-3 py-3"
        >
          <span
            aria-hidden="true"
            className="block h-3.5 w-3.5 rounded-full border-[3px] border-kraft bg-sage"
          />
          <span className="text-lg font-bold tracking-tight">canary</span>
        </Link>

        <nav className="flex flex-wrap items-end gap-1.5">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  (item.href === "/docs" && pathname.startsWith("/docs"));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-t-[16px] px-5 pb-3.5 pt-3 text-sm transition-colors ${
                  active
                    ? "border border-b-0 border-sage-deep/35 bg-raised font-semibold text-sage-deep"
                    : "bg-surface/70 font-medium text-ink-2 hover:bg-raised hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
