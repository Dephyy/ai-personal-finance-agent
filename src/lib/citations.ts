// Shared citation helpers. The "cite source data" backbone:
// every aggregate (category total, bill, forecast point) must carry the
// originating transaction ids + a human-readable rationale.

export interface SourceRef {
  id: string;
  date: string; // ISO
  merchant: string | null;
  name: string;
  amount: number;
}

export interface CiteInput {
  ids: string[]; // transaction ids
  rationale: string;
  method: "rule" | "model" | "seed";
}

export function buildSourceTxnIds(ids: string[]): { cite: (txns: SourceRef[]) => SourceRef[] } {
  // group helper; consumers pass the resolved transaction rows
  return {
    cite: (txns: SourceRef[]) => txns.filter((t) => ids.includes(t.id)).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function emptySources(): SourceRef[] {
  return [];
}
