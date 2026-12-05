import { z } from "zod";
import { getMenuItem, TreatmentId } from "./menu";
import { buildPackages, Tier } from "./packages";
import type { GlowAnalysis } from "./schema";

export type ZoneId =
  | "forehead"
  | "nose"
  | "under-eye-r"
  | "under-eye-l"
  | "cheek-r"
  | "cheek-l"
  | "smile-r"
  | "smile-l"
  | "jaw-r"
  | "jaw-l"
  | "chin";

export interface Zone {
  id: ZoneId;
  label: string;
  /** MediaPipe face-mesh landmark the marker sits on. */
  landmark: number;
  /** Position on the drawn face (0–1 inside a 3:4 box), for visitors without a photo. */
  drawn: { x: number; y: number };
}

// "-r"/"-l" are the visitor's own right/left. On a photo their right is on the viewer's left.
export const ZONES: Zone[] = [
  { id: "forehead", label: "Forehead", landmark: 151, drawn: { x: 0.5, y: 0.26 } },
  { id: "nose", label: "Nose", landmark: 5, drawn: { x: 0.5, y: 0.545 } },
  { id: "under-eye-r", label: "Under-eyes", landmark: 230, drawn: { x: 0.4, y: 0.485 } },
  { id: "under-eye-l", label: "Under-eyes", landmark: 450, drawn: { x: 0.6, y: 0.485 } },
  { id: "cheek-r", label: "Cheeks", landmark: 50, drawn: { x: 0.29, y: 0.56 } },
  { id: "cheek-l", label: "Cheeks", landmark: 280, drawn: { x: 0.71, y: 0.56 } },
  { id: "smile-r", label: "Smile lines", landmark: 206, drawn: { x: 0.37, y: 0.64 } },
  { id: "smile-l", label: "Smile lines", landmark: 426, drawn: { x: 0.63, y: 0.64 } },
  { id: "jaw-r", label: "Jawline", landmark: 172, drawn: { x: 0.29, y: 0.74 } },
  { id: "jaw-l", label: "Jawline", landmark: 397, drawn: { x: 0.71, y: 0.74 } },
  { id: "chin", label: "Chin", landmark: 199, drawn: { x: 0.5, y: 0.8 } },
];

const zone = (id: ZoneId) => ZONES.find((z) => z.id === id)!;

// The AI's words for face areas → candidate zones, in order of preference.
const AREA_WORDS: [RegExp, ZoneId[]][] = [
  [/forehead|brow/i, ["forehead"]],
  [/t-?zone/i, ["nose", "forehead"]],
  [/nose/i, ["nose"]],
  [/eye/i, ["under-eye-r", "under-eye-l"]],
  [/cheek/i, ["cheek-r", "cheek-l"]],
  [/mouth|lip|smile|nasolabial|marionette/i, ["smile-r", "smile-l"]],
  [/jaw|neck|jowl/i, ["jaw-r", "jaw-l"]],
  [/chin/i, ["chin"]],
];

// Dimension id (1–5, fixed by the prompt) → where it usually shows, and what treats it (best first).
const DIMENSION: Record<number, { zones: ZoneId[]; treatments: TreatmentId[] }> = {
  1: { zones: ["nose", "cheek-r", "forehead"], treatments: ["glow-hydrofacial", "fotona-2d-laser-facial", "glow-hydration"] },
  2: { zones: ["cheek-r", "cheek-l", "forehead"], treatments: ["pigment-control-peel", "ipl-photofacial", "fotona-2d-laser-facial"] },
  3: { zones: ["chin", "jaw-l", "forehead"], treatments: ["winterberry-aox", "pigment-control-peel", "glow-hydrofacial"] },
  4: { zones: ["under-eye-r", "jaw-l", "smile-r"], treatments: ["fotona-4d-facelift", "fotona-neck-lift", "fotona-2d-laser-facial"] },
  5: { zones: ["cheek-l", "cheek-r", "forehead"], treatments: ["glow-hydration", "glow-hydrofacial", "winterberry-aox"] },
};

export interface MapMarker {
  n: number;
  dimensionId: number;
  dimensionName: string;
  severity: "mild" | "moderate";
  zone: ZoneId;
  zoneLabel: string;
  /** Treatment for this concern: in the chosen package, or the one Ultimate adds; null if neither has one. */
  treatment: { name: string; inPackage: boolean } | null;
}

