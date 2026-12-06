import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  APP_NOTE_MARKER,
  bookGlowSlot,
  cancelUnpaidGlowAppointments,
  createPaymentLink,
  findOrCreateGuest,
  freeGlowSlots,
  isInvoicePaid,
  paidGlowAppointments,
} from "./zenoti";

type Call = { url: string; method: string; body: any };
let calls: Call[];
let responder: (c: Call) => unknown;

beforeEach(() => {
  calls = [];
  process.env.ZENOTI_API_KEY = "k";
  process.env.ZENOTI_CENTER_ID = "center";
  process.env.ZENOTI_GLOW_SERVICE_ID = "svc";
  process.env.ZENOTI_AVAILABILITY_GUEST_ID = "avail-guest";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const c = { url: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    const data = responder(c);
    const status = (data as any)?.__status ?? 200;
    return new Response(JSON.stringify(data), { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("freeGlowSlots", () => {
  it("asks Zenoti for each day's free times for the Glow service and returns real instants", async () => {
    responder = (c) => {
      if (c.url.endsWith("/v1/bookings")) return { id: `b-${c.body.date}` };
      if (c.url.includes("/slots"))
        return { slots: [{ Time: "2026-12-10T13:00:00", Available: true }, { Time: "2026-12-10T13:15:00", Available: false }] };
      return {};
    };
    const slots = await freeGlowSlots(["2026-12-10"]);
    expect(slots).toEqual(["2026-12-10T19:00:00.000Z"]);
    const booking = calls.find((c) => c.url.endsWith("/v1/bookings"))!;
    expect(booking.body).toMatchObject({
      center_id: "center",
      date: "2026-12-10",
      guests: [{ id: "avail-guest", items: [{ item: { id: "svc" } }] }],
    });
  });

  it("skips a day Zenoti fails on instead of failing the whole list", async () => {
    responder = (c) => {
      if (c.url.endsWith("/v1/bookings")) return c.body.date === "2026-12-11" ? { __status: 502 } : { id: "b" };
      return { slots: [{ Time: "2026-12-10T11:00:00", Available: true }] };
    };
    expect(await freeGlowSlots(["2026-12-10", "2026-12-11"])).toEqual(["2026-12-10T17:00:00.000Z"]);
  });
});

describe("findOrCreateGuest", () => {
  const lead = { firstName: "Ana", lastName: "Lee", email: "ana@example.com", phone: "(214) 555-0101" };

  it("reuses a guest found by email", async () => {
    responder = (c) => (c.url.includes("/guests/search") ? { guests: [{ id: "g1" }] } : {});
    expect(await findOrCreateGuest(lead)).toBe("g1");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("creates a US guest when none exists", async () => {
    responder = (c) => (c.url.includes("/guests/search") ? { guests: [] } : { id: "new" });
    expect(await findOrCreateGuest(lead)).toBe("new");
    const create = calls.find((c) => c.method === "POST")!;
    expect(create.body.personal_info).toMatchObject({
      first_name: "Ana",
      last_name: "Lee",
      email: "ana@example.com",
      mobile_phone: { country_id: 225, number: "2145550101" },
    });
    expect(create.body.address_info.country_id).toBe(225);
  });
});

describe("bookGlowSlot", () => {
  it("reserves and confirms the slot in clinic time, with the app's note", async () => {
    responder = (c) => {
      if (c.url.endsWith("/v1/bookings")) return { id: "b1" };
      if (c.url.endsWith("/reserve")) return { is_reserved: true };
      if (c.url.endsWith("/confirm"))
        return { is_confirmed: true, invoice: { invoice_id: "inv1", items: [{ appointment_id: "ap1" }] } };
      return {};
    };
    const r = await bookGlowSlot({ guestId: "g1", startIso: "2026-12-10T19:00:00.000Z", notes: "Package: Ultimate" });
    expect(r).toEqual({ ok: true, invoiceId: "inv1", appointmentId: "ap1" });
    expect(calls.find((c) => c.url.endsWith("/reserve"))!.body).toEqual({ slot_time: "2026-12-10T13:00:00" });
    expect(calls.find((c) => c.url.endsWith("/confirm"))!.body.notes).toBe(`${APP_NOTE_MARKER} Package: Ultimate`);
  });

  it("reports a taken slot", async () => {
    responder = (c) => (c.url.endsWith("/reserve") ? { __status: 502, message: "slot not available" } : { id: "b1" });
    const r = await bookGlowSlot({ guestId: "g1", startIso: "2026-12-10T19:00:00.000Z", notes: "x" });
    expect(r).toEqual({ ok: false, slotTaken: true });
  });
});

describe("payment", () => {
  it("asks Zenoti for a hosted $50 payment page that returns to our site", async () => {
    responder = () => ({ success: true, hosted_payment_uri: "https://pay.example/x" });
    expect(await createPaymentLink("inv1", "https://glow.example/paid?t=abc")).toBe("https://pay.example/x");
    expect(calls[0].url).toContain("/v1/invoices/inv1/online_payments");
    expect(calls[0].body).toEqual({ center_id: "center", redirect_uri: "https://glow.example/paid?t=abc", amount: 50, source: 1 });
  });

  it("counts the invoice paid once Zenoti shows $50 or more in transactions", async () => {
    responder = () => ({ invoice: { transactions: [{ amount_paid: 50 }] } });
    expect(await isInvoicePaid("inv1")).toBe(true);
    responder = () => ({ invoice: { transactions: [] } });
    expect(await isInvoicePaid("inv1")).toBe(false);
  });
});

describe("cancelUnpaidGlowAppointments", () => {
  const now = Date.parse("2026-12-06T12:00:00Z");
  const appt = (over: object) => ({
    appointment_id: "a",
    invoice_id: "inv",
    status: 0,
    notes: `${APP_NOTE_MARKER} Package: Essential`,
    service: { id: "svc" },
    creation_date_utc: "2026-12-06T09:00:00",
    ...over,
  });

  it("cancels app bookings left unpaid for more than 2 hours", async () => {
    responder = (c) => {
      if (c.url.includes("/v1/appointments")) return [appt({})];
      if (c.url.includes("/v1/invoices/inv?")) return { invoice: { transactions: [] } };
      if (c.url.endsWith("/cancel")) return { success: true };
      return {};
    };
    expect(await cancelUnpaidGlowAppointments(now)).toEqual(["inv"]);
    const cancel = calls.find((c) => c.url.endsWith("/v1/invoices/inv/cancel"))!;
    expect(cancel.method).toBe("PUT");
    expect(cancel.body.reason_id).toBeTruthy();
  });

  it("leaves paid, recent, cancelled and staff-made appointments alone", async () => {
    responder = (c) => {
      if (c.url.includes("/v1/appointments"))
        return [
          appt({ invoice_id: "paid" }),
          appt({ invoice_id: "recent", creation_date_utc: "2026-12-06T10:30:00" }),
          appt({ invoice_id: "gone", status: -1 }),
          appt({ invoice_id: "staff", notes: "Booked at the desk" }),
          appt({ invoice_id: "other", service: { id: "other-svc" } }),
        ];
      if (c.url.includes("/v1/invoices/paid?")) return { invoice: { transactions: [{ amount_paid: 50 }] } };
      return { invoice: { transactions: [] } };
    };
    expect(await cancelUnpaidGlowAppointments(now)).toEqual([]);
    expect(calls.some((c) => c.url.endsWith("/cancel"))).toBe(false);
  });
});

describe("paidGlowAppointments", () => {
  const now = Date.parse("2026-12-06T12:00:00Z");
  const appt = (over: object) => ({
    invoice_id: "inv",
    status: 0,
    notes: `${APP_NOTE_MARKER} Ana Lopez, +12145550100, ana@example.com.
Recommended package, Christmas total $500.`,
    service: { id: "svc" },
    creation_date_utc: "2026-12-06T11:30:00",
    start_time_utc: "2026-12-10T19:00:00",
    guest: { first_name: "Ana", last_name: "Lopez", email: "ana@example.com", mobile: { display_number: "+1 2145550100" } },
    ...over,
  });

  it("returns app bookings whose $50 is paid, with the guest and package", async () => {
    responder = (c) => {
      if (c.url.includes("/v1/appointments")) return [appt({})];
      if (c.url.includes("/v1/invoices/inv?")) return { invoice: { transactions: [{ amount_paid: 50 }] } };
      return {};
    };
    expect(await paidGlowAppointments(now)).toEqual([
      {
        invoiceId: "inv",
        startIso: "2026-12-10T19:00:00.000Z",
        firstName: "Ana",
        lastName: "Lopez",
        email: "ana@example.com",
        phone: "+12145550100",
        tier: "recommended",
      },
    ]);
  });

  it("skips unpaid, cancelled, staff-made and just-made bookings", async () => {
    responder = (c) => {
      if (c.url.includes("/v1/appointments"))
        return [
          appt({ invoice_id: "unpaid" }),
          appt({ invoice_id: "inv", status: -1 }),
          appt({ invoice_id: "inv", notes: "staff booking" }),
          appt({ invoice_id: "inv", creation_date_utc: "2026-12-06T11:55:00" }),
        ];
      if (c.url.includes("/v1/invoices/unpaid?")) return { invoice: { transactions: [] } };
      if (c.url.includes("/v1/invoices/inv?")) return { invoice: { transactions: [{ amount_paid: 50 }] } };
      return {};
    };
    expect(await paidGlowAppointments(now)).toEqual([]);
  });
});
