"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sources, type SourceRow } from "@/components/Sources";
import { CitationDrawer } from "@/components/CitationDrawer";
import { useCountUp } from "@/lib/useCountUp";
import { useStaggerReveal } from "@/lib/useStaggerReveal";
import { openPlaidLink } from "@/lib/plaidLink";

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

  const router = useRouter();

  // citation drawer state
  const [drawer, setDrawer] = useState<{ open: boolean; title: string; ids: string[] }>({
    open: false,
    title: "",
    ids: [],
  });
  // ledger<->bill highlight: which txn ids are emphasized
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());

  function openDrawer(title: string, ids: string[]) {
    if (!ids.length) return;
    setDrawer({ open: true, title, ids });
  }
  function closeDrawer() {
    setDrawer((d) => ({ ...d, open: false }));
  }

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

  async function connectSandbox() {
    setBusy(true);
    setError(null);
    setStatus("connecting Sandbox bank…");
    try {
      const res = await fetch("/api/plaid/sandbox-connect", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "connect failed");
      await fetch("/api/transactions/sync", { method: "POST" });
      await load();
      setStatus(`connected ${data.accounts} Sandbox account(s)`);
    } catch (e: unknown) {
      setError(String((e as { message?: string })?.message ?? e));
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  async function connectLink() {
    setBusy(true);
    setError(null);
    setStatus("opening Plaid Link…");
    try {
      await openPlaidLink(async () => {
        await fetch("/api/transactions/sync", { method: "POST" });
        await load();
      });
      setStatus("connected via Plaid Link");
    } catch (e: unknown) {
      setError(String((e as { message?: string })?.message ?? e));
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  useEffect(() => {
    // auth gate: redirect to login if no session
    fetch("/api/auth/me").then((r) => {
      if (r.status === 401) router.push("/login");
    });
  }, [router]);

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

  // ---- Ledger with running balance (statement-style) ----
  // Sort ascending by date, carry cumulative net (outflow positive per Plaid sign).
  const ledger = useMemo(() => {
    const sorted = [...txns].sort((a, b) => a.date.localeCompare(b.date));
    const withBal: (Txn & { balance: number })[] = [];
    let running = 0;
    for (const t of sorted) {
      // outflow (amount>0) decreases balance; inflow (amount<0) increases it
      running += -t.amount;
      withBal.push({ ...t, balance: running });
    }
    return withBal.slice(-25).reverse(); // most recent first, 25 rows
  }, [txns]);

  const isEmpty = txns.length === 0;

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
              onClick={connectLink}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] transition-colors disabled:opacity-50"
            >
              {busy ? "Working…" : "Connect bank (Link)"}
            </button>
            <button
              onClick={connectSandbox}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm border border-[var(--border)] bg-[var(--accent)]/10 text-[var(--foreground)] hover:bg-[var(--accent)]/20 transition-colors disabled:opacity-50"
            >
              {busy ? "Working…" : "Connect Sandbox bank"}
            </button>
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
            <button
              onClick={logout}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors disabled:opacity-50"
            >
              Log out
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-md border border-[var(--negative)]/40 bg-[var(--negative)]/10 px-4 py-3 text-sm text-[var(--negative)]">
            {error}
          </div>
        )}

        {/* Guided empty state — intent first, not silent zeros */}
        {isEmpty && (
          <section className="mb-12 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-6 py-14 text-center" data-reveal>
            <p className="eyebrow mb-3">No data yet</p>
            <h1 className="text-2xl font-medium mb-2">Connect a bank to see your position</h1>
            <p className="text-sm text-[var(--muted)] max-w-md mx-auto mb-6">
              Pull transactions from a Plaid Sandbox institution, then watch them get
              categorized, bill-detected, and forecast — every number cites its source.
            </p>
            <button
              onClick={connectSandbox}
              disabled={busy}
              className="rounded-md px-4 py-2 text-sm border border-[var(--border)] bg-[var(--accent)]/15 text-[var(--foreground)] hover:bg-[var(--accent)]/25 transition-colors disabled:opacity-50"
            >
              {busy ? "Working…" : "Connect Sandbox bank"}
            </button>
          </section>
        )}

        {/* Hero — position first */}
        {!isEmpty && (
          <section className="mb-12" data-reveal>
            <p className="eyebrow mb-3">Position</p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border)] rounded-lg overflow-hidden border border-[var(--border)]">
              <Stat
                label="Inflow"
                value={position.inflow}
                onClick={() => openDrawer("Inflow sources", txns.filter((t) => t.amount < 0).map((t) => t.id))}
              />
              <Stat
                label="Outflow"
                value={position.outflow}
                onClick={() => openDrawer("Outflow sources", txns.filter((t) => t.amount > 0).map((t) => t.id))}
              />
              <Stat
                label="Net (period)"
                value={position.net}
                tone={position.net >= 0 ? "pos" : "neg"}
                onClick={() => openDrawer("Net sources", txns.map((t) => t.id))}
              />
              <Stat
                label="Projected (60d)"
                value={position.projected}
                sub={forecast.length ? `${forecast.length} days modeled` : undefined}
                onClick={() =>
                  openDrawer(
                    "Projected balance basis",
                    forecast.length ? forecast[forecast.length - 1].sourceTxnIds : []
                  )
                }
              />
            </div>
          </section>
        )}

        {/* Chart + category side by side */}
        {!isEmpty && (
          <div className="grid gap-10 lg:grid-cols-5 mb-12">
            <section className="lg:col-span-3" data-reveal>
              <div className="flex items-baseline justify-between mb-4">
                <p className="eyebrow">Cash-flow forecast</p>
                <button
                  className="text-xs text-[var(--muted)] hover:text-[var(--foreground)] underline-offset-2 hover:underline"
                  onClick={() =>
                    openDrawer(
                      "Midpoint basis",
                      forecast.length ? forecast[Math.floor(forecast.length / 2)].sourceTxnIds : []
                    )
                  }
                >
                  show basis
                </button>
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
                    <button
                      className="block w-full text-left"
                      onClick={() => openDrawer(`${c.name} total`, c.ids)}
                    >
                      <div className="flex items-baseline justify-between mb-1">
                        <span className="text-sm">{c.name}</span>
                        <span className="font-mono text-sm tabular-nums">{money(c.total)}</span>
                      </div>
                    </button>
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
        )}

        {/* Bills */}
        {!isEmpty && (
          <section className="mb-12" data-reveal>
            <p className="eyebrow mb-4">Recurring bills detected</p>
            {bills.length === 0 && (
              <p className="text-sm text-[var(--muted)]">No recurring bills detected.</p>
            )}
            <div className="grid gap-px bg-[var(--border)] rounded-lg overflow-hidden border border-[var(--border)] sm:grid-cols-2 lg:grid-cols-4">
              {bills.map((b) => (
                <button
                  key={b.id}
                  className="bg-[var(--surface)] p-4 text-left hover:bg-[var(--surface-2)] transition-colors"
                  onClick={() => {
                    openDrawer(`${b.merchantName} recurrence`, b.sourceTxnIds);
                    setHighlightIds(new Set(b.sourceTxnIds));
                  }}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm">{b.merchantName}</span>
                    <span className="font-mono text-sm tabular-nums">{money(b.typicalAmount)}</span>
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-1">
                    {b.periodicity} · next {b.nextExpectedDate ? b.nextExpectedDate.slice(0, 10) : "—"}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                    {b.sourceTxnIds.length} source{b.sourceTxnIds.length === 1 ? "" : "s"}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Ledger */}
        {!isEmpty && (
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
                    <th className="text-right font-medium px-3 py-2">Balance</th>
                    <th className="text-left font-medium px-3 py-2 hidden sm:table-cell">Method</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((t) => {
                    const hot = highlightIds.has(t.id);
                    return (
                      <tr
                        key={t.id}
                        className={`border-b border-[var(--border)] last:border-0 transition-colors ${
                          hot ? "bg-[var(--accent)]/15" : "hover:bg-[var(--surface-2)]"
                        }`}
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
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--muted)]">
                          {money(t.balance)}
                        </td>
                        <td className="px-3 py-2 text-xs text-[var(--muted)] hidden sm:table-cell">
                          {t.method ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-[var(--muted)]">
              Showing {ledger.length} of {txns.length}. Every aggregate above expands to the exact
              transactions behind it.
            </p>
          </section>
        )}

        {/* reset bill highlight when clicking empty space */}
        {highlightIds.size > 0 && (
          <button
            className="mt-4 text-xs text-[var(--muted)] hover:text-[var(--foreground)] underline-offset-2 hover:underline"
            onClick={() => setHighlightIds(new Set())}
          >
            Clear bill highlight
          </button>
        )}

        <footer className="mt-12 pt-6 border-t border-[var(--border)] text-xs text-[var(--muted)]">
          {status} · {txns.length} transactions · local Postgres + Ollama (optional)
        </footer>
      </div>

      <CitationDrawer
        open={drawer.open}
        title={drawer.title}
        sources={toSources(drawer.ids)}
        onClose={closeDrawer}
      />
    </main>
  );
}

function Stat({
  label,
  value,
  tone,
  sub,
  onClick,
}: {
  label: string;
  value: number;
  tone?: "pos" | "neg";
  sub?: string;
  onClick?: () => void;
}) {
  const animated = useCountUp(value);
  const display = `${animated < 0 ? "−" : ""}$${Math.abs(animated).toFixed(2)}`;
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className="bg-[var(--surface)] p-4 text-left disabled:cursor-default hover:bg-[var(--surface-2)] transition-colors disabled:hover:bg-[var(--surface)]"
    >
      <div className="text-xs text-[var(--muted)] mb-1">{label}</div>
      <div
        className={`font-mono text-xl tabular-nums ${
          tone === "pos" ? "text-[var(--positive)]" : tone === "neg" ? "text-[var(--negative)]" : ""
        }`}
      >
        {display}
      </div>
      {sub && <div className="text-[11px] text-[var(--muted)] mt-1">{sub}</div>}
    </button>
  );
}
