import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { syncFromPlaid } from "@/lib/sync";
import { categorizeTransactions } from "@/lib/categorize";
import { detectBills } from "@/lib/bills";
import { forecastCashFlow } from "@/lib/forecast";

export const dynamic = "force-dynamic";

// One-shot pipeline: sync -> categorize -> detect bills -> forecast.
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sync = await syncFromPlaid(user.id);
  await categorizeTransactions(user.id, { onlyUncategorized: true });
  await detectBills(user.id);
  await forecastCashFlow(user.id, 60);
  return NextResponse.json({ sync, status: "ok" });
}
