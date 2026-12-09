import Link from "next/link";
import { Canvas } from "@/components/canvas";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export default function NotFound() {
  return (
    <Canvas>
      <SiteHeader />
      <main className="relative z-10 w-full px-6 py-24 sm:px-10">
        <p className="font-mono text-sm uppercase tracking-[0.18em] text-ink-2">
          404
        </p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight">
          No series at this address
        </h1>
        <p className="mt-4 max-w-xl leading-relaxed text-ink-2">
          The page you asked for does not exist. Nothing is broken and no
          measurement was affected.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition hover:opacity-90"
          >
            Go to the dashboard
          </Link>
          <Link
            href="/docs"
            className="rounded-full border border-ink/20 px-5 py-2.5 text-sm font-semibold transition hover:border-ink/40"
          >
            Read the method
          </Link>
        </div>
      </main>
      <SiteFooter />
    </Canvas>
  );
}
