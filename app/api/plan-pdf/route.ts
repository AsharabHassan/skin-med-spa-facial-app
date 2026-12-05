import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildPlan } from "@/lib/glow/plan";
import { renderPlanPdf } from "@/lib/glow/pdf";
import type { TreatmentId } from "@/lib/glow/menu";
import { pdfMarkersSchema } from "@/lib/glow/face-map";

// Opened with a plain form POST (target=_blank) so it works inside the
// Instagram / Facebook in-app browsers, where blob downloads often fail.
const payloadSchema = z.object({
  firstName: z.string().max(60).default(""),
  picks: z.array(z.object({ id: z.string(), reason: z.string().max(400) })).max(8),
  tickedAddOns: z.array(z.string()).max(4).default([]),
  summary: z.string().max(1200).default(""),
  markers: pdfMarkersSchema,
});

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    const form = await req.formData();
    raw = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return NextResponse.json({ error: "Missing plan" }, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid plan" }, { status: 400 });

  const { firstName, picks, tickedAddOns, summary, markers } = parsed.data;
  const ticked = tickedAddOns as TreatmentId[];
  const plan = buildPlan(picks, ticked);
  const bytes = await renderPlanPdf({ firstName, plan, tickedAddOns: ticked, summary, markers, createdAt: new Date() });

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="christmas-glow-plan.pdf"',
      "cache-control": "no-store",
    },
  });
}
