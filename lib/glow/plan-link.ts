import type { PdfMarker } from "./face-map";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { deflateRawSync, inflateRawSync } from "zlib";
import type { GlowAnalysis } from "./schema";
import type { LeadData } from "../types";

// A private link to a visitor's plan PDF, used in GoHighLevel emails.
// The plan is encrypted into the link itself (AES-256-GCM), so nothing is stored
// and the link shows nothing about the person.

export type PlanLinkData = {
  firstName: string;
  picks: { id: string; reason: string }[];
  tickedAddOns: string[];
  summary: string;
  /** Skin map pins for the PDF (optional: older links have none). */
  markers?: PdfMarker[];
};

const MAX_AGE_MS = 180 * 24 * 3600 * 1000; // treatments can be booked until Mar 31, 2027

function key(): Buffer {
  const secret = process.env.PLAN_LINK_SECRET;
  if (!secret) throw new Error("Missing PLAN_LINK_SECRET");
  return createHash("sha256").update(secret).digest();
}

/** Encrypts any small JSON value into a URL-safe token (AES-256-GCM, nothing stored). */
export function sealData(data: object, createdAt = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...data, t: createdAt }), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function openData<T>(token: string, maxAgeMs = MAX_AGE_MS): (T & { t: number }) | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const data = JSON.parse(json);
    if (typeof data.t !== "number" || Date.now() - data.t > maxAgeMs) return null;
    return data;
  } catch {
    return null;
  }
}

export const sealPlan = (data: PlanLinkData, createdAt = Date.now()): string => sealData(data, createdAt);
export const openPlan = (token: string) => openData<PlanLinkData>(token);

// The "Book my package" link in the plan email: reopens the visitor's own plan
// (all three packages) in the app. The analysis and their details are compressed
// and encrypted into the link, so nothing is stored. Works as the PDF link too.

export type ResumeData = { glow: GlowAnalysis; lead: LeadData };

export function sealResume(data: ResumeData, createdAt = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const packed = deflateRawSync(Buffer.from(JSON.stringify({ kind: "resume", ...data, t: createdAt }), "utf8"));
  const body = Buffer.concat([cipher.update(packed), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function openResume(token: string, maxAgeMs = MAX_AGE_MS): (ResumeData & { t: number }) | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const packed = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    const data = JSON.parse(inflateRawSync(packed).toString("utf8"));
    if (data?.kind !== "resume" || !data.glow || !data.lead) return null;
    if (typeof data.t !== "number" || Date.now() - data.t > maxAgeMs) return null;
    return { glow: data.glow, lead: data.lead, t: data.t };
  } catch {
    return null;
  }
}
