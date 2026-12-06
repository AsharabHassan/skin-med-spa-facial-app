import { NextRequest, NextResponse } from "next/server";
import { openShortCode } from "@/lib/glow/short-link";
import { getContactPlanToken } from "@/lib/ghl-calendar";

// Short "Book my package" link from the plan email: finds the visitor's plan on
// their GoHighLevel contact and opens it in the app.
export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const origin = new URL(req.url).origin;
  const contactId = openShortCode(params.code);
  const token = contactId ? await getContactPlanToken(contactId) : null;
  return NextResponse.redirect(`${origin}/?plan=${token ?? "expired"}`, {
    status: 302,
    headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex" },
  });
}
