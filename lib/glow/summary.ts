import { GlowPlan, PlanLine, formatUsd } from "./plan";
import { ANNUAL_RESET } from "./menu";

function line(l: PlanLine): string {
  const sessions = l.sessions > 1 ? ` (${l.sessions} sessions${l.paidSessions < l.sessions ? `, pay for ${l.paidSessions}` : ""})` : "";
  return `- ${l.name}${sessions}: ${formatUsd(l.lineTotal)} — ${l.reason}`;
}

/** Plain-text plan for the GHL note and the lead webhook. */
export function planSummaryText(plan: GlowPlan, tickedAddOns: string[], skinSummary: string): string {
  const ticked = plan.addOns.filter((l) => tickedAddOns.includes(l.id));
  return [
    "CHRISTMAS GLOW PLAN",
    skinSummary ? `Skin: ${skinSummary}` : "",
    "",
    "Before Christmas:",
    ...plan.beforeChristmas.map(line),
    ...(plan.fromJanuary.length ? ["", "From January:", ...plan.fromJanuary.map(line)] : []),
    ...(ticked.length ? ["", "Add-ons:", ...ticked.map(line)] : []),
    "",
    `Plan total: ${formatUsd(plan.total)}`,
    `(Whole-year option: ${ANNUAL_RESET.name} ${formatUsd(ANNUAL_RESET.price)})`,
  ]
    .filter((s, i, a) => !(s === "" && a[i - 1] === ""))
    .join("\n");
}
