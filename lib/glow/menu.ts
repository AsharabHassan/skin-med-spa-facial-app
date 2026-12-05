// Christmas 2026 menu. Source: Romana's "12 Days of Christmas" plan (2 Dec 2026)
// plus the owner (Fotona 2D laser facial $199, 5 Dec 2026). Prices in cents.

export type TreatmentId =
  | "glow-hydrofacial"
  | "glow-hydration"
  | "winterberry-aox"
  | "pigment-control-peel"
  | "fotona-2d-laser-facial"
  | "fotona-4d-facelift"
  | "fotona-neck-lift"
  | "ipl-photofacial"
  | "mens-laser-grooming";

export interface MenuItem {
  id: TreatmentId;
  name: string;
  family: "facial" | "peel" | "laser-facial" | "lifting" | "add-on";
  unitPrice: number;
  sessions: number;
  paidSessions: number;
  timing: "before-christmas" | "from-january";
  blurb: string;
}

export const GLOW_MENU: readonly MenuItem[] = [
  { id: "glow-hydrofacial", name: "Glow HydroFacial", family: "facial", unitPrice: 12900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Deep cleanse and hydration for pores, texture and dull skin" },
  { id: "glow-hydration", name: "Glow Hydration Facial", family: "facial", unitPrice: 9900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Plumping hydration for dry, tired winter skin" },
  { id: "winterberry-aox", name: "WinterberryAOX Facial (with Celluma LED)", family: "facial", unitPrice: 9900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Antioxidant facial with LED light, calming for breakouts and redness" },
  { id: "pigment-control-peel", name: "Pigment Control Peel", family: "peel", unitPrice: 14900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Evens out dark spots and uneven tone, on every skin tone, no downtime" },
  { id: "fotona-2d-laser-facial", name: "Fotona 2D Laser Facial", family: "laser-facial", unitPrice: 19900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Laser renewal for texture, sun damage and an all-over glow" },
  { id: "fotona-4d-facelift", name: "Fotona 4D Facelift", family: "lifting", unitPrice: 59900, sessions: 3, paidSessions: 3, timing: "from-january", blurb: "Non-surgical laser lift for jawline, cheeks and sagging skin" },
  { id: "fotona-neck-lift", name: "Fotona Neck Lift", family: "lifting", unitPrice: 39900, sessions: 1, paidSessions: 1, timing: "from-january", blurb: "Laser tightening for the neck and jawline" },
  { id: "ipl-photofacial", name: "IPL Photofacial", family: "add-on", unitPrice: 39900, sessions: 4, paidSessions: 3, timing: "from-january", blurb: "Light treatment for sun spots and redness (4 sessions for the price of 3)" },
  { id: "mens-laser-grooming", name: "Men's Laser Grooming", family: "add-on", unitPrice: 49900, sessions: 1, paidSessions: 1, timing: "before-christmas", blurb: "Laser hair reduction for him, or as a gift" },
];

export const ANNUAL_RESET = {
  name: "SKIN Annual Reset",
  price: 129900,
  blurb: "The whole year of skin care in one plan",
} as const;

export function getMenuItem(id: string): MenuItem | undefined {
  return GLOW_MENU.find((m) => m.id === id);
}

export function lineTotal(item: MenuItem): number {
  return item.unitPrice * item.paidSessions;
}
