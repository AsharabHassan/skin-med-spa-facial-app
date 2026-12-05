import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
vi.stubGlobal("fetch", fetchMock);

const dim = (id: number) => ({ id, name: `D${id}`, concern: "c", severity: "mild", highlightAreas: [] });
const glow = {
  skinType: "dry",
  estimatedAgeRange: "40s",
  overallSummary: "Lovely skin.",
  dimensions: [1, 2, 3, 4, 5].map(dim),
  picks: [{ id: "pigment-control-peel", reason: "r" }, { id: "fotona-4d-facelift", reason: "r" }],
};
const req = (b: unknown) => new Request("http://x/api/leads", { method: "POST", body: JSON.stringify(b) }) as any;

beforeEach(() => {
  fetchMock.mockClear();
  process.env.GHL_WEBHOOK_URL = "https://hook.example/x";
});

describe("POST /api/leads", () => {
  it("sends the priced Christmas Glow Plan to the webhook", async () => {
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: true, glow }));
    const payload = JSON.parse((fetchMock.mock.calls[0] as any)[1].body);
    expect(payload.source).toBe("Christmas Glow Plan App");
    expect(payload.plan_total).toBe("$1,946");
    expect(payload.planSummary).toContain("Before Christmas");
    expect(payload.planSummary).toContain("From January");
    expect(payload).not.toHaveProperty("recommendation_1_name");
  });

  it("marks a no-photo lead with the visitor's answers", async () => {
    const answers = { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" };
    await POST(req({ firstName: "Ana", lastName: "L", email: "a@b.co", phone: "1", marketingConsent: false, glow, answers }));
    const payload = JSON.parse((fetchMock.mock.calls[0] as any)[1].body);
    expect(payload.scanCompleted).toBe(false);
    expect(payload.quiz_main_concern).toBe("dark-spots");
  });
});
