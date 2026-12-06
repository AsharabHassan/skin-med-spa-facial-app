import { describe, it, expect, beforeEach } from "vitest";
import { POST } from "./route";
import { sealResume } from "@/lib/glow/plan-link";

const glow = { skinType: "dry", estimatedAgeRange: "40s", overallSummary: "s", dimensions: [], picks: [{ id: "pigment-control-peel", reason: "r" }] } as any;
const lead = { firstName: "Ana", lastName: "Lopez", email: "ana@example.com", phone: "+12145550100", marketingConsent: true };
const req = (b: unknown) => new Request("http://x/api/plan-resume", { method: "POST", body: JSON.stringify(b) }) as any;

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "s";
});

describe("POST /api/plan-resume", () => {
  it("opens a visitor's plan from the link in their email", async () => {
    const res = await POST(req({ token: sealResume({ glow, lead }) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ glow, lead });
  });

  it("rejects a bad link", async () => {
    const res = await POST(req({ token: "nope" }));
    expect(res.status).toBe(404);
  });
});
