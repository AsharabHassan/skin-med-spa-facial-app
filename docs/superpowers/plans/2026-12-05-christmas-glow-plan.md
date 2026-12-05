# Christmas Glow Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a copy of the Skin Med Spa facial app (branch `feat/christmas-glow`) into a pre-consultation skin scan that builds a priced "Christmas Glow Plan", lets the visitor download it as a PDF, and books a free online consultation in two clicks straight into the clinic's GoHighLevel calendar.

**Architecture:** The AI (Claude Opus 5.5) returns treatment **ids** only; a pure `buildPlan()` turns ids into priced lines from one menu data file, so prices never come from the model. The booking picker reads free slots and creates appointments through GHL API v2 from two server routes. The PDF is rendered server-side with `pdf-lib` and opened through a form POST, which works in the Instagram/Facebook in-app browsers.

**Tech Stack:** Next.js 14 (app router), React 18, TypeScript, zod 4, framer-motion, Tailwind, `@anthropic-ai/sdk`, new: `pdf-lib`, `vitest` (dev).

**Spec:** `docs/superpowers/specs/2026-12-05-christmas-glow-plan-design.md`

## Global Constraints

- Model id: `claude-opus-5-5` for every analysis call. Do not touch the live facial app's model.
- Prices (cents) and timing exactly as in the spec's Christmas menu; the Annual Reset ($1,299) is never in the total.
- Course rules: Fotona 4D = 3 sessions × $599 = $1,797; IPL = 4 sessions for the price of 3 = $1,197; every other item = 1 × its price. Add-ons count only when ticked.
- Price-hold line, verbatim: "Christmas prices are held when your plan is confirmed by Dec 31, 2026. Treatments can be booked until Mar 31, 2027."
- Disclaimer, verbatim: "This is a cosmetic skin assessment, not a medical diagnosis. Results vary. Your provider confirms your plan at your consultation."
- Banned words anywhere in copy or prompt output: "guaranteed", "proven", "cure", "diagnose/diagnosis" (except in the disclaimer above), "botox".
- Not in the menu: Teen Acne Facial, Lip Filler, gift cards. No membership pop-up.
- Clinic timezone: `America/Chicago`. All slot times shown in it, labelled "CT".
- GHL tag on every booked contact: `christmas-glow-2026`. Lead `source`: `"Christmas Glow Plan App"`.
- No payment code, no Zenoti code (later phase). Leave one "Prefer to come in? In-clinic visits coming soon" line only if the owner asks; default: nothing.
- Nothing is pushed, deployed, or sent to the live GHL calendar without the owner's yes (see Task 9).

## Review Focus

- **Slot taken between view and confirm** → the visitor sees "That time was just taken, pick another" and the slot list refreshes; no false "Booked!". (Task 6 test `book returns 409 when GHL rejects the slot`, Task 7 handling.)
- **AI returns an unknown or duplicate id, or no "before Christmas" item** → unknown ids dropped, duplicates merged, and if nothing before Christmas remains the plan gets Glow HydroFacial as its first item. (Task 2 tests.)
- **No free slots in the next 14 days, or GHL down** → the picker says "Our online diary is full, we'll text you a time" and the lead still reaches GHL by the webhook. (Task 6/7 test `slots returns empty list on GHL error`.)
- **Visitor skipped the photo** → the 3-question path still produces a full priced plan; the PDF and booking work the same. (Task 4 test `analyze accepts answers without image`.)
- **PDF opened inside Instagram/Facebook in-app browser** → it opens as a PDF page (form POST, `Content-Disposition: inline`), not a blob download that silently fails. (Task 5 test on headers; Task 9 manual check on a phone.)

---

### Task 1: Test runner, Christmas menu data

**Files:**
- Modify: `package.json` (add `vitest` devDependency, script `"test": "vitest run"`), add `pdf-lib` dependency
- Create: `vitest.config.ts` (node environment, `@` alias → repo root)
- Create: `lib/glow/menu.ts`
- Test: `lib/glow/menu.test.ts`

