import { NextRequest, NextResponse } from "next/server";
import { buildPlan } from "@/lib/glow/plan";
import { renderPlanPdf } from "@/lib/glow/pdf";
import { openPlan, openResume } from "@/lib/glow/plan-link";
import { buildPackages } from "@/lib/glow/packages";
import { buildMarkers, toPdfMarkers } from "@/lib/glow/face-map";
import type { TreatmentId } from "@/lib/glow/menu";

// The "Download your plan (PDF)" link in GoHighLevel emails.
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  // Plans made since 6 Dec 2026: all three packages and the skin map.
  const resume = openResume(params.token);
  if (resume) {
    const bytes = await renderPlanPdf({
      firstName: resume.lead.firstName,
      packages: buildPackages(resume.glow),
      summary: resume.glow.overallSummary ?? "",
      markers: toPdfMarkers(buildMarkers(resume.glow, "recommended")),
      createdAt: new Date(resume.t),
    });
    return pdfResponse(bytes);
  }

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

  return pdfResponse(bytes);
}

function pdfResponse(bytes: Uint8Array) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="christmas-glow-plan.pdf"',
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
