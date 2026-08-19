"use client";

import { useEffect, useMemo, useState } from "react";
import { Sources, type SourceRow } from "@/components/Sources";
import { useCountUp } from "@/lib/useCountUp";
import { useStaggerReveal } from "@/lib/useStaggerReveal";

interface Txn {
  id: string;
  date: string;
  name: string;
  merchantName: string | null;
  amount: number;
  method: string | null;
  rationale: string | null;
  category: { name: string } | null;
}
interface Bill {
  id: string;
  merchantName: string;
  typicalAmount: number;
  periodicity: string;
  nextExpectedDate: string | null;
  rationale: string;
  sourceTxnIds: string[];
}
interface ForecastPoint {
  date: string;
  projectedBalance: number;
  rationale: string;
  sourceTxnIds: string[];
}

const money = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;

const CATEGORY_HUE: Record<string, string> = {
  Income: "#7bbf9e",
  Transfer: "#8aa0c8",
  Groceries: "#c2b280",
  Dining: "#d98b7d",
  Transport: "#a0a8b8",
  Shopping: "#b89cc8",
  Utilities: "#8aa0c8",
  Subscriptions: "#9ec8c0",
  Software: "#c8b89e",
  Uncategorized: "#6b7280",
};

export default function Dashboard() {
  const [txns, setTxns] = useState<Txn[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [forecast, setForecast] = useState<ForecastPoint[]>([]);
  const [status, setStatus] = useState<string>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setBusy(true);
    setError(null);
    try {
      const [t, b, f] = await Promise.all([
        fetch("/api/transactions").then((r) => r.json()),
        fetch("/api/bills").then((r) => r.json()),
        fetch("/api/forecast").then((r) => r.json()),
      ]);
      setTxns(t.transactions ?? []);
      setBills(b.bills ?? []);
      setForecast(f.points ?? []);
      setStatus("ready");
    } catch (e: unknown) {
      setError(String((e as { message?: string })?.message ?? e));
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  async function runPipeline() {
    setBusy(true);
    setError(null);
    setStatus("running pipeline…");
    try {
      await fetch("/api/transactions/sync", { method: "POST" });
      await load();
    } catch (e: unknown) {
      setError(String((e as { message?: string })?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // fetch initial data on mount; setState happens in the async .then, not synchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const txnById = useMemo(() => {
    const m = new Map<string, Txn>();
    for (const t of txns) m.set(t.id, t);
    return m;
  }, [txns]);

  const toSources = (ids: string[]): SourceRow[] =>
    ids.map((id) => {
      const t = txnById.get(id);
      return {
        id,
        date: t?.date ?? "",
        merchant: t?.merchantName ?? null,
        name: t?.name ?? id,
        amount: t?.amount ?? 0,
        rationale: t?.rationale ?? null,
      };
    });

  // ---- Position (hero) ----
  const position = useMemo(() => {
    const inflow = txns.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
    const outflow = txns.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const net = inflow - outflow;
    const projected = forecast.length ? forecast[forecast.length - 1].projectedBalance : 0;
    return { inflow, outflow, net, projected };
  }, [txns, forecast]);

  // ---- Category breakdown (cited) ----
  const categoryTotals = useMemo(() => {
    const map = new Map<string, { total: number; ids: string[] }>();
    for (const t of txns) {
      const name = t.category?.name ?? "Uncategorized";
      const cur = map.get(name) ?? { total: 0, ids: [] };
      cur.total += t.amount;
      cur.ids.push(t.id);
      map.set(name, cur);
    }
    const arr = [...map.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
    const max = Math.max(...arr.map((c) => c.total), 1);
    return { arr, max };
  }, [txns]);

  // ---- Forecast chart (precise, with bill markers) ----
  const billDates = useMemo(
    () => new Set(bills.map((b) => (b.nextExpectedDate ?? "").slice(0, 10))),
    [bills]
  );
  const chart = useMemo(() => {
    if (forecast.length < 2) return null;
    const w = 800;
    const h = 240;
    const padX = 8;
    const padY = 26;
    const balances = forecast.map((p) => p.projectedBalance);
    const min = Math.min(...balances);
    const max = Math.max(...balances);
    const range = max - min || 1;
    const x = (i: number) => padX + (i / (forecast.length - 1)) * (w - padX * 2);
    const y = (v: number) => h - padY - ((v - min) / range) * (h - padY * 2);
    const line = forecast
      .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.projectedBalance).toFixed(1)}`)
      .join(" ");
    const area = `${line} L${x(forecast.length - 1).toFixed(1)},${h - padY} L${x(0).toFixed(1)},${
      h - padY
    } Z`;
    const markers = forecast
      .map((p, i) => ({ i, x: x(i), y: y(p.projectedBalance), d: p.date.slice(0, 10) }))
      .filter((m) => billDates.has(m.d));
    const zeroY = min < 0 && max > 0 ? y(0) : null;
    return { w, h, line, area, markers, zeroY, min, max };
  }, [forecast, billDates]);

  const recent = useMemo(() => txns.slice(0, 25), [txns]);

  const revealRef = useStaggerReveal<HTMLDivElement>();

  return (
    <main className="flex-1 w-full">
      <div ref={revealRef} className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-10">
          <div className="flex items-center gap-2 text-[var(--muted)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            <span className="text-xs tracking-wide uppercase">Finance Agent</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={runPipeline}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] transition-colors disabled:opacity-50"
            >
              {busy ? "Working…" : "Run pipeline"}
            </button>
            <button
              onClick={load}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors disabled:opacity-50"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-md border border-[var(--negative)]/40 bg-[var(--negative)]/10 px-4 py-3 text-sm text-[var(--negative)]">
            {error}
          </div>
        )}

        {/* Hero — position first */}
        <section className="mb-12" data-reveal>
          <p className="eyebrow mb-3">Position</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border)] rounded-lg overflow-hidden border border-[var(--border)]">
            <Stat label="Inflow" value={position.inflow} />
            <Stat label="Outflow" value={position.outflow} />
            <Stat
              label="Net (period)"
              value={position.net}
              tone={position.net >= 0 ? "pos" : "neg"}
            />
            <Stat
              label="Projected (60d)"
              value={position.projected}
              sub={forecast.length ? `${forecast.length} days modeled` : undefined}
            />
          </div>
        </section>

        {/* Chart + category side by side */}
        <div className="grid gap-10 lg:grid-cols-5 mb-12">
          <section className="lg:col-span-3" data-reveal>
            <div className="flex items-baseline justify-between mb-4">
              <p className="eyebrow">Cash-flow forecast</p>
              <span className="text-xs text-[var(--muted)]">
                projected balance · markers = upcoming bills
              </span>
            </div>
            {chart ? (
              <svg
                viewBox={`0 0 ${chart.w} ${chart.h}`}
                className="w-full h-auto"
                role="img"
                aria-label="Projected balance over time"
              >
                <line
                  x1={0}
                  x2={chart.w}
                  y1={chart.zeroY ?? chart.h - 26}
                  y2={chart.zeroY ?? chart.h - 26}
                  stroke="var(--border)"
                  strokeDasharray="2 4"
                />
                <path d={chart.area} fill="var(--accent)" fillOpacity={0.08} />
                <path d={chart.line} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
                {chart.markers.map((m, i) => (
                  <g key={i}>
                    <circle cx={m.x} cy={m.y} r={3.5} fill="var(--background)" stroke="var(--negative)" strokeWidth={1.5} />
                  </g>
                ))}
              </svg>
            ) : (
              <p className="text-sm text-[var(--muted)]">No forecast available.</p>
            )}
            <Sources
              sources={toSources(forecast.length ? forecast[Math.floor(forecast.length / 2)].sourceTxnIds : [])}
              label="Midpoint basis"
            />
          </section>

          <section className="lg:col-span-2" data-reveal>
            <p className="eyebrow mb-4">Where it went</p>
            {categoryTotals.arr.length === 0 && (
              <p className="text-sm text-[var(--muted)]">No data yet — run the pipeline.</p>
            )}
            <ul className="space-y-3">
              {categoryTotals.arr.map((c) => (
                <li key={c.name}>
                  <div className="flex items-baseline justify-between mb-1">
                    <span className="text-sm">{c.name}</span>
                    <span className="font-mono text-sm tabular-nums">{money(c.total)}</span>
                  </div>
                  <div className="h-1 rounded-full bg-[var(--surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(c.total / categoryTotals.max) * 100}%`,
                        background: CATEGORY_HUE[c.name] ?? "var(--accent)",
                      }}
                    />
                  </div>
                  <Sources sources={toSources(c.ids)} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Bills */}
        <section className="mb-12" data-reveal>
          <p className="eyebrow mb-4">Recurring bills detected</p>
          {bills.length === 0 && (
            <p className="text-sm text-[var(--muted)]">No recurring bills detected.</p>
          )}
          <div className="grid gap-px bg-[var(--border)] rounded-lg overflow-hidden border border-[var(--border)] sm:grid-cols-2 lg:grid-cols-4">
            {bills.map((b) => (
              <div key={b.id} className="bg-[var(--surface)] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm">{b.merchantName}</span>
                  <span className="font-mono text-sm tabular-nums">{money(b.typicalAmount)}</span>
                </div>
                <div className="text-xs text-[var(--muted)] mt-1">
                  {b.periodicity} · next {b.nextExpectedDate ? b.nextExpectedDate.slice(0, 10) : "—"}
                </div>
                <Sources sources={toSources(b.sourceTxnIds)} label="Recurrence basis" />
              </div>
            ))}
          </div>
        </section>

        {/* Ledger */}
        <section className="" data-reveal>
          <p className="eyebrow mb-4">Recent transactions</p>
          <div className="overflow-x-auto border border-[var(--border)] rounded-lg">
            <table className="w-full text-sm">
              <thead className="text-[var(--muted)] text-xs">
                <tr className="border-b border-[var(--border)]">
                  <th className="text-left font-medium px-3 py-2">Date</th>
                  <th className="text-left font-medium px-3 py-2">Merchant</th>
                  <th className="text-left font-medium px-3 py-2">Category</th>
                  <th className="text-right font-medium px-3 py-2">Amount</th>
                  <th className="text-left font-medium px-3 py-2 hidden sm:table-cell">Method</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <td className="px-3 py-2 font-mono tabular-nums text-[var(--muted)]">
                      {t.date.slice(0, 10)}
                    </td>
                    <td className="px-3 py-2">{t.merchantName || t.name}</td>
                    <td className="px-3 py-2 text-xs text-[var(--muted)]">
                      {t.category?.name ?? "Uncategorized"}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums ${
                        t.amount < 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {money(t.amount)}
                    </td>
                    <td className="px-3 py-2 text-xs text-[var(--muted)] hidden sm:table-cell">
                      {t.method ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">
            Showing {recent.length} of {txns.length}. Every aggregate above expands to the exact
            transactions behind it.
          </p>
        </section>

        <footer className="mt-12 pt-6 border-t border-[var(--border)] text-xs text-[var(--muted)]">
          {status} · {txns.length} transactions · local Postgres + Ollama (optional)
        </footer>
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
  tone,
  sub,
}: {
  label: string;
  value: number;
  tone?: "pos" | "neg";
  sub?: string;
}) {
  const animated = useCountUp(value);
  const display = `${animated < 0 ? "−" : ""}$${Math.abs(animated).toFixed(2)}`;
  return (
    <div className="bg-[var(--surface)] p-4">
      <div className="text-xs text-[var(--muted)] mb-1">{label}</div>
      <div
        className={`font-mono text-xl tabular-nums ${
          tone === "pos" ? "text-[var(--positive)]" : tone === "neg" ? "text-[var(--negative)]" : ""
        }`}
      >
        {display}
      </div>
      {sub && <div className="text-[11px] text-[var(--muted)] mt-1">{sub}</div>}
    </div>
  );
}
