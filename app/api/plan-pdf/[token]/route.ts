import { NextRequest, NextResponse } from "next/server";
import { buildPlan } from "@/lib/glow/plan";
import { renderPlanPdf } from "@/lib/glow/pdf";
import { openPlan } from "@/lib/glow/plan-link";
import type { TreatmentId } from "@/lib/glow/menu";

// The "Download your plan (PDF)" link in GoHighLevel emails.
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const data = openPlan(params.token);
  if (!data) return NextResponse.json({ error: "This plan link has expired or is not valid." }, { status: 404 });

  const ticked = data.tickedAddOns as TreatmentId[];
  const plan = buildPlan(data.picks, ticked);
  const bytes = await renderPlanPdf({
    firstName: data.firstName,
    plan,
    tickedAddOns: ticked,
    summary: data.summary,
    markers: data.markers,
    createdAt: new Date(data.t),
  });

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="christmas-glow-plan.pdf"',
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
