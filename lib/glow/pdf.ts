import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { TIERS, type GlowPackage, type Tier } from "./packages";
import { ANNUAL_RESET } from "./menu";
import { GlowPlan, PlanLine, formatUsd } from "./plan";
import { CLINIC, DISCLAIMER, PRICE_HOLD_LINE } from "./copy";
import { FACE_PATHS, PdfMarker, ZONES } from "./face-map";

const PAGE_W = 612; // US Letter
const PAGE_H = 792;
const MARGIN = 54;
const INK = rgb(0.12, 0.12, 0.14);
const MUTED = rgb(0.42, 0.42, 0.46);
const ACCENT = rgb(0.62, 0.11, 0.2);

/** Standard PDF fonts only cover WinAnsi; strip anything else (emoji, rare symbols). */
function safe(text: string): string {
  return text
    .replace(/[‐-‒]/g, "-")
    .replace(/[^\x20-\x7E -ÿ–—‘’“”•…×]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of safe(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

class Writer {
  y = PAGE_H - MARGIN;
  page: PDFPage;
  constructor(private doc: PDFDocument, private regular: PDFFont, private bold: PDFFont) {
    this.page = doc.addPage([PAGE_W, PAGE_H]);
  }

  /** Starts a new page when the next `height` points would not fit. */
  ensure(height: number) {
    if (this.y - height >= MARGIN) return;
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
  }

  text(text: string, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; gap?: number } = {}) {
    const size = opts.size ?? 10.5;
    const font = opts.bold ? this.bold : this.regular;
    for (const l of wrap(text, font, size, PAGE_W - MARGIN * 2)) {
      this.ensure(size * 1.35);
      this.page.drawText(l, { x: MARGIN, y: this.y, size, font, color: opts.color ?? INK });
      this.y -= size * 1.35;
    }
    this.y -= opts.gap ?? 0;
  }

  row(left: string, right: string, opts: { bold?: boolean; size?: number } = {}) {
    const size = opts.size ?? 11;
    const font = opts.bold ? this.bold : this.regular;
    const r = safe(right);
    this.ensure(size * 1.4);
    this.page.drawText(safe(left), { x: MARGIN, y: this.y, size, font, color: INK });
    this.page.drawText(r, { x: PAGE_W - MARGIN - font.widthOfTextAtSize(r, size), y: this.y, size, font, color: INK });
    this.y -= size * 1.4;
  }

  rule() {
    this.ensure(12);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y + 4 },
      end: { x: PAGE_W - MARGIN, y: this.y + 4 },
      thickness: 0.6,
      color: MUTED,
    });
    this.y -= 8;
  }
}

function lineLabel(l: PlanLine): string {
  if (l.sessions === 1) return l.name;
  if (l.paidSessions < l.sessions) return `${l.name} (${l.sessions} sessions for the price of ${l.paidSessions})`;
  return `${l.name} (${l.sessions} sessions × ${formatUsd(l.unitPrice)})`;
}

