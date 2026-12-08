import { buildPackages, planInputs, TIERS } from "@/lib/glow/packages";
import { buildMarkers, toPdfMarkers } from "@/lib/glow/face-map";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import { planSummaryText } from "@/lib/glow/summary";
import { packagesEmailHtml, planContactFields } from "@/lib/glow/ghl-fields";
import { newPlanOfficeEmail, planEmail } from "@/lib/glow/emails";
import { sealResume } from "@/lib/glow/plan-link";
import { shortCode } from "@/lib/glow/short-link";
import { sendEmail, sendSms, upsertContact, officeContactId } from "@/lib/ghl-calendar";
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

    // Save the plan on the GHL contact, email the visitor their three packages
    // (PDF attached, "Book my package" link back to their own plan) and tell the
    // clinic about the new plan, booked or not. All through GHL conversations.
    if (glow && packages && process.env.GHL_API_KEY) {
      const origin = new URL(req.url).origin;
      const lead = { firstName, lastName, email, phone, marketingConsent };
      let pdfUrl: string | null = null;
      try {
        pdfUrl = `${origin}/api/plan-pdf/${sealResume({ glow, lead })}`;
      } catch (err) {
        console.error("Plan link failed:", err);
      }
      const planHtml = packagesEmailHtml(packages);

      if (pdfUrl) {
        // Fallback when the contact can't be saved: the office still hears about the plan.
        let bookUrl = origin;
        try {
          const rec = planInputs(glow, "recommended");
          const contactId = await upsertContact(lead, ["christmas-glow-2026"], [
            ...planContactFields({ plan: packages.recommended.plan, tickedAddOns: rec.tickedAddOns, summary: glow.overallSummary ?? "", pdfUrl }),
            { key: "christmas_glow_plan_html", field_value: planHtml },
          ].filter((f, i, all) => all.findLastIndex((g) => g.key === f.key) === i));
          // Short link: long links get broken by email trackers and safety scanners.
          bookUrl = `${origin}/p/${shortCode(contactId)}`;
          const mail = planEmail({ firstName, planHtml, pdfUrl, bookUrl });
          await sendEmail({ contactId, subject: mail.subject, html: mail.html, attachments: [pdfUrl] });
          // The form's consent box covers email and text.
          if (marketingConsent && phone) {
            await sendSms(
              contactId,
              `Hi ${firstName}, your Christmas Glow plan from SKIN Med Spa McKinney is ready: ${bookUrl} ` +
                `We've emailed it too. Questions? Call (214) 935-9697. Reply STOP to opt out.`
            );
          }
        } catch (err) {
          console.error("GHL plan email failed:", err);
        }

        const office = process.env.BACK_OFFICE_EMAIL;
        if (office) {
          try {
            const officeId = await officeContactId(office);
            const mail = newPlanOfficeEmail({
              name: `${firstName} ${lastName}`.trim(),
              phone,
              email,
              concerns: toPdfMarkers(buildMarkers(glow, "recommended")).map((m) => `${m.n}. ${m.text}`),
              planHtml,
              pdfUrl,
              bookUrl,
            });
            await sendEmail({ contactId: officeId, subject: mail.subject, html: mail.html, attachments: [pdfUrl] });
          } catch (err) {
            console.error("Back office plan email failed:", err);
          }
        }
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
