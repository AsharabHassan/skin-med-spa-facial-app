import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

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

function ghl(appointmentResponse: Response) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/contacts/upsert")) return json({ contact: { id: "c1" } });
    if (url.includes("/appointments")) return appointmentResponse;
    if (url.includes("/notes")) return json({ note: { id: "n1" } });
    return json({}, 404);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  process.env.GHL_CONSULT_CALENDAR_ID = "cal";
});

describe("POST /api/book", () => {
  it("books, tags the contact and writes the plan note", async () => {
    ghl(json({ id: "appt1" }));
    const res = await POST(req(body()));
    expect(res.status).toBe(200);
    const upsert = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("upsert"))![1].body);
    expect(upsert.tags).toEqual(expect.arrayContaining(["christmas-glow-2026", "online-consultation-booked"]));
    const note = JSON.parse(fetchMock.mock.calls.find((c) => String(c[0]).includes("/notes"))![1].body);
    expect(note.body).toContain("$1,797");
  });

  it("book returns 409 when GHL rejects the slot", async () => {
    ghl(json({ message: "slot not available" }, 422));
    const res = await POST(req(body()));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("slot-taken");
  });

  it("book returns 400 for a past startTime", async () => {
    const res = await POST(req(body({ startTime: "2020-01-01T10:00:00Z" })));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
