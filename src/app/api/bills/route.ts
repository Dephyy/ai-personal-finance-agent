import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { detectBills } from "@/lib/bills";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const res = await detectBills(user.id);
  return NextResponse.json(res);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const bills = await prisma.bill.findMany({ where: { userId: user.id }, orderBy: { nextExpectedDate: "asc" } });
  return NextResponse.json({ bills });
}
