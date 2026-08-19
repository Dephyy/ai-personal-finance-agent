import { describe, it, expect } from "vitest";

// Forecast baseline math, tested without a database.

function project(start: number, dailyOutflow: number, bills: { day: number; amount: number }[], horizon: number) {
  const points: number[] = [];
  let bal = start;
  for (let i = 0; i <= horizon; i++) {
    if (i > 0) bal -= dailyOutflow;
    for (const b of bills) if (b.day === i) bal -= b.amount;
    points.push(Number(bal.toFixed(2)));
  }
  return points;
}

describe("forecast math", () => {
  it("subtracts a monthly bill on its due day", () => {
    const pts = project(1000, 0, [{ day: 30, amount: 100 }], 30);
    expect(pts[29]).toBe(1000);
    expect(pts[30]).toBe(900);
  });
  it("applies daily baseline outflow", () => {
    const pts = project(500, 10, [], 3);
    expect(pts[0]).toBe(500);
    expect(pts[1]).toBe(490);
    expect(pts[3]).toBe(470);
  });
  it("combines baseline + bill", () => {
    const pts = project(500, 5, [{ day: 2, amount: 50 }], 2);
    expect(pts[2]).toBe(500 - 5 - 5 - 50);
  });
});
