import { endSession } from "@/lib/auth";
import { isSecure } from "@/lib/rate-limit";

/** POST /api/auth/sign-out — clears the customer session cookies. */
export async function POST(req: Request) {
  await endSession(isSecure(req));
  return Response.json({ ok: true });
}
