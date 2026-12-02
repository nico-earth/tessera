// Canvas shape: an open-ended layout Claude composes from familiar building blocks.
// Every block is directly editable; "controls" blocks feed their values back to Claude.
import { el, editable, icon, uid } from "../util.js";
import { drawMap } from "./itinerary.js";

export const meta = { label: "Canvas", glyph: "✨", views: ["blocks"] };

const KIND_LABEL = { text: "Text", checklist: "Checklist", table: "Table", tiles: "Numbers", chart: "Chart", timeline: "Timeline", map: "Map", cards: "Cards", controls: "Settings" };

export function render(root, c, ctx) {
  const grid = el("div", { class: "canvas-grid" });
  c.blocks.forEach((b, i) => {
    let body;
    try { body = (RENDER[b.kind] || unknown)(b, ctx, (mut, note, opts) => ctx.commit((d) => mut(d.blocks.find((x) => x.id === b.id).data), note, opts)); }
    catch (e) { console.error(e); body = unknown(b); }
    grid.append(el("section", { class: `cblock card kind-${b.kind} w-${b.width === "half" ? "half" : "full"} ${ctx.changed.has(b.id) ? "just-changed" : ""}`, id: `blk-${b.id}` },
      el("header", { class: "cblock-head" },
        b.title ? editable("h3", b.title, (v) => ctx.commit((d) => { d.blocks.find((x) => x.id === b.id).title = v; }, `Renamed “${b.title}”`), { cls: "cblock-title" }) : el("span", { class: "cblock-kind" }, KIND_LABEL[b.kind] || b.kind),
        el("span", { class: "cblock-tools" },
          el("button", { class: "mini", "aria-label": "Move up", disabled: i === 0, onclick: () => ctx.commit((d) => { mv(d.blocks, i, i - 1); }, `Moved ${label(b)} up`) }, icon("up")),
          el("button", { class: "mini", title: "Point Claude at this", "aria-label": `Refine ${label(b)}`, onclick: () => ctx.focus({ kind: `${b.kind} block`, id: b.id, label: label(b) }) }, icon("target")),
          el("button", { class: "mini danger", "aria-label": `Remove ${label(b)}`, onclick: () => ctx.commit((d) => { d.blocks = d.blocks.filter((x) => x.id !== b.id); }, `Removed ${label(b)}`) }, icon("trash")))),
      body));
  });
  root.append(grid, el("button", { class: "ghost add", onclick: () => ctx.prompt("Add a block with ") }, icon("spark"), " Ask Claude to add a block"));
}

const label = (b) => b.title || KIND_LABEL[b.kind] || b.kind;
function mv(a, i, j) { [a[i], a[j]] = [a[j], a[i]]; }
function unknown(b) { return el("p", { class: "hint" }, `This block (${b.kind}) couldn't be shown.`); }

export function fmt(v, unit = "") {
  const n = typeof v === "number" ? v.toLocaleString(undefined, { maximumFractionDigits: 1 }) : String(v);
  if (!unit) return n;
  if (/^[€$£¥₹]$/.test(unit)) return `${unit}${n}`;
  if (unit === "%") return `${n}%`;
  return `${n} ${unit}`;
}

