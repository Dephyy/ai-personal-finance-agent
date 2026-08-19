import { prisma } from "./db";

// ---------------------------------------------------------------------------
// Cash-flow forecast (CITATION-backed)
// Projects daily balance for N days from the latest account balances:
//  - subtract upcoming detected bills on their nextExpectedDate
//  - add expected recurring income (last income amount, monthly)
//  - baseline daily outflow = trailing avg daily expense excluding bills
// Each ForecastPoint records method + rationale + supporting source txn ids.
// ---------------------------------------------------------------------------

export interface ForecastReturn {
  points: { date: string; projectedBalance: number; method: string; rationale: string; sourceTxnIds: string[] }[];
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export async function forecastCashFlow(userId: string, horizonDays = 60): Promise<ForecastReturn> {
  // latest account balances (Account links to User via Item)
  const accounts = await prisma.account.findMany({ where: { item: { userId } } });
  let startBalance = accounts.reduce((s, a) => s + (a.currentBalance ?? 0), 0);

  // If no accounts (seed path), fall back to sum of net transactions so far.
  if (accounts.length === 0) {
    const txns = await prisma.transaction.findMany({ where: { userId } });
    // Plaid sign: positive amount = outflow. Net cash = sum of (-amount).
    startBalance = txns.reduce((s, t) => s - t.amount, 0);
  }

  const bills = await prisma.bill.findMany({ where: { userId, nextExpectedDate: { not: null } } });
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // recurring income: last income txn amount (negative = inflow)
  const incomeCats = await prisma.category.findMany({ where: { userId, kind: "income" } });
  const incomeCatIds = incomeCats.map((c) => c.id);
  const lastIncome = await prisma.transaction.findFirst({
    where: { userId, categoryId: { in: incomeCatIds }, amount: { lt: 0 } },
    orderBy: { date: "desc" },
  });
  const monthlyIncome = lastIncome ? Math.abs(lastIncome.amount) : 0;

  // baseline daily outflow (trailing 30d expenses excluding bills)
  const since = addDays(today, -30);
  const billIds = new Set(bills.flatMap((b) => (Array.isArray(b.sourceTxnIds) ? (b.sourceTxnIds as string[]) : [])));
  const recentTxns = await prisma.transaction.findMany({
    where: { userId, date: { gte: since }, amount: { gt: 0 } },
    orderBy: { date: "asc" },
  });
  const outflowTxns = recentTxns.filter((t) => !billIds.has(t.id));
  const totalOutflow = outflowTxns.reduce((s, t) => s + t.amount, 0);
  const dailyOutflow = recentTxns.length ? totalOutflow / 30 : 0;

  const points: ForecastReturn["points"] = [];
  let balance = startBalance;

  for (let i = 0; i <= horizonDays; i++) {
    const day = addDays(today, i);
    const reasons: string[] = [];
    const sources = new Set<string>();

    if (i > 0) {
      balance -= dailyOutflow;
      reasons.push(`baseline daily outflow ${dailyOutflow.toFixed(2)}`);
    }

    // bills due this day
    for (const b of bills) {
      const due = new Date(b.nextExpectedDate!);
      due.setHours(0, 0, 0, 0);
      if (due.getTime() === day.getTime()) {
        balance -= b.typicalAmount;
        reasons.push(`bill ${b.merchantName} ${b.typicalAmount.toFixed(2)}`);
        for (const id of b.sourceTxnIds as string[]) sources.add(id);
      }
    }

    // income on the 1st of each month (simple heuristic)
    if (monthlyIncome > 0 && day.getDate() === 1 && i > 0) {
      balance += monthlyIncome;
      reasons.push(`recurring income ${monthlyIncome.toFixed(2)}`);
      if (lastIncome) sources.add(lastIncome.id);
    }

    points.push({
      date: day.toISOString().slice(0, 10),
      projectedBalance: Number(balance.toFixed(2)),
      method: "rule",
      rationale: reasons.length ? reasons.join("; ") : "carry-forward (no scheduled events)",
      sourceTxnIds: [...sources],
    });
  }

  // persist (recompute idempotently)
  await prisma.forecastPoint.deleteMany({ where: { userId, method: "rule" } });
  if (points.length) {
    await prisma.forecastPoint.createMany({
      data: points.map((p) => ({
        userId,
        date: new Date(p.date),
        projectedBalance: p.projectedBalance,
        method: "rule",
        rationale: p.rationale,
        sourceTxnIds: p.sourceTxnIds,
      })),
    });
  }

  return { points };
}
