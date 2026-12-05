import { GLOW_MENU, getMenuItem, lineTotal, MenuItem, TreatmentId } from "./menu";

export interface Pick {
  id: string;
  reason: string;
}

export interface PlanLine {
  id: TreatmentId;
  name: string;
  reason: string;
  sessions: number;
  paidSessions: number;
  unitPrice: number;
  lineTotal: number;
  isAddOn: boolean;
}

export interface GlowPlan {
  beforeChristmas: PlanLine[];
  fromJanuary: PlanLine[];
  /** Add-ons on offer; a ticked one is counted in `total`. */
  addOns: PlanLine[];
  total: number;
}

const ALWAYS_OFFERED: TreatmentId[] = ["ipl-photofacial", "mens-laser-grooming"];
const DEFAULT_ADD_ON_REASON = "Popular add-on, for you or as a gift";
const FALLBACK_GLOW: Pick = { id: "glow-hydrofacial", reason: "A quick glow before the holidays" };

function toLine(item: MenuItem, reason: string): PlanLine {
  return {
    id: item.id,
    name: item.name,
    reason,
    sessions: item.sessions,
    paidSessions: item.paidSessions,
    unitPrice: item.unitPrice,
    lineTotal: lineTotal(item),
    isAddOn: item.family === "add-on",
  };
}

/** Turns the AI's treatment picks into a priced plan. Prices only ever come from the menu. */
export function buildPlan(picks: Pick[], tickedAddOns: TreatmentId[]): GlowPlan {
  const seen = new Set<string>();
  const beforeChristmas: PlanLine[] = [];
  const fromJanuary: PlanLine[] = [];
  const addOnReasons = new Map<TreatmentId, string>();

  for (const pick of picks) {
    const item = getMenuItem(pick.id);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    if (item.family === "add-on") addOnReasons.set(item.id, pick.reason);
    else if (item.timing === "before-christmas") beforeChristmas.push(toLine(item, pick.reason));
    else fromJanuary.push(toLine(item, pick.reason));
  }

  if (beforeChristmas.length === 0) {
    beforeChristmas.push(toLine(getMenuItem(FALLBACK_GLOW.id)!, FALLBACK_GLOW.reason));
  }

  const addOns = GLOW_MENU.filter(
    (m) => m.family === "add-on" && (addOnReasons.has(m.id) || ALWAYS_OFFERED.includes(m.id))
  ).map((m) => toLine(m, addOnReasons.get(m.id) ?? DEFAULT_ADD_ON_REASON));

  const sum = (lines: PlanLine[]) => lines.reduce((t, l) => t + l.lineTotal, 0);
  const ticked = addOns.filter((l) => tickedAddOns.includes(l.id));

  return {
    beforeChristmas,
    fromJanuary,
    addOns,
    total: sum(beforeChristmas) + sum(fromJanuary) + sum(ticked),
  };
}

export function formatUsd(cents: number): string {
  const whole = cents % 100 === 0;
  return (
    "$" +
    (cents / 100).toLocaleString("en-US", {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    })
  );
}
