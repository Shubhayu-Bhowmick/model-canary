"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS: { title: string; items: { href: string; label: string }[] }[] = [
  {
    title: "Overview",
    items: [{ href: "/docs", label: "What Canary measures" }],
  },
  {
    title: "Method",
    items: [
      { href: "/docs/corpus", label: "The corpus" },
      { href: "/docs/determinism", label: "Determinism and noise" },
      { href: "/docs/scoring", label: "Scoring" },
      { href: "/docs/judge", label: "The judge" },
      { href: "/docs/drift-detection", label: "Drift detection" },
    ],
  },
  {
    title: "Reference",
    items: [
      { href: "/docs/parameters", label: "Parameters" },
      { href: "/docs/limitations", label: "Limitations" },
    ],
  },
];

export function DocNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Documentation" className="space-y-7">
      {SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
            {section.title}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-chip px-3 py-1.5 text-sm transition-colors ${
                      active
                        ? "bg-sage-tint font-semibold text-sage-deep"
                        : "text-ink-2 hover:bg-sage-tint/60 hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
