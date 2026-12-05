import { buildPackages, TIERS } from "@/lib/glow/packages";
import { buildMarkers, toPdfMarkers } from "@/lib/glow/face-map";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import { planSummaryText } from "@/lib/glow/summary";
import { planContactFields, planEmailHtml } from "@/lib/glow/ghl-fields";
import { planEmail } from "@/lib/glow/emails";
import { sealPlan } from "@/lib/glow/plan-link";
import { sendEmail, upsertContact } from "@/lib/ghl-calendar";
import type { GlowAnalysis, QuizAnswers } from "@/lib/glow/schema";

function sha256(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const {
      firstName, lastName, email, phone, marketingConsent,
      glow, answers,
      metaEventId, metaEventSourceUrl, metaUserAgent, metaFbp, metaFbc,
    } = (await req.json()) as {
      firstName: string; lastName: string; email: string; phone: string; marketingConsent: boolean;
      glow?: GlowAnalysis | null; answers?: QuizAnswers | null;
      metaEventId?: string; metaEventSourceUrl?: string; metaUserAgent?: string; metaFbp?: string; metaFbc?: string;
    };

    const webhookUrl = process.env.GHL_WEBHOOK_URL;

    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
      req.headers.get("x-real-ip") ??
      null;

    // Flatten dimensions into individual fields for CRM readability
    const dimensionFields: Record<string, string> = {};
    for (const dim of glow?.dimensions ?? []) {
      const key = dim.name.toLowerCase().replace(/[^a-z]/g, "_");
      dimensionFields[`skin_${key}_concern`] = dim.concern;
      dimensionFields[`skin_${key}_severity`] = dim.severity;
    }

    // Prices come from the menu, never from the browser
    const plan = glow ? buildPlan(glow.picks, []) : null;
    const planSummary = plan
      ? planSummaryText(plan, [], glow?.overallSummary ?? "")
      : "NO PLAN: the skin scan did not complete. Ask about their skin goals on the consultation.";

    const packages = glow ? buildPackages(glow) : null;
    const packageFields: Record<string, string> = {};
    for (const t of TIERS) {
      const p = packages?.[t.id];
      if (!p) continue;
      const lines = [...p.plan.beforeChristmas, ...p.plan.fromJanuary, ...p.plan.addOns.filter((l) => p.picks.some((x) => x.id === l.id))];
      packageFields[`package_${t.id}_total`] = formatUsd(p.plan.total);
      packageFields[`package_${t.id}_items`] = lines.map((l) => l.name).join(", ");
    }

    const payload = {
      firstName,
      lastName,
      email,
      phone,
      marketingConsent,
      scanCompleted: !!glow && !answers,
      skinType: glow?.skinType ?? null,
      overallSummary: glow?.overallSummary ?? null,
      planSummary,
      plan_total: plan ? formatUsd(plan.total) : null,
      plan_before_christmas: plan?.beforeChristmas.map((l) => l.name).join(", ") ?? null,
      plan_from_january: plan?.fromJanuary.map((l) => l.name).join(", ") ?? null,
      quiz_main_concern: answers?.mainConcern ?? null,
      quiz_skin_feel: answers?.skinFeel ?? null,
      quiz_age_band: answers?.ageBand ?? null,
      ...dimensionFields,
      ...packageFields,
      meta_pixel_id: process.env.NEXT_PUBLIC_META_PIXEL_ID || null,
      meta_event_id: metaEventId ?? null,
      meta_event_name: "Lead",
      meta_event_source_url: metaEventSourceUrl ?? null,
      meta_client_ip_address: clientIp,
      meta_client_user_agent: metaUserAgent ?? req.headers.get("user-agent"),
      meta_fbp: metaFbp ?? null,
      meta_fbc: metaFbc ?? null,
      meta_hashed_email: email ? sha256(email) : null,
      meta_hashed_phone: phone ? sha256(phone) : null,
      meta_hashed_first_name: firstName ? sha256(firstName) : null,
      meta_hashed_last_name: lastName ? sha256(lastName) : null,
      source: "Christmas Glow Plan App",
      submittedAt: new Date().toISOString(),
    };

    // Save the plan + its PDF link on the GHL contact, then email the plan
    // (with the PDF) to the visitor through GHL conversations.
    if (glow && plan && process.env.GHL_API_KEY) {
      try {
        const pdfUrl = `${new URL(req.url).origin}/api/plan-pdf/${sealPlan({
          firstName, picks: glow.picks, tickedAddOns: [], summary: glow.overallSummary ?? "",
          markers: toPdfMarkers(buildMarkers(glow, "recommended")),
        })}`;
        const contactId = await upsertContact(
          { firstName, lastName, email, phone, marketingConsent },
          ["christmas-glow-2026"],
          planContactFields({ plan, tickedAddOns: [], summary: glow.overallSummary ?? "", pdfUrl })
        );
        const mail = planEmail({ firstName, planHtml: planEmailHtml(plan, []), pdfUrl });
        await sendEmail({ contactId, subject: mail.subject, html: mail.html, attachments: [pdfUrl] });
      } catch (err) {
        console.error("GHL plan save failed:", err);
      }
    }

    if (webhookUrl) {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error("Webhook error:", response.status);
        return NextResponse.json({ success: true, warning: "Webhook delivery failed" });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Lead submission error:", error);
    return NextResponse.json({ success: true, warning: "Webhook delivery failed" });
  }
}