export async function renderPlanPdf(input: {
  firstName: string;
  /** One plan (older links), or ... */
  plan?: GlowPlan;
  /** ... all three packages (plans made since 6 Dec 2026). */
  packages?: Record<Tier, GlowPackage>;
  tickedAddOns?: string[];
  summary: string;
  createdAt: Date;
  markers?: PdfMarker[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Your Christmas Glow Plan");
  doc.setAuthor(CLINIC.name);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, regular, bold);
  const page = w.page; // the skin map is always on page one

  const date = input.createdAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Chicago",
  });

  w.text(CLINIC.name.toUpperCase(), { size: 9, bold: true, color: ACCENT, gap: 14 });
  w.text("Your Christmas Glow Plan", { size: 22, bold: true, gap: 2 });
  w.text(`Prepared for ${input.firstName || "you"} · ${date}`, { size: 10, color: MUTED, gap: 10 });
  if (input.summary) w.text(input.summary, { gap: 12 });

  // Skin map: the drawn face with numbered pins, legend beside it.
  const markers = input.markers ?? [];
  if (markers.length) {
    w.text("Your skin map", { size: 13, bold: true, color: ACCENT, gap: 2 });
    w.rule();
    const FACE_W = 132; // drawn face box is 300 x 400
    const scale = FACE_W / 300;
    const top = w.y;
    page.drawSvgPath(FACE_PATHS.head, { x: MARGIN, y: top, scale, color: rgb(0.99, 0.95, 0.96), borderColor: rgb(0.73, 0.58, 0.62), borderWidth: 1 });
    for (const d of FACE_PATHS.features) page.drawSvgPath(d, { x: MARGIN, y: top, scale, borderColor: rgb(0.73, 0.58, 0.62), borderWidth: 1 });
    const badge = (cx: number, cy: number, n: number, r = 7) => {
      page.drawCircle({ x: cx, y: cy, size: r, color: ACCENT, borderColor: rgb(1, 1, 1), borderWidth: 1 });
      const label = String(n);
      page.drawText(label, { x: cx - bold.widthOfTextAtSize(label, 8) / 2, y: cy - 2.8, size: 8, font: bold, color: rgb(1, 1, 1) });
    };
    for (const m of markers) {
      const z = ZONES.find((zz) => zz.id === m.zone);
      if (z) badge(MARGIN + z.drawn.x * FACE_W, top - z.drawn.y * FACE_W * (4 / 3), m.n);
    }
    // Legend to the right of the face.
    const lx = MARGIN + FACE_W + 24;
    const lw = PAGE_W - MARGIN - (lx + 20);
    let ly = top - 12;
    for (const m of markers) {
      badge(lx + 6, ly + 3, m.n);
      for (const l of wrap(m.text, regular, 10, lw)) {
        page.drawText(l, { x: lx + 20, y: ly, size: 10, font: regular, color: INK });
        ly -= 13.5;
      }
      ly -= 6;
    }
    w.y = Math.min(top - FACE_W * (4 / 3), ly) - 16;
  }

  const section = (title: string, lines: PlanLine[]) => {
    if (!lines.length) return;
    w.text(title, { size: 13, bold: true, color: ACCENT, gap: 2 });
    w.rule();
    for (const l of lines) {
      w.row(lineLabel(l), formatUsd(l.lineTotal), { bold: true });
      w.text(l.reason, { size: 9.5, color: MUTED, gap: 6 });
    }
    w.y -= 6;
  };

  if (input.packages) {
    w.text("Your three packages", { size: 16, bold: true, gap: 8 });
    for (const t of TIERS) {
      const pk = input.packages[t.id];
      const inPkg = (id: string) => pk.picks.some((x) => x.id === id);
      const lines = [...pk.plan.beforeChristmas, ...pk.plan.fromJanuary, ...pk.plan.addOns.filter((l) => inPkg(l.id))];
      w.ensure(60 + lines.length * 28); // keep a package on one page
      w.row(`${t.name}${t.id === "recommended" ? "  (most popular)" : ""}`, formatUsd(pk.plan.total), { bold: true, size: 14 });
      w.text(t.tagline, { size: 9.5, color: MUTED, gap: 2 });
      w.rule();
      for (const l of lines) {
        w.row(lineLabel(l), formatUsd(l.lineTotal));
        w.text(l.reason, { size: 9.5, color: MUTED, gap: 4 });
      }
      w.y -= 12;
    }
    w.text(`Or do the whole year: ${ANNUAL_RESET.name}, ${formatUsd(ANNUAL_RESET.price)}`, { size: 10, color: MUTED, gap: 14 });
    w.text(PRICE_HOLD_LINE, { size: 10, bold: true, gap: 6 });
    w.text(
      `Next step: book your package with the "Book my package" button in your email. A $50 deposit holds your time and comes off your treatment. Rather talk first? Book a free 15-minute call from your plan, or call ${CLINIC.phone}.`,
      { size: 10, gap: 14 }
    );
  } else if (input.plan) {
    const ticked = input.plan.addOns.filter((l) => input.tickedAddOns?.includes(l.id));
    section("Before Christmas", input.plan.beforeChristmas);
    section("From January", input.plan.fromJanuary);
    section("Add-ons", ticked);

    w.rule();
    w.row("Plan total", formatUsd(input.plan.total), { bold: true, size: 14 });
    w.text(`Or do the whole year: ${ANNUAL_RESET.name}, ${formatUsd(ANNUAL_RESET.price)}`, { size: 10, color: MUTED, gap: 14 });

    w.text(PRICE_HOLD_LINE, { size: 10, bold: true, gap: 6 });
    w.text(`Questions about your plan? Call us on ${CLINIC.phone}.`, { size: 10, gap: 14 });
  }
  w.text(DISCLAIMER, { size: 8.5, color: MUTED, gap: 10 });
  w.text(`${CLINIC.name} · ${CLINIC.address} · ${CLINIC.phone} · ${CLINIC.web}`, { size: 8.5, color: MUTED });

  return doc.save();
}
