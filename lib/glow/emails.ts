import { CLINIC, DISCLAIMER } from "./copy";

// Emails sent through GoHighLevel conversations. planHtml comes from
// planEmailHtml() (already escaped); every visitor-typed value is escaped here.

const esc = (s: string) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PHONE_LINK = `<a href="tel:+12149359697" style="color:#A8325A">(214) 935-9697</a>`;

function button(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:#A8325A;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 22px;border-radius:10px">${label}</a></p>`;
}

function shell(band: string, title: string, inner: string): string {
  return (
    `<div style="background:#FCF7F8;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#2B2026">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden">` +
    `<div style="height:6px;background:${band}"></div><div style="padding:28px 28px 8px">` +
    `<p style="margin:0;font-family:Georgia,serif;font-size:14px;color:#6F6168">SKIN Med Spa &amp; Laser, McKinney</p>` +
    `<h1 style="margin:6px 0 14px;font-family:Georgia,serif;font-weight:normal;font-size:28px;line-height:1.2;color:#2B2026">${title}</h1>` +
    inner +
    `</div><div style="padding:18px 28px 26px;font-size:12px;line-height:1.5;color:#6F6168;border-top:1px solid #ECDDE3;margin-top:18px">` +
    `${esc(DISCLAIMER)}<br>SKIN Med Spa &amp; Laser, ${esc(CLINIC.address)}</div></div></div>`
  );
}

const p = (html: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55">${html}</p>`;

type Base = { planHtml: string; pdfUrl: string };

export function planEmail(i: Base & { firstName: string; bookUrl: string }) {
  return {
    subject: `Your Christmas Glow Plan, ${i.firstName}`,
    html: shell(
      "#A8325A",
      "Your Christmas Glow Plan",
      p(`Hi ${esc(i.firstName)}, here is the plan from your skin scan: your three packages, with our Christmas prices. Your plan and skin map are also attached as a PDF.`) +
        i.planHtml +
        button(i.bookUrl, "Book my package") +
        p(`Choose your package and pick a time at the clinic in McKinney. A <strong>$50 deposit</strong> holds your time and comes off your treatment. Christmas slots are limited.`) +
        p(`<a href="${esc(i.pdfUrl)}" style="color:#A8325A">Download my plan (PDF)</a>`) +
        p(`Rather talk it through first? From your plan you can book a free 15-minute call with a skin consultant, or call us on ${PHONE_LINK}.`)
    ),
  };
}

/** To the clinic for every new plan, straight away, whether or not the visitor books. */
export function newPlanOfficeEmail(
  i: Base & { name: string; phone: string; email: string; concerns: string[]; bookUrl: string }
) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:2px 14px 2px 0;color:#6F6168;vertical-align:top">${k}</td><td style="padding:2px 0">${v}</td></tr>`;
  return {
    subject: `New Christmas Glow plan: ${i.name}`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;color:#2B2026;max-width:600px">` +
      `<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 10px">New Christmas Glow plan</h2>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;margin-bottom:16px">` +
      row("Client", `<strong>${esc(i.name)}</strong>`) +
      row("Phone", `<a href="tel:${esc(i.phone)}">${esc(i.phone)}</a>`) +
      row("Email", esc(i.email)) +
      row("Booking", "Not booked yet. You'll get a second email if they book.") +
      (i.concerns.length ? row("Skin map", i.concerns.map(esc).join("<br>")) : "") +
      `</table>` +
      i.planHtml +
      button(i.pdfUrl, "Open the plan PDF") +
      `<p style="font-size:13px;color:#6F6168">Sent automatically by the Christmas Glow Plan app when the client unlocked their plan. Their plan is also on the contact in GoHighLevel.</p></div>`,
  };
}

export function bookedEmail(i: Base & { firstName: string; when: string; phone: string }) {
  return {
    subject: `You're booked: free online consultation, ${i.when}`,
    html: shell(
      "#24594F",
      `You're booked, ${esc(i.firstName)}`,
      p(`Your free online consultation is on <strong>${esc(i.when)}</strong>. It takes about 15 minutes, and a skin consultant will call you on ${esc(i.phone)}.`) +
        p("They will go through your Christmas Glow Plan with you:") +
        i.planHtml +
        button(i.pdfUrl, "Download my plan (PDF)") +
        p(`Need to change the time? Reply to this email or call ${PHONE_LINK}.`)
    ),
  };
}

export function backOfficeEmail(i: Base & { name: string; phone: string; email: string; when: string; total: string }) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:2px 14px 2px 0;color:#6F6168">${k}</td><td style="padding:2px 0">${v}</td></tr>`;
  return {
    subject: `In 15 min: ${i.name}, Christmas Glow consultation (${i.when})`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;color:#2B2026;max-width:600px">` +
      `<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 10px">Christmas Glow consultation in 15 minutes</h2>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;margin-bottom:16px">` +
      row("Client", `<strong>${esc(i.name)}</strong>`) +
      row("Phone", `<a href="tel:${esc(i.phone)}">${esc(i.phone)}</a>`) +
      row("Email", esc(i.email)) +
      row("Time", esc(i.when)) +
      row("Plan total", esc(i.total)) +
      `</table>` +
      i.planHtml +
      button(i.pdfUrl, "Open the plan PDF") +
      `<p style="font-size:13px;color:#6F6168">Sent automatically by the Christmas Glow Plan app. The plan is also in the client's notes in GoHighLevel.</p></div>`,
  };
}

export function treatmentBookedEmail(i: Base & { firstName: string; when: string; packageName: string }) {
  return {
    subject: `You're booked: Christmas Glow appointment, ${i.when}`,
    html: shell(
      "#24594F",
      `You're booked, ${esc(i.firstName)}`,
      p(`Your Christmas Glow appointment is on <strong>${esc(i.when)}</strong> at SKIN Med Spa &amp; Laser, ${esc(CLINIC.address)}.`) +
        p(`We have your <strong>$50 deposit</strong>. It is taken off your treatment on the day, and the rest of your Christmas price is paid at the clinic. The deposit is non-refundable, because Christmas slots are limited.`) +
        p(`Your ${esc(i.packageName)} package, at our Christmas prices:`) +
        i.planHtml +
        button(i.pdfUrl, "Download my plan (PDF)") +
        p(`Need to move your time? Call ${PHONE_LINK} or reply to this email.`)
    ),
  };
}

export function treatmentOfficeEmail(i: Base & { name: string; phone: string; email: string; when: string; total: string }) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:2px 14px 2px 0;color:#6F6168">${k}</td><td style="padding:2px 0">${v}</td></tr>`;
  return {
    subject: `New Christmas Glow appointment: ${i.name}, ${i.when} ($50 deposit paid)`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;color:#2B2026;max-width:600px">` +
      `<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 10px">New Christmas Glow appointment, deposit paid</h2>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;margin-bottom:16px">` +
      row("Client", `<strong>${esc(i.name)}</strong>`) +
      row("Phone", `<a href="tel:${esc(i.phone)}">${esc(i.phone)}</a>`) +
      row("Email", esc(i.email)) +
      row("Time", esc(i.when)) +
      row("Deposit", "$50 paid online in Zenoti (non-refundable), take it off the bill") +
      row("Christmas total", esc(i.total)) +
      `</table>` +
      i.planHtml +
      button(i.pdfUrl, "Open the plan PDF") +
      `<p style="font-size:13px;color:#6F6168">Sent automatically by the Christmas Glow Plan app. The appointment is in Zenoti with Romana; the plan is in its notes and in GoHighLevel.</p></div>`,
  };
}
