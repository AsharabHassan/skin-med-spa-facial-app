import { addNote, addTags, hasNote, sendEmail, sendSms, upsertContact } from "@/lib/ghl-calendar";
import { buildPlan, formatUsd } from "@/lib/glow/plan";
import { planEmailHtml } from "@/lib/glow/ghl-fields";
import { openPlan } from "@/lib/glow/plan-link";
import { groupSlotsByDay } from "@/lib/glow/time";
import { tierName } from "@/lib/glow/packages";
import { treatmentBookedEmail, treatmentOfficeEmail } from "@/lib/glow/emails";
import type { TreatmentId } from "@/lib/glow/menu";

export type DepositBooking = {
  inv: string;
  start: string;
  cid: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  tier: "essential" | "recommended" | "ultimate";
};

export const confirmedNote = (inv: string) => `Glow deposit confirmed: ${inv}`;

/**
 * Tags the contact and sends the guest's text + email and the clinic's email, once per invoice:
 * a note on the contact records it, so the guest's return page and the background check never both send.
 * Returns false if it had already been done.
 */
export async function confirmDeposit(t: DepositBooking, planToken: string | undefined, origin: string): Promise<boolean> {
  if (await hasNote(t.cid, confirmedNote(t.inv))) return false;
  await addNote(t.cid, `${confirmedNote(t.inv)}. $50 paid in Zenoti; confirmation text and email sent.`);
  await addTags(t.cid, ["glow-deposit-paid"]);
  await sendConfirmations(t, planToken, origin);
  return true;
}

async function sendConfirmations(t: DepositBooking, planToken: string | undefined, origin: string) {
  const saved = planToken ? openPlan(planToken) : null;
  const plan = saved ? buildPlan(saved.picks, saved.tickedAddOns as TreatmentId[]) : null;
  const planHtml = plan && saved ? planEmailHtml(plan, saved.tickedAddOns) : "";
  const pdfUrl = planToken && saved ? `${origin}/api/plan-pdf/${planToken}` : origin;
  const [day] = groupSlotsByDay([t.start]);
  const when = `${day.dayLabel} at ${day.slots[0].timeLabel} CT`;
  const packageName = tierName(t.tier);

  await sendSms(
    t.cid,
    `Hi ${t.firstName}, your $50 deposit is paid and your Christmas Glow appointment at SKIN Med Spa McKinney is booked for ${when}. ` +
      `Your deposit comes off your treatment on the day. Questions or changes? Call (214) 935-9697.`
  );

  const mine = treatmentBookedEmail({ firstName: t.firstName, when, packageName, planHtml, pdfUrl });
  await sendEmail({ contactId: t.cid, subject: mine.subject, html: mine.html, ...(saved ? { attachments: [pdfUrl] } : {}) });

  const office = process.env.BACK_OFFICE_EMAIL;
  if (!office) return;
  const officeId = await upsertContact(
    { firstName: "SKIN", lastName: "Back Office", email: office, phone: "", marketingConsent: false },
    ["internal-back-office"]
  );
  const mail = treatmentOfficeEmail({
    name: `${t.firstName} ${t.lastName}`.trim(),
    phone: t.phone,
    email: t.email,
    when,
    total: plan ? `${formatUsd(plan.total)} (${packageName} package)` : `${packageName} package`,
    planHtml,
    pdfUrl,
  });
  await sendEmail({ contactId: officeId, subject: mail.subject, html: mail.html, ...(saved ? { attachments: [pdfUrl] } : {}) });
}
