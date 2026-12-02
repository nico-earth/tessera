// Records the README demo GIFs from the app's demo (mock) mode.
//
//   npm i --no-save playwright gifenc pngjs     (one time; --no-save keeps package.json untouched)
//   npx playwright install chromium             (one time, ~150 MB)
//   node scripts/record-demo.mjs                 -> docs/demo/intent.gif
//   node scripts/record-demo.mjs all             -> all five GIFs
//   node scripts/record-demo.mjs recipe slides   -> just those
//
// It starts its own demo server on port 3210 (no API key used), drives a phone-sized
// Chromium (390x760, rendered at 2x then downsampled for crisp text), and writes GIFs
// with a single shared palette. No ffmpeg needed. Map tiles need internet access.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { GIFEncoder, quantize, applyPalette } = require("gifenc");
const { PNG } = require("pngjs");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "demo");
const PORT = Number(process.env.DEMO_PORT || 3210);
const URL_ = `http://localhost:${PORT}`;
const ALL = ["intent", "recipe", "slides", "calculator", "decision"];
const args = process.argv.slice(2);
const wanted = args.includes("all") ? ALL : args.length ? args : ["intent"];
for (const w of wanted) if (!ALL.includes(w)) { console.error(`Unknown scenario "${w}". Pick from: ${ALL.join(", ")}, all`); process.exit(1); }

// ── tiny recorder: frames in memory, each with its own duration ─────────────
function recorder(page) {
  const frames = [];
  const r = {
    frames,
    async shot(ms = 120) { frames.push({ png: await page.screenshot(), ms }); },
    async hold(ms, step = 150) { for (let t = 0; t < ms; t += step) { await page.waitForTimeout(step - 40); await r.shot(step); } },
    async type(sel, text) { const el = page.locator(sel); await el.click(); for (let i = 0; i < text.length; i += 2) { await el.pressSequentially(text.slice(i, i + 2), { delay: 15 }); await r.shot(70); } },
    async scroll(dy, steps = 12) { for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await page.waitForTimeout(60); await r.shot(80); } },
    async slide(loc, from, to, steps = 14) {
      for (let i = 0; i <= steps; i++) {
        await loc.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, from + ((to - from) * i) / steps);
        await page.waitForTimeout(30); await r.shot(90);
      }
      await loc.evaluate((e) => e.dispatchEvent(new Event("change", { bubbles: true })));
    },
    async into(loc) { await loc.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(150); },
    reset() { frames.length = 0; },
  };
  return r;
}

async function dismissNotes(page) {
  for (const t of ["No", "Looks right"]) {
    const b = page.locator("button.chip", { hasText: new RegExp(`^${t}$`) });
    if (await b.count()) await b.first().click().catch(() => {});
  }
}
const waitForTiles = (page) => page.waitForFunction(() => [...document.querySelectorAll("img.leaflet-tile")].filter((i) => i.complete && i.naturalWidth).length >= 4, null, { timeout: 10000 }).catch(() => console.warn("  (map tiles did not load: is the PC online?)"));

// ── scenarios ───────────────────────────────────────────────────────────────
const SCENARIOS = {
  async intent(page, r) {
    await r.hold(900);
    await r.type("textarea", "Plan a relaxed day trip to Bruges from Brussels by train");
    await r.hold(500);
    await page.locator("button.send").click();
    await r.hold(2400, 120);
    await waitForTiles(page);
    await r.hold(1600);
    await r.scroll(520, 14); await r.hold(900);
    await r.scroll(520, 14); await r.hold(1400);
  },
  async recipe(page, r) {
    await page.locator(".starter.card").nth(1).click(); await page.waitForTimeout(3500); await dismissNotes(page);
    await r.hold(900);
    const plus = page.locator("button.mini", { hasText: "+" }).first(); await r.into(plus); await r.hold(600);
    for (let i = 0; i < 4; i++) { await plus.click(); await r.hold(450); }
    const sw = page.locator("button.chip.swap", { hasText: "Swap (2)" }).first(); await r.into(sw); await r.hold(700);
    await sw.click(); await r.hold(800);
    await page.locator("button.swap-opt", { hasText: "maple syrup" }).first().click(); await r.hold(1800);
    await r.into(plus); await r.hold(1600);
  },
  async slides(page, r) {
    await page.locator(".starter.card").nth(2).click(); await page.waitForTimeout(3500);
    await r.hold(1000); await r.scroll(400, 10); await r.hold(600);
    const s = page.locator("button", { hasText: "Slides" }).first(); await r.into(s); await r.hold(600);
    await s.click(); await r.hold(1800);
    const strip = page.locator(".slides").first(); await r.into(strip); await r.hold(700);
    const w = await strip.evaluate((e) => e.clientWidth * 0.82);
    for (let k = 0; k < 3; k++) {
      for (let j = 1; j <= 8; j++) { await strip.evaluate((e, x) => { e.style.scrollSnapType = "none"; e.scrollLeft = x; }, w * k + (w * j) / 8); await page.waitForTimeout(25); await r.shot(60); }
      await r.hold(900);
    }
    await strip.evaluate((e) => { e.scrollLeft = 0; });
    const d = page.locator("button:not(.shape-badge)", { hasText: /^📄 Document$/ }).first(); await r.into(d); await r.hold(400); await d.click(); await r.hold(1500);
  },
  async calculator(page, r) {
    await page.locator(".starter.card").nth(3).click(); await page.waitForTimeout(3500); await dismissNotes(page);
    const s = page.locator("input[type=range]"); await page.evaluate(() => window.scrollTo(0, 0)); await r.hold(1200);
    await r.slide(s.nth(0), 350000, 280000); await r.hold(700);
    await r.slide(s.nth(0), 280000, 450000, 20); await r.hold(700);
    await r.slide(s.nth(1), 20, 10, 10); await r.hold(700);
    await r.slide(s.nth(1), 10, 30, 14); await r.hold(1500);
  },
  async decision(page, r) {
    await page.locator(".starter.card").nth(4).click(); await page.waitForTimeout(3500); await dismissNotes(page);
    const s = page.locator("input[type=range]");
    await page.evaluate(() => window.scrollTo(0, 120)); await r.hold(1000);
    const labels = await s.evaluateAll((es) => es.map((e) => e.getAttribute("aria-label") || ""));
    const pi = labels.findIndex((l) => /price/i.test(l)), bi = labels.findIndex((l) => /battery/i.test(l));
    await r.slide(s.nth(pi), Number(await s.nth(pi).inputValue()), 0, 12); await r.hold(900);
    await r.slide(s.nth(bi), Number(await s.nth(bi).inputValue()), 10, 6); await r.hold(1200);
    await r.slide(s.nth(pi), 0, 10, 14); await r.hold(2000);
  },
};

