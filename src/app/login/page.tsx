"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setBusy(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => ({}));
    setError(data.error || "Something went wrong.");
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-6">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span className="text-xs uppercase tracking-widest text-[var(--muted)]">
            Finance Agent
          </span>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-6">
          <div className="flex mb-6 text-sm">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 pb-2 ${mode === "login" ? "text-[var(--text)] border-b border-[var(--accent)]" : "text-[var(--muted)]"}`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 pb-2 ${mode === "register" ? "text-[var(--text)] border-b border-[var(--accent)]" : "text-[var(--muted)]"}`}
            >
              Register
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md bg-[var(--bg)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md bg-[var(--bg)] border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
                placeholder={mode === "register" ? "at least 8 characters" : "••••••••"}
              />
            </div>

            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-black disabled:opacity-50"
            >
              {busy ? "…" : mode === "login" ? "Log in" : "Create account"}
            </button>
          </form>
        </div>
        <p className="text-xs text-[var(--muted)] mt-4 text-center">
          Local accounts. Data stays in your Postgres.
        </p>
      </div>
    </main>
  );
}
