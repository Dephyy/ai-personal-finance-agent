import { describe, it, expect } from "vitest";

// Pure heuristics tested without a database by replicating the core logic.

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function inferPeriodicity(intervalDays: number): "weekly" | "monthly" | "quarterly" | "unknown" {
  if (intervalDays >= 5 && intervalDays <= 9) return "weekly";
  if (intervalDays >= 25 && intervalDays <= 36) return "monthly";
  if (intervalDays >= 80 && intervalDays <= 100) return "quarterly";
  return "unknown";
}
function dayDiff(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

describe("bill detection heuristics", () => {
  it("infers monthly periodicity from ~30 day gaps", () => {
    expect(inferPeriodicity(30)).toBe("monthly");
    expect(inferPeriodicity(31)).toBe("monthly");
  });
  it("infers weekly from ~7 day gaps", () => {
    expect(inferPeriodicity(7)).toBe("weekly");
  });
  it("returns unknown for irregular gaps", () => {
    expect(inferPeriodicity(15)).toBe("unknown");
  });
  it("median handles even/odd lengths", () => {
    expect(median([10, 20, 30])).toBe(20);
    expect(median([10, 20])).toBe(15);
  });
  it("dayDiff computes positive gap", () => {
    const a = new Date("2026-03-01");
    const b = new Date("2026-02-01");
    expect(dayDiff(a, b)).toBe(28);
  });
});