// ── GIF encoding: 2x screenshots → 1x box downsample → shared palette ───────
function downsample({ width, height, data }) {
  const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    for (let c = 0; c < 4; c++) {
      const i = ((2 * y) * width + 2 * x) * 4 + c;
      out[o + c] = (data[i] + data[i + 4] + data[i + width * 4] + data[i + width * 4 + 4] + 2) >> 2;
    }
  }
  return { w, h, rgba: out };
}
function writeGif(frames, file) {
  const imgs = frames.map((f) => ({ ...downsample(PNG.sync.read(f.png)), ms: f.ms }));
  const { w, h } = imgs[0];
  const step = Math.max(1, Math.floor(imgs.length / 12)); // sample ~12 frames for one stable palette
  const sample = new Uint8Array(w * h * 4 * Math.ceil(imgs.length / step)); let off = 0;
  for (let i = 0; i < imgs.length; i += step) { sample.set(imgs[i].rgba, off); off += imgs[i].rgba.length; }
  const palette = quantize(sample.subarray(0, off), 191);
  const T = palette.length; palette.push([255, 0, 255]); // extra entry = "unchanged" (transparent)
  const gif = GIFEncoder();
  let prev = null;
  for (const im of imgs) {
    const idx = applyPalette(im.rgba, palette.slice(0, T));
    if (!prev) { gif.writeFrame(idx, w, h, { palette, delay: im.ms }); prev = idx; continue; }
    // Pixels identical to the previous frame become transparent: much smaller files.
    const delta = new Uint8Array(idx.length);
    for (let i = 0; i < idx.length; i++) delta[i] = idx[i] === prev[i] ? T : idx[i];
    gif.writeFrame(delta, w, h, { transparent: true, transparentIndex: T, dispose: 1, delay: im.ms });
    prev = idx;
  }
  gif.finish();
  fs.writeFileSync(file, gif.bytes());
  return (fs.statSync(file).size / 1024).toFixed(0);
}

// ── main ────────────────────────────────────────────────────────────────────
const server = spawn(process.execPath, ["server/index.js", "--mock"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
const stop = () => { try { server.kill(); } catch {} };
process.on("exit", stop);
try {
  for (let i = 0; ; i++) { try { if ((await fetch(URL_)).ok) break; } catch {} if (i > 50) throw new Error("Demo server did not start. Did you run `npm install` and `npm run build`?"); await new Promise((r) => setTimeout(r, 200)); }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const name of wanted) {
    const page = await browser.newPage({ viewport: { width: 390, height: name === "decision" ? 1040 : 760 }, deviceScaleFactor: 2 });
    await page.goto(URL_); await page.waitForTimeout(700);
    const r = recorder(page);
    process.stdout.write(`Recording ${name}… `);
    await SCENARIOS[name](page, r);
    const file = path.join(OUT, `${name}.gif`);
    console.log(`${r.frames.length} frames → ${path.relative(ROOT, file)} (${writeGif(r.frames, file)} KB)`);
    await page.close();
  }
  await browser.close();
} finally { stop(); }
