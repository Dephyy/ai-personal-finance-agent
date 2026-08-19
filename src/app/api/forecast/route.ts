import { NextResponse } from "next/server";
import { getDemoUser } from "@/lib/auth";
import { forecastCashFlow } from "@/lib/forecast";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await getDemoUser();
  let horizon = 60;
  try {
    const b = await req.json();
    horizon = b.horizon ?? 60;
  } catch {
    /* default */
  }
  const res = await forecastCashFlow(user.id, horizon);
  return NextResponse.json(res);
}

export async function GET() {
  const user = await getDemoUser();
  const res = await forecastCashFlow(user.id, 60);
  return NextResponse.json(res);
}
