"use client";

import { useState } from "react";

export interface SourceRow {
  id: string;
  date: string;
  merchant: string | null;
  name: string;
  amount: number;
  rationale?: string | null;
}

const money = (n: number) =>
  `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;

// The "cite source data" feature, treated as a first-class panel — not a buried
// toggle. Every derived number (category, bill, forecast point) links here.
export function Sources({
  sources,
  label = "Source transactions",
}: {
  sources: SourceRow[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!sources || sources.length === 0) {
    return <span className="text-xs text-[var(--muted)]">no linked sources</span>;
  }
  const total = sources.reduce((s, x) => s + x.amount, 0);
  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
        aria-expanded={open}
      >
        <span className={`text-[10px] transition-transform duration-200 ${open ? "rotate-90" : ""}`}>
          ▸
        </span>
        {label} · {sources.length} {sources.length === 1 ? "entry" : "entries"} · {money(total)}
      </button>
      {open && (
        <div className="mt-2 border-l border-[var(--accent)]/50 pl-3 space-y-1.5">
          {sources.map((s) => (
            <div key={s.id} className="text-xs">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[var(--foreground)]">{s.merchant || s.name}</span>
                <span
                  className={`font-mono tabular-nums ${
                    s.amount < 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                  }`}
                >
                  {money(s.amount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-[var(--muted)]">
                <span className="font-mono">{s.date.slice(0, 10)}</span>
                {s.rationale && <span className="italic truncate max-w-[60%]">{s.rationale}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
