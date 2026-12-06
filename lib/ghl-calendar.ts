// GoHighLevel API v2 helpers for the free online consultation calendar.
import type { LeadData } from "./types";
import type { ContactField } from "./glow/ghl-fields";

const BASE = "https://services.leadconnectorhq.com";
const TIMEZONE = "America/Chicago";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}`);
  return v;
}

function headers(version: string) {
  return {
    Authorization: `Bearer ${env("GHL_API_KEY")}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Version: version,
  };
}

/** Free slot start times (ISO strings, sorted) between two epoch-ms times. Never throws. */
export async function getFreeSlots(fromMs: number, toMs: number): Promise<string[]> {
  try {
    const url = new URL(`${BASE}/calendars/${env("GHL_CONSULT_CALENDAR_ID")}/free-slots`);
    url.searchParams.set("startDate", String(fromMs));
    url.searchParams.set("endDate", String(toMs));
    url.searchParams.set("timezone", TIMEZONE);
    const res = await fetch(url.toString(), { headers: headers("2021-04-15"), cache: "no-store" });
    if (!res.ok) {
      console.error("GHL free-slots failed:", res.status);
      return [];
    }
    const data = (await res.json()) as Record<string, unknown>;
    return Object.keys(data)
      .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
      .sort()
      .flatMap((k) => ((data[k] as { slots?: string[] })?.slots ?? []).slice().sort());
  } catch (err) {
    console.error("GHL free-slots error:", err);
    return [];
  }
}

export async function upsertContact(lead: LeadData, tags: string[], customFields: ContactField[] = []): Promise<string> {
  const res = await fetch(`${BASE}/contacts/upsert`, {
    method: "POST",
    headers: headers("2021-07-28"),
    body: JSON.stringify({
      locationId: env("GHL_LOCATION_ID"),
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      ...(lead.phone ? { phone: lead.phone } : {}),
      tags,
      ...(customFields.length ? { customFields } : {}),
      source: "Christmas Glow Plan App",
    }),
  });
  if (!res.ok) throw new Error(`GHL upsert contact failed: ${res.status}`);
  const data = await res.json();
  return data.contact.id as string;
}

export async function createAppointment(
  contactId: string,
  startIso: string,
  title: string
): Promise<{ ok: true; id: string } | { ok: false; slotTaken: boolean }> {
  const minutes = Number(process.env.GHL_CONSULT_MINUTES) || 15;
  const start = new Date(startIso);
  const end = new Date(start.getTime() + minutes * 60 * 1000);
  const res = await fetch(`${BASE}/calendars/events/appointments`, {
    method: "POST",
    headers: headers("2021-04-15"),
    body: JSON.stringify({
      calendarId: env("GHL_CONSULT_CALENDAR_ID"),
      locationId: env("GHL_LOCATION_ID"),
      contactId,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      title,
      appointmentStatus: "confirmed",
    }),
  });
  if (res.ok) {
    const data = await res.json();
    return { ok: true, id: (data.id ?? data.appointment?.id ?? "") as string };
  }
  const text = await res.text();
  console.error("GHL create appointment failed:", res.status);
  return { ok: false, slotTaken: res.status >= 400 && res.status < 500 && /slot|availab/i.test(text) };
}

export async function addNote(contactId: string, body: string): Promise<void> {
  const res = await fetch(`${BASE}/contacts/${contactId}/notes`, {
    method: "POST",
    headers: headers("2021-07-28"),
    body: JSON.stringify({ body }),
  });
  if (!res.ok) console.error("GHL add note failed:", res.status);
}

export async function addTags(contactId: string, tags: string[]): Promise<void> {
  const res = await fetch(`${BASE}/contacts/${contactId}/tags`, {
    method: "POST",
    headers: headers("2021-07-28"),
    body: JSON.stringify({ tags }),
  });
  if (!res.ok) console.error("GHL add tags failed:", res.status);
}

/** Sends (or schedules) an email to a contact through GHL conversations. Never throws. */
export async function sendEmail(input: {
  contactId: string;
  subject: string;
  html: string;
  attachments?: string[];
  sendAt?: Date;
}): Promise<boolean> {
  try {
    const later = input.sendAt && input.sendAt.getTime() > Date.now() + 60_000;
    const res = await fetch(`${BASE}/conversations/messages`, {
      method: "POST",
      headers: headers("2021-04-15"),
      body: JSON.stringify({
        type: "Email",
        contactId: input.contactId,
        subject: input.subject,
        html: input.html,
        ...(input.attachments?.length ? { attachments: input.attachments } : {}),
        ...(later ? { scheduledTimestamp: Math.floor(input.sendAt!.getTime() / 1000) } : {}),
      }),
    });
    if (!res.ok) console.error("GHL send email failed:", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return res.ok;
  } catch (err) {
    console.error("GHL send email error:", err);
    return false;
  }
}

/** Sends a text message to a contact through GHL (the location's default number). Never throws. */
export async function sendSms(contactId: string, message: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/conversations/messages`, {
      method: "POST",
      headers: headers("2021-04-15"),
      body: JSON.stringify({ type: "SMS", contactId, message }),
    });
    if (!res.ok) console.error("GHL send SMS failed:", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (err) {
    console.error("GHL send SMS error:", err);
    return false;
  }
}

/** The GHL contact with this email, or null. Changes nothing. */
export async function findContactIdByEmail(email: string): Promise<string | null> {
  const q = new URLSearchParams({ locationId: env("GHL_LOCATION_ID"), email });
  const res = await fetch(`${BASE}/contacts/search/duplicate?${q}`, { headers: headers("2021-07-28") });
  if (!res.ok) throw new Error(`GHL contact search failed: ${res.status}`);
  const data = await res.json();
  return data.contact?.id ?? null;
}

/** True if any note on the contact contains the text. */
export async function hasNote(contactId: string, text: string): Promise<boolean> {
  const res = await fetch(`${BASE}/contacts/${contactId}/notes`, { headers: headers("2021-07-28") });
  if (!res.ok) throw new Error(`GHL notes read failed: ${res.status}`);
  const data = await res.json();
  return (data.notes ?? []).some((n: { body?: string }) => n.body?.includes(text));
}

/** The plan token saved on a contact (inside its plan PDF link), or null. Never throws. */
export async function getContactPlanToken(contactId: string): Promise<string | null> {
  try {
    const res = await fetch(`${BASE}/contacts/${contactId}`, { headers: headers("2021-07-28"), cache: "no-store" });
    if (!res.ok) {
      console.error("GHL get contact failed:", res.status);
      return null;
    }
    const data = (await res.json()) as { contact?: { customFields?: { value?: unknown }[] } };
    for (const f of data.contact?.customFields ?? []) {
      const m = /\/api\/plan-pdf\/([A-Za-z0-9_-]{20,})/.exec(String(f.value ?? ""));
      if (m) return m[1];
    }
    return null;
  } catch (err) {
    console.error("GHL get contact error:", err);
    return null;
  }
}

/**
 * The clinic inbox's contact. Uses the existing contact for that email as it is
 * (never renames a staff member's own contact); creates one only if none exists.
 */
export async function officeContactId(email: string): Promise<string> {
  try {
    const id = await findContactIdByEmail(email);
    if (id) return id;
  } catch (err) {
    console.error("GHL office contact lookup failed:", err);
  }
  return upsertContact(
    { firstName: "SKIN", lastName: "Back Office", email, phone: "", marketingConsent: false },
    ["internal-back-office"]
  );
}

