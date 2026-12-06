import { describe, it, expect } from "vitest";
import { planEmail, bookedEmail, backOfficeEmail, newPlanOfficeEmail } from "./emails";

const base = { planHtml: "<table><tr><td>Glow HydroFacial</td></tr></table>", pdfUrl: "https://app/api/plan-pdf/TOKEN" };

describe("emails", () => {
  it("plan email greets the visitor, includes the plan and the PDF button", () => {
    const e = planEmail({ ...base, firstName: "Ana", bookUrl: "https://app/?plan=TOKEN" });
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
    const e = planEmail({ ...base, bookUrl: "https://app/?plan=T", firstName: "<b>x</b>" });
    expect(e.html).not.toContain("<b>x</b>");
  });
});

import { treatmentBookedEmail, treatmentOfficeEmail } from "./emails";

describe("treatment emails", () => {
  const base = { planHtml: "<table>plan</table>", pdfUrl: "https://x/p" };

  it("confirms the treatment appointment, the $50 deposit and that it is non-refundable", () => {
    const m = treatmentBookedEmail({ ...base, firstName: "Ana <b>", when: "Thu, Dec 10 at 1:00 PM CT", packageName: "Ultimate" });
    expect(m.subject).toBe("You're booked: Christmas Glow appointment, Thu, Dec 10 at 1:00 PM CT");
    expect(m.html).toContain("$50 deposit");
    expect(m.html).toContain("non-refundable");
    expect(m.html).toContain("taken off");
    expect(m.html).toContain("Ultimate");
    expect(m.html).not.toContain("<b>");
  });

  it("tells the clinic straight away, with the package and Christmas total", () => {
    const m = treatmentOfficeEmail({ ...base, name: "Ana Lee", phone: "214", email: "a@x.com", when: "Thu", total: "$1,946 (Recommended package)" });
    expect(m.subject).toBe("New Christmas Glow appointment: Ana Lee, Thu ($50 deposit paid)");
    expect(m.html).toContain("$1,946 (Recommended package)");
    expect(m.html).toContain("$50");
  });
});

describe("plan email booking", () => {
  it("has a Book my package button back to the visitor's own plan, the $50 deposit and the free call", () => {
    const e = planEmail({ ...base, firstName: "Ana", bookUrl: "https://app/?plan=TOKEN" });
    expect(e.html).toContain('href="https://app/?plan=TOKEN"');
    expect(e.html).toContain("Book my package");
    expect(e.html).toContain("$50 deposit");
    expect(e.html).toContain("free 15-minute call");
  });

  it("tells the clinic about every new plan, booked or not", () => {
    const e = newPlanOfficeEmail({
      ...base, name: "Ana <b>Lopez</b>", phone: "+12145550100", email: "ana@example.com",
      concerns: ["Cheeks: tone & pigmentation"], bookUrl: "https://app/?plan=TOKEN",
    });
    expect(e.subject).toBe("New Christmas Glow plan: Ana <b>Lopez</b>");
    expect(e.html).toContain("Ana &lt;b&gt;Lopez&lt;/b&gt;");
    expect(e.html).toContain("Not booked yet");
    expect(e.html).toContain("Cheeks: tone &amp; pigmentation");
    expect(e.html).toContain("Glow HydroFacial");
    expect(e.html).toContain('href="https://app/api/plan-pdf/TOKEN"');
  });
});
