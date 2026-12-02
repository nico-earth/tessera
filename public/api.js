// Transport: where intents go.
//  - "direct": a key for the chosen provider is set in Settings -> this device calls Claude/OpenAI/Gemini itself
//  - "server": no key here, but a Tessera server is reachable (it holds the key in an env var)
//  - "demo":   neither -> local sample workspaces so the app still works
import { settings, memoryStore, activeKey, activeModel } from "./settings.js";
import { logError } from "./diag.js";

// Record the raw error (Settings › Diagnostics) before turning it into a friendly message.
const report = (stage, e, extra = {}) => { logError(stage, e, { provider: settings.provider, model: activeModel(), effort: settings.effort, mode: mode(), ...extra }); return new Error(friendly(e)); };

let serverInfo = null;
let bundlePromise = null;
const bundle = () => (bundlePromise ??= import("./build/engine.js"));

export async function health() {
  try {
    const r = await fetch("/api/health", { cache: "no-store" });
    const j = await r.json();
    serverInfo = j && j.ok ? j : null;
  } catch { serverInfo = null; }
  return serverInfo || { ok: false };
}

export function mode() {
  if (activeKey()) return "direct";
  if (serverInfo && serverInfo.mode === "live") return "server";
  if (serverInfo) return "server-demo";
  return "demo";
}

function context(inputMode) {
  return {
    localTime: new Date().toLocaleString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: navigator.language,
    inputMode,
  };
}

let direct = null;
async function directEngine() {
  const key = `${settings.provider}|${activeKey()}|${activeModel()}|${settings.effort}`;
  if (direct?.key !== key) {
    const { directEngine: make } = await bundle();
    direct = { key, engine: make({ provider: settings.provider, apiKey: activeKey(), model: activeModel(), effort: settings.effort }) };
  }
  return direct.engine;
}

function friendly(err) {
  const s = err?.status;
  if (s === 401 || (s === 400 && /api key/i.test(err?.message || ""))) return "Your API key was rejected. Check it in Settings.";
  if (s === 404) return `That model isn't available with this key (${err?.message || "not found"}). Pick another model in Settings.`;
  if (s === 403) return "This API key isn't allowed to use that model. Check Settings.";
  if (s === 429) return "The AI is busy or your usage limit was reached. Try again in a moment.";
  if (s >= 500) return "The AI service had a hiccup. Try again.";
  if ((err?.name === "TypeError" && /fetch|network/i.test(err.message)) || /^Connection error/i.test(err?.message || "")) return "Couldn't reach the AI service. Check your internet connection and try again.";
  return err?.message || "Something went wrong.";
}

const withAbort = (p, signal) => new Promise((resolve, reject) => {
  if (signal) signal.addEventListener("abort", () => reject(Object.assign(new Error("Stopped"), { name: "AbortError" })), { once: true });
  p.then(resolve, reject);
});

export async function shape({ intent, workspace = null, focus = null, inputMode = "text", plan = null, source = null }, onProgress, signal) {
  const strip = (w) => (w ? (({ _meta, ...rest }) => rest)(w) : null);
  const req = { intent, workspace, focus, context: context(inputMode), memory: memoryStore.texts(), plan, source: strip(source) };
  const m = mode();
  if (m === "direct") {
    const engine = await directEngine();
    const strip = workspace ? (({ _meta, ...rest }) => rest)(workspace) : null;
    try { return await withAbort(engine.shape({ ...req, workspace: strip }, (e) => onProgress?.(e)), signal); }
    catch (e) { if (e.name === "AbortError") throw e; throw report(workspace ? "edit" : "build", e); }
  }
  if (m === "demo") {
    const { mockShape } = await bundle();
    return withAbort(mockShape(req, (e) => onProgress?.(e)), signal);
  }
  return serverShape(req, onProgress, signal);
}

export async function propose({ intent, note = "", inputMode = "text" }, signal) {
  const req = { intent: note ? `${intent}\n\nAbout the layout: ${note}` : intent, context: context(inputMode), memory: memoryStore.texts() };
  const m = mode();
  if (m === "direct") {
    const engine = await directEngine();
    try { return await withAbort(engine.propose(req), signal); }
    catch (e) { if (e.name === "AbortError") throw e; throw report("preview", e); }
  }
  if (m === "demo") { const { mockPropose } = await bundle(); return mockPropose(req); }
  const res = await fetch("/api/propose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) { const e = Object.assign(new Error(j.error || `Request failed (${res.status})`), { status: res.status }); logError("preview", e, { mode: mode() }); throw e; }
  return j.plan;
}

export async function testKey({ provider, apiKey, model }) {
  const { testKey: t } = await bundle();
  try { return await t({ provider, apiKey, model }); } catch (e) { throw report("key check", e, { provider, model }); }
}

async function serverShape(body, onProgress, signal) {
  const res = await fetch("/api/shape", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    let msg = `Request failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch {}
    const e = Object.assign(new Error(msg), { status: res.status }); logError("build", e, { mode: mode() }); throw e;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      const evt = JSON.parse(line.slice(6));
      if (evt.type === "progress") onProgress?.(evt);
      else if (evt.type === "workspace") return evt.workspace;
      else if (evt.type === "error") { const e = Object.assign(new Error(evt.message), { code: evt.code, trace: evt.trace }); logError("build", e, { mode: mode() }); throw e; }
    }
  }
  throw new Error("The connection closed before the workspace was ready.");
}