**Interfaces:**
- Produces:
  - `type TreatmentId = "glow-hydrofacial" | "glow-hydration" | "winterberry-aox" | "pigment-control-peel" | "fotona-2d-laser-facial" | "fotona-4d-facelift" | "fotona-neck-lift" | "ipl-photofacial" | "mens-laser-grooming"`
  - `interface MenuItem { id: TreatmentId; name: string; family: "facial" | "peel" | "laser-facial" | "lifting" | "add-on"; unitPrice: number /*cents*/; sessions: number; paidSessions: number; timing: "before-christmas" | "from-january"; blurb: string }`
  - `const GLOW_MENU: readonly MenuItem[]`, `const ANNUAL_RESET = { name: "SKIN Annual Reset", price: 129900, blurb: "The whole year of skin care in one plan" }`
  - `function getMenuItem(id: string): MenuItem | undefined`, `function lineTotal(item: MenuItem): number` (= unitPrice × paidSessions)

Menu rows (name, family, unitPrice, sessions/paidSessions, timing):
Glow HydroFacial, facial, 12900, 1/1, before · Glow Hydration Facial, facial, 9900, 1/1, before · WinterberryAOX Facial (with Celluma LED), facial, 9900, 1/1, before · Pigment Control Peel, peel, 14900, 1/1, before · Fotona 2D Laser Facial, laser-facial, 19900, 1/1, before · Fotona 4D Facelift, lifting, 59900, 3/3, from-january · Fotona Neck Lift, lifting, 39900, 1/1, from-january · IPL Photofacial, add-on, 39900, 4/3, from-january · Men's Laser Grooming, add-on, 49900, 1/1, before.

- [ ] **Step 1: Install and configure** — `npm i pdf-lib && npm i -D vitest`; add the script and config.
- [ ] **Step 2: Write failing tests** in `lib/glow/menu.test.ts`:
  - `lineTotal(getMenuItem("fotona-4d-facelift")!) === 179700`
  - `lineTotal(getMenuItem("ipl-photofacial")!) === 119700`
  - `lineTotal(getMenuItem("pigment-control-peel")!) === 14900`
  - every id in `GLOW_MENU` is unique; `getMenuItem("teen-acne") === undefined`; no item name matches `/teen|lip|botox/i`.
- [ ] **Step 3: Run** `npx vitest run lib/glow/menu.test.ts` → FAIL (module not found).
- [ ] **Step 4: Implement** `lib/glow/menu.ts`.
- [ ] **Step 5: Run** → PASS. Also `npx tsc --noEmit` → no errors.
- [ ] **Step 6: Commit** `feat(glow): Christmas menu data and test runner`.

### Task 2: Plan builder

**Files:**
- Create: `lib/glow/plan.ts`
- Test: `lib/glow/plan.test.ts`

**Interfaces:**
- Consumes: Task 1 `GLOW_MENU`, `getMenuItem`, `lineTotal`, `TreatmentId`.
- Produces:
  - `interface Pick { id: string; reason: string }`
  - `interface PlanLine { id: TreatmentId; name: string; reason: string; sessions: number; paidSessions: number; unitPrice: number; lineTotal: number; isAddOn: boolean }`
  - `interface GlowPlan { beforeChristmas: PlanLine[]; fromJanuary: PlanLine[]; addOns: PlanLine[] /*offered, not yet ticked*/; total: number }`
  - `function buildPlan(picks: Pick[], tickedAddOns: TreatmentId[]): GlowPlan`
  - `function formatUsd(cents: number): string` → `"$1,797"` (no cents when whole dollars)

