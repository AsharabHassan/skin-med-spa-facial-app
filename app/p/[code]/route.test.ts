import { describe, it, expect, beforeEach, vi } from "vitest";
import { GET } from "./route";
import { shortCode } from "@/lib/glow/short-link";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

beforeEach(() => {
  process.env.PLAN_LINK_SECRET = "s";
  process.env.GHL_API_KEY = "k";
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ contact: { customFields: [{ id: "f1", value: "x" }, { id: "f2", value: "https://glow.example/api/plan-pdf/TOKEN1234567890abcdefXYZ" }] } }), { status: 200 })
  );
});

const get = (code: string) => GET(new Request(`https://glow.example/p/${code}`) as any, { params: { code } });

describe("GET /p/[code]", () => {
  it("opens the visitor's own plan from the short link in their email", async () => {
    const res = await get(shortCode("c1abcdefgh"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://glow.example/?plan=TOKEN1234567890abcdefXYZ");
    expect(String(fetchMock.mock.calls[0][0])).toContain("/contacts/c1abcdefgh");
  });

  it("sends a bad or old link to the front page with a notice", async () => {
    const res = await get("nope");
    expect(res.headers.get("location")).toBe("https://glow.example/?plan=expired");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
