import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { ANNUAL_RESET } from "./menu";
import { GlowPlan, PlanLine, formatUsd } from "./plan";
import { CLINIC, DISCLAIMER, PRICE_HOLD_LINE } from "./copy";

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
  constructor(private page: PDFPage, private regular: PDFFont, private bold: PDFFont) {}

  text(text: string, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; gap?: number } = {}) {
    const size = opts.size ?? 10.5;
    const font = opts.bold ? this.bold : this.regular;
    for (const l of wrap(text, font, size, PAGE_W - MARGIN * 2)) {
      this.page.drawText(l, { x: MARGIN, y: this.y, size, font, color: opts.color ?? INK });
      this.y -= size * 1.35;
    }
    this.y -= opts.gap ?? 0;
  }

  row(left: string, right: string, opts: { bold?: boolean; size?: number } = {}) {
    const size = opts.size ?? 11;
    const font = opts.bold ? this.bold : this.regular;
    const r = safe(right);
    this.page.drawText(safe(left), { x: MARGIN, y: this.y, size, font, color: INK });
    this.page.drawText(r, { x: PAGE_W - MARGIN - font.widthOfTextAtSize(r, size), y: this.y, size, font, color: INK });
    this.y -= size * 1.4;
  }

  rule() {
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
  plan: GlowPlan;
  tickedAddOns?: string[];
  summary: string;
  createdAt: Date;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Your Christmas Glow Plan");
  doc.setAuthor(CLINIC.name);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const w = new Writer(page, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));

  const date = input.createdAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Chicago",
  });

  w.text(CLINIC.name.toUpperCase(), { size: 9, bold: true, color: ACCENT, gap: 4 });
  w.text("Your Christmas Glow Plan", { size: 22, bold: true, gap: 2 });
  w.text(`Prepared for ${input.firstName || "you"} · ${date}`, { size: 10, color: MUTED, gap: 10 });
  if (input.summary) w.text(input.summary, { gap: 12 });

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

  const ticked = input.plan.addOns.filter((l) => input.tickedAddOns?.includes(l.id));
  section("Before Christmas", input.plan.beforeChristmas);
  section("From January", input.plan.fromJanuary);
  section("Add-ons", ticked);

  w.rule();
  w.row("Plan total", formatUsd(input.plan.total), { bold: true, size: 14 });
  w.text(`Or do the whole year: ${ANNUAL_RESET.name}, ${formatUsd(ANNUAL_RESET.price)}`, { size: 10, color: MUTED, gap: 14 });

  w.text(PRICE_HOLD_LINE, { size: 10, bold: true, gap: 6 });
  w.text("Next step: your free online consultation, where your provider confirms this plan with you.", { size: 10, gap: 14 });
  w.text(DISCLAIMER, { size: 8.5, color: MUTED, gap: 10 });
  w.text(`${CLINIC.name} · ${CLINIC.address} · ${CLINIC.phone} · ${CLINIC.web}`, { size: 8.5, color: MUTED });

  return doc.save();
}
