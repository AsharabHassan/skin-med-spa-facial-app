# Christmas Glow Plan: design

Date: 5 Dec 2026. Client: SKIN Med Spa & Laser, McKinney TX (one clinic).
Branch: `feat/christmas-glow` (from `fix/upload-and-skip`, 0df2549).

## Intent

A **pre-consultation scan** for the Christmas season. Someone taps a Meta ad, the app
reads their skin (selfie, or a few questions if they skip the photo), and builds a
personal **Christmas Glow Plan** from the clinic's real Christmas offers. They hold the plan with a
**$50 deposit** and book a **free online consultation**, where Romana confirms the plan and takes the rest.

Why: competitors invite people in with cheap first visits ($3–10/unit tox, $79 facials)
and the odd "free consult". No local clinic offers a free online assessment. The plan gives
each person a personal reason to book, puts the Christmas prices in front of them
before the call, and the call confirms a plan they already like instead of starting cold.
Success: booked online consultations from Meta, at a much lower cost per lead than
the facial app (~$64–83 per lead in Nov 2026), and plans that turn into prepaid Christmas spend.

## Goals

- Skin scan → plain-language read of their skin (the 5 areas the facial app already scores).
- A **Christmas Glow Plan** built only from the menu below. Each concern maps to a treatment family:
  - pigmentation / dark spots / uneven tone → **peels**
  - pores / texture / dullness / dryness → **facials**
  - sagging / jawline / loss of lift → **Fotona 4D lifting**
  - overall renewal / sun damage / texture → **Fotona 2D laser facial**
  - other laser offers → **add-ons**
- The plan has two parts: **"Before Christmas"** (quick glow, no downtime) and
  **"From January"** (courses such as Fotona 4D, IPL series). Every item shows its Christmas price, and the plan shows a total.
- **Flow after the plan (owner decisions 5 Dec 2026, simplified the same day: "don't make it more complicated"):**
  1. **Download my plan (PDF)**: the plan with its Christmas prices, the date, and the clinic's details.
  2. **Book the free online consultation in 2 clicks**, in the app: pick a time, then confirm (name, email and phone
     are already known from the lead form). Times come from the clinic's GHL online-consultation calendar (free
     slots), and the booking is created as an appointment in that GHL calendar, so it shows up there automatically.
  3. **Later phase, not in this build:** a **$50 deposit to book an in-clinic assessment + treatment**, with the
     times and booking in **Zenoti**. The owner is sorting out Zenoti access; leave a clear place for this step
     but don't build payment or Zenoti now.
- The old checkout (removed Apr 2026, commit f4e3175) had a date picker and GHL contact/workflow calls; reuse the
  date picker. The GHL calendar calls (free slots, create appointment) are new.

## Non-goals

- No payment in this build. The $50 in-clinic deposit and Zenoti come in a later phase.
- No GHL booking widget/iframe.
- No change to the live facial app (facials.app.skinmedspas.com) or its campaign.
- No Meta campaign build in this piece of work. Ads come later, with their own approval.

## Anti-goals (a failure even if it works)

- Promising results by Christmas for treatments that need a course (Fotona 4D, IPL).
- Medical claims: no "diagnosis", "guaranteed", "proven", "cure". Say "Results vary".
- Recommending something the clinic doesn't sell, or at a price that isn't the Christmas price.
- A dead end: the camera failing with no way forward (already fixed on the base branch).

## Christmas menu (source: Romana's "12 Days of Christmas" PDF, 2 Dec 2026, plus the owner)

| Family | Treatment | Christmas price | When |
|---|---|---|---|
| Facials | Glow HydroFacial | $129 | Before Christmas |
| Facials | Glow Hydration Facial | $99 | Before Christmas |
| Facials | WinterberryAOX Facial (with Celluma LED) | $99 | Before Christmas |
| Peels | Pigment Control Peel (all skin tones, no downtime) | $149 | Before Christmas |
| Laser facial | Fotona 2D Laser Facial | $199 (owner, 5 Dec) | Before Christmas |
| Lifting | Fotona 4D Facelift | $599 / session | From January (course) |
| Lifting | Fotona Neck Lift | $399 | From January |
| Add-on | IPL Photofacial | $399, buy 3 get 1 | From January (series) |
| Add-on | Men's Laser Grooming | $499 | Either |
| Upgrade | SKIN Annual Reset (6 treatments over a year) | $1,299 | Shown as the "whole year" option |