function candidates(areas: string[] | undefined, dimensionId: number): ZoneId[] {
  const out: ZoneId[] = [];
  for (const a of Array.isArray(areas) ? areas : []) for (const [re, zs] of AREA_WORDS) if (re.test(a)) out.push(...zs);
  out.push(...(DIMENSION[dimensionId]?.zones ?? []));
  // Any zone at all as a last resort, so a marker is never dropped.
  out.push(...ZONES.map((z) => z.id));
  return out;
}

/** Numbered markers for every concern that is not healthy, one per spot on the face. */
export function buildMarkers(glow: GlowAnalysis, tier: Tier): MapMarker[] {
  const packages = buildPackages(glow);
  const chosen = new Set(packages[tier].picks.map((p) => p.id));
  const ultimate = new Set(packages.ultimate.picks.map((p) => p.id));
  const used = new Set<ZoneId>();
  const markers: MapMarker[] = [];

  for (const d of glow.dimensions) {
    if (d.severity === "healthy") continue;
    const z = candidates(d.highlightAreas, d.id).find((id) => !used.has(id));
    if (!z) continue;
    used.add(z);

    const options = DIMENSION[d.id]?.treatments ?? [];
    const inChosen = options.find((id) => chosen.has(id));
    const inUltimate = options.find((id) => ultimate.has(id));
    const pick = inChosen ?? inUltimate;

    markers.push({
      n: markers.length + 1,
      dimensionId: d.id,
      dimensionName: d.name,
      severity: d.severity,
      zone: z,
      zoneLabel: zone(z).label,
      treatment: pick ? { name: getMenuItem(pick)!.name, inPackage: !!inChosen } : null,
    });
  }
  return markers;
}

export interface Crop {
  /** All four are fractions of the photo's width (x, w) and height (y, h). */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A 3:4 window around the face, with room above and below, kept inside the photo.
 * `points` are face landmarks as fractions of the photo; `aspect` is photo width / height.
 */
export function faceCrop(points: { x: number; y: number }[], aspect: number): Crop {
  const xs = points.map((p) => p.x * aspect);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];

  // Work in units where the photo is `aspect` wide and 1 tall.
  let h = Math.max((maxY - minY) * 1.5, ((maxX - minX) * 1.5 * 4) / 3);
  let w = (h * 3) / 4;
  const fit = Math.min(1, 1 / h, aspect / w);
  h *= fit;
  w *= fit;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const x = Math.min(Math.max(cx - w / 2, 0), aspect - w);
  const y = Math.min(Math.max(cy - h / 2, 0), 1 - h);
  return { x: x / aspect, y, w: w / aspect, h };
}

/** The drawn face (300×400 box): head first, then features. Shared by the screen and the PDF. */
export const FACE_PATHS = {
  head: "M150 40C205 40 240 85 240 160C240 215 228 262 206 298C190 324 170 340 150 340C130 340 110 324 94 298C72 262 60 215 60 160C60 85 95 40 150 40Z",
  features: [
    "M60 168C48 162 46 202 63 212M240 168C252 162 254 202 237 212",
    "M80 118C98 80 202 80 220 118",
    "M98 152C112 143 130 143 140 149M160 149C170 143 188 143 202 152",
    "M104 174C114 165 128 165 138 174C128 181 114 181 104 174ZM162 174C172 165 186 165 196 174C186 181 172 181 162 174Z",
    "M148 184C147 204 143 220 138 230M137 232C143 240 157 240 163 232",
    "M126 268C136 261 145 261 150 265C155 261 164 261 174 268C164 281 136 281 126 268ZM126 268C140 271 160 271 174 268",
    "M114 326C114 352 112 376 108 400M186 326C186 352 188 376 192 400",
  ],
};

/** One line per marker, small enough to travel in the PDF form and the private PDF link. */
export interface PdfMarker {
  n: number;
  zone: ZoneId;
  text: string;
}

export function toPdfMarkers(markers: MapMarker[]): PdfMarker[] {
  return markers.map((m) => {
    const t = m.treatment;
    const fix = !t
      ? "Looked at with you at your consultation"
      : t.inPackage
        ? `Treated by ${t.name}`
        : `The Ultimate package adds ${t.name}`;
    return { n: m.n, zone: m.zone, text: `${m.zoneLabel}: ${m.dimensionName.toLowerCase()}. ${fix}` };
  });
}

const ZONE_IDS = ZONES.map((z) => z.id) as [ZoneId, ...ZoneId[]];
export const pdfMarkersSchema = z
  .array(z.object({ n: z.number().int().min(1).max(9), zone: z.enum(ZONE_IDS), text: z.string().max(160) }))
  .max(6)
  .default([]);
