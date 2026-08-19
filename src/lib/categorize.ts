import { prisma } from "./db";
import { Prisma } from "@prisma/client";
import { ollamaChat } from "./ollama";

// ---------------------------------------------------------------------------
// Categorization engine
//  - Rule engine is the DEFAULT (no external dependency).
//  - If Ollama is reachable, ambiguous transactions are enriched by the model.
//  - Every decision writes method + rationale + sourceConfidence (CITATION).
// ---------------------------------------------------------------------------

export interface CatResult {
  categoryId: string;
  categoryName: string;
  method: "rule" | "model";
  rationale: string;
  confidence: number; // 0..1
}

interface Rule {
  re: RegExp;
  category: string;
  confidence: number;
  note: string;
}

// Ordered; first match wins. Lowercase matching on name + merchant.
const RULES: Rule[] = [
  { re: /netflix|spotify|disney\+|hulu|youtube premium|apple music|hbo|max\b/i, category: "Subscriptions", confidence: 0.92, note: "streaming keyword" },
  { re: /(^|\s)(amzn|amazon)\b/i, category: "Shopping", confidence: 0.9, note: "Amazon merchant" },
  { re: /uber|lyft|grab/i, category: "Transport", confidence: 0.92, note: "ride-share keyword" },
  { re: /shell|chevron|petron|caltex|gas\b|fuel/i, category: "Transport", confidence: 0.85, note: "fuel merchant" },
  { re: /whole foods|safeway|trader joe|walmart|grocery|mercado|savemore|puregold|sm hypermarket/i, category: "Groceries", confidence: 0.9, note: "grocery merchant" },
  { re: /starbucks|mcdonald|jollibee|kfc|burger|coffee|restaurant|cafe|dinr|foodpanda|grabfood/i, category: "Dining", confidence: 0.88, note: "food merchant" },
  { re: /netflix|spotify/i, category: "Subscriptions", confidence: 0.95, note: "subscription" },
  { re: /microsoft|adobe|notion|figma|github|openai|google one|dropbox|zoom/i, category: "Software", confidence: 0.88, note: "software merchant" },
  { re: /electric|water|manila water|meralco|internet|globe|smart|pldt|converge|comcast|at&t|verizon/i, category: "Utilities", confidence: 0.85, note: "utility merchant" },
  { re: /philhealth|pag-ibig|sss\b|insurance|geico|state farm/i, category: "Insurance", confidence: 0.85, note: "insurance merchant" },
  { re: /(^|\s)(rent|apartment|condo|housing)\b/i, category: "Housing", confidence: 0.8, note: "housing keyword" },
  { re: /payroll|direct dep|salary|income|deposit|dividend|refund/i, category: "Income", confidence: 0.9, note: "income keyword" },
  { re: /transfer|venmo|gcash|cash in|cash out|paymaya/i, category: "Transfer", confidence: 0.8, note: "transfer keyword" },
  { re: /pharmacy|walgreens|cvs|hospital|clinic|doctor|dental/i, category: "Health", confidence: 0.85, note: "health merchant" },
  { re: /cinema|movie|netflix|spotify/i, category: "Entertainment", confidence: 0.8, note: "entertainment" },
];

const DEFAULT_CATEGORY = "Uncategorized";

async function getOrCreateCategory(userId: string, name: string) {
  return prisma.category.upsert({
    where: { userId_name: { userId, name } },
    update: {},
    create: { userId, name, kind: name === "Income" ? "income" : name === "Transfer" ? "transfer" : "expense", isSystem: true },
  });
}

function classifyByRule(text: string): { category: string; confidence: number; note: string } | null {
  for (const r of RULES) {
    if (r.re.test(text)) return { category: r.category, confidence: r.confidence, note: r.note };
  }
  return null;
}

