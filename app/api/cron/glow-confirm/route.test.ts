import { beforeEach, describe, expect, it, vi } from "vitest";

const zenoti = vi.hoisted(() => ({ paidGlowAppointments: vi.fn() }));
vi.mock("@/lib/zenoti", async (orig) => ({ ...(await orig<typeof import("@/lib/zenoti")>()), ...zenoti }));

import { GET } from "./route";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const sent = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).includes("/conversations/messages")).map((c) => JSON.parse(c[1].body));
let notes: { body: string }[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  notes = [];
  process.env.CRON_SECRET = "cron";
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  delete process.env.BACK_OFFICE_EMAIL;
  fetchMock.mockImplementation(async (url: string, init?: any) => {
    if (url.includes("/contacts/search/duplicate")) return json({ contact: { id: "c1" } });
    if (url.includes("/notes")) return init?.method === "POST" ? json({ note: { id: "n" } }) : json({ notes });
    if (url.includes("/conversations/messages")) return json({ messageId: "m" });
    if (url.includes("/tags")) return json({ tags: [] });
    return json({}, 404);
  });
  zenoti.paidGlowAppointments.mockResolvedValue([
    { invoiceId: "inv9", startIso: "2026-12-10T19:00:00.000Z", firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", tier: "recommended" },
  ]);
});

const req = (auth?: string) =>
  new Request("https://glow.example/api/cron/glow-confirm", { headers: auth ? { authorization: auth } : {} }) as any;

describe("GET /api/cron/glow-confirm", () => {
  it("refuses callers without the cron secret", async () => {
    expect((await GET(req())).status).toBe(401);
    expect(zenoti.paidGlowAppointments).not.toHaveBeenCalled();
  });

  it("texts and emails paid guests who never got their confirmation", async () => {
    const res = await GET(req("Bearer cron"));
    expect(await res.json()).toEqual({ confirmed: ["inv9"] });
    expect(sent().map((m) => m.type)).toEqual(["SMS", "Email"]);
    expect(sent()[0].message).toContain("Ana");
  });

  it("leaves guests who were already confirmed alone", async () => {
    notes = [{ body: "Glow deposit confirmed: inv9" }];
    const res = await GET(req("Bearer cron"));
    expect(await res.json()).toEqual({ confirmed: [] });
    expect(sent()).toHaveLength(0);
  });
});
