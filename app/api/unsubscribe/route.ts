import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { subscribers } from "@/lib/db/schema";

/**
 * One-click unsubscribe, by the token minted at signup.
 *
 * An address collected with no way out is a worse thing to hold than no
 * address at all, so this exists before the first digest does rather than
 * after. It is a GET so it works from a plain link in an email client that
 * will not POST, and it answers identically for a valid token, an already
 * removed one and one that was never real — the endpoint cannot be used to
 * discover whether an address is on the list.
 *
 * The row is kept and marked `unsubscribed` rather than deleted, so a later
 * signup cannot silently resurrect a removed address through the
 * insert-on-conflict path in /api/subscribe.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";

  if (token.length >= 16 && token.length <= 128) {
    try {
      await getDb()
        .update(subscribers)
        .set({ status: "unsubscribed" })
        .where(eq(subscribers.token, token));
    } catch {
      return NextResponse.json(
        { message: "Could not process that just now. Please try again later." },
        { status: 503 },
      );
    }
  }

  return NextResponse.json({
    message: "That address is not on the list. Nothing further will be sent.",
  });
}
