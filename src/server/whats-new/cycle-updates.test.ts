import { describe, expect, it, vi } from "vitest";
import { fetchCycleUpdates, parseCycleUpdates } from "./cycle-updates";

const DOC = {
  _id: "cu-17",
  title: "Cycle 17",
  startsOn: "2026-11-03",
  endsOn: "2026-11-14",
  intro: "Faster maps and clearer locations.",
  items: [
    {
      _key: "a",
      title: "Location challenges",
      body: "You can now challenge a signal's location.",
      href: "/detection",
      imageUrl: "https://cdn.sanity.io/images/gkt5ajwz/app/abc-800x600.png",
      imageAlt: "The challenge dialog",
    },
  ],
};

describe("parseCycleUpdates", () => {
  it("maps a Sanity document to a Cycle update", () => {
    expect(parseCycleUpdates([DOC])).toEqual([
      {
        id: "cu-17",
        title: "Cycle 17",
        startsOn: "2026-11-03",
        endsOn: "2026-11-14",
        intro: "Faster maps and clearer locations.",
        items: [
          {
            key: "a",
            title: "Location challenges",
            body: "You can now challenge a signal's location.",
            href: "/detection",
            image: { url: "https://cdn.sanity.io/images/gkt5ajwz/app/abc-800x600.png", alt: "The challenge dialog" },
          },
        ],
      },
    ]);
  });

  it("sorts newest Cycle first by end date", () => {
    const older = { ...DOC, _id: "cu-16", title: "Cycle 16", startsOn: "2026-10-20", endsOn: "2026-10-31" };
    expect(parseCycleUpdates([older, DOC]).map((u) => u.id)).toEqual(["cu-17", "cu-16"]);
  });

  it("drops documents without a title or end date, and items without a title", () => {
    const parsed = parseCycleUpdates([
      { ...DOC, _id: "no-title", title: "" },
      { ...DOC, _id: "no-end", endsOn: null },
      { ...DOC, items: [{ _key: "x", title: " ", body: "orphan" }, ...DOC.items] },
      "garbage",
    ]);
    expect(parsed.map((u) => u.id)).toEqual(["cu-17"]);
    expect(parsed[0]!.items.map((i) => i.key)).toEqual(["a"]);
  });

  it("keeps only in-app links", () => {
    const hrefs = ["https://evil.example/x", "//evil.example", "javascript:alert(1)", "detection", "/map?x=1"];
    const parsed = parseCycleUpdates([
      { ...DOC, items: hrefs.map((href, n) => ({ _key: String(n), title: `Item ${n}`, href })) },
    ]);
    expect(parsed[0]!.items.map((i) => i.href)).toEqual([null, null, null, null, "/map?x=1"]);
  });

  it("rejects links a browser would read as another origin", () => {
    const hrefs = ["/\t/outside.example", "/\\outside.example", "/\n/outside.example", "/%2F/ok", "/detection#x", "/a/..//outside.example"];
    const parsed = parseCycleUpdates([
      { ...DOC, items: hrefs.map((href, n) => ({ _key: String(n), title: `Item ${n}`, href })) },
    ]);
    expect(parsed[0]!.items.map((i) => i.href)).toEqual([null, null, null, "/%2F/ok", "/detection#x", null]);
  });

  it("drops documents with a malformed end date, and a start date that is malformed or after the end", () => {
    const parsed = parseCycleUpdates([
      { ...DOC, _id: "bad-end", endsOn: "14 Nov 2026" },
      { ...DOC, _id: "impossible-end", endsOn: "2026-02-30" },
      { ...DOC, _id: "reversed", startsOn: "2026-11-20" },
      { ...DOC, _id: "bad-start", startsOn: "soon", endsOn: "2026-10-01" },
    ]);
    expect(parsed.map((u) => [u.id, u.startsOn])).toEqual([
      ["reversed", null],
      ["bad-start", null],
    ]);
  });

  it("keeps only Sanity CDN images", () => {
    const parsed = parseCycleUpdates([
      { ...DOC, items: [{ _key: "a", title: "A", imageUrl: "https://tracker.example/pixel.png" }] },
    ]);
    expect(parsed[0]!.items[0]!.image).toBeNull();
  });

  it("returns an empty list for a non-array result", () => {
    expect(parseCycleUpdates(null)).toEqual([]);
  });
});

describe("fetchCycleUpdates", () => {
  const config = { projectId: "gkt5ajwz", dataset: "app", token: "sk-read" };

  it("queries the private dataset with the read token, excluding drafts", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ result: [DOC] })));
    const updates = await fetchCycleUpdates(config, fetchFn);

    expect(updates.map((u) => u.id)).toEqual(["cu-17"]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://gkt5ajwz.api.sanity.io");
    expect(parsed.pathname).toMatch(/\/data\/query\/app$/);
    expect(parsed.searchParams.get("query")).toContain('_type == "cycleUpdate"');
    expect(parsed.searchParams.get("query")).toContain('!(_id in path("drafts.**"))');
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer sk-read");
  });

  it("returns no updates without calling Sanity when it is not configured", async () => {
    const fetchFn = vi.fn();
    expect(await fetchCycleUpdates({ ...config, token: "" }, fetchFn)).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("throws when Sanity answers with an error status", async () => {
    const fetchFn = vi.fn(async () => new Response("nope", { status: 401 }));
    await expect(fetchCycleUpdates(config, fetchFn)).rejects.toThrow(/401/);
  });
});
