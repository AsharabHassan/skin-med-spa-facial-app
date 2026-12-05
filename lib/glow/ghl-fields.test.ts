import { describe, it, expect } from "vitest";
import { planContactFields } from "./ghl-fields";
import { buildPlan } from "./plan";

const plan = buildPlan(
  [{ id: "pigment-control-peel", reason: "Fades uneven tone." }, { id: "fotona-4d-facelift", reason: "Lifts." }],
  ["ipl-photofacial"]
);

describe("planContactFields", () => {
  const fields = planContactFields({ plan, tickedAddOns: ["ipl-photofacial"], summary: "Nice skin.", pdfUrl: "https://app/x.pdf" });
  const get = (k: string) => fields.find((f) => f.key === k)?.field_value;

  it("stores the PDF link, total and plain-text plan on the contact", () => {
    expect(get("christmas_glow_plan_pdf")).toBe("https://app/x.pdf");
    expect(get("christmas_glow_plan_total")).toBe("$3,143");
    expect(get("christmas_glow_plan")).toContain("Pigment Control Peel");
  });
  it("stores an email-ready HTML version with prices and the ticked add-on", () => {
    const html = get("christmas_glow_plan_html")!;
    expect(html).toContain("<table");
    expect(html).toContain("Pigment Control Peel");
    expect(html).toContain("$149");
    expect(html).toContain("IPL Photofacial");
    expect(html).toContain("$3,143");
  });
  it("escapes HTML in AI-written text", () => {
    const p = buildPlan([{ id: "glow-hydrofacial", reason: "<script>x</script>" }], []);
    const html = planContactFields({ plan: p, tickedAddOns: [], summary: "", pdfUrl: "u" }).find((f) => f.key === "christmas_glow_plan_html")!.field_value;
    expect(html).not.toContain("<script>");
  });
});
