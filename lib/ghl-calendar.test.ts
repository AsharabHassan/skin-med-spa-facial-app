import { describe, it, expect, vi, beforeEach } from "vitest";
import { getFreeSlots, createAppointment, sendEmail, upsertContact, officeContactId } from "./ghl-calendar";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  process.env.GHL_API_KEY = "k";
  process.env.GHL_LOCATION_ID = "loc";
  process.env.GHL_CONSULT_CALENDAR_ID = "cal";
  delete process.env.GHL_CONSULT_MINUTES;
});

describe("getFreeSlots", () => {
  it("flattens dates in order and ignores traceId", async () => {
    fetchMock.mockResolvedValue(
      json({
        "2026-12-10": { slots: ["2026-12-10T09:00:00-06:00"] },
        "2026-12-09": { slots: ["2026-12-09T10:30:00-06:00", "2026-12-09T11:00:00-06:00"] },
        traceId: "t",
      })
    );
    const slots = await getFreeSlots(0, 1);
    expect(slots).toEqual(["2026-12-09T10:30:00-06:00", "2026-12-09T11:00:00-06:00", "2026-12-10T09:00:00-06:00"]);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/calendars/cal/free-slots");
    expect(String(fetchMock.mock.calls[0][0])).toContain("timezone=America%2FChicago");
  });

  it("slots returns empty list on GHL error", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    expect(await getFreeSlots(0, 1)).toEqual([]);
  });
});

describe("createAppointment", () => {
  it("defaults to the 15-minute consultation calendar length", async () => {
    fetchMock.mockResolvedValue(json({ id: "appt1" }));
    await createAppointment("c1", "2026-12-09T10:30:00-06:00", "T");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(new Date(body.endTime).getTime() - new Date(body.startTime).getTime()).toBe(15 * 60 * 1000);
  });

  it("books the configured length and keeps GHL's free-slot check on", async () => {
    process.env.GHL_CONSULT_MINUTES = "30";
    fetchMock.mockResolvedValue(json({ id: "appt1" }));
    const r = await createAppointment("c1", "2026-12-09T10:30:00-06:00", "T");
    expect(r).toEqual({ ok: true, id: "appt1" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(new Date(body.endTime).getTime() - new Date(body.startTime).getTime()).toBe(30 * 60 * 1000);
    expect(body).not.toHaveProperty("ignoreFreeSlotValidation");
    expect(body).toMatchObject({ calendarId: "cal", locationId: "loc", contactId: "c1", appointmentStatus: "confirmed" });
  });

  it("reports a taken slot", async () => {
    fetchMock.mockResolvedValue(json({ message: "The slot you have selected is no longer available" }, 400));
    expect(await createAppointment("c1", "2026-12-09T10:30:00-06:00", "T")).toEqual({ ok: false, slotTaken: true });
  });
});

describe("sendEmail", () => {
  it("sends an email to the contact through GHL conversations", async () => {
    fetchMock.mockResolvedValue(json({ messageId: "m1" }));
    const ok = await sendEmail({ contactId: "c1", subject: "S", html: "<p>h</p>", attachments: ["https://a/x.pdf"] });
    expect(ok).toBe(true);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/conversations/messages");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ type: "Email", contactId: "c1", subject: "S", html: "<p>h</p>", attachments: ["https://a/x.pdf"] });
    expect(body).not.toHaveProperty("scheduledTimestamp");
  });
  it("schedules a future email in unix seconds", async () => {
    fetchMock.mockResolvedValue(json({ messageId: "m1" }));
    const at = new Date(Date.now() + 3600_000);
    await sendEmail({ contactId: "c1", subject: "S", html: "h", sendAt: at });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.scheduledTimestamp).toBe(Math.floor(at.getTime() / 1000));
  });
  it("sends now when the scheduled time has already passed", async () => {
    fetchMock.mockResolvedValue(json({ messageId: "m1" }));
    await sendEmail({ contactId: "c1", subject: "S", html: "h", sendAt: new Date(Date.now() - 60_000) });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("scheduledTimestamp");
  });
  it("returns false and never throws when GHL fails", async () => {
    fetchMock.mockResolvedValue(json({ message: "no" }, 401));
    expect(await sendEmail({ contactId: "c1", subject: "S", html: "h" })).toBe(false);
    fetchMock.mockRejectedValue(new Error("down"));
    expect(await sendEmail({ contactId: "c1", subject: "S", html: "h" })).toBe(false);
  });
});

describe("upsertContact", () => {
  it("leaves out an empty phone (back office contact)", async () => {
    fetchMock.mockResolvedValue(json({ contact: { id: "bo1" } }));
    await upsertContact({ firstName: "SKIN", lastName: "Back Office", email: "o@x.co", phone: "", marketingConsent: false }, ["t"]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("phone");
  });
});

describe("officeContactId", () => {
  it("uses the existing contact for the clinic inbox and never renames it", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      new Response(JSON.stringify(String(url).includes("/contacts/search/duplicate") ? { contact: { id: "romana1" } } : {}), { status: 200 })
    );
    expect(await officeContactId("office@example.com")).toBe("romana1");
    expect(fetchMock.mock.calls.some((c: any) => String(c[0]).includes("/contacts/upsert"))).toBe(false);
  });
});
