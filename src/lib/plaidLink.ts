// Client-side Plaid Link launcher (no npm dep — Plaid Link loads from their CDN).
// Flow: GET /api/plaid/create-link-token -> open Link widget -> onSuccess POST
// /api/plaid/exchange with the public_token. Uses Sandbox by default.

const PLAID_SCRIPT = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";

type PlaidHandler = { open: () => void; exit: (err?: unknown, meta?: unknown) => void };

declare global {
  interface Window {
    Plaid?: {
      create: (config: {
        token: string;
        onSuccess: (publicToken: string, metadata: unknown) => void;
        onExit?: (err: unknown, metadata: unknown) => void;
      }) => PlaidHandler;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Plaid) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PLAID_SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load Plaid Link script"));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export async function openPlaidLink(onSuccess: () => void): Promise<void> {
  await loadScript();
  if (!window.Plaid) throw new Error("Plaid Link unavailable");

  const tokenResp = await fetch("/api/plaid/create-link-token", { method: "POST" });
  const { link_token, error } = await tokenResp.json();
  if (!tokenResp.ok || !link_token) throw new Error(error ?? "link token failed");

  return new Promise<void>((resolve, reject) => {
    const handler = window.Plaid!.create({
      token: link_token,
      onSuccess: async (publicToken: string) => {
        try {
          const ex = await fetch("/api/plaid/exchange", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ public_token: publicToken }),
          });
          if (!ex.ok) throw new Error("exchange failed");
          onSuccess();
          resolve();
        } catch (e) {
          reject(e);
        }
      },
      onExit: () => resolve(),
    });
    handler.open();
  });
}
