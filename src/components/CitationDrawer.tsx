"use client";

import { type SourceRow } from "@/components/Sources";

interface Props {
  open: boolean;
  title: string;
  sources: SourceRow[];
  onClose: () => void;
}

// Right-side drawer that lists the exact source transactions behind any
// derived number (stat, bill, category, forecast point). This is the product's
// core promise — every figure expands to its evidence. No glow, no motion
// beyond a calm slide; respects reduced-motion via CSS.
export function CitationDrawer({ open, title, sources, onClose }: Props) {
  return (
    <>
      {/* scrim */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!open}
      />
      {/* panel */}
      <aside
        role="dialog"
        aria-label={title}
        className={`fixed top-0 right-0 z-50 h-full w-full max-w-md border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl transition-transform duration-200 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Cited by</p>
            <p className="text-sm font-medium">{title}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="overflow-y-auto h-[calc(100%-49px)] px-4 py-3">
          {sources.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No source transactions linked.</p>
          ) : (
            <ul className="space-y-2">
              {sources.map((s) => (
                <li
                  key={s.id}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm truncate">{s.merchant ?? s.name}</span>
                    <span
                      className={`font-mono text-sm tabular-nums shrink-0 ${
                        s.amount < 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {s.amount < 0 ? "−" : ""}${Math.abs(s.amount).toFixed(2)}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">
                    {s.date ? s.date.slice(0, 10) : ""}
                    {s.rationale ? ` · ${s.rationale}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
