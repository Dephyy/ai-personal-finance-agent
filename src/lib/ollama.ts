// Thin Ollama client. Fully optional: if Ollama is down or the model is missing,
// every call returns null and the caller falls back to the rule engine.

export interface OllamaChatOptions {
  system: string;
  user: string;
  /** strict JSON mode via Ollama's `format` */
  json?: boolean;
  temperature?: number;
}

export class OllamaUnavailableError extends Error {}

function baseUrl(): string {
  return process.env.OLLAMA_BASE_URL || "http://localhost:11434";
}
function model(): string {
  return process.env.OLLAMA_MODEL || "llama3.2:3b";
}

let reachableCache: { ok: boolean; at: number } | null = null;
const REACH_TTL = 15_000;

export async function isOllamaReachable(): Promise<boolean> {
  const now = Date.now();
  if (reachableCache && now - reachableCache.at < REACH_TTL) return reachableCache.ok;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`${baseUrl()}/api/tags`, { signal: ctrl.signal });
    clearTimeout(t);
    reachableCache = { ok: res.ok, at: now };
    return res.ok;
  } catch {
    reachableCache = { ok: false, at: now };
    return false;
  }
}

export async function ollamaChat(opts: OllamaChatOptions): Promise<string | null> {
  if (!(await isOllamaReachable())) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20_000);
    const res = await fetch(`${baseUrl()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: model(),
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        format: opts.json ? "json" : undefined,
        options: { temperature: opts.temperature ?? 0.2 },
        stream: false,
      }),
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content ?? null;
  } catch {
    return null;
  }
}
