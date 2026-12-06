import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/rate-limit";
import { openData, openPlan, sealData, sealPlan } from "@/lib/glow/plan-link";

const zenoti = vi.hoisted(() => ({
  freeGlowSlots: vi.fn(),
  findOrCreateGuest: vi.fn(),
  bookGlowSlot: vi.fn(),
  createPaymentLink: vi.fn(),
  isInvoicePaid: vi.fn(),
  cancelUnpaidGlowAppointments: vi.fn(),
  cancelInvoice: vi.fn(),
}));
vi.mock("@/lib/zenoti", async (orig) => ({ ...(await orig<typeof import("@/lib/zenoti")>()), ...zenoti }));

import { GET as slotsGET } from "./slots/route";
import { POST as bookPOST } from "./book/route";
import { POST as paidPOST } from "./paid/route";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const ghlCalls = (part: string) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).includes(part)).map((c) => JSON.parse(c[1].body));

let existingNotes: { body: string }[] = [];
beforeEach(() => {
  existingNotes = [];
  vi.clearAllMocks();
  resetRateLimits();
  process.env.PLAN_LINK_SECRET = "s";
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  process.env.BACK_OFFICE_EMAIL = "office@example.com";
  fetchMock.mockImplementation(async (url: string, init?: any) => {
    if (url.includes("/contacts/upsert"))
      return json({ contact: { id: JSON.parse(init.body).email === "office@example.com" ? "bo1" : "c1" } });
    if (url.includes("/conversations/messages")) return json({ messageId: "m1" });
    if (url.includes("/notes")) return init?.method === "POST" ? json({ note: { id: "n1" } }) : json({ notes: existingNotes });
    if (url.includes("/tags")) return json({ tags: [] });
    return json({}, 404);
  });
  zenoti.cancelUnpaidGlowAppointments.mockResolvedValue([]);
});

