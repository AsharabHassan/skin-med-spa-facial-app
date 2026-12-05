import { getMenuItem, MenuItem, TreatmentId } from "./menu";
import { buildPlan, GlowPlan, Pick } from "./plan";
import type { GlowAnalysis } from "./schema";

export type Tier = "essential" | "recommended" | "ultimate";

export const TIERS: { id: Tier; name: string; tagline: string }[] = [
  { id: "essential", name: "Essential", tagline: "One treatment for your main concern" },
  { id: "recommended", name: "Recommended", tagline: "The pairing we'd choose for your skin" },
  { id: "ultimate", name: "Ultimate", tagline: "Glow now, plus a course from January" },
];

export interface GlowPackage {
  tier: Tier;
  picks: Pick[];
  plan: GlowPlan;
}

const isTreatment = (m: MenuItem) => m.family !== "add-on";
const isBeforeChristmas = (m: MenuItem) => isTreatment(m) && m.timing === "before-christmas";

/** Known menu ids only, no repeats. */
function clean(picks: Pick[] | undefined): Pick[] {
  const seen = new Set<string>();
  return (picks ?? []).filter((p) => {
    if (!getMenuItem(p.id) || seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
}

const withBlurb = (id: TreatmentId): Pick => ({ id, reason: getMenuItem(id)!.blurb.replace(/\s*\([^)]*\)$/, "") });
const has = (picks: Pick[], id: string) => picks.some((p) => p.id === id);
const addOnIds = (picks: Pick[]) =>
  picks.filter((p) => getMenuItem(p.id)?.family === "add-on").map((p) => p.id as TreatmentId);

/** Every add-on inside a package is part of its price. */
const packagePlan = (picks: Pick[], extras: TreatmentId[] = []) =>
  buildPlan(picks, Array.from(new Set([...addOnIds(picks), ...extras])));

function recommendedPicks(glow: GlowAnalysis): Pick[] {
  const picks = clean(glow.picks);
  if (!picks.some((p) => isBeforeChristmas(getMenuItem(p.id)!))) picks.unshift(withBlurb("glow-hydrofacial"));
  // Two treatments at least, so Essential (one) is always a real step down.
  if (picks.filter((p) => isTreatment(getMenuItem(p.id)!)).length < 2) {
    picks.push(withBlurb(has(picks, "glow-hydrofacial") ? "glow-hydration" : "glow-hydrofacial"));
  }
  return picks;
}

function essentialPicks(glow: GlowAnalysis, rec: Pick[], recTotal: number): Pick[] {
  const ai = clean(glow.essential).slice(0, 1);
  if (ai.length && isBeforeChristmas(getMenuItem(ai[0].id)!) && packagePlan(ai).total < recTotal) return ai;
  return [rec.find((p) => isBeforeChristmas(getMenuItem(p.id)!))!];
}

function ultimatePicks(glow: GlowAnalysis, rec: Pick[], recTotal: number): Pick[] {
  const ai = clean(glow.ultimate);
  if (ai.length && packagePlan(ai).total > recTotal) return ai;

  const out = [...rec];
  if (!has(out, "fotona-2d-laser-facial")) out.push(withBlurb("fotona-2d-laser-facial"));
  const hasCourse = out.some((p) => getMenuItem(p.id)!.timing === "from-january");
  if (!hasCourse) out.push(withBlurb("ipl-photofacial"));
  if (out.length === rec.length) {
    const next = (["ipl-photofacial", "fotona-4d-facelift", "fotona-neck-lift"] as TreatmentId[]).find((id) => !has(out, id));
    if (next) out.push(withBlurb(next));
  }
  return out;
}

/** The three packages. Prices only ever come from the menu. */
export function buildPackages(glow: GlowAnalysis): Record<Tier, GlowPackage> {
  const rec = recommendedPicks(glow);
  const recTotal = packagePlan(rec).total;
  const ess = essentialPicks(glow, rec, recTotal);
  const ult = ultimatePicks(glow, rec, recTotal);
  return {
    essential: { tier: "essential", picks: ess, plan: packagePlan(ess) },
    recommended: { tier: "recommended", picks: rec, plan: packagePlan(rec) },
    ultimate: { tier: "ultimate", picks: ult, plan: packagePlan(ult) },
  };
}

/** What to send to the PDF, booking and emails for the chosen package. */
export function planInputs(glow: GlowAnalysis, tier: Tier, extraAddOns: TreatmentId[] = []) {
  const picks = buildPackages(glow)[tier].picks;
  return { picks, tickedAddOns: Array.from(new Set([...addOnIds(picks), ...extraAddOns])) };
}

export const tierName = (tier: Tier) => TIERS.find((t) => t.id === tier)!.name;

/** The chosen package laid out for the plan card: seasons, optional extras and the total. */
export function packageView(glow: GlowAnalysis, tier: Tier, extraAddOns: TreatmentId[] = []) {
  const { picks, tickedAddOns } = planInputs(glow, tier, extraAddOns);
  const plan = buildPlan(picks, tickedAddOns);
  const inPackage = (id: string) => has(picks, id);
  const included = plan.addOns.filter((l) => inPackage(l.id));
  const seasonOf = (id: TreatmentId) => getMenuItem(id)!.timing;
  return {
    beforeChristmas: [...plan.beforeChristmas, ...included.filter((l) => seasonOf(l.id) === "before-christmas")],
    fromJanuary: [...plan.fromJanuary, ...included.filter((l) => seasonOf(l.id) === "from-january")],
    extras: plan.addOns.filter((l) => !inPackage(l.id)),
    total: plan.total,
  };
}
