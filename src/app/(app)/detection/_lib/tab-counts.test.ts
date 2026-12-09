import { describe, expect, it } from "vitest";

import { settleTabCount, type TabCountMemory } from "./tab-counts";

describe("settleTabCount", () => {
  it("shows the live count", () => {
    const memory: TabCountMemory = {};
    expect(settleTabCount(memory, "events", "scope-a", 411)).toBe(411);
  });

  it("shows nothing before the first count arrives", () => {
    const memory: TabCountMemory = {};
    expect(settleTabCount(memory, "events", "scope-a", null)).toBeNull();
  });

  it("keeps the last count while the source loads after a tab switch", () => {
    const memory: TabCountMemory = {};
    settleTabCount(memory, "events", "scope-a", 411);
    expect(settleTabCount(memory, "events", "scope-a", null)).toBe(411);
  });

  it("does not show a count from another filter scope", () => {
    const memory: TabCountMemory = {};
    settleTabCount(memory, "events", "scope-a", 411);
    expect(settleTabCount(memory, "events", "scope-b", null)).toBeNull();
  });

  it("keeps a live zero", () => {
    const memory: TabCountMemory = {};
    expect(settleTabCount(memory, "alerts", "scope-a", 0)).toBe(0);
    expect(settleTabCount(memory, "alerts", "scope-a", null)).toBe(0);
  });

  it("remembers each tab on its own", () => {
    const memory: TabCountMemory = {};
    settleTabCount(memory, "alerts", "scope-a", 183);
    settleTabCount(memory, "events", "scope-a", 411);
    expect(settleTabCount(memory, "alerts", "scope-a", null)).toBe(183);
    expect(settleTabCount(memory, "signals", "scope-a", null)).toBeNull();
  });
});