const lead = { firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", marketingConsent: true };
const future = new Date(Date.now() + 3 * 86400000).toISOString();
const bookBody = (over: Record<string, unknown> = {}) => ({
  startTime: future,
  lead,
  picks: [{ id: "pigment-control-peel", reason: "r" }, { id: "glow-hydrofacial", reason: "r" }],
  tickedAddOns: [],
  summary: "s",
  tier: "recommended",
  ...over,
});
const post = (url: string, b: unknown) => new Request(url, { method: "POST", body: JSON.stringify(b) }) as any;

describe("GET /api/treatment/slots", () => {
  it("returns Romana's free times from Zenoti, at least 2 hours ahead", async () => {
    const soon = new Date(Date.now() + 30 * 60000).toISOString();
    zenoti.freeGlowSlots.mockResolvedValue([soon, future]);
    const res = await slotsGET();
    const data = await res.json();
    expect(data.slots).toEqual([future]);
    expect(zenoti.freeGlowSlots.mock.calls[0][0]).toHaveLength(14);
  });

  it("frees slots left unpaid before listing", async () => {
    zenoti.freeGlowSlots.mockResolvedValue([]);
    await slotsGET();
    expect(zenoti.cancelUnpaidGlowAppointments).toHaveBeenCalled();
  });
});

describe("POST /api/treatment/book", () => {
  it("books in Zenoti with the package in the notes and returns Zenoti's $50 payment page", async () => {
    zenoti.findOrCreateGuest.mockResolvedValue("g1");
    zenoti.bookGlowSlot.mockResolvedValue({ ok: true, invoiceId: "inv1", appointmentId: "ap1" });
    zenoti.createPaymentLink.mockResolvedValue("https://pay.zenoti/x");

    const res = await bookPOST(post("https://glow.example/api/treatment/book", bookBody()));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.payUrl).toBe("https://pay.zenoti/x");
    expect(openPlan(data.planToken)?.picks).toHaveLength(2);

    const notes = zenoti.bookGlowSlot.mock.calls[0][0].notes as string;
    expect(notes).toContain("Recommended package");
    expect(notes).toContain("Pigment Control Peel");
    expect(notes).toContain("$50 deposit");
    expect(notes).toContain("Ana Lopez");

    const redirect = zenoti.createPaymentLink.mock.calls[0][1] as string;
    expect(redirect.startsWith("https://glow.example/paid?t=")).toBe(true);
    const t = openData<{ inv: string; start: string; cid: string }>(new URL(redirect).searchParams.get("t")!);
    expect(t).toMatchObject({ inv: "inv1", start: future, cid: "c1" });

    expect(ghlCalls("/contacts/upsert")[0].tags).toEqual(["christmas-glow-2026", "glow-deposit-pending"]);
  });

  it("says when the time was just taken", async () => {
    zenoti.findOrCreateGuest.mockResolvedValue("g1");
    zenoti.bookGlowSlot.mockResolvedValue({ ok: false, slotTaken: true });
    const res = await bookPOST(post("https://glow.example/api/treatment/book", bookBody()));
    expect(res.status).toBe(409);
    expect(zenoti.createPaymentLink).not.toHaveBeenCalled();
  });

  it("releases the Zenoti booking if the payment page can't be made", async () => {
    zenoti.findOrCreateGuest.mockResolvedValue("g1");
    zenoti.bookGlowSlot.mockResolvedValue({ ok: true, invoiceId: "inv1", appointmentId: "ap1" });
    zenoti.createPaymentLink.mockRejectedValue(new Error("Zenoti down"));
    const res = await bookPOST(post("https://glow.example/api/treatment/book", bookBody()));
    expect(res.status).toBe(502);
    expect(zenoti.cancelInvoice).toHaveBeenCalledWith("inv1", expect.any(String));
  });

  it("books nothing in Zenoti when the app's own setup is broken", async () => {
    delete process.env.PLAN_LINK_SECRET;
    zenoti.findOrCreateGuest.mockResolvedValue("g1");
    const res = await bookPOST(post("https://glow.example/api/treatment/book", bookBody()));
    expect(res.status).toBe(502);
    expect(zenoti.bookGlowSlot).not.toHaveBeenCalled();
  });

  it("rejects past times", async () => {
    const res = await bookPOST(post("https://g/api/treatment/book", bookBody({ startTime: new Date(Date.now() - 1000).toISOString() })));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/treatment/paid", () => {
  const token = () =>
    sealData({ inv: "inv1", start: future, cid: "c1", firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+1214", tier: "ultimate" });

  it("confirms the deposit, tags the contact and emails the guest and the clinic", async () => {
    zenoti.isInvoicePaid.mockResolvedValue(true);
    const plan = sealPlan({ firstName: "Ana", picks: [{ id: "glow-hydrofacial", reason: "r" }], tickedAddOns: [], summary: "s" });
    const res = await paidPOST(post("https://glow.example/api/treatment/paid", { t: token(), plan }));
    const data = await res.json();
    expect(data).toMatchObject({ paid: true, startTime: future });
    expect(ghlCalls("/contacts/c1/tags")[0].tags).toEqual(["glow-deposit-paid"]);
    const sent = ghlCalls("/conversations/messages");
    const sms = sent.filter((m) => m.type === "SMS");
    expect(sms).toHaveLength(1);
    expect(sms[0].contactId).toBe("c1");
    expect(sms[0].message).toContain("Ana");
    expect(sms[0].message).toContain("$50 deposit");
    expect(sms[0].message).toMatch(/CT/);
    const mails = sent.filter((m) => m.type === "Email");
    expect(mails.map((m) => m.subject)).toEqual([
      expect.stringContaining("You're booked: Christmas Glow appointment"),
      expect.stringContaining("New Christmas Glow appointment: Ana Lopez"),
    ]);
    expect(mails[1].scheduledTimestamp).toBeUndefined();
    const notePost = fetchMock.mock.calls.find((c) => String(c[0]).includes("/contacts/c1/notes") && c[1]?.method === "POST")!;
    expect(JSON.parse(notePost[1].body).body).toContain("Glow deposit confirmed: inv1");
  });

  it("never confirms the same deposit twice", async () => {
    zenoti.isInvoicePaid.mockResolvedValue(true);
    existingNotes = [{ body: "Glow deposit confirmed: inv1" }];
    const res = await paidPOST(post("https://glow.example/api/treatment/paid", { t: token() }));
    expect((await res.json()).paid).toBe(true);
    expect(ghlCalls("/conversations/messages")).toHaveLength(0);
  });

  it("offers a fresh payment page when the deposit has not gone through", async () => {
    zenoti.isInvoicePaid.mockResolvedValue(false);
    zenoti.createPaymentLink.mockResolvedValue("https://pay.zenoti/again");
    const res = await paidPOST(post("https://glow.example/api/treatment/paid", { t: token() }));
    expect(await res.json()).toEqual({ paid: false, payUrl: "https://pay.zenoti/again" });
    expect(ghlCalls("/conversations/messages")).toHaveLength(0);
  });

  it("rejects a forged token", async () => {
    const res = await paidPOST(post("https://g/api/treatment/paid", { t: "nope" }));
    expect(res.status).toBe(400);
  });
});
