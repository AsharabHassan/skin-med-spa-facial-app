import { NextRequest, NextResponse } from "next/server";
import { openResume } from "@/lib/glow/plan-link";

// Opens a visitor's plan from the "Book my package" link in their email.
export async function POST(req: NextRequest) {
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  const data = typeof token === "string" ? openResume(token) : null;
  if (!data) return NextResponse.json({ error: "This plan link has expired or is not valid." }, { status: 404 });
  return NextResponse.json({ glow: data.glow, lead: data.lead }, { headers: { "cache-control": "private, no-store" } });
}
