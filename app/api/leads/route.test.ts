import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
vi.stubGlobal("fetch", fetchMock);

const dim = (id: number) => ({ id, name: `D${id}`, concern: "c", severity: "mild", highlightAreas: [] });
const glow = {
  skinType: "dry",
  estimatedAgeRange: "40s",
  overallSummary: "Lovely skin.",
  dimensions: [1, 2, 3, 4, 5].map(dim),
  picks: [{ id: "pigment-control-peel", reason: "r" }, { id: "fotona-4d-facelift", reason: "r" }],
};
const req = (b: unknown) => new Request("http://x/api/leads", { method: "POST", body: JSON.stringify(b) }) as any;

beforeEach(() => {
  fetchMock.mockClear();
  process.env.GHL_WEBHOOK_URL = "https://hook.example/x";
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  process.env.PLAN_LINK_SECRET = "s";
  fetchMock.mockImplementation((async (url: string) =>
    String(url).includes("/contacts/upsert")
      ? new Response(JSON.stringify({ contact: { id: "c1" } }), { status: 200 })
      : new Response("{}", { status: 200 })) as any);
});

const webhookCall = () => fetchMock.mock.calls.find((c: any) => String(c[0]).includes("hook.example")) as any;
const upsertCall = () => fetchMock.mock.calls.find((c: any) => String(c[0]).includes("/contacts/upsert")) as any;

describe("POST /api/leads", () => {
  it("sends the priced Christmas Glow Plan to the webhook", async () => {
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: true, glow }));
    const payload = JSON.parse(webhookCall()[1].body);
    expect(payload.source).toBe("Christmas Glow Plan App");
    expect(payload.plan_total).toBe("$1,946");
    expect(payload.planSummary).toContain("Before Christmas");
    expect(payload.planSummary).toContain("From January");
    expect(payload).not.toHaveProperty("recommendation_1_name");
  });

  it("sends all three packages to the webhook", async () => {
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: true, glow }));
    const payload = JSON.parse(webhookCall()[1].body);
    expect(payload.package_essential_total).toBe("$149");
    expect(payload.package_essential_items).toBe("Pigment Control Peel");
    expect(payload.package_recommended_total).toBe("$1,946");
    expect(payload.package_ultimate_total).toBe("$2,145");
    expect(payload.package_ultimate_items).toContain("Fotona 2D Laser Facial");
  });

  it("marks a no-photo lead with the visitor's answers", async () => {
    const answers = { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" };
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: false, glow, answers }));
    const payload = JSON.parse(webhookCall()[1].body);
    expect(payload.scanCompleted).toBe(false);
    expect(payload.quiz_main_concern).toBe("dark-spots");
  });

  it("saves the plan and its PDF link on the GHL contact and tags it, so GHL emails the plan", async () => {
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "2145550100", marketingConsent: true, glow }));
    const body = JSON.parse(upsertCall()[1].body);
    expect(body.tags).toEqual(["christmas-glow-2026"]);
    const pdf = body.customFields.find((f: any) => f.key === "christmas_glow_plan_pdf").field_value;
    expect(pdf).toMatch(/^http:\/\/x\/api\/plan-pdf\/[A-Za-z0-9_-]+$/);
    expect(body.customFields.find((f: any) => f.key === "christmas_glow_plan_total").field_value).toBe("$1,946");
  });

  it("still succeeds when GHL is down", async () => {
    fetchMock.mockImplementation((async (url: string) =>
      String(url).includes("/contacts/upsert") ? new Response("no", { status: 500 }) : new Response("{}", { status: 200 })) as any);
    const res = await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: true, glow }));
    expect((await res.json()).success).toBe(true);
  });

  it("emails the visitor their plan with the PDF through GHL", async () => {
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "2145550100", marketingConsent: true, glow }));
    const call = fetchMock.mock.calls.find((c: any) => String(c[0]).includes("/conversations/messages")) as any;
    const email = JSON.parse(call[1].body);
    expect(email.contactId).toBe("c1");
    expect(email.subject).toBe("Your Christmas Glow Plan, Ana");
    expect(email.html).toContain("Pigment Control Peel");
    expect(email.attachments[0]).toMatch(/\/api\/plan-pdf\//);
  });
});

describe("POST /api/leads emails", () => {
  const emails = () =>
    fetchMock.mock.calls.filter((c: any) => String(c[0]).includes("/conversations/messages")).map((c: any) => JSON.parse(c[1].body));
  const lead = { firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", marketingConsent: true };

  it("sends the visitor a Book my package link to their own plan, and the 3-package PDF", async () => {
    process.env.BACK_OFFICE_EMAIL = "office@example.com";
    await POST(req({ ...lead, glow }));
    const mine = emails().find((m: any) => m.subject?.startsWith("Your Christmas Glow Plan"));
    expect(mine.html).toMatch(/href="http:\/\/x\/p\/c1\.[A-Za-z0-9_-]+"/);
    expect(mine.html).toContain("Essential");
    expect(mine.html).toContain("Ultimate");
    expect(mine.attachments[0]).toMatch(/^http:\/\/x\/api\/plan-pdf\/[A-Za-z0-9_-]+$/);
  });

  it("emails Romana's back office about every new plan", async () => {
    process.env.BACK_OFFICE_EMAIL = "office@example.com";
    await POST(req({ ...lead, glow }));
    const office = emails().find((m: any) => m.subject === "New Christmas Glow plan: Ana Lopez");
    expect(office).toBeTruthy();
    expect(office.attachments[0]).toMatch(/\/api\/plan-pdf\//);
  });

  it("texts the visitor their Book my package link after the plan email", async () => {
    await POST(req({ ...lead, glow }));
    const texts = emails().filter((m: any) => m.type === "SMS");
    expect(texts).toHaveLength(1);
    expect(texts[0].contactId).toBe("c1");
    expect(texts[0].message).toMatch(/^Hi Ana, your Christmas Glow plan from SKIN Med Spa McKinney is ready/);
    expect(texts[0].message).toMatch(/http:\/\/x\/p\/c1\.[A-Za-z0-9_-]+/);
    expect(texts[0].message).toContain("Reply STOP to opt out");
    const order = emails().map((m: any) => m.type);
    expect(order.indexOf("Email")).toBeLessThan(order.indexOf("SMS"));
  });

  it("does not text a visitor who did not agree to texts", async () => {
    await POST(req({ ...lead, marketingConsent: false, glow }));
    expect(emails().filter((m: any) => m.type === "SMS")).toHaveLength(0);
  });
});
