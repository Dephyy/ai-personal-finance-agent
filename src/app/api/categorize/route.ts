import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { categorizeTransactions } from "@/lib/categorize";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { onlyUncategorized?: boolean; txnIds?: string[] } = {};
  try {
    body = (await req.json()) as { onlyUncategorized?: boolean; txnIds?: string[] };
  } catch {
    body = {};
  }
  const res = await categorizeTransactions(user.id, {
    onlyUncategorized: body.onlyUncategorized ?? true,
    txnIds: body.txnIds,
  });
  return NextResponse.json(res);
}
