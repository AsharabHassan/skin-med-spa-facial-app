import { chicagoLocalToIso, isoToChicagoLocal } from "@/lib/glow/zenoti-time";

// Zenoti public API for the Christmas Glow Appointment ($50 deposit, McKinney, Romana's diary).
// Card details never pass through this app: the guest pays on Zenoti's own hosted page.

const BASE = "https://api.zenoti.com/v1";
const US = 225; // Zenoti's country id for the United States
export const DEPOSIT_USD = 50;
export const UNPAID_CANCEL_AFTER_MS = 2 * 60 * 60 * 1000; // owner: 2 hours
/** Every appointment this app books starts its notes with this, so staff bookings are never touched. */
export const APP_NOTE_MARKER = "[Christmas Glow app]";
// "Duplicate/Incorrect appointment booked": Zenoti needs a reason id to cancel.
const CANCEL_REASON_ID = process.env.ZENOTI_CANCEL_REASON_ID || "4da134fd-fdaa-4304-aa56-369870a29a41";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
}

async function z<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `apikey ${env("ZENOTI_API_KEY")}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`Zenoti ${res.status} ${path}`), { status: res.status, data });
  return data as T;
}

/** A draft booking for one guest and the Glow service on one day (holds nothing until reserved). */
async function draftBooking(guestId: string, date: string): Promise<string> {
  const b = await z<{ id: string }>("/bookings", {
    method: "POST",
    body: {
      center_id: env("ZENOTI_CENTER_ID"),
      date,
      is_only_catalog_employees: true,
      guests: [{ id: guestId, items: [{ item: { id: env("ZENOTI_GLOW_SERVICE_ID") } }] }],
    },
  });
  return b.id;
}

/** Free start times for the Glow service on the given clinic dates (YYYY-MM-DD), as ISO instants. */
export async function freeGlowSlots(dates: string[]): Promise<string[]> {
  const guest = env("ZENOTI_AVAILABILITY_GUEST_ID");
  const perDay = await Promise.all(
    dates.map(async (date) => {
      try {
        const id = await draftBooking(guest, date);
        const s = await z<{ slots?: { Time: string; Available: boolean }[] }>(`/bookings/${id}/slots`);
        return (s.slots ?? []).filter((x) => x.Available).map((x) => chicagoLocalToIso(x.Time));
      } catch (err) {
        console.error("Zenoti slots failed for", date, err);
        return [];
      }
    })
  );
  return perDay.flat().sort();
}

export async function findOrCreateGuest(lead: { firstName: string; lastName: string; email: string; phone: string }): Promise<string> {
  const center = env("ZENOTI_CENTER_ID");
  const found = await z<{ guests?: { id: string }[] }>(
    `/guests/search?center_id=${center}&email=${encodeURIComponent(lead.email)}`
  );
  if (found.guests?.[0]?.id) return found.guests[0].id;
  const digits = lead.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const g = await z<{ id: string }>("/guests", {
    method: "POST",
    body: {
      center_id: center,
      personal_info: {
        first_name: lead.firstName,
        last_name: lead.lastName || "-",
        email: lead.email,
        mobile_phone: { country_code: US, country_id: US, number: digits },
      },
      address_info: { country_id: US },
    },
  });
  return g.id;
}

export type BookResult = { ok: true; invoiceId: string; appointmentId: string } | { ok: false; slotTaken: boolean };

/** Reserves and confirms one Glow appointment. Unpaid ones are cancelled after 2 hours. */
export async function bookGlowSlot(i: { guestId: string; startIso: string; notes: string }): Promise<BookResult> {
  const local = isoToChicagoLocal(i.startIso);
  const bookingId = await draftBooking(i.guestId, local.slice(0, 10));
  try {
    await z(`/bookings/${bookingId}/slots/reserve`, { method: "POST", body: { slot_time: local } });
  } catch (err) {
    console.error("Zenoti reserve failed", err);
    return { ok: false, slotTaken: true };
  }
  const c = await z<{ is_confirmed: boolean; invoice?: { invoice_id: string; items?: { appointment_id: string }[] } }>(
    `/bookings/${bookingId}/slots/confirm`,
    { method: "POST", body: { notes: `${APP_NOTE_MARKER} ${i.notes}` } }
  );
  if (!c.is_confirmed || !c.invoice?.invoice_id) return { ok: false, slotTaken: false };
  return { ok: true, invoiceId: c.invoice.invoice_id, appointmentId: c.invoice.items?.[0]?.appointment_id ?? "" };
}

/** Zenoti's hosted card page for the $50; Zenoti sends the guest back to redirectUri afterwards. */
export async function createPaymentLink(invoiceId: string, redirectUri: string): Promise<string> {
  const r = await z<{ success: boolean; hosted_payment_uri?: string }>(`/invoices/${invoiceId}/online_payments`, {
    method: "POST",
    body: { center_id: env("ZENOTI_CENTER_ID"), redirect_uri: redirectUri, amount: DEPOSIT_USD, source: 1 },
  });
  if (!r.hosted_payment_uri) throw new Error("No hosted payment page from Zenoti");
  return r.hosted_payment_uri;
}

export async function isInvoicePaid(invoiceId: string): Promise<boolean> {
  const r = await z<{ invoice?: { transactions?: { amount_paid?: number }[] } }>(
    `/invoices/${invoiceId}?expand=Transactions`
  );
  const paid = (r.invoice?.transactions ?? []).reduce((sum, t) => sum + (Number(t.amount_paid) || 0), 0);
  return paid >= DEPOSIT_USD;
}

export async function cancelInvoice(invoiceId: string, comments: string): Promise<void> {
  await z(`/invoices/${invoiceId}/cancel`, { method: "PUT", body: { comments, reason_id: CANCEL_REASON_ID } });
}

type Appt = {
  invoice_id: string;
  status: number;
  notes?: string | null;
  service?: { id?: string };
  creation_date_utc?: string;
  start_time_utc?: string;
  guest?: { first_name?: string; last_name?: string; email?: string; mobile?: { display_number?: string | null } };
};

const ymd = (ms: number) => isoToChicagoLocal(new Date(ms).toISOString()).slice(0, 10);

/** Glow appointments this app booked (never staff ones), from today for `days` days. */
async function appGlowAppointments(now: number, days: number): Promise<Appt[]> {
  const center = env("ZENOTI_CENTER_ID");
  const service = env("ZENOTI_GLOW_SERVICE_ID");
  const windows: [string, string][] = [];
  for (let d = 0; d < days; d += 7) windows.push([ymd(now + d * 864e5), ymd(now + (d + 7) * 864e5)]);
  const lists = await Promise.all(
    windows.map(([s, e]) => z<Appt[]>(`/appointments?center_id=${center}&start_date=${s}&end_date=${e}`).catch(() => []))
  );
  return lists
    .flatMap((l) => (Array.isArray(l) ? l : []))
    .filter((a) => a.service?.id === service && !!a.notes?.startsWith(APP_NOTE_MARKER));
}

/** Cancels app bookings whose $50 was not paid within 2 hours. Returns the cancelled invoice ids. */
export async function cancelUnpaidGlowAppointments(now = Date.now(), days = 42): Promise<string[]> {
  const stale = new Set<string>();
  for (const a of await appGlowAppointments(now, days)) {
    if (a.status !== 0) continue;
    const created = Date.parse(`${a.creation_date_utc}Z`);
    if (!Number.isFinite(created) || now - created < UNPAID_CANCEL_AFTER_MS) continue;
    stale.add(a.invoice_id);
  }

  const cancelled: string[] = [];
  for (const inv of Array.from(stale)) {
    try {
      if (await isInvoicePaid(inv)) continue;
      await cancelInvoice(inv, "Christmas Glow app: $50 deposit not paid within 2 hours, slot released automatically.");
      cancelled.push(inv);
    } catch (err) {
      console.error("Auto-cancel failed for", inv, err);
    }
  }
  return cancelled;
}

export type PaidGlowBooking = {
  invoiceId: string;
  startIso: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  tier: "essential" | "recommended" | "ultimate";
};

/** Give the guest's own return to /paid a head start before the background check steps in. */
const CONFIRM_GRACE_MS = 15 * 60 * 1000;
const LIVE_STATUSES = new Set([0, 1, 2, 4]); // open, closed, checked in, confirmed

/** App bookings whose $50 is paid, made at least 15 minutes ago (for the confirmation safety net). */
export async function paidGlowAppointments(now = Date.now(), days = 42): Promise<PaidGlowBooking[]> {
  const out: PaidGlowBooking[] = [];
  const seen = new Set<string>();
  for (const a of await appGlowAppointments(now, days)) {
    if (!LIVE_STATUSES.has(a.status) || seen.has(a.invoice_id)) continue;
    const created = Date.parse(`${a.creation_date_utc}Z`);
    if (!Number.isFinite(created) || now - created < CONFIRM_GRACE_MS) continue;
    seen.add(a.invoice_id);
    try {
      if (!(await isInvoicePaid(a.invoice_id))) continue;
    } catch (err) {
      console.error("Paid check failed for", a.invoice_id, err);
      continue;
    }
    const tier = /\b(Essential|Recommended|Ultimate) package/.exec(a.notes ?? "")?.[1]?.toLowerCase() ?? "recommended";
    out.push({
      invoiceId: a.invoice_id,
      startIso: new Date(`${a.start_time_utc}Z`).toISOString(),
      firstName: a.guest?.first_name ?? "",
      lastName: a.guest?.last_name ?? "",
      email: a.guest?.email ?? "",
      phone: (a.guest?.mobile?.display_number ?? "").replace(/[^\d+]/g, ""),
      tier: tier as PaidGlowBooking["tier"],
    });
  }
  return out;
}
