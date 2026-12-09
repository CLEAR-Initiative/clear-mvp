import { describe, expect, it } from "vitest";
import { pickLevel } from "./level-rule";

const rows = (level: number, count: number, value: number | null = 0.3) =>
  Array.from({ length: count }, (_, i) => ({ locationId: `l${level}-${i}`, level, value }));

describe("pickLevel", () => {
  it("draws at L1 when only a few districts have values (Afghanistan IPC)", () => {
    expect(pickLevel([...rows(1, 34), ...rows(2, 31)], { 1: 34, 2: 401 })).toBe(1);
  });

  it("draws at L2 when most districts have values (Sudan IPC)", () => {
    expect(pickLevel([...rows(1, 18), ...rows(2, 189)], { 1: 18, 2: 189 })).toBe(2);
  });

  it("accepts exactly half the units", () => {
    expect(pickLevel(rows(2, 50), { 1: 10, 2: 100 })).toBe(2);
    expect(pickLevel(rows(2, 49), { 1: 10, 2: 100 })).toBeNull();
  });

  it("does not count rows with no value", () => {
    expect(pickLevel([...rows(2, 100, null), ...rows(1, 10)], { 1: 10, 2: 100 })).toBe(1);
  });
});
