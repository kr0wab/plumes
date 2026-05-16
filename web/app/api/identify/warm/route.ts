export const runtime = "nodejs";

/**
 * Pre-warm endpoint — kept as a no-op so cached service workers or old
 * clients hitting this URL don't get a 404. When using a rate-limited
 * upstream API (rather than a self-hosted Cloud Run instance) there are
 * no cold starts to eliminate, so we return 200 immediately.
 */
export async function POST() {
  return new Response(null, { status: 200 });
}
