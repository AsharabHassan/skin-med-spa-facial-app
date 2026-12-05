import { formatUsd, type GlowPlan, type PlanLine } from "./plan";
import { planSummaryText } from "./summary";
import { PRICE_HOLD_LINE } from "./copy";

export type ContactField = { key: string; field_value: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function rows(lines: PlanLine[]): string {
  return lines
    .map(
      (l) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #ECDDE3;font-family:Georgia,serif;font-size:16px;color:#2B2026">${esc(l.name)}` +
        `<div style="font-family:Arial,sans-serif;font-size:13px;color:#6F6168;padding-top:2px">${esc(l.reason)}</div></td>` +
        `<td style="padding:8px 0 8px 12px;border-bottom:1px solid #ECDDE3;font-family:Georgia,serif;font-size:16px;color:#2B2026;text-align:right;vertical-align:top;white-space:nowrap">${formatUsd(l.lineTotal)}</td></tr>`
    )
    .join("");
}

function section(title: string, lines: PlanLine[]): string {
  if (!lines.length) return "";
  return `<tr><td colspan="2" style="padding:16px 0 4px;font-family:Arial,sans-serif;font-size:13px;font-weight:bold;color:#24594F">${title}</td></tr>${rows(lines)}`;
}

/** The plan as an email-safe HTML table (AI text escaped). */
export function planEmailHtml(plan: GlowPlan, tickedAddOns: string[]): string {
  const addOns = plan.addOns.filter((l) => tickedAddOns.includes(l.id));
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:520px">` +
    section("Before Christmas", plan.beforeChristmas) +
    section("From January", plan.fromJanuary) +
    section("Add-ons you chose", addOns) +
    `<tr><td style="padding:14px 0 4px;font-family:Georgia,serif;font-size:18px;color:#2B2026">Your plan</td>` +
    `<td style="padding:14px 0 4px;font-family:Georgia,serif;font-size:22px;color:#A8325A;text-align:right">${formatUsd(plan.total)}</td></tr>` +
    `<tr><td colspan="2" style="padding:6px 0 0;font-family:Arial,sans-serif;font-size:13px;color:#6F6168">${esc(PRICE_HOLD_LINE)}</td></tr>` +
    `</table>`
  );
}

/** The plan as GoHighLevel contact custom fields, so staff can see it on the contact. */
export function planContactFields(input: {
  plan: GlowPlan;
  tickedAddOns: string[];
  summary: string;
  pdfUrl: string;
}): ContactField[] {
  const { plan, tickedAddOns, summary, pdfUrl } = input;
  const html = planEmailHtml(plan, tickedAddOns);

  return [
    { key: "christmas_glow_plan", field_value: planSummaryText(plan, tickedAddOns, summary) },
    { key: "christmas_glow_plan_html", field_value: html },
    { key: "christmas_glow_plan_total", field_value: formatUsd(plan.total) },
    { key: "christmas_glow_plan_pdf", field_value: pdfUrl },
  ];
}