Not in the plan: Teen Acne Facial (ads are 18+), Lip Filler (injectables are outside a glow plan), gift cards.
The menu lives in one data file so prices can change without touching the AI prompt logic.

## Approaches considered

- **A. Christmas copy of the facial app on its own address (chosen by the owner).** It reuses the selfie, AI scan,
  GHL webhook, Meta pixel and booking link, and runs separately, so the live app is untouched. About 2–3 days.
- B. New app from the HSA pigmentation app: more polish, about a week longer.
- C. GoHighLevel questions only, with no photo: fastest, but it loses the "scan" moment.

## Decided

- Build on `fix/upload-and-skip` (upload fallback + skip photo already done and tested).
- Separate Vercel project and address, proposed **glow.skinmedspas.com** (DNS is in Hostinger).
- Same Meta pixel (420397029604882) and a `Lead` event on form submit, as today.
- Lead form stays before the full plan ("unlock your plan"), as the facial app does now.
- Its own GHL inbound webhook and workflow (tag e.g. `christmas-glow-2026`), so these leads
  are separate from the facial app's. The plan items, prices and total go in the payload and in a readable summary note.
- AI: same Anthropic key as the facial app, but the skin analysis runs on **Claude Opus 5.5**
  (`claude-opus-5-5`, owner decision 5 Dec 2026; the facial app uses `claude-sonnet-4-6`). The AI picks treatments by **id** from the menu, and the app
  adds names and prices from the data file, so the AI can never invent a price.
- Wording: "Christmas Glow Plan", "pre-consultation skin scan", "free online consultation".

## Calls made after the builder check (owner can overrule)

- **AI key:** the facial app's key was replaced on 22 Nov 2026 and has credit; reuse it.
- **Pixel:** use the pixel the live facial app has in Vercel (`NEXT_PUBLIC_META_PIXEL_ID`), confirmed in Ads
  Manager as 420397029604882 before launch (`.env.example` is stale). `Lead` fires on the form as now; a browser `Schedule`
  event fires when the in-app booking succeeds (a server-side Schedule from GHL can be added with the GHL workflow).
- **Booking:** the GHL appointment is created through the GHL API in the online-consultation calendar, and the
  contact is tagged `christmas-glow-2026`, so bookings can be counted by tag.
- **Open pricing points, settled with defaults (owner said keep it simple):** Christmas prices held if the plan is
  confirmed by 31 Dec 2026, treatments up to 31 Mar 2027; totals use minimum courses (3 x Fotona 4D, IPL 4 for the
  price of 3); add-ons count only when ticked; the Annual Reset is shown as "$1,299 for the whole year" with no
  treatment count until Romana confirms what's in it.
- **Currency:** the clinic is in Texas, so the deposit is **$50 USD** (the owner said "pound" by habit).
- **Concern gaps:** acne / congestion → WinterberryAOX (Celluma LED) or Pigment Control Peel; Neck Lift only when the
  scan flags jawline or neck laxity; Men's Laser Grooming is an optional add-on shown to everyone as "for him, or as a gift".

## Left to the builder

- Screen layout and Christmas styling inside the existing brand look.
- How the plan's two parts and the total are laid out, and how add-ons appear (e.g. "Add to my plan" toggles).
- Exact questions for the no-photo path.
- Whether the old membership pop-up stays (default: remove it from this copy).

## Owner gates (nothing goes live without a yes)

- Which GHL calendar is the online-consultation calendar (id), and that `GHL_API_KEY` in Vercel can read slots and
  create appointments in the right sub-account.
- Pushing the branch / creating the Vercel project and deploying.
- Adding the `glow` DNS record in Hostinger.
- Creating the GHL workflow and its webhook.
- Any Meta ad that points at the app.