const RENDER = {
  text(b, ctx, set) {
    return editable("div", b.data.body, (v) => set((d) => { d.body = v; }, `Edited ${label(b)}`), { multiline: true, cls: "ctext", placeholder: "Write something…" });
  },

  checklist(b, ctx, set) {
    const items = b.data.items;
    const done = items.filter((x) => x.done).length;
    return el("div", {},
      items.length ? el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(items.length), "aria-valuenow": String(done) }, el("span", { style: { width: `${(done / items.length) * 100}%` } }), el("small", {}, `${done} of ${items.length} done`)) : null,
      el("ul", { class: "checklist" }, items.map((it) => el("li", { class: it.done ? "done" : "" },
        el("input", { type: "checkbox", checked: it.done, "aria-label": it.text, onchange: (e) => set((d) => { d.items.find((x) => x.id === it.id).done = e.target.checked; }, `${e.target.checked ? "Ticked" : "Unticked"} “${it.text}”`) }),
        editable("span", it.text, (v) => set((d) => { const x = d.items.find((y) => y.id === it.id); if (v) x.text = v; else d.items = d.items.filter((y) => y.id !== it.id); }, `Edited “${it.text}”`))))),
      el("button", { class: "ghost tiny", onclick: () => set((d) => { d.items.push({ id: uid("k"), text: "New item", done: false }); }, "Added an item") }, "+ item"));
  },

  table(b, ctx, set) {
    const { columns, rows, highlightRow } = b.data;
    return el("div", { class: "table-scroll", tabindex: "0", role: "region", "aria-label": label(b) },
      el("table", { class: "ctable" },
        el("thead", {}, el("tr", {}, columns.map((h, ci) => el("th", { scope: "col" }, editable("span", h, (v) => set((d) => { d.columns[ci] = v; }, `Renamed column ${ci + 1}`)))))),
        el("tbody", {}, rows.map((r, ri) => el("tr", { class: ri === highlightRow ? "hl" : "" },
          r.map((cell, ci) => el(ci === 0 ? "th" : "td", ci === 0 ? { scope: "row" } : {}, editable("span", cell, (v) => set((d) => { d.rows[ri][ci] = v; }, `Edited a cell in ${label(b)}`)))))))));
  },

  tiles(b, ctx, set) {
    return el("div", { class: "tiles" }, b.data.tiles.map((t, i) => el("div", { class: "tile" },
      editable("strong", t.value, (v) => set((d) => { d.tiles[i].value = v; }, `Changed ${t.label}`)),
      el("span", {}, t.label),
      t.note ? el("small", {}, t.note) : null)));
  },

  chart(b, ctx, set) {
    const wrap = el("div", { class: "chart" });
    const readout = el("p", { class: "readout", "aria-live": "polite" }, " ");
    let showTable = false;
    const draw = () => {
      const body = showTable ? dataTable(b, set) : svgChart(b.data, (p) => { readout.textContent = p ? `${p.label}: ${fmt(p.value, b.data.unit)}` : " "; });
      wrap.replaceChildren(...[readout, body,
        b.data.chartType === "donut" && !showTable ? legend(b.data) : null,
        el("button", { class: "ghost tiny", onclick: () => { showTable = !showTable; draw(); } }, showTable ? "Show chart" : "Show data")].filter(Boolean));
    };
    draw();
    return wrap;
  },

  timeline(b, ctx, set) {
    return el("ol", { class: "ctimeline" }, b.data.entries.map((e) => el("li", {},
      el("span", { class: "when" }, editable("span", e.when, (v) => set((d) => { d.entries.find((x) => x.id === e.id).when = v; }, `Moved “${e.title}”`))),
      el("div", {},
        editable("strong", e.title, (v) => set((d) => { d.entries.find((x) => x.id === e.id).title = v; }, `Renamed “${e.title}”`)),
        editable("p", e.detail, (v) => set((d) => { d.entries.find((x) => x.id === e.id).detail = v; }, `Edited “${e.title}”`), { multiline: true, placeholder: "Details" })))));
  },

  map(b) {
    const box = el("div", { class: "map" });
    const places = b.data.places.filter((p) => isFinite(p.lat) && isFinite(p.lng));
    queueMicrotask(() => drawMap(box, { area: b.title || "", stops: places }));
    return el("div", {}, box, el("ol", { class: "places" }, b.data.places.map((p) => el("li", {}, el("strong", {}, p.name), p.note ? ` · ${p.note}` : "",
      " ", el("a", { class: "tag link", target: "_blank", rel: "noopener", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}` }, "Maps ↗")))));
  },

  cards(b, ctx, set) {
    return el("div", { class: "cards" }, b.data.cards.map((c) => el("article", { class: "bcard" },
      c.tag ? el("span", { class: "tag" }, c.tag) : null,
      editable("h4", c.title, (v) => set((d) => { d.cards.find((x) => x.id === c.id).title = v; }, `Renamed “${c.title}”`)),
      editable("p", c.body, (v) => set((d) => { d.cards.find((x) => x.id === c.id).body = v; }, `Edited “${c.title}”`), { multiline: true }))));
  },

  controls(b, ctx, set) {
    const ctrls = b.data.controls;
    const changed = ctrls.some((c) => c._initial !== undefined && c._initial !== c.value);
    return el("div", { class: "controls" },
      ctrls.map((c) => {
        const save = (value) => set((d) => { const x = d.controls.find((y) => y.id === c.id); if (x._initial === undefined) x._initial = x.value; x.value = value; }, `Set ${c.label} to ${typeof value === "boolean" ? (value ? "on" : "off") : fmt(value, c.unit)}`, { coalesce: `ctl-${c.id}` });
        if (c.control === "slider") {
          const out = el("output", {}, fmt(c.value, c.unit));
          return el("label", { class: "ctl" }, el("span", { class: "ctl-label" }, c.label, out),
            el("input", { type: "range", min: c.min ?? 0, max: c.max ?? 100, step: c.step ?? 1, value: c.value, oninput: (e) => { out.textContent = fmt(Number(e.target.value), c.unit); }, onchange: (e) => save(Number(e.target.value)) }));
        }
        if (c.control === "toggle") {
          return el("label", { class: "ctl ctl-toggle" }, el("span", { class: "ctl-label" }, c.label),
            el("input", { type: "checkbox", role: "switch", checked: !!c.value, onchange: (e) => save(e.target.checked) }));
        }
        return el("div", { class: "ctl" }, el("span", { class: "ctl-label" }, c.label),
          el("div", { class: "choices", role: "radiogroup", "aria-label": c.label }, (c.options || []).map((o) => el("button", { class: `chip ${o === c.value ? "on" : ""}`, role: "radio", "aria-checked": String(o === c.value), onclick: () => save(o) }, o))));
      }),
      el("button", { class: changed ? "primary" : "ghost", onclick: () => ctx.run(`Update everything using these settings: ${ctrls.map((c) => `${c.label} = ${typeof c.value === "boolean" ? (c.value ? "yes" : "no") : fmt(c.value, c.unit)}`).join("; ")}.`) }, icon("spark"), " Update with these settings"));
  },
};

// ---------- charts: thin marks, one hue for one series, categorical slots for parts of a whole ----------
const CAT_LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
const CAT_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"];
const dark = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
const cat = (i) => (dark() ? CAT_DARK : CAT_LIGHT)[i % 6];
const NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max || 1)); return Math.ceil(max / p / (max / p > 5 ? 2 : 1)) * p * (max / p > 5 ? 2 : 1); };

function svgChart(d, onHover) {
  const pts = d.points;
  if (!pts.length) return el("p", { class: "hint" }, "No data yet.");
  if (d.chartType === "donut") return donut(d, onHover);
  if (d.chartType === "line") return line(d, onHover);
  return bars(d, onHover);
}

function bars(d, onHover) {
  // horizontal bars: labels stay readable on a phone
  const W = 340, rowH = 30, padL = 92, padR = 56, H = d.points.length * rowH + 8;
  const max = Math.max(...d.points.map((p) => p.value), 0) || 1;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "svgchart", role: "img", "aria-label": d.points.map((p) => `${p.label} ${fmt(p.value, d.unit)}`).join(", ") });
  d.points.forEach((p, i) => {
    const y = i * rowH + 6, w = Math.max(2, ((W - padL - padR) * Math.max(0, p.value)) / max);
    const g = s("g", { class: "mark", tabindex: "0" },
      s("text", { x: padL - 8, y: y + 15, "text-anchor": "end", class: "axis-label" }, truncate(p.label, 14)),
      s("path", { d: roundedBar(padL, y + 3, w, 16), fill: "var(--shape)" }),
      s("text", { x: padL + w + 6, y: y + 15, class: "value-label" }, fmt(p.value, d.unit)),
      s("rect", { x: 0, y, width: W, height: rowH, fill: "transparent" }),
      s("title", {}, `${p.label}: ${fmt(p.value, d.unit)}`));
    hover(g, p, onHover);
    svg.append(g);
  });
  return svg;
}
function roundedBar(x, y, w, h) { const r = Math.min(4, w / 2); return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`; }

function line(d, onHover) {
  const W = 340, H = 170, padL = 44, padR = 12, padT = 12, padB = 26;
  const vals = d.points.map((p) => p.value);
  const max = nice(Math.max(...vals, 0)), min = Math.min(0, ...vals);
  const x = (i) => padL + (i * (W - padL - padR)) / Math.max(1, d.points.length - 1);
  const y = (v) => padT + (H - padT - padB) * (1 - (v - min) / (max - min || 1));
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "svgchart", role: "img", "aria-label": `${d.points[0].label} ${fmt(vals[0], d.unit)} to ${d.points.at(-1).label} ${fmt(vals.at(-1), d.unit)}` });
  for (const t of [min, (min + max) / 2, max]) svg.append(s("line", { x1: padL, x2: W - padR, y1: y(t), y2: y(t), class: "grid" }), s("text", { x: padL - 6, y: y(t) + 4, "text-anchor": "end", class: "axis-label" }, compact(t, d.unit)));
  const every = Math.ceil(d.points.length / 6);
  d.points.forEach((p, i) => { if (i % every === 0 || i === d.points.length - 1) svg.append(s("text", { x: x(i), y: H - 6, "text-anchor": "middle", class: "axis-label" }, truncate(p.label, 6))); });
  svg.append(s("path", { d: d.points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(""), fill: "none", stroke: "var(--shape)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  const last = d.points.length - 1;
  svg.append(s("text", { x: x(last) - 4, y: y(vals[last]) - 8, "text-anchor": "end", class: "value-label" }, fmt(vals[last], d.unit)));
  const cross = s("line", { class: "crosshair", y1: padT, y2: H - padB, x1: 0, x2: 0, visibility: "hidden" });
  const dot = s("circle", { r: 4.5, cx: 0, cy: 0, fill: "var(--shape)", stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" });
  svg.append(cross, dot);
  const hit = s("rect", { x: padL, y: 0, width: W - padL - padR, height: H, fill: "transparent" });
  const at = (evt) => { const r = svg.getBoundingClientRect(); const px = ((evt.clientX - r.left) / r.width) * W; const i = Math.max(0, Math.min(last, Math.round(((px - padL) / (W - padL - padR)) * last))); cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(vals[i])); cross.setAttribute("visibility", "visible"); dot.setAttribute("visibility", "visible"); onHover(d.points[i]); };
  hit.addEventListener("pointermove", at); hit.addEventListener("pointerdown", at);
  hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); onHover(null); });
  svg.append(hit);
  return svg;
}

function donut(d, onHover) {
  const pts = d.points.slice(0, 6), total = pts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const R = 70, r = 46, C = 90;
  const svg = s("svg", { viewBox: "0 0 180 180", class: "svgchart donut", role: "img", "aria-label": pts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(", ") });
  let a0 = -Math.PI / 2;
  pts.forEach((p, i) => {
    const a1 = a0 + (Math.max(0, p.value) / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (rad, a) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
    const g = s("g", { class: "mark", tabindex: "0" }, s("path", { d: `M${pt(R, a0)}A${R},${R} 0 ${large} 1 ${pt(R, a1)}L${pt(r, a1)}A${r},${r} 0 ${large} 0 ${pt(r, a0)}Z`, fill: cat(i), stroke: "var(--surface)", "stroke-width": 2 }), s("title", {}, `${p.label}: ${fmt(p.value, d.unit)}`));
    hover(g, p, onHover);
    svg.append(g);
    a0 = a1;
  });
  svg.append(s("text", { x: C, y: C + 5, "text-anchor": "middle", class: "donut-total" }, compact(total, d.unit)));
  return svg;
}

function legend(d) {
  const total = d.points.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  return el("ul", { class: "legend" }, d.points.slice(0, 6).map((p, i) => el("li", {}, el("span", { class: "swatch", style: { background: cat(i) } }), el("span", {}, p.label), el("small", {}, `${fmt(p.value, d.unit)} · ${Math.round((p.value / total) * 100)}%`))));
}

function dataTable(b, set) {
  return el("table", { class: "ctable" }, el("tbody", {}, b.data.points.map((p, i) => el("tr", {},
    el("th", { scope: "row" }, editable("span", p.label, (v) => set((d) => { d.points[i].label = v; }, `Renamed a data point`))),
    el("td", {}, editable("span", String(p.value), (v) => { const n = Number(v.replace(/[^\d.-]/g, "")); if (isFinite(n)) set((d) => { d.points[i].value = n; }, `Changed ${p.label} to ${fmt(n, b.data.unit)}`); }))))));
}

function hover(g, p, onHover) {
  g.addEventListener("pointerenter", () => onHover(p));
  g.addEventListener("pointerdown", () => onHover(p));
  g.addEventListener("focus", () => onHover(p));
  g.addEventListener("pointerleave", () => onHover(null));
}
function truncate(t, n) { t = String(t); return t.length > n ? `${t.slice(0, n - 1)}…` : t; }
function compact(v, unit) { const a = Math.abs(v); const n = a >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : a >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : Math.round(v).toLocaleString(); return fmt(n, unit); }

export function toText(c) {
  return c.blocks.map((b) => {
    const d = b.data, head = b.title ? `${b.title}: ` : "";
    switch (b.kind) {
      case "text": return head + d.body;
      case "checklist": return head + d.items.map((x) => `${x.done ? "done" : "to do"}, ${x.text}`).join(". ");
      case "table": return head + d.rows.map((r) => r.join(", ")).join(". ");
      case "tiles": return head + d.tiles.map((t) => `${t.label} ${t.value}`).join(", ");
      case "chart": return head + d.points.map((p) => `${p.label} ${fmt(p.value, d.unit)}`).join(", ");
      case "timeline": return head + d.entries.map((e) => `${e.when}, ${e.title}`).join(". ");
      case "map": return head + d.places.map((p) => p.name).join(", ");
      case "cards": return head + d.cards.map((x) => `${x.title}: ${x.body}`).join(". ");
      default: return "";
    }
  }).filter(Boolean).join("\n");
}
