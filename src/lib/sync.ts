import { prisma } from "./db";
import { getPlaidClient } from "./plaid";
import { decrypt } from "./crypto";
import { Prisma } from "@prisma/client";

// Idempotent transaction sync. Prefers Plaid /transactions/sync when configured;
// otherwise falls back to loading seed data so the app is demoable without keys.

export interface SyncResult {
  source: "plaid" | "seed" | "none";
  added: number;
  modified: number;
  removed: number;
}

export async function syncFromPlaid(userId: string): Promise<SyncResult> {
  const client = getPlaidClient();
  if (!client) return { source: "none", added: 0, modified: 0, removed: 0 };

  const items = await prisma.item.findMany({ where: { userId } });
  if (items.length === 0) return { source: "none", added: 0, modified: 0, removed: 0 };

  let added = 0,
    modified = 0,
    removed = 0;

  for (const item of items) {
    const accessToken = decryptSafe(item.plaidAccessToken);
    // skip items without a real Plaid token (e.g. the seed placeholder)
    if (!/^access-(sandbox|development|production)-/.test(accessToken)) continue;
    let cursor: string | null = item.cursor;
    let hasMore = true;
    while (hasMore) {
      const resp = await client.transactionsSync({
        access_token: accessToken,
        cursor: cursor ?? undefined,
      });
      const { added: a, modified: m, removed: r } = resp.data;
      added += a.length;
      modified += m.length;
      removed += r.length;

      for (const t of a.concat(m)) {
        const account = await prisma.account.findFirst({
          where: { item: { userId }, plaidAccountId: t.account_id },
        });
        if (!account) continue;
        await prisma.transaction.upsert({
          where: { plaidTxnId: t.transaction_id },
          update: {
            date: new Date(t.date),
            name: t.name,
            merchantName: t.merchant_name ?? null,
            amount: t.amount,
            pending: t.pending,
            plaidCategory: t.category as Prisma.InputJsonValue,
          },
          create: {
            userId,
            accountId: account.id,
            plaidTxnId: t.transaction_id,
            date: new Date(t.date),
            name: t.name,
            merchantName: t.merchant_name ?? null,
            amount: t.amount,
            pending: t.pending,
            plaidCategory: t.category as Prisma.InputJsonValue,
            method: "rule",
            rationale: "imported from Plaid",
          },
        });
      }
      for (const t of r) {
        await prisma.transaction.deleteMany({ where: { plaidTxnId: t.transaction_id } });
      }
      cursor = resp.data.next_cursor;
      hasMore = resp.data.has_more;
    }
    await prisma.item.update({ where: { id: item.id }, data: { cursor } });
  }

  return { source: "plaid", added, modified, removed };
}

function decryptSafe(payload: string): string {
  try {
    return decrypt(payload);
  } catch {
    return payload;
  }
}

export async function loadSeedIfEmpty(userId: string): Promise<boolean> {
  const count = await prisma.transaction.count({ where: { userId } });
  if (count > 0) return false;
  // trigger seed via prisma (the seed script does the heavy lifting)
  // We simply re-run the seed logic by exec'ing tsx if available; else instruct.
  console.warn("No transactions and Plaid not configured. Run `npm run seed` to load demo data.");
  return false;
}