Rules: drop unknown ids; keep the first of duplicates; sort non-add-on picks into parts by the item's `timing` (never by what the AI said); add-on picks go to `addOns` with the AI's reason; `mens-laser-grooming` and `ipl-photofacial` are always offered in `addOns` (reason "Popular add-on, for you or as a gift" when the AI didn't pick it); if `beforeChristmas` is empty, insert Glow HydroFacial with reason "A quick glow before the holidays"; `total` = sum of `beforeChristmas` + `fromJanuary` line totals + line totals of ticked add-ons.

- [ ] **Step 1: Write failing tests:**
  - `buildPlan([{id:"pigment-control-peel",reason:"r"},{id:"fotona-4d-facelift",reason:"r"}], []).total === 14900 + 179700`
  - same picks with `["ipl-photofacial"]` ticked → total `14900 + 179700 + 119700`
  - `buildPlan([{id:"made-up",reason:"r"},{id:"glow-hydration",reason:"a"},{id:"glow-hydration",reason:"b"}], [])` → `beforeChristmas` has one line, id `glow-hydration`, reason `"a"`
  - `buildPlan([{id:"fotona-neck-lift",reason:"r"}], []).beforeChristmas[0].id === "glow-hydrofacial"`
  - `addOns` ids always include `mens-laser-grooming` and `ipl-photofacial`
  - `formatUsd(179700) === "$1,797"`, `formatUsd(12950) === "$129.50"`
- [ ] **Step 2: Run** `npx vitest run lib/glow/plan.test.ts` → FAIL.
- [ ] **Step 3: Implement** `lib/glow/plan.ts`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(glow): build priced plan from AI picks`.

### Task 3: AI prompt and response schema

**Files:**
- Create: `lib/glow/prompt.ts`, `lib/glow/schema.ts`
- Test: `lib/glow/schema.test.ts`

**Interfaces:**
- Consumes: Task 1 `GLOW_MENU`.
- Produces:
  - `interface QuizAnswers { mainConcern: "dark-spots" | "pores-texture" | "dull-dry" | "fine-lines-sagging" | "breakouts"; skinFeel: "oily" | "dry" | "combination" | "sensitive"; ageBand: "18-29" | "30-39" | "40-49" | "50+" }`
  - `function buildGlowPrompt(mode: "photo" | "answers", answers?: QuizAnswers): string`
  - `const glowAnalysisSchema` (zod) and `type GlowAnalysis = { skinType: string; estimatedAgeRange: string; overallSummary: string; dimensions: SkinDimension[] /*existing type, length 5*/; picks: Pick[] /*1–5*/ }`

Prompt content: the 5 existing dimensions (photo mode) or "infer the 5 dimensions from the answers, say they are based on answers" (answers mode); the menu listed as `id — name — what it is best for` generated from `GLOW_MENU`; mapping rules from the spec (pigmentation → peel, pores/texture/dull/dry → facial, sagging/jawline → Fotona 4D, overall renewal/sun damage → Fotona 2D, acne/congestion → WinterberryAOX or Pigment Control Peel, Neck Lift only if jawline or neck laxity is seen or reported); pick 2–4 items, at least one before-Christmas item, return ids only from the list; warm tone; no banned words; JSON only. Ask for `picks: [{ id, reason }]` with the reason in one sentence addressed to the visitor.

- [ ] **Step 1: Write failing tests:** `glowAnalysisSchema.safeParse(validSample).success === true`; a sample with `picks: []` fails; a sample with 4 dimensions fails; `buildGlowPrompt("photo")` contains every `GLOW_MENU` id and does not match `/teen|lip filler|botox/i`; `buildGlowPrompt("answers", {mainConcern:"dark-spots",skinFeel:"dry",ageBand:"40-49"})` contains `"dark-spots"` and `"40-49"`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(glow): Opus 5.5 prompt and schema with menu ids`.

### Task 4: Analyze route (photo or answers)

**Files:**
- Modify: `app/api/analyze/route.ts`
- Create: `app/api/analyze/route.test.ts`
- Modify: `vercel.json` → add `"functions": { "app/api/analyze/route.ts": { "maxDuration": 60 } }`

**Interfaces:**
- Consumes: Task 3 `buildGlowPrompt`, `glowAnalysisSchema`, `QuizAnswers`.
- Produces: `POST /api/analyze` body `{ imageDataUrl?: string; answers?: QuizAnswers }` → `200 { result: GlowAnalysis }` | `400` (neither given / bad image) | `500 { error }`. Model `claude-opus-5-5`, `max_tokens` 2048. Answers mode sends text only.

- [ ] **Step 1: Write failing tests** (mock `@anthropic-ai/sdk` with `vi.mock`): `analyze accepts answers without image` → 200 and the mock was called with `model: "claude-opus-5-5"` and no image block; `{}` → 400; mock returning invalid JSON → 500.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(glow): analyze route on Opus 5.5 with no-photo answers`.

### Task 5: Plan PDF

**Files:**
- Create: `lib/glow/pdf.ts`, `app/api/plan-pdf/route.ts`
- Test: `lib/glow/pdf.test.ts`

**Interfaces:**
- Consumes: Task 2 `GlowPlan`, `formatUsd`; Task 1 `ANNUAL_RESET`.
- Produces:
  - `async function renderPlanPdf(input: { firstName: string; plan: GlowPlan; summary: string; createdAt: Date }): Promise<Uint8Array>` — one Letter page: "Your Christmas Glow Plan", name, date, summary, "Before Christmas" lines, "From January" lines, ticked add-ons, total, Annual Reset option, the price-hold line, the disclaimer, clinic name, address "8951 Collin McKinney Pkwy, Suite 1202, McKinney, TX 75070", phone "(214) 935-9697".
  - `POST /api/plan-pdf` (form field `payload` = JSON of `{ firstName, picks, tickedAddOns, summary }`) → rebuilds the plan with `buildPlan` (never trusts client prices) → `application/pdf`, `Content-Disposition: inline; filename="christmas-glow-plan.pdf"`.

- [ ] **Step 1: Write failing tests:** `renderPlanPdf` bytes start with `%PDF`; the route returns `content-type` `application/pdf` and a disposition starting `inline`; with `renderPlanPdf` mocked, a payload carrying a forged `total: 1` still calls it with `plan.total === 194600` for picks peel + Fotona 4D (prices come only from `buildPlan`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(glow): downloadable plan PDF`.

### Task 6: GHL calendar client and routes

**Files:**
- Create: `lib/ghl-calendar.ts`, `app/api/slots/route.ts`, `app/api/book/route.ts`
- Test: `lib/ghl-calendar.test.ts`, `app/api/book/route.test.ts`

**Interfaces:**
- Env: `GHL_API_KEY`, `GHL_LOCATION_ID`, new `GHL_CONSULT_CALENDAR_ID`, new `GHL_CONSULT_MINUTES` (default 30).
- Produces:
  - `async function getFreeSlots(fromMs: number, toMs: number): Promise<string[]>` — `GET https://services.leadconnectorhq.com/calendars/{id}/free-slots?startDate&endDate&timezone=America/Chicago`, header `Version: 2021-04-15`; flattens `{ "YYYY-MM-DD": { slots: string[] } }` (ignore non-date keys like `traceId`) into ISO strings, sorted; returns `[]` on any error.
  - `async function upsertContact(lead: LeadData, tags: string[]): Promise<string>` — `POST /contacts/upsert` (Version `2021-07-28`), returns contact id.
  - `async function createAppointment(contactId: string, startIso: string, title: string): Promise<{ ok: true; id: string } | { ok: false; slotTaken: boolean }>` — `POST /calendars/events/appointments` with `calendarId, locationId, contactId, startTime, endTime (= start + GHL_CONSULT_MINUTES), title, appointmentStatus: "confirmed"`; never sets `ignoreFreeSlotValidation`. A 4xx whose body mentions slot availability → `slotTaken: true`.
  - `async function addNote(contactId: string, body: string): Promise<void>`
  - `GET /api/slots` → `{ slots: string[] }` for now → now + 14 days.
  - `POST /api/book` body `{ startTime: string; lead: LeadData; picks: Pick[]; tickedAddOns: TreatmentId[]; summary: string }` → `200 { ok: true }` | `409 { error: "slot-taken" }` | `400` (missing fields / startTime in the past) | `502`. Contact tags `["christmas-glow-2026", "online-consultation-booked"]`; appointment title `"Christmas Glow – Free Online Consultation"`; note = plain-text plan (lines, total, summary) built from `buildPlan`.

- [ ] **Step 1: Write failing tests** with a mocked `fetch`:
  - `getFreeSlots` flattens two dates and ignores `traceId`; returns `[]` when fetch rejects (`slots returns empty list on GHL error`)
  - `createAppointment` sends `endTime` 30 minutes after `startTime` and no `ignoreFreeSlotValidation`
  - `book returns 409 when GHL rejects the slot`; `book returns 400 for a past startTime`; on success the note body contains `"$1,797"` for a Fotona 4D pick.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(glow): GHL free slots and appointment booking`.

### Task 7: Screens — questions, plan, booking

**Files:**
- Modify: `lib/types.ts` (Screen adds `"questions"`; `AppState` drops membership fields, adds `answers: QuizAnswers | null`, `glow: GlowAnalysis | null`, `tickedAddOns: TreatmentId[]`, `booking: { startTime: string } | null`), `lib/store.tsx` (matching actions `SET_ANSWERS`, `SET_GLOW`, `TOGGLE_ADD_ON`, `SET_BOOKING`; remove membership actions)
- Create: `components/screens/QuestionsScreen.tsx`, `components/screens/PlanScreen.tsx`, `components/glow/BookingPicker.tsx`, `lib/glow/time.ts` (+ `lib/glow/time.test.ts`)
- Modify: `app/page.tsx` (route `questions`, `results` → `PlanScreen`), `components/screens/CaptureScreen.tsx` (the existing skip link goes to `questions`), `components/screens/AnalyzingScreen.tsx` (sends `answers` when there is no image, stores `glow`)
- Delete: `components/MembershipPopup.tsx`, `components/screens/ResultsScreen.tsx`

**Interfaces:**
- Consumes: Tasks 2, 5, 6.
- Produces: `function groupSlotsByDay(isoSlots: string[]): { dayLabel: string /*"Tue, Dec 9"*/; slots: { iso: string; timeLabel: string /*"10:30 AM"*/ }[] }[]` in `America/Chicago`.

Behaviour:
- QuestionsScreen: 3 single-tap questions (main concern, skin feel, age band), then `analyzing`.
- PlanScreen (after the existing gate form): skin read (summary + 5 dimension pills, "based on your answers" when no photo), "Your Christmas Glow Plan" in two parts with prices, add-on toggles, live total, Annual Reset as "or do the whole year: $1,299", price-hold line, disclaimer, trust strip (reuse existing trust components), **Download my plan (PDF)** (hidden form POST to `/api/plan-pdf`, `target="_blank"`), then BookingPicker.
- BookingPicker: loads `/api/slots`; day chips (first day with slots preselected); click a time (click 1) → button "Book Tue, Dec 9 at 10:30 AM CT" (click 2) → `POST /api/book`. On 200: success panel "You're booked for … We'll send the video link by text and email." and `fbq("track","Schedule")`. On 409: message "That time was just taken, pick another" and reload slots. No slots or error: "Our online diary is full right now, we'll text you to arrange a time."

- [ ] **Step 1: Write failing tests** for `groupSlotsByDay`: `"2026-12-09T10:30:00-06:00"` → day `"Tue, Dec 9"`, time `"10:30 AM"`; a UTC slot `"2026-12-09T16:00:00Z"` → `"10:00 AM"`; slots on two days → two groups in date order.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `lib/glow/time.ts`, then the screens, store and router.
- [ ] **Step 4: Run** `npm test` → PASS; `npx tsc --noEmit` → no errors; `npm run build` → succeeds (then `git checkout public/sw.js public/workbox-*.js` — the build rewrites them).
- [ ] **Step 5: Commit** `feat(glow): questions, plan and two-click booking screens`.

### Task 8: Christmas copy, lead payload, branding

**Files:**
- Modify: `components/screens/LandingScreen.tsx` (headline "Get your Christmas Glow Plan", sub "A 60-second skin scan builds your personal plan with Christmas prices. Then book a free online consultation.", steps "01 Skin scan · 02 Your Christmas Glow Plan · 03 Free online consultation"), `app/layout.tsx` (title "Christmas Glow Plan | SKIN Med Spa & Laser McKinney"), `app/api/leads/route.ts` (send `source: "Christmas Glow Plan App"`, plan lines and total from `buildPlan`, `answers` when no photo; drop facial `recommendation_*` fields), `components/screens/GateScreen.tsx` (button "Unlock my Christmas Glow Plan"; send `glow` instead of `analysisResult`)
- Test: `app/api/leads/route.test.ts`

- [ ] **Step 1: Write failing test:** the webhook payload (mock `fetch`) has `source === "Christmas Glow Plan App"`, `plan_total === "$1,946"` for picks peel + Fotona 4D, and a `planSummary` string containing "Before Christmas" and "From January".
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the route and the copy changes.
- [ ] **Step 4: Run** `npm test` → PASS; grep the repo for banned words: `grep -rniE "guarantee|proven|\bcure\b|botox|membership" app components lib` → no hits outside the disclaimer.
- [ ] **Step 5: Commit** `feat(glow): Christmas copy and plan in the GHL lead`.

### Task 9: Local end-to-end check and owner gates

- [ ] **Step 1: Read-only GHL check** with the dev env values: `GET /calendars/?locationId=…` lists calendars; report the online-consultation calendar's name, id and slot length to the owner; `GET /api/slots` on localhost returns real times. No appointment is created.
- [ ] **Step 2: Playwright run on localhost** (phone viewport 390×844) with `/api/book` mocked: photo path (upload a test face image) and no-photo path both reach the plan, toggles change the total, PDF opens with correct prices, two clicks reach the success panel, a mocked 409 shows the retry message. Screenshots to the scratchpad.
- [ ] **Step 3: Ask the owner** before any of: one real test booking in the GHL calendar (then cancel it), pushing the branch, creating the Vercel project + env (`GHL_CONSULT_CALENDAR_ID`, `GHL_CONSULT_MINUTES`, its own `GHL_WEBHOOK_URL`), the `glow.skinmedspas.com` DNS record in Hostinger, the GHL workflow.
