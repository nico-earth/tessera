// Tiny zero-framework server: static PWA + one streaming endpoint.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { mockShape, mockPropose } from "../core/mock.js";
import { PROVIDERS } from "../public/providers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const VENDOR = { "/vendor/leaflet/": path.join(ROOT, "node_modules/leaflet/dist/") };
const PORT = Number(process.env.PORT || 3000);
// Provider: PROVIDER=anthropic|openai|gemini, or whichever *_API_KEY is set (Claude first). No key -> demo mode.
const PROVIDER_ID = PROVIDERS[process.env.PROVIDER] ? process.env.PROVIDER : ["anthropic", "openai", "gemini"].find((p) => process.env[PROVIDERS[p].envKey]) || "anthropic";
const MOCK = process.env.MOCK === "1" || process.argv.includes("--mock") || !process.env[PROVIDERS[PROVIDER_ID].envKey];
// Optional access code (set automatically by `npm run phone`): the AI endpoint then needs a cookie
// that you get by opening the app once with ?code=<code>. Static files stay public; they cost nothing.
const ACCESS_CODE = process.env.ACCESS_CODE || "";
const COOKIE = "shape_access";
function hasAccess(req) {
  if (!ACCESS_CODE) return true;
  const cookies = Object.fromEntries((req.headers.cookie || "").split(/;\s*/).filter(Boolean).map((c) => c.split("=").map(decodeURIComponent)));
  const given = Buffer.from(cookies[COOKIE] || "");
  const want = Buffer.from(ACCESS_CODE);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

const engine = MOCK ? null : await import("./engine.js");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

async function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let base = PUBLIC;
  for (const [prefix, dir] of Object.entries(VENDOR)) {
    if (urlPath.startsWith(prefix)) {
      base = dir;
      urlPath = urlPath.slice(prefix.length - 1);
    }
  }
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(base, urlPath));
  if (!file.startsWith(base)) return send(res, 403, "Forbidden");
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-cache",
    });
    res.end(body);
  } catch {
    // SPA fallback
    const body = await fs.readFile(path.join(PUBLIC, "index.html"));
    res.writeHead(200, { "content-type": TYPES[".html"] });
    res.end(body);
  }
}

function send(res, status, body, type = "text/plain") {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}

async function readJson(req, limit = 1_000_000) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error("Request too large");
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

// POST /api/shape  -> Server-Sent Events: progress* then workspace | error
async function handleShape(req, res) {
  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return send(res, 400, JSON.stringify({ error: e.message }), "application/json");
  }
  const intent = String(body.intent || "").trim().slice(0, 4000);
  if (!intent) return send(res, 400, JSON.stringify({ error: "intent is required" }), "application/json");

  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });
  const emit = (evt) => res.write(`data: ${JSON.stringify(evt)}\n\n`);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15000);

  const request = {
    intent,
    workspace: body.workspace ? stripMeta(body.workspace) : null,
    focus: body.focus || null,
    context: body.context || {},
    memory: Array.isArray(body.memory) ? body.memory.slice(0, 60).map((m) => String(m).slice(0, 200)) : [],
    plan: body.plan || null,
    source: body.source ? stripMeta(body.source) : null,
  };
  try {
    const ws = MOCK ? await mockShape(request, emit) : await engine.shapeIntent(request, emit);
    emit({ type: "workspace", workspace: ws });
  } catch (err) {
    console.error("[shape]", err.status ? `HTTP ${err.status}` : "", err.message, ...(err.trace?.length ? ["\n  " + err.trace.join("\n  ")] : []));
    emit({ type: "error", code: err.code || err.status || "error", message: friendly(err), trace: [`${err.status ? `HTTP ${err.status} ` : ""}${err.message}`, ...(err.trace || [])] });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}

function stripMeta(ws) {
  const { _meta, ...rest } = ws;
  return rest;
}

function friendly(err) {
  if (err.status === 401 || (err.status === 400 && /api key/i.test(err.message || ""))) return `The server's API key was rejected. Check ${PROVIDERS[PROVIDER_ID].envKey}.`;
  if (err.status === 429) return "Claude is busy right now. Try again in a moment.";
  if (err.status >= 500) return "Claude had a hiccup. Try again.";
  return err.message || "Something went wrong.";
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    // ?code=… : remember the access code in a cookie, then drop it from the address bar
    if (ACCESS_CODE && req.method === "GET" && url.searchParams.has("code")) {
      const ok = url.searchParams.get("code") === ACCESS_CODE;
      url.searchParams.delete("code");
      const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
      res.writeHead(302, {
        location: url.pathname + url.search,
        ...(ok ? { "set-cookie": `${COOKIE}=${encodeURIComponent(ACCESS_CODE)}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax${secure}` } : {}),
      });
      return res.end();
    }
    if (req.method === "POST" && req.url === "/api/propose") {
      if (!hasAccess(req)) return send(res, 401, JSON.stringify({ error: "This link needs its access code." }), "application/json");
      try {
        const body = await readJson(req);
        const r = { intent: String(body.intent || "").slice(0, 4000), context: body.context || {}, memory: Array.isArray(body.memory) ? body.memory.slice(0, 60) : [] };
        const plan = MOCK ? await mockPropose(r) : await engine.proposeLayout(r);
        return send(res, 200, JSON.stringify({ plan }), "application/json");
      } catch (err) {
        console.error("[propose]", err);
        return send(res, 200, JSON.stringify({ error: friendly(err) }), "application/json");
      }
    }
    if (req.method === "POST" && req.url === "/api/shape") {
      if (!hasAccess(req)) return send(res, 401, JSON.stringify({ error: "This link needs its access code. Open the full link (or scan the QR code) shown on your computer." }), "application/json");
      return await handleShape(req, res);
    }
    if (req.method === "GET" && req.url === "/api/health") {
      return send(
        res,
        200,
        JSON.stringify({ ok: true, mode: MOCK ? "mock" : "live", access: hasAccess(req), ...(engine?.engineInfo || {}) }),
        "application/json"
      );
    }
    if (req.method === "GET") return await serveStatic(req, res);
    send(res, 405, "Method not allowed");
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, "Server error");
  }
});

server.listen(PORT, () => {
  console.log(`Tessera on http://localhost:${PORT}  (${MOCK ? "demo mode: no API key" : "live: " + PROVIDERS[PROVIDER_ID].label + " · " + engine.engineInfo.model})${ACCESS_CODE ? "  · access code required" : ""}`);
});
