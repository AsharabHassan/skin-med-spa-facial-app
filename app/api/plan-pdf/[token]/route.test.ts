import { describe, it, expect, beforeEach } from "vitest";
import { GET } from "./route";
import { sealPlan } from "@/lib/glow/plan-link";

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "test-secret-one";
});

const call = (token: string) => GET(new Request("http://x/api/plan-pdf/" + token) as any, { params: { token } });

describe("GET /api/plan-pdf/[token]", () => {
  it("serves the plan PDF from an emailed link", async () => {
    const token = sealPlan({ firstName: "Ana", picks: [{ id: "glow-hydrofacial", reason: "Glow." }], tickedAddOns: [], summary: "s" });
    const res = await call(token);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
  });
  it("returns 404 for a bad link", async () => {
    const res = await call("nope");
    expect(res.status).toBe(404);
  });
});
