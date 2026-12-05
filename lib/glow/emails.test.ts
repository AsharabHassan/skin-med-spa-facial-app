import { describe, it, expect } from "vitest";
import { planEmail, bookedEmail, backOfficeEmail } from "./emails";

const base = { planHtml: "<table><tr><td>Glow HydroFacial</td></tr></table>", pdfUrl: "https://app/api/plan-pdf/TOKEN" };

describe("emails", () => {
  it("plan email greets the visitor, includes the plan and the PDF button", () => {
    const e = planEmail({ ...base, firstName: "Ana" });
    expect(e.subject).toBe("Your Christmas Glow Plan, Ana");
    expect(e.html).toContain("Hi Ana,");
    expect(e.html).toContain("Glow HydroFacial");
    expect(e.html).toContain('href="https://app/api/plan-pdf/TOKEN"');
    expect(e.html).toContain("not a medical diagnosis");
  });
  it("booked email shows the time and phone", () => {
    const e = bookedEmail({ ...base, firstName: "Ana", when: "Tue, Dec 8 at 11:00 AM CT", phone: "(214) 555-0100" });
    expect(e.subject).toBe("You're booked: free online consultation, Tue, Dec 8 at 11:00 AM CT");
    expect(e.html).toContain("Tue, Dec 8 at 11:00 AM CT");
    expect(e.html).toContain("(214) 555-0100");
    expect(e.html).toContain("Glow HydroFacial");
  });
  it("back office email has client details, total, plan and PDF", () => {
    const e = backOfficeEmail({ ...base, name: "Ana Lopez", phone: "2145550100", email: "a@b.co", when: "Tue, Dec 8 at 11:00 AM CT", total: "$278" });
    expect(e.subject).toBe("In 15 min: Ana Lopez, Christmas Glow consultation (Tue, Dec 8 at 11:00 AM CT)");
    for (const s of ["Ana Lopez", "2145550100", "a@b.co", "$278", "Glow HydroFacial", "https://app/api/plan-pdf/TOKEN"]) expect(e.html).toContain(s);
  });
  it("escapes names typed by visitors", () => {
    const e = planEmail({ ...base, firstName: "<b>x</b>" });
    expect(e.html).not.toContain("<b>x</b>");
  });
});
