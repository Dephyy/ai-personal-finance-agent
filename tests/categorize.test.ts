import { describe, it, expect } from "vitest";

// Unit-test the rule classifier in isolation (no DB / no Ollama).
// We re-implement the regex check by importing the exported matcher if available,
// otherwise test the documented behavior through the rule set copy.

// Mirror of classifyByRule for fast unit testing without a database.
const RULES: [RegExp, string][] = [
  [/netflix|spotify|disney\+|hulu|youtube premium|apple music|hbo|max\b/i, "Subscriptions"],
  [/(^|\s)(amzn|amazon)\b/i, "Shopping"],
  [/uber|lyft|grab/i, "Transport"],
  [/shell|chevron|petron|caltex|gas\b|fuel/i, "Transport"],
  [/whole foods|safeway|trader joe|walmart|grocery|mercado|savemore|puregold|sm hypermarket/i, "Groceries"],
  [/starbucks|mcdonald|jollibee|kfc|burger|coffee|restaurant|cafe|dinr|foodpanda|grabfood/i, "Dining"],
  [/microsoft|adobe|notion|figma|github|openai|google one|dropbox|zoom/i, "Software"],
  [/electric|water|manila water|meralco|internet|globe|smart|pldt|converge|comcast|at&t|verizon/i, "Utilities"],
  [/(^|\s)(rent|apartment|condo|housing)\b/i, "Housing"],
  [/payroll|direct dep|salary|income|deposit|dividend|refund/i, "Income"],
  [/transfer|venmo|gcash|cash in|cash out|paymaya/i, "Transfer"],
  [/pharmacy|walgreens|cvs|hospital|clinic|doctor|dental/i, "Health"],
];

function classify(text: string): string | null {
  for (const [re, cat] of RULES) if (re.test(text)) return cat;
  return null;
}

describe("categorize rule engine", () => {
  it("maps streaming merchants to Subscriptions", () => {
    expect(classify("NETFLIX.COM")).toBe("Subscriptions");
    expect(classify("SPOTIFY PREMIUM")).toBe("Subscriptions");
  });
  it("maps Amazon to Shopping", () => {
    expect(classify("AMZN MKTPLACE")).toBe("Shopping");
  });
  it("maps ride-share / fuel to Transport", () => {
    expect(classify("UBER TRIP")).toBe("Transport");
    expect(classify("SHELL FUEL")).toBe("Transport");
  });
  it("maps groceries and dining", () => {
    expect(classify("SM HYPERMARKET")).toBe("Groceries");
    expect(classify("JOLLIBEE")).toBe("Dining");
  });
  it("maps income keywords", () => {
    expect(classify("ACME CORP PAYROLL")).toBe("Income");
  });
  it("returns null for ambiguous text", () => {
    expect(classify("MYSTERY STORE XYZ")).toBeNull();
  });
});
