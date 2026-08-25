import { NextResponse } from "next/server";
import { getPlaidClient } from "@/lib/plaid";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { encrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

// Exchanges a Plaid public_token for an access_token and stores the Item
// (access token encrypted at rest) + its Accounts. Called by the Link widget
// on success, or by the one-click Sandbox connect route.
export async function POST(req: Request) {
  const client = getPlaidClient();
  if (!client) {
    return NextResponse.json({ error: "Plaid not configured" }, { status: 400 });
  }
  const { public_token } = (await req.json().catch(() => ({}))) as { public_token?: string };
  if (!public_token) {
    return NextResponse.json({ error: "public_token required" }, { status: 400 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const exchange = await client.itemPublicTokenExchange({ public_token });
  const accessToken = exchange.data.access_token;
  const itemId = exchange.data.item_id;

  const accResp = await client.accountsGet({ access_token: accessToken });

  const item = await prisma.item.upsert({
    where: { plaidItemId: itemId },
    update: { plaidAccessToken: encrypt(accessToken) },
    create: {
      userId: user.id,
      plaidItemId: itemId,
      plaidAccessToken: encrypt(accessToken),
      institutionName: "Sandbox Bank",
    },
  });

  for (const acc of accResp.data.accounts) {
    await prisma.account.upsert({
      where: { plaidAccountId: acc.account_id },
      update: { currentBalance: acc.balances.current ?? null },
      create: {
        itemId: item.id,
        plaidAccountId: acc.account_id,
        name: acc.name,
        subtype: acc.subtype ?? null,
        mask: acc.mask ?? null,
        currentBalance: acc.balances.current ?? null,
      },
    });
  }

  return NextResponse.json({ ok: true, itemId, accounts: accResp.data.accounts.length });
}
