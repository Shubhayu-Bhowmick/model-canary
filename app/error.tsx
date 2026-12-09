"use client";

import Link from "next/link";

/**
 * The last boundary. It is a client component and must not import anything
 * that touches the database, because the most likely reason it is rendering
 * is that the database is what failed.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-24">
      <p className="font-mono text-sm uppercase tracking-[0.18em] text-ink-2">
        Error
      </p>
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight">
        This page could not be rendered
      </h1>
      <p className="mt-4 leading-relaxed text-ink-2">
        Stored samples are unaffected — every number on this site is recomputed
        from them, so nothing is lost by a page failing to draw.
      </p>
      {error.digest && (
        <p className="mt-4 font-mono text-sm text-ink-2">
          digest {error.digest}
        </p>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          onClick={reset}
          className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-ink/20 px-5 py-2.5 text-sm font-semibold transition hover:border-ink/40"
        >
          Back to the start
        </Link>
      </div>
    </main>
  );
}
