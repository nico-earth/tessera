// Calculator shape: the model writes formulas, the app evaluates them (public/formula.js).
// Sliders recompute instantly with no model call; letting go records a version you can undo.
import { el, editable, icon } from "../util.js";
import { computeAll, parse } from "../formula.js";

export const meta = { label: "Calculator", glyph: "🧮", views: ["calculator"] };

export function fmtNum(v, unit = "", decimals = 0) {
  if (v == null || !isFinite(v)) return "—";
  const d = Math.max(0, Math.min(6, decimals ?? 0));
  const n = Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  if (!unit) return n;
  if (/^[€$£¥₹₩₺₽]$|^(CHF|R\$)$/.test(unit)) return `${unit}${n}`;
  if (unit === "%") return `${n}%`;
  return `${n} ${unit}`;
}
const stepDecimals = (step) => { const s = String(step ?? 1); return s.includes(".") ? s.split(".")[1].length : 0; };

export function render(root, c, ctx) {
  const live = structuredClone(c); // what the sliders show right now (committed on release)
  const outEls = {}; // id -> { value, error }
  const headEls = {};
  let bar = null;

  const refresh = () => {
    const { values, errors } = computeAll(live);
    for (const o of live.outputs) {
      const txt = errors[o.id] ? "—" : fmtNum(values[o.id], o.unit, o.decimals);
      if (outEls[o.id]) { outEls[o.id].value.textContent = txt; outEls[o.id].error.textContent = errors[o.id] ? `Can't compute: ${errors[o.id]}` : ""; }
      if (headEls[o.id]) headEls[o.id].textContent = txt;
    }
    if (bar) drawBreakdown(bar, live, values);
  };

  const primary = c.outputs.filter((o) => o.primary);
  const head = el("div", { class: "calc-head card" },
    el("div", { class: "calc-primary" }, (primary.length ? primary : c.outputs.slice(-1)).map((o) =>
      el("div", { class: "calc-big" }, el("span", { class: "calc-big-label" }, o.label), headEls[o.id] = el("strong", { "aria-live": "polite" }, "")))),
    c.breakdown?.length ? (bar = el("div", { class: "calc-breakdown" })) : null);

  const inputs = el("section", { class: "block" }, el("h3", { class: "block-title" }, "Your numbers"),
    el("div", { class: "calc-inputs card" }, c.inputs.map((inp, i) => inputRow(inp, i))));

  function inputRow(inp, i) {
    const dec = stepDecimals(inp.step);
    const set = (v, commit) => {
      if (!isFinite(v)) return;
      live.inputs[i].value = v;
      num.value = String(v);
      if (v >= inp.min && v <= inp.max) slider.value = String(v);
      shown.textContent = fmtNum(v, inp.unit, dec);
      refresh();
      if (commit) ctx.commit((d) => { d.inputs[i].value = v; }, `Set ${inp.label} to ${fmtNum(v, inp.unit, dec)}`, { coalesce: `calc-${inp.id}` });
    };
    const shown = el("strong", { class: "calc-in-value" }, fmtNum(inp.value, inp.unit, dec));
    const slider = el("input", { type: "range", min: String(inp.min), max: String(inp.max), step: String(inp.step || 1), value: String(inp.value), "aria-label": inp.label,
      oninput: (e) => set(Number(e.target.value), false), onchange: (e) => set(Number(e.target.value), true) });
    const num = el("input", { type: "number", inputmode: "decimal", step: String(inp.step || "any"), value: String(inp.value), "aria-label": `${inp.label} (exact)`, class: "calc-num",
      onchange: (e) => set(Number(e.target.value), true) });
    return el("div", { class: "calc-in" },
      el("div", { class: "calc-in-top" },
        editable("label", inp.label, (v) => ctx.commit((d) => { d.inputs[i].label = v; }, `Renamed “${inp.label}”`), { cls: "calc-in-label" }),
        shown),
      slider,
      el("div", { class: "calc-in-bottom" },
        el("small", { class: "hint" }, inp.hint || `${fmtNum(inp.min, inp.unit, dec)} – ${fmtNum(inp.max, inp.unit, dec)}`),
        el("span", { class: "calc-exact" }, num, inp.unit ? el("small", {}, inp.unit) : null)));
  }

  const results = el("section", { class: "block" }, el("h3", { class: "block-title" }, "Results"),
    el("ul", { class: "calc-outputs card" }, c.outputs.map((o) => {
      const value = el("strong", { class: "calc-out-value" });
      const error = el("small", { class: "calc-err" });
      outEls[o.id] = { value, error };
      return el("li", { class: `${o.primary ? "is-primary" : ""} ${ctx.changed.has(o.id) ? "just-changed" : ""}` },
        el("details", {},
          el("summary", {}, el("span", { class: "calc-out-label" }, o.label), value),
          el("p", { class: "calc-explain" }, o.explain),
          el("code", { class: "calc-formula" }, prettyFormula(o.formula, live)),
          error,
          el("button", { class: "ghost tiny", onclick: () => ctx.focus({ kind: "result", id: o.id, label: o.label }) }, icon("target"), " Ask about this")));
    })));

  const notes = c.notes?.length ? el("section", { class: "block" }, el("h3", { class: "block-title" }, "Assumptions"),
    el("ul", { class: "calc-notes" }, c.notes.map((n) => el("li", {}, n)))) : null;

  root.append(...[head, inputs, results, notes].filter(Boolean),
    el("div", { class: "row" },
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Add an input for ") }, icon("plus"), " Add an input"),
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Also calculate ") }, icon("spark"), " Calculate something else")));
  refresh();
}

// Formulas shown with labels instead of ids, so they read like sentences.
function prettyFormula(f, c) {
  const names = Object.fromEntries([...c.inputs, ...c.outputs].map((x) => [x.id, x.label]));
  try { parse(f); } catch { return f; }
  return f.replace(/[A-Za-z_][A-Za-z0-9_]*/g, (id) => (names[id] ? `[${names[id]}]` : id)).replace(/\*/g, "×").replace(/\//g, "÷");
}

const PALETTE = ["var(--shape)", "color-mix(in srgb, var(--shape) 55%, var(--surface))", "color-mix(in srgb, var(--shape) 30%, var(--surface))", "color-mix(in srgb, var(--ink) 35%, var(--surface))"];
function drawBreakdown(box, c, values) {
  const parts = c.breakdown.map((id) => ({ id, o: c.outputs.find((x) => x.id === id), v: Math.max(0, values[id] || 0) })).filter((p) => p.o);
  const total = parts.reduce((s, p) => s + p.v, 0) || 1;
  box.replaceChildren(
    el("div", { class: "calc-bar", role: "img", "aria-label": parts.map((p) => `${p.o.label} ${Math.round((p.v / total) * 100)}%`).join(", ") },
      parts.map((p, i) => el("span", { style: { width: `${(p.v / total) * 100}%`, background: PALETTE[i % PALETTE.length] } }))),
    el("div", { class: "calc-legend" }, parts.map((p, i) => el("span", {}, el("i", { style: { background: PALETTE[i % PALETTE.length] } }), `${p.o.label} `, el("b", {}, fmtNum(p.v, p.o.unit, p.o.decimals)), ` · ${Math.round((p.v / total) * 100)}%`))));
}

export function toText(c) {
  const { values } = computeAll(c);
  return [
    ...c.inputs.map((i) => `${i.label}: ${fmtNum(i.value, i.unit, stepDecimals(i.step))}.`),
    ...c.outputs.map((o) => `${o.label}: ${fmtNum(values[o.id], o.unit, o.decimals)}.`),
  ].join(" ");
}
