import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { buildGlowPrompt } from "@/lib/glow/prompt";
import { glowAnalysisSchema, quizAnswersSchema } from "@/lib/glow/schema";
import { guardPicks } from "@/lib/glow/guard";
import { allow, clientIp } from "@/lib/rate-limit";

const MODEL = "claude-opus-5-5";
const MAX_BASE64_BYTES = 5 * 1024 * 1024;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

type ImageMedia = "image/jpeg" | "image/png" | "image/webp";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  if (!allow(`analyze:${clientIp(req)}`, 10, 60 * 60 * 1000)) {
    return fail(429, "Too many scans from this connection. Please try again later.");
  }
  try {
    const { imageDataUrl, answers } = await req.json();

    let content: Anthropic.MessageParam["content"];

    if (typeof imageDataUrl === "string" && imageDataUrl.startsWith("data:image/")) {
      const base64 = imageDataUrl.split(",")[1] ?? "";
      if (base64.length > MAX_BASE64_BYTES) return fail(413, "Image too large. Please use a smaller photo.");
      const mediaType = imageDataUrl.split(";")[0].split(":")[1] as ImageMedia;
      content = [
        { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
        { type: "text", text: buildGlowPrompt("photo") },
      ];
    } else {
      const parsedAnswers = quizAnswersSchema.safeParse(answers);
      if (!parsedAnswers.success) return fail(400, "Send a photo or answer the questions.");
      content = [{ type: "text", text: buildGlowPrompt("answers", parsedAnswers.data) }];
    }

    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 3500,
      messages: [{ role: "user", content }],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    const cleaned = (textBlock && "text" in textBlock ? textBlock.text : "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.error("Model returned non-JSON:", cleaned.slice(0, 200));
      return fail(500, "Analysis failed. Please try again.");
    }

    const result = glowAnalysisSchema.safeParse(parsed);
    if (!result.success) {
      console.error("Model response failed schema validation:", result.error);
      return fail(500, "Analysis failed. Please try again.");
    }

    const r = result.data;
    return NextResponse.json({
      result: {
        ...r,
        picks: guardPicks(r.picks),
        ...(r.essential && { essential: guardPicks(r.essential) }),
        ...(r.ultimate && { ultimate: guardPicks(r.ultimate) }),
      },
    });
  } catch (error) {
    console.error("Analysis error:", error);
    return fail(500, "Analysis failed. Please try again.");
  }
}
