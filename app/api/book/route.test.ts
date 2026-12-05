import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";
import { openPlan } from "@/lib/glow/plan-link";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const lead = { firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", marketingConsent: true };
const future = new Date(Date.now() + 2 * 86400000).toISOString();
const body = (over: Record<string, unknown> = {}) => ({
  startTime: future,
  lead,
  picks: [{ id: "fotona-4d-facelift", reason: "r" }],
  tickedAddOns: [],
  summary: "s",
  ...over,
});
const req = (b: unknown) => new Request("http://x/api/book", { method: "POST", body: JSON.stringify(b) }) as any;

function ghl(makeAppointmentResponse: () => Response) {
  fetchMock.mockImplementation(async (url: string, init?: any) => {
    if (url.includes("/contacts/upsert"))
      return json({ contact: { id: JSON.parse(init.body).email === "office@example.com" ? "bo1" : "c1" } });
    if (url.includes("/conversations/messages")) return json({ messageId: "m1" });
    if (url.includes("/appointments")) return makeAppointmentResponse();
    if (url.includes("/notes")) return json({ note: { id: "n1" } });
    if (url.includes("/tags")) return json({ tags: [] });
    return json({}, 404);
  });
}

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "s";
  resetRateLimits();
  fetchMock.mockReset();
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  process.env.GHL_CONSULT_CALENDAR_ID = "cal";
  process.env.BACK_OFFICE_EMAIL = "office@example.com";
});

const emails = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).includes("/conversations/messages")).map((c) => JSON.parse(c[1].body));

describe("POST /api/book", () => {
  it("books, tags the contact and writes the plan note", async () => {
    ghl(() => json({ id: "appt1" }));
    const res = await POST(req(body()));
    expect(res.status).toBe(200);
    const upsert = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("upsert"))![1].body);
    expect(upsert.tags).toEqual(["christmas-glow-2026"]);
    expect(upsert.customFields.find((f: any) => f.key === "christmas_glow_plan_pdf").field_value).toMatch(/\/api\/plan-pdf\//);
    const tags = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("/contacts/c1/tags"))![1].body);
    expect(tags.tags).toEqual(["online-consultation-booked"]);
    const note = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("/notes"))![1].body);
    expect(note.body).toContain("$1,797");
  });

  it("records the chosen package in the note and the back office email", async () => {
    ghl(() => json({ id: "appt1" }));
    await POST(req(body({ tier: "ultimate" })));
    const note = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("/notes"))![1].body);
    expect(note.body).toMatch(/^Package chosen: Ultimate/);
    expect(emails().find((e) => e.contactId === "bo1").html).toContain("Ultimate package");
  });

  it("keeps the skin map in the private PDF link", async () => {
    ghl(() => json({ id: "appt1" }));
    const markers = [{ n: 1, zone: "cheek-r", text: "Cheeks: tone & pigmentation. Treated by Pigment Control Peel" }];
    await POST(req(body({ markers })));
    const upsert = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("upsert"))![1].body);
    const url = upsert.customFields.find((f: any) => f.key === "christmas_glow_plan_pdf").field_value;
    expect(openPlan(url.split("/api/plan-pdf/")[1])!.markers).toEqual(markers);
  });

  it("book returns 409 when GHL rejects the slot", async () => {
    ghl(() => json({ message: "slot not available" }, 422));
    const res = await POST(req(body()));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("slot-taken");
  });

  it("does not tag the contact as booked when the booking fails", async () => {
    ghl(() => json({ message: "slot not available" }, 422));
    await POST(req(body()));
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes("/tags"))).toBe(false);
  });

  it("limits repeated bookings from one address", async () => {
    ghl(() => json({ id: "appt1" }));
    const fromIp = (b: unknown) =>
      new Request("http://x/api/book", { method: "POST", body: JSON.stringify(b), headers: { "x-forwarded-for": "9.9.9.9" } }) as any;
    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await POST(fromIp(body()))).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it("book returns 400 for a past startTime", async () => {
    const res = await POST(req(body({ startTime: "2020-01-01T10:00:00Z" })));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("emails the visitor a booking confirmation with their plan", async () => {
    ghl(() => json({ id: "appt1" }));
    await POST(req(body()));
    const mine = emails().find((e) => e.contactId === "c1");
    expect(mine.subject).toMatch(/^You're booked/);
    expect(mine.html).toContain("Fotona 4D Facelift");
    expect(mine.html).toMatch(/\/api\/plan-pdf\//);
  });

  it("schedules the back office reminder with the plan 15 minutes before the consultation", async () => {
    ghl(() => json({ id: "appt1" }));
    await POST(req(body()));
    const office = emails().find((e) => e.contactId === "bo1");
    expect(office.subject).toMatch(/^In 15 min: Ana Lopez/);
    expect(office.html).toContain("Fotona 4D Facelift");
    expect(office.scheduledTimestamp).toBe(Math.floor((Date.parse(future) - 15 * 60 * 1000) / 1000));
  });

  it("sends no emails when the slot was taken", async () => {
    ghl(() => json({ message: "slot not available" }, 422));
    await POST(req(body()));
    expect(emails()).toHaveLength(0);
  });

  it("still confirms the booking when the emails fail", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/contacts/upsert")) return json({ contact: { id: "c1" } });
      if (url.includes("/appointments")) return json({ id: "appt1" });
      if (url.includes("/conversations/messages")) return json({ message: "no" }, 401);
      return json({});
    });
    expect((await POST(req(body()))).status).toBe(200);
  });
});
