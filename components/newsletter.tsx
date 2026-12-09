"use client";

import { useState } from "react";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

export function Newsletter() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body: { message?: string } = await res.json();
      const message = body.message ?? "Something went wrong.";
      setState(res.ok ? { kind: "done", message } : { kind: "error", message });
    } catch {
      setState({ kind: "error", message: "Could not reach the server." });
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6">
      <label
        htmlFor="newsletter-email"
        className="block text-sm font-medium text-ink"
      >
        Join the digest list
      </label>
      <p className="mt-1 text-sm text-ink-2">
        No digest is being sent yet — there is no baseline worth reporting, and
        no sender configured. Leaving an address here puts you on the list for
        the first one: which models moved, which stayed flat, and what the
        controls said. Nothing is sent until there is something true to say.
        No account needed, and you can remove yourself at any time.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          id="newsletter-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="min-w-0 flex-1 rounded-chip border border-rule bg-raised px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-sage-deep focus:outline-none"
        />
        <button
          type="submit"
          disabled={state.kind === "sending"}
          className="rounded-chip bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {state.kind === "sending" ? "Sending…" : "Subscribe"}
        </button>
      </div>

      <p
        aria-live="polite"
        className={`mt-2.5 min-h-5 text-sm ${
          state.kind === "error" ? "text-drift" : "text-ink-2"
        }`}
      >
        {state.kind === "done" || state.kind === "error" ? state.message : ""}
      </p>

      <p className="mt-1 text-xs text-ink-3">
        Stored only to send the digest, never shared. A confirmation link goes
        out with the first one, and one click unsubscribes.
      </p>
    </form>
  );
}
