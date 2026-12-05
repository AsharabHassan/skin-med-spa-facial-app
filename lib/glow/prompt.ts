import { GLOW_MENU } from "./menu";
import type { QuizAnswers } from "./schema";

const MENU_LINES = GLOW_MENU.map((m) => `- ${m.id} — ${m.name} — ${m.blurb}`).join("\n");

const DIMENSIONS = `1. Texture & Pores
2. Tone & Pigmentation
3. Acne & Congestion
4. Aging & Firmness
5. Hydration & Sensitivity`;

const RULES = `HOW TO MATCH CONCERNS TO TREATMENTS
- Pigmentation, dark spots, uneven tone → pigment-control-peel
- Pores, rough texture, dullness, dryness → a facial (glow-hydrofacial, glow-hydration or winterberry-aox)
- Sagging, soft jawline, loss of lift → fotona-4d-facelift
- Overall renewal, sun damage, texture → fotona-2d-laser-facial
- Breakouts, congestion, redness → winterberry-aox or pigment-control-peel
- fotona-neck-lift ONLY if jawline or neck laxity is seen or reported
- ipl-photofacial is an add-on for sun spots and redness; mens-laser-grooming only if the person appears to be a man

PICKING RULES
- Pick 2 to 4 treatments, best match first, using ONLY the ids in the menu.
- At least one pick must be a quick, no-downtime treatment that can be done before Christmas.
- Each "reason" is one warm sentence spoken to the visitor ("you"), explaining why it suits their skin.
- Never use the words guaranteed, proven, cure or diagnosis. Never be negative or alarming.
- Never say course treatments (fotona-4d-facelift, fotona-neck-lift, ipl-photofacial) give results by Christmas: they start in January.
- Return valid JSON only, no markdown.

THREE PACKAGES
- "picks" is the Recommended package: the pairing you would choose for this person.
- "essential" is the budget package: exactly 1 quick before-Christmas treatment (not an add-on) for their main concern, cheaper than Recommended.
- "ultimate" is the top package: everything in Recommended, plus fotona-2d-laser-facial and a course that starts in January (ipl-photofacial, fotona-4d-facelift or fotona-neck-lift, whichever suits them best). 3 to 6 items.
- Every item in every package has its own one-sentence reason, following the rules above.`;

const OUTPUT = `Return exactly this JSON shape:
{
  "skinType": "oily|dry|combination|normal|sensitive",
  "estimatedAgeRange": "20s|30s|40s|50s|60+",
  "overallSummary": "2-3 warm sentences about their skin and their Christmas glow",
  "dimensions": [
    { "id": 1, "name": "Texture & Pores", "concern": "string or 'No concerns detected'", "severity": "healthy|mild|moderate", "highlightAreas": ["cheeks"] }
    // ...exactly 5 items, ids 1-5, in the order listed above
  ],
  "picks": [ { "id": "menu id", "reason": "one sentence" } ],
  "essential": [ { "id": "menu id", "reason": "one sentence" } ],
  "ultimate": [ { "id": "menu id", "reason": "one sentence" } ]
}`;

export function buildGlowPrompt(mode: "photo" | "answers", answers?: QuizAnswers): string {
  const intro =
    mode === "photo"
      ? `You are a skincare specialist at SKIN Med Spa & Laser in McKinney, Texas. Look at the facial photo and build this person's Christmas Glow Plan.

Assess the skin across these 5 areas (concern, severity, and which face areas show it). For highlightAreas use only these words: forehead, t-zone, nose, under-eyes, cheeks, smile lines, jawline, chin.`
      : `You are a skincare specialist at SKIN Med Spa & Laser in McKinney, Texas. The visitor skipped the photo and answered three questions instead. Build their Christmas Glow Plan from the answers.

Visitor's answers:
- Main concern: ${answers?.mainConcern}
- Skin feels: ${answers?.skinFeel}
- Age band: ${answers?.ageBand}

Infer the 5 areas below from the answers. In each concern say it is based on their answers, and leave highlightAreas empty:`;

  return `${intro}
${DIMENSIONS}

CHRISTMAS MENU (id — name — best for):
${MENU_LINES}

${RULES}

${OUTPUT}`;
}
