import { describe, it, expect, vi } from "vitest";

const { render } = vi.hoisted(() => ({ render: vi.fn(async (_input: any) => new Uint8Array([37, 80, 68, 70])) }));
vi.mock("@/lib/glow/pdf", () => ({ renderPlanPdf: render }));

import { POST } from "./route";

function formReq(payload: unknown) {
  const body = new URLSearchParams({ payload: JSON.stringify(payload) });
  return new Request("http://x/api/plan-pdf", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  }) as any;
}

describe("POST /api/plan-pdf", () => {
  const payload = {
    firstName: "Ana",
    picks: [{ id: "pigment-control-peel", reason: "r" }, { id: "fotona-4d-facelift", reason: "r" }],
    tickedAddOns: [],
    summary: "s",
    total: 1,
  };

  it("returns an inline PDF", async () => {
    const res = await POST(formReq(payload));
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/^inline/);
  });

  it("prices the plan from the menu, ignoring a forged total", async () => {
    await POST(formReq(payload));
    expect((render.mock.calls.at(-1) as any)[0].plan.total).toBe(194600);
  });

  it("returns 400 for a missing payload", async () => {
    const res = await POST(new Request("http://x", { method: "POST", body: new URLSearchParams({}) }) as any);
    expect(res.status).toBe(400);
  });
});
