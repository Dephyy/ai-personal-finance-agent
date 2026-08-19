import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

// Seed data shaped like Plaid Sandbox output so the app is fully demoable
// WITHOUT a Plaid key. Creates a demo user, one account, and ~90 days of
// transactions across categories + clear recurring bills + income.

const connectionString = process.env.DATABASE_URL!;
const prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString })) });

function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

interface SeedTxn {
  name: string;
  merchant?: string;
  amount: number; // positive = outflow
  daysAgo: number;
  category: string;
}

// Build a realistic-ish history with recurring bills and income.
function buildTxns(): SeedTxn[] {
  const txns: SeedTxn[] = [];

  // Income: monthly salary on the 1st (approx every 30 days)
  for (let m = 3; m >= 0; m--) {
    txns.push({ name: "ACME CORP PAYROLL", amount: -2500, daysAgo: m * 30 + 2, category: "Income" });
  }

  // Netflix — monthly ~15th
  for (let m = 3; m >= 0; m--) {
    txns.push({ name: "NETFLIX.COM", merchant: "Netflix", amount: 15.99, daysAgo: m * 30 + 15, category: "Subscriptions" });
  }
  // Spotify — monthly ~3rd
  for (let m = 3; m >= 0; m--) {
    txns.push({ name: "SPOTIFY PREMIUM", merchant: "Spotify", amount: 9.99, daysAgo: m * 30 + 3, category: "Subscriptions" });
  }
  // Meralco (electric) — monthly ~20th
  for (let m = 3; m >= 0; m--) {
    txns.push({ name: "MERALCO ELECTRIC", merchant: "Meralco", amount: 120.5, daysAgo: m * 30 + 20, category: "Utilities" });
  }
  // Globe internet — monthly ~10th
  for (let m = 3; m >= 0; m--) {
    txns.push({ name: "GLOBE BROADBAND", merchant: "Globe", amount: 50, daysAgo: m * 30 + 10, category: "Utilities" });
  }

  // Variable expenses
  const shopping = ["AMZN MKTPLACE", "AMZN PRIME", "SHOPEE PH", "LAZADA"];
  const dining = ["JOLLIBEE", "MCDONALDS", "STARBUCKS", "KFC"];
  const groceries = ["SM HYPERMARKET", "WALMART", "WHOLE FOODS", "PUREGOLD"];
  const transport = ["UBER TRIP", "GRAB RIDE", "SHELL FUEL", "PETRON"];
  const software = ["ADOBE CC", "NOTION", "FIGMA", "MICROSOFT"];

  let seed = 42;
  const rand = () => {
    // deterministic pseudo-random
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

  for (let d = 90; d >= 0; d--) {
    const r = rand();
    if (r < 0.25) {
      txns.push({ name: pick(shopping), amount: 10 + rand() * 90, daysAgo: d, category: "Shopping" });
    } else if (r < 0.45) {
      txns.push({ name: pick(dining), amount: 5 + rand() * 25, daysAgo: d, category: "Dining" });
    } else if (r < 0.6) {
      txns.push({ name: pick(groceries), amount: 20 + rand() * 80, daysAgo: d, category: "Groceries" });
    } else if (r < 0.75) {
      txns.push({ name: pick(transport), amount: 3 + rand() * 40, daysAgo: d, category: "Transport" });
    } else if (r < 0.82) {
      txns.push({ name: pick(software), amount: 8 + rand() * 40, daysAgo: d, category: "Software" });
    }
  }

  return txns;
}

async function main() {
  const email = process.env.DEMO_USER_EMAIL || "demo@finance.local";
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email },
  });

  // wipe prior seed data for idempotent re-seed
  await prisma.transaction.deleteMany({ where: { userId: user.id } });
  await prisma.bill.deleteMany({ where: { userId: user.id } });
  await prisma.forecastPoint.deleteMany({ where: { userId: user.id } });
  await prisma.account.deleteMany({ where: { itemId: "seed-item" } });
  await prisma.item.deleteMany({ where: { plaidItemId: "seed-item" } });

  const item = await prisma.item.create({
    data: { userId: user.id, plaidAccessToken: "seed", plaidItemId: "seed-item", institutionName: "Seed Bank" },
  });
  const account = await prisma.account.create({
    data: {
      itemId: item.id,
      plaidAccountId: "seed-acc-1",
      name: "BDO Savings (seed)",
      subtype: "checking",
      mask: "0000",
      currentBalance: 4200,
    },
  });

  const cats = new Set<string>(["Income", "Subscriptions", "Utilities", "Shopping", "Dining", "Groceries", "Transport", "Software", "Uncategorized"]);
  for (const name of cats) {
    await prisma.category.upsert({
      where: { userId_name: { userId: user.id, name } },
      update: {},
      create: {
        userId: user.id,
        name,
        kind: name === "Income" ? "income" : name === "Transfer" ? "transfer" : "expense",
        isSystem: true,
      },
    });
  }
  const catMap = await prisma.category.findMany({ where: { userId: user.id } });
  const catId = (n: string) => catMap.find((c) => c.name === n)?.id;

  const txns = buildTxns();
  let n = 0;
  for (const t of txns) {
    await prisma.transaction.create({
      data: {
        userId: user.id,
        accountId: account.id,
        plaidTxnId: `seed-${n++}-${t.name}`,
        date: daysAgo(t.daysAgo),
        name: t.name,
        merchantName: t.merchant ?? null,
        amount: t.amount,
        pending: false,
        categoryId: catId(t.category) ?? null,
        method: "seed",
        rationale: "seed transaction",
        sourceConfidence: 1,
      },
    });
  }

  console.log(`Seeded ${txns.length} transactions for ${email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
