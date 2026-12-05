import { describe, it, expect, vi, beforeEach } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
  },
}));

import { POST } from "./route";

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
  beforeEach(() => create.mockReset());

  it("analyze accepts answers without image", async () => {
    create.mockResolvedValue({ content: [{ type: "text", text: goodJson }] });
    const res = await POST(req({ answers: { mainConcern: "dark-spots", skinFeel: "dry", ageBand: "40-49" } }));
    expect(res.status).toBe(200);
    const args = create.mock.calls[0][0];
    expect(args.model).toBe("claude-opus-5-5");
    expect(JSON.stringify(args.messages)).not.toContain('"type":"image"');
    expect((await res.json()).result.picks[0].id).toBe("pigment-control-peel");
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
