import { describe, expect, it } from "vitest";
import { DEFAULT_BASEMAP } from "../constants";
import { DEFAULT_SEVERITY } from "../filters/severity";
import { canonicalQueryFromSearch, isSameSavedView } from "./query";

const params = (query: string) => new URLSearchParams(query);

describe("canonicalQueryFromSearch", () => {
  it("writes every kept param, defaults included", () => {
    const query = params(canonicalQueryFromSearch(params(""), "global"));

    expect(query.get("basemap")).toBe(DEFAULT_BASEMAP);
    expect(query.get("center")).not.toBeNull();
    expect(query.get("zoom")).not.toBeNull();
    expect(query.get("layers")).not.toBeNull();
    expect(query.get("time")).toBe("30d");
    expect(query.get("roads")).toBe("true");
    expect(query.get("labels")).toBe("true");
    expect(query.get("boundaries")).toBe("state");
    expect(query.get("place")).toBe("global");
  });

  it("drops detail and stack", () => {
    const query = params(canonicalQueryFromSearch(params("detail=signal:1&stack=signal:1,event:2&zoom=4"), "global"));

    expect(query.has("detail")).toBe(false);
    expect(query.has("stack")).toBe(false);
    expect(query.get("zoom")).toBe("4");
  });

  it("gives the same string for the same state whatever the param order", () => {
    const a = canonicalQueryFromSearch(params("zoom=4&basemap=satellite&time=7d&crisisType=flood"), "c1");
    const b = canonicalQueryFromSearch(params("crisisType=flood&time=7d&basemap=satellite&zoom=4"), "c1");

    expect(a).toBe(b);
  });

  it("keeps rolling time rolling", () => {
    expect(params(canonicalQueryFromSearch(params("time=7d"), "global")).get("time")).toBe("7d");
  });

  it("writes the working country as place", () => {
    expect(params(canonicalQueryFromSearch(params(""), "country-sudan")).get("place")).toBe("country-sudan");
  });

  it("falls back to the default for a value the parser rejects", () => {
    expect(params(canonicalQueryFromSearch(params("basemap=nope"), "global")).get("basemap")).toBe(DEFAULT_BASEMAP);
  });

  it("writes the default severity, so a later default change does not change a saved view", () => {
    expect(params(canonicalQueryFromSearch(params(""), "global")).get("severity")).toBe(DEFAULT_SEVERITY.join(","));
    expect(canonicalQueryFromSearch(params(`severity=${DEFAULT_SEVERITY.join(",")}`), "global")).toBe(
      canonicalQueryFromSearch(params(""), "global"),
    );
  });
});

describe("isSameSavedView", () => {
  const at = (search: string) => canonicalQueryFromSearch(new URLSearchParams(search), "sd");
  const saved = at("center=30,15&zoom=6&basemap=satellite");

  it("matches after a pan of a few pixels", () => {
    expect(isSameSavedView(saved, at("center=30.1,15.05&zoom=6&basemap=satellite"))).toBe(true);
  });

  it("matches after a small pan across the date line", () => {
    const fiji = at("center=179.99,-17&zoom=6&basemap=satellite");
    expect(isSameSavedView(fiji, at("center=-179.99,-17&zoom=6&basemap=satellite"))).toBe(true);
  });

  it("does not match after a pan across the screen", () => {
    expect(isSameSavedView(saved, at("center=32,15&zoom=6&basemap=satellite"))).toBe(false);
  });

  it("matches within half a zoom level and not beyond", () => {
    expect(isSameSavedView(saved, at("center=30,15&zoom=6.4&basemap=satellite"))).toBe(true);
    expect(isSameSavedView(saved, at("center=30,15&zoom=6.6&basemap=satellite"))).toBe(false);
  });

  it("matches the same crisis types picked in another order", () => {
    const flood = at("center=30,15&zoom=6&basemap=satellite&crisisType=flood,drought");
    expect(isSameSavedView(flood, at("center=30,15&zoom=6&basemap=satellite&crisisType=drought,flood"))).toBe(true);
  });

  it("does not match when anything besides the camera differs", () => {
    expect(isSameSavedView(saved, at("center=30,15&zoom=6&basemap=simple"))).toBe(false);
    expect(isSameSavedView(saved, canonicalQueryFromSearch(new URLSearchParams("center=30,15&zoom=6&basemap=satellite"), "global"))).toBe(false);
  });
});
