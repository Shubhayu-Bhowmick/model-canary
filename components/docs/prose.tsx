import type { ReactNode } from "react";

export function DocHeader({
  eyebrow,
  title,
  lead,
}: {
  eyebrow: string;
  title: string;
  lead: string;
}) {
  return (
    <header className="mb-0">
      <p className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
        {eyebrow}
      </p>
      <h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">
        {title}
      </h1>
      <p className="mt-5 font-serif text-xl leading-relaxed text-ink-2">{lead}</p>
    </header>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="mt-14 scroll-mt-24 border-t border-rule pt-10 text-2xl font-bold tracking-tight first:mt-0 first:border-0 first:pt-0"
    >
      {children}
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-8 text-lg font-semibold tracking-tight">{children}</h3>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mt-4 leading-relaxed text-ink-2">{children}</p>;
}

export function Lede({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 font-serif text-lg leading-relaxed text-ink">{children}</p>
  );
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="mt-4 space-y-3 leading-relaxed text-ink-2">{children}</ul>;
}

export function LI({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-2.5 block h-1.5 w-1.5 shrink-0 rounded-full bg-rule-strong"
      />
      <span>{children}</span>
    </li>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-kraft-tint px-1.5 py-0.5 font-mono text-[0.875em] text-ink">
      {children}
    </code>
  );
}

export function Pre({ children }: { children: string }) {
  return (
    <pre className="mt-5 overflow-x-auto rounded-card border border-rule bg-raised p-5 font-mono text-[13px] leading-relaxed text-ink">
      {children}
    </pre>
  );
}

export function Callout({
  tone = "sage",
  title,
  children,
}: {
  tone?: "sage" | "drift" | "kraft";
  title: string;
  children: ReactNode;
}) {
  const tones = {
    sage: "border-sage/40 bg-sage-tint",
    drift: "border-drift/30 bg-drift-tint",
    kraft: "border-kraft/40 bg-kraft-tint",
  } as const;

  return (
    <aside className={`mt-7 rounded-card border p-6 ${tones[tone]}`}>
      <p className="text-sm font-bold tracking-tight text-ink">{title}</p>
      <div className="mt-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </aside>
  );
}

export function Figures({ items }: { items: { value: string; label: string }[] }) {
  return (
    <div className="mt-7 grid gap-6 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="card p-5">
          <p className="font-mono text-2xl font-semibold text-ink">{item.value}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

export function References({
  items,
}: {
  items: { title: string; href: string; note?: string }[];
}) {
  return (
    <section className="mt-16 border-t border-rule pt-8">
      <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
        References
      </h2>
      <ol className="mt-4 space-y-3 text-sm">
        {items.map((item, i) => (
          <li key={item.href} className="flex gap-3">
            <span className="font-mono text-ink-3">[{i + 1}]</span>
            <span>
              <a
                href={item.href}
                className="text-sage-deep underline underline-offset-2 hover:text-ink"
              >
                {item.title}
              </a>
              {item.note ? (
                <span className="text-ink-2"> — {item.note}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
