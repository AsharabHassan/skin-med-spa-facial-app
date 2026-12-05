import { describe, it, expect } from "vitest";
import { renderPlanPdf } from "./pdf";
import { buildPlan } from "./plan";
import { inflateSync } from "zlib";

/** The PDF's page drawing commands, decompressed, so the test can look for text in them. */
function contents(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes);
  const out: string[] = [];
  let i = 0;
  while ((i = raw.indexOf("stream", i)) !== -1) {
    let start = i + 6;
    if (raw[start] === 0x0d) start++;
    if (raw[start] === 0x0a) start++;
    const end = raw.indexOf("endstream", start);
    if (end === -1) break;
    try {
      out.push(inflateSync(raw.subarray(start, end)).toString("latin1"));
    } catch {
      out.push(raw.subarray(start, end).toString("latin1"));
    }
    i = end + 9;
  }
  return out.join(" ");
}

const hex = (s: string) => Buffer.from(s, "latin1").toString("hex").toUpperCase();
const base = {
  firstName: "Ana",
  plan: buildPlan([{ id: "pigment-control-peel", reason: "Evens out your tone" }], []),
  summary: "s",
  createdAt: new Date("2026-12-05T12:00:00Z"),
};

describe("skin map in the PDF", () => {
  it("draws the skin map and its legend when there are markers", async () => {
    const bytes = await renderPlanPdf({
      ...base,
      markers: [{ n: 1, zone: "cheek-r", text: "Cheeks: tone & pigmentation. Treated by Pigment Control Peel" }],
    });
    const raw = contents(bytes);
    expect(raw).toContain(hex("Your skin map"));
    expect(raw).toContain(hex("Cheeks: tone & pigmentation."));
  });

  it("leaves the map out when there are no markers", async () => {
    const raw = contents(await renderPlanPdf(base));
    expect(raw).not.toContain(hex("Your skin map"));
  });
});
