// Settings + Memory, stored on this device only.
const KEY = "shape.settings.v1";
const MEM = "shape.memory.v1";
import { PROVIDERS } from "./providers.js";
const DEFAULTS = {
  provider: "anthropic", // anthropic | openai | gemini
  keys: { anthropic: "", openai: "", gemini: "" },
  models: { anthropic: PROVIDERS.anthropic.defaultModel, openai: PROVIDERS.openai.defaultModel, gemini: PROVIDERS.gemini.defaultModel },
  effort: "medium",
  previewFirst: false,
  learn: "ask", // ask | auto | off
  speakAfterVoice: true,
  theme: "system", // system | light | dark
  accent: "auto", // auto (per shape) | ocean | forest | ember | berry | graphite
  textSize: "m", // s | m | l | xl
  reduceMotion: false,
};
const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const settings = { ...DEFAULTS, ...read(KEY, {}) };
// v0.2 stored a single Claude key/model: move them into the per-provider maps.
if ("apiKey" in settings || "model" in settings) {
  settings.keys = { ...DEFAULTS.keys, ...settings.keys, anthropic: settings.keys?.anthropic || settings.apiKey || "" };
  settings.models = { ...DEFAULTS.models, ...settings.models, ...(settings.model ? { anthropic: settings.model } : {}) };
  delete settings.apiKey; delete settings.model;
  write(KEY, settings);
}
settings.keys = { ...DEFAULTS.keys, ...settings.keys };
settings.models = { ...DEFAULTS.models, ...settings.models };
if (!PROVIDERS[settings.provider]) settings.provider = "anthropic";
export const activeKey = () => settings.keys[settings.provider] || "";
export const activeModel = () => settings.models[settings.provider] || PROVIDERS[settings.provider].defaultModel;
export const providerLabel = () => PROVIDERS[settings.provider].label;
export function setProviderValue(map, provider, value) { setSetting(map, { ...settings[map], [provider]: value }); }
const listeners = new Set();
export function setSetting(key, value) {
  settings[key] = value;
  write(KEY, settings);
  applyAppearance();
  listeners.forEach((fn) => fn(key, value));
}
export const onSettings = (fn) => listeners.add(fn);

// ---- appearance ----
export const ACCENTS = { ocean: ["#2563a8", "#7fb3f0"], forest: ["#2f6e4a", "#7fcf9e"], ember: ["#b4531f", "#f0a070"], berry: ["#9b2f6b", "#f08ab8"], graphite: ["#3d3a35", "#d8d2c8"] };
const SIZES = { s: "15px", m: "16px", l: "18px", xl: "20px" };
export function applyAppearance() {
  const root = document.documentElement;
  if (settings.theme === "system") delete root.dataset.theme; else root.dataset.theme = settings.theme;
  root.style.fontSize = SIZES[settings.textSize] || SIZES.m;
  document.body.style.fontSize = SIZES[settings.textSize] || SIZES.m;
  root.classList.toggle("reduce-motion", !!settings.reduceMotion);
  const a = ACCENTS[settings.accent];
  if (a) { root.dataset.accent = settings.accent; root.style.setProperty("--fixed-accent-light", a[0]); root.style.setProperty("--fixed-accent-dark", a[1]); }
  else { delete root.dataset.accent; }
  syncStatusBar();
}
// Android app: make the status bar's clock/battery icons readable on the app's theme.
function syncStatusBar() {
  if (!window.Capacitor?.isNativePlatform?.()) return;
  const dark = settings.theme === "dark" || (settings.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  import("./build/native.js").then(({ SystemBars }) => SystemBars?.setStyle({ style: dark ? "DARK" : "LIGHT" })).catch(() => {});
}
try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncStatusBar); } catch {}

// ---- memory: short facts/preferences sent with every request ----
let memory = read(MEM, []);
export const memoryStore = {
  list: () => [...memory],
  texts: () => memory.map((m) => m.text),
  has: (text) => memory.some((m) => m.text.toLowerCase() === text.trim().toLowerCase()),
  add(text, source = "you") {
    text = text.trim().slice(0, 200);
    if (!text || this.has(text)) return null;
    const item = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, text, source, at: Date.now() };
    memory.push(item); write(MEM, memory); return item;
  },
  update(id, text) { const m = memory.find((x) => x.id === id); if (m) { m.text = text.trim(); write(MEM, memory); } },
  remove(id) { memory = memory.filter((m) => m.id !== id); write(MEM, memory); },
  clear() { memory = []; write(MEM, memory); },
};
