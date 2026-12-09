import { NextResponse } from "next/server";

/**
 * The only write endpoint in the application.
 *
 * Everything else is read-only by construction: the nightly CLI writes results
 * to Postgres directly from GitHub Actions, so the web app never needs a
 * mutation path and therefore never needs authentication. This route is the
 * single exception, which is why it validates strictly and why the real
 * implementation below will need rate limiting and double opt-in before it
 * stores anything.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ message: "Expected a JSON body." }, { status: 400 });
  }

  const email =
    typeof payload === "object" && payload !== null && "email" in payload
      ? String((payload as { email: unknown }).email).trim().toLowerCase()
      : "";

  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json(
      { message: "That does not look like an email address." },
      { status: 422 },
    );
  }

  // TODO: insert into `subscribers` with a pending status and a signed
  // confirmation token, rate limit by IP, then send the opt-in email.
  // Until the first public run exists there is nothing to send, so the list
  // is deliberately not collecting addresses yet.
  return NextResponse.json(
    {
      message:
        "The list opens with the first public run. Watch the repo and it will be announced there.",
    },
    { status: 200 },
  );
}
