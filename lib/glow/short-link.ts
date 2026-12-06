import { createHmac, timingSafeEqual } from "crypto";

// The short "Book my package" link in the plan email: /p/<contactId>.<signature>.
// Email trackers and safety scanners can break very long links, so the email
// carries only the GoHighLevel contact id, signed so it cannot be guessed.
// The plan itself is already saved on that contact (its PDF link holds it).

function sign(contactId: string): string {
  const secret = process.env.PLAN_LINK_SECRET;
  if (!secret) throw new Error("Missing PLAN_LINK_SECRET");
  return createHmac("sha256", secret).update(`glow-plan:${contactId}`).digest("base64url").slice(0, 12);
}

export const shortCode = (contactId: string) => `${contactId}.${sign(contactId)}`;

export function openShortCode(code: string): string | null {
  const m = /^([A-Za-z0-9]{6,40})\.([A-Za-z0-9_-]{12})$/.exec(code ?? "");
  if (!m) return null;
  try {
    const want = Buffer.from(sign(m[1]));
    const got = Buffer.from(m[2]);
    return want.length === got.length && timingSafeEqual(want, got) ? m[1] : null;
  } catch {
    return null;
  }
}
