// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionLookup } from "~/server/session";

const getSessionUser = vi.fn<(cookie: string | null) => Promise<SessionLookup>>();
vi.mock("~/server/session", () => ({ getSessionUser }));

const notionFetch = vi.fn<typeof fetch>();

async function loadPost() {
  vi.resetModules();
  process.env.NOTION_TOKEN = "test-notion-token";
  process.env.NOTION_FEEDBACK_DB_ID = "test-db";
  return (await import("./route")).POST;
}

function request(body: unknown, cookie: string | null = "session=abc"): Request {
  return new Request("http://localhost/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body),
  });
}

const VALID = {
  type: "Bug",
  message: "The map does not load",
  pageUrl: "https://app.clearinitiative.io/map",
};

beforeEach(() => {
  getSessionUser.mockReset();
  notionFetch.mockReset();
  notionFetch.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", notionFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/feedback", () => {
  it("refuses a caller with no session and never calls Notion", async () => {
    getSessionUser.mockResolvedValue({ status: "unauthenticated" });
    const POST = await loadPost();
    const res = await POST(request(VALID, null));
    expect(res.status).toBe(401);
    expect(notionFetch).not.toHaveBeenCalled();
  });

  it("fails closed when the auth service is unavailable", async () => {
    getSessionUser.mockResolvedValue({ status: "unavailable" });
    const POST = await loadPost();
    const res = await POST(request(VALID));
    expect(res.status).toBe(503);
    expect(notionFetch).not.toHaveBeenCalled();
  });

  it("records the session's email, not one from the request body", async () => {
    getSessionUser.mockResolvedValue({
      status: "authenticated",
      user: { id: "u1", role: "member", email: "real@example.org" },
    });
    const POST = await loadPost();
    const res = await POST(request({ ...VALID, userEmail: "spoofed@example.org" }));
    expect(res.status).toBe(200);
    const sent = JSON.parse(String(notionFetch.mock.calls[0]?.[1]?.body)) as {
      properties: { User: { rich_text: { text: { content: string } }[] } };
    };
    expect(sent.properties.User.rich_text[0]?.text.content).toBe("real@example.org");
  });

  it("rejects an invalid payload without calling Notion", async () => {
    getSessionUser.mockResolvedValue({ status: "authenticated", user: { id: "u1", role: "member" } });
    const POST = await loadPost();
    const res = await POST(request({ ...VALID, type: "Spam" }));
    expect(res.status).toBe(400);
    expect(notionFetch).not.toHaveBeenCalled();
  });

  it("clips a very long console line instead of rejecting the report", async () => {
    getSessionUser.mockResolvedValue({ status: "authenticated", user: { id: "u1", role: "member" } });
    const POST = await loadPost();
    const res = await POST(request({ ...VALID, type: "Bug", consoleLogs: ["x".repeat(20_000), "short"] }));
    expect(res.status).toBe(200);
    const sent = JSON.parse(String(notionFetch.mock.calls[0]?.[1]?.body)) as {
      children: { code?: { rich_text: { text: { content: string } }[] } }[];
    };
    const logged = (sent.children[1]?.code?.rich_text ?? []).map((r) => r.text.content).join("");
    expect(logged).toBe(`${"x".repeat(5_000)}\nshort`);
  });

  it("refuses a body over 1 MB with 413 and never calls Notion", async () => {
    getSessionUser.mockResolvedValue({ status: "authenticated", user: { id: "u1", role: "member" } });
    const POST = await loadPost();
    const res = await POST(request({ ...VALID, message: "x".repeat(1_100_000) }));
    expect(res.status).toBe(413);
    expect(notionFetch).not.toHaveBeenCalled();
  });

  it("does not echo Notion's error body to the browser", async () => {
    getSessionUser.mockResolvedValue({ status: "authenticated", user: { id: "u1", role: "member" } });
    notionFetch.mockResolvedValue(new Response("internal notion detail", { status: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const POST = await loadPost();
    const res = await POST(request(VALID));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("internal notion detail");
  });
});