// Ask Ollama to categorize a small batch of ambiguous transactions.
async function modelCategorize(
  batch: { id: string; text: string }[],
  categoryNames: string[]
): Promise<Record<string, { category: string; confidence: number; rationale: string }>> {
  const out: Record<string, { category: string; confidence: number; rationale: string }> = {};
  const system = `You are a bank-transaction categorizer. Allowed categories: ${categoryNames.join(
    ", "
  )}. Always respond with strict JSON: an object mapping each provided id to {"category": <one of allowed>, "confidence": <0..1>, "rationale": <short reason>}.`;
  const user = `Categorize these transactions:\n${batch
    .map((b) => `- id=${b.id} text="${b.text}"`)
    .join("\n")}`;
  const raw = await ollamaChat({ system, user, json: true, temperature: 0.1 });
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as Record<string, { category?: string; confidence?: number; rationale?: string }>;
    for (const [id, v] of Object.entries(parsed)) {
      if (v?.category && categoryNames.includes(v.category)) {
        out[id] = { category: v.category, confidence: Number(v.confidence ?? 0.6), rationale: v.rationale || "model guess" };
      }
    }
  } catch {
    // ignore malformed model output; fall through to Uncategorized
  }
  return out;
}

export interface CategorizeReturn {
  updated: number;
  method: "rule" | "model" | "mixed";
}

/**
 * Categorize transactions for a user.
 * @param onlyUncategorized if true, skip already-categorized txns.
 */
export async function categorizeTransactions(
  userId: string,
  opts: { onlyUncategorized?: boolean; txnIds?: string[] } = {}
): Promise<CategorizeReturn> {
  const where: Prisma.TransactionWhereInput = { userId };
  if (opts.onlyUncategorized) where.categoryId = null;
  if (opts.txnIds) where.id = { in: opts.txnIds };

  const txns = await prisma.transaction.findMany({ where, orderBy: { date: "desc" } });
  if (txns.length === 0) return { updated: 0, method: "rule" };

  // ensure base categories exist
  const needed = new Set<string>([DEFAULT_CATEGORY]);
  for (const t of txns) {
    const r = classifyByRule(`${t.name} ${t.merchantName ?? ""}`);
    if (r) needed.add(r.category);
  }
  const catByName = new Map<string, { id: string; name: string }>();
  for (const name of needed) {
    const c = await getOrCreateCategory(userId, name);
    catByName.set(c.name, { id: c.id, name: c.name });
  }
  const allCats = await prisma.category.findMany({ where: { userId } });
  const categoryNames = allCats.map((c) => c.name);
  const defaultCat = catByName.get(DEFAULT_CATEGORY)!;

  // Split into rule-resolved vs ambiguous
  const ruleUpdates: { id: string; categoryId: string; method: string; rationale: string; confidence: number }[] = [];
  const ambiguous: { id: string; text: string }[] = [];

  for (const t of txns) {
    const r = classifyByRule(`${t.name} ${t.merchantName ?? ""}`);
    if (r) {
      const c = catByName.get(r.category) ?? defaultCat;
      ruleUpdates.push({
        id: t.id,
        categoryId: c.id,
        method: "rule",
        rationale: `${r.note} → ${r.category}`,
        confidence: r.confidence,
      });
    } else {
      ambiguous.push({ id: t.id, text: `${t.name} ${t.merchantName ?? ""}`.trim() });
    }
  }

  // Model enrichment for ambiguous (if Ollama available)
  let modelMethod = false;
  const modelRes = await modelCategorize(ambiguous, categoryNames);
  const modelUpdates: { id: string; categoryId: string; method: string; rationale: string; confidence: number }[] = [];
  for (const a of ambiguous) {
    const m = modelRes[a.id];
    if (m) {
      const c = allCats.find((x) => x.name === m.category) ?? defaultCat;
      modelUpdates.push({ id: a.id, categoryId: c.id, method: "model", rationale: m.rationale, confidence: m.confidence });
      modelMethod = true;
    } else {
      modelUpdates.push({ id: a.id, categoryId: defaultCat.id, method: "rule", rationale: "no rule/model match", confidence: 0 });
    }
  }

  const all = [...ruleUpdates, ...modelUpdates];
  for (const u of all) {
    await prisma.transaction.update({
      where: { id: u.id },
      data: { categoryId: u.categoryId, method: u.method, rationale: u.rationale, sourceConfidence: u.confidence },
    });
  }

  return { updated: all.length, method: modelMethod ? "mixed" : "rule" };
}
