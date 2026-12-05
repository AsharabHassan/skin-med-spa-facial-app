import { describe, it, expect, vi, beforeEach } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
  },
}));

import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";

const dim = (id: number) => ({ id, name: `D${id}`, concern: "c", severity: "mild", highlightAreas: [] });
const goodJson = JSON.stringify({
  skinType: "dry",
  estimatedAgeRange: "40s",
  overallSummary: "s",
  dimensions: [1, 2, 3, 4, 5].map(dim),
  picks: [{ id: "pigment-control-peel", reason: "r" }],
});
const req = (body: unknown) =>
  new Request("http://x/api/analyze", { method: "POST", body: JSON.stringify(body) }) as any;

describe("POST /api/analyze", () => {
  beforeEach(() => {
    create.mockReset();
    resetRateLimits();
  });

  it("analyze accepts answers without image", async () => {
    create.mockResolvedValue({ content: [{ type: "text", text: goodJson }] });
    const res = await POST(req({ answers: { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" } }));
    expect(res.status).toBe(200);
    const args = create.mock.calls[0][0];
    expect(args.model).toBe("claude-opus-5-5");
    expect(JSON.stringify(args.messages)).not.toContain('"type":"image"');
    expect((await res.json()).result.picks[0].id).toBe("pigment-control-peel");
  });

  it("applies the copy guard to the essential and ultimate packages", async () => {
    const json = JSON.parse(goodJson);
    json.essential = [{ id: "pigment-control-peel", reason: "Guaranteed results." }];
    json.ultimate = [{ id: "ipl-photofacial", reason: "Clear by Christmas." }];
    create.mockResolvedValue({ content: [{ type: "text", text: JSON.stringify(json) }] });
    const res = await POST(req({ answers: { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" } }));
    const { result } = await res.json();
    expect(result.essential[0].reason).not.toMatch(/guarantee/i);
    expect(result.ultimate[0].reason).not.toMatch(/christmas/i);
  });

  it("returns 400 when neither photo nor answers are sent", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("returns 500 when the model returns non-JSON", async () => {
    create.mockResolvedValue({ content: [{ type: "text", text: "sorry" }] });
    const res = await POST(req({ imageDataUrl: "data:image/jpeg;base64,AAAA" }));
    expect(res.status).toBe(500);
  });
});

describe("POST /api/analyze limits", () => {
  it("limits repeated scans from one address", async () => {
    create.mockResolvedValue({ content: [{ type: "text", text: goodJson }] });
    const fromIp = () =>
      new Request("http://x/api/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": "8.8.8.8" },
        body: JSON.stringify({ answers: { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" } }),
      }) as any;
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await POST(fromIp())).status);
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
