import { prisma } from "./db";

// ---------------------------------------------------------------------------
// Recurring bill detection (CITATION-backed)
// Groups expenses by normalized merchant, clusters by occurrence interval +
// stable amount, and emits a Bill with periodicity, nextExpectedDate, and the
// originating transaction ids.
// ---------------------------------------------------------------------------

export interface DetectBillsReturn {
  created: number;
  bills: { merchantName: string; typicalAmount: number; periodicity: string; nextExpectedDate: string | null }[];
}

function normalizeMerchant(name: string | null, merchant: string | null): string {
  const raw = (merchant || name || "").toUpperCase();
  // strip common suffixes / amounts / whitespace
  return raw.replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

function dayDiff(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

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

function nextDate(last: Date, period: string): Date | null {
  if (period === "unknown") return null;
  const d = new Date(last);
  if (period === "weekly") d.setDate(d.getDate() + 7);
  else if (period === "monthly") d.setMonth(d.getMonth() + 1);
  else if (period === "quarterly") d.setMonth(d.getMonth() + 3);
  return d;
}

export async function detectBills(userId: string): Promise<DetectBillsReturn> {
  // Only consider expenses (positive amount per Plaid sign convention) that are categorized but not income/transfer.
  const incomeCats = await prisma.category.findMany({
    where: { userId, kind: { in: ["income", "transfer"] } },
  });
  const incomeCatIds = new Set(incomeCats.map((c) => c.id));

  const txns = await prisma.transaction.findMany({
    where: { userId, amount: { gt: 0 }, categoryId: { not: null } },
    orderBy: { date: "asc" },
  });

  // group by normalized merchant
  const groups = new Map<string, typeof txns>();
  for (const t of txns) {
    if (t.categoryId && incomeCatIds.has(t.categoryId)) continue;
    const key = normalizeMerchant(t.name, t.merchantName);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }

  // Clear previously detected bills (recompute idempotently)
  await prisma.bill.deleteMany({ where: { userId, method: "rule" } });

  const created: DetectBillsReturn["bills"] = [];

  for (const [merchant, list] of groups) {
    if (list.length < 2) continue; // need >=2 occurrences
    const amounts = list.map((t) => t.amount);
    const med = median(amounts);
    const variance = Math.max(...amounts) - Math.min(...amounts);
    if (variance / med > 0.2) continue; // amount not stable enough -> likely not a bill

    // interval between consecutive occurrences
    const intervals: number[] = [];
    for (let i = 1; i < list.length; i++) intervals.push(dayDiff(list[i].date, list[i - 1].date));
    const avgInterval = median(intervals);
    const period = inferPeriodicity(avgInterval);
    if (period === "unknown") continue; // can't predict next date reliably

    const last = list[list.length - 1].date;
    const nxt = nextDate(last, period);
    const sourceIds = list.map((t) => t.id);
    const rationale = `Detected ${list.length} occurrences of "${merchant}" every ~${Math.round(
      avgInterval
    )}d (±stable amount ${med.toFixed(2)}).`;

    await prisma.bill.create({
      data: {
        userId,
        merchantName: merchant,
        typicalAmount: med,
        periodicity: period,
        nextExpectedDate: nxt,
        method: "rule",
        rationale,
        sourceTxnIds: sourceIds,
        lastSeen: last,
      },
    });

    created.push({
      merchantName: merchant,
      typicalAmount: Number(med.toFixed(2)),
      periodicity: period,
      nextExpectedDate: nxt ? nxt.toISOString() : null,
    });
  }

  return { created: created.length, bills: created };
}
