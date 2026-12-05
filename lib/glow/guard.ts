import { getMenuItem } from "./menu";
import type { Pick } from "./plan";

const BANNED = /guarantee|proven|\bcure|diagnos|botox/i;
const CHRISTMAS_PROMISE = /christmas|holiday|by the 25/i;

/** Replaces an AI reason that breaks the copy rules with the treatment's menu blurb. */
export function guardPicks(picks: Pick[]): Pick[] {
  return picks.map((p) => {
    const item = getMenuItem(p.id);
    if (!item) return p;
    const promisesCourse = item.timing === "from-january" && CHRISTMAS_PROMISE.test(p.reason);
    return BANNED.test(p.reason) || promisesCourse ? { ...p, reason: item.blurb } : p;
  });
}
