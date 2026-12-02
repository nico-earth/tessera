// Diagnostics: a small on-device log of AI errors (last 25), shown in Settings › Diagnostics.
// Keeps the raw provider message, HTTP status and the per-attempt trace that the friendly
// on-screen message hides. API keys are scrubbed before anything is stored.
const KEY = "shape.diag.v1";
const MAX = 25;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };

// sk-..., sk-proj-..., sk-ant-..., AIza... (Gemini), and anything after "Bearer ".
export const redact = (s) => String(s ?? "")
  .replace(/\b(sk-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{8,}/g, "$1…")
  .replace(/\b(AIza[0-9A-Za-z_-]{2})[0-9A-Za-z_-]{10,}/g, "$1…")
  .replace(/(Bearer\s+)\S+/gi, "$1…");

export function logError(stage, err, info = {}) {
  const entry = {
    at: new Date().toISOString(),
    stage,
    ...info,
    status: err?.status ?? null,
    name: err?.name || "Error",
    message: redact(err?.message),
    cause: err?.cause ? redact(err.cause.message || String(err.cause)) : null,
    trace: (err?.trace || []).map(redact),
  };
  write([entry, ...read()].slice(0, MAX));
  try { console.error("[Tessera]", JSON.stringify(entry)); } catch {}
  return entry;
}

export const diagLog = { list: read, clear: () => write([]) };

export function formatEntry(e) {
  return [
    `${e.at}  ${e.stage}  ${e.provider || "?"} / ${e.model || "?"}  (effort ${e.effort || "?"}, ${e.mode || "?"})`,
    `${e.status ? `HTTP ${e.status} · ` : ""}${e.name}: ${e.message}`,
    e.cause ? `cause: ${e.cause}` : null,
    ...e.trace.map((t) => `  · ${t}`),
  ].filter(Boolean).join("\n");
}

export function diagReport() {
  const nav = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return [`Tessera diagnostics · ${new Date().toISOString()}`, nav, "", ...read().map(formatEntry)].join("\n\n");
}
