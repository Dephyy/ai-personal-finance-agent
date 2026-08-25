import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const where: Prisma.TransactionWhereInput = { userId: user.id };
  if (category) where.categoryId = category;

  const txns = await prisma.transaction.findMany({
    where,
    orderBy: { date: "desc" },
    take: 500,
    include: { category: true },
  });
  return NextResponse.json({ transactions: txns });
}
