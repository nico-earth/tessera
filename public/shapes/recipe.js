// Recipe shape: rescalable ingredients, tap-to-swap with live sugar math, step timers and a cook mode.
import { el, editable, icon } from "../util.js";
import { speak } from "../input.js";

export const meta = { label: "Recipe", glyph: "🥧", views: ["card"] };

const FRACTIONS = [[0.125, "⅛"], [0.25, "¼"], [0.333, "⅓"], [0.5, "½"], [0.667, "⅔"], [0.75, "¾"]];
export function fmtQty(q, unit) {
  if (!isFinite(q)) return "";
  // metric weights/volumes read better as rounded numbers, spoons and counts as fractions
  if (["g", "ml", "kg", "l"].includes(unit)) return q >= 100 ? String(Math.round(q / 5) * 5) : String(Math.round(q));
  if (!unit) q = Math.max(0.5, Math.round(q * 2) / 2); // countable things: eggs, egg whites, lemons
  const whole = Math.floor(q), frac = q - whole;
  if (frac < 0.06) return String(whole || (q > 0 ? "a pinch of" : 0));
  const f = FRACTIONS.reduce((best, cur) => (Math.abs(cur[0] - frac) < Math.abs(best[0] - frac) ? cur : best));
  if (Math.abs(f[0] - frac) > 0.09) return q.toFixed(1).replace(/\.0$/, "");
  return whole ? `${whole} ${f[1]}` : f[1];
}

// Sugar per serving updates live with the chosen swaps (deltas are per whole recipe).
export function sugarPerServing(r) {
  const delta = r.ingredients.reduce((sum, ing) => (ing._swap != null && ing.swaps[ing._swap] ? sum + (ing.swaps[ing._swap].sugarDeltaG || 0) : sum), 0);
  return Math.max(0, r.sugarPerServingG + delta / Math.max(1, r.servings));
}

export function render(root, data, ctx) {
  const r = data;
  const view = r._servingsView || r.servings;
  const factor = view / r.servings;

  root.append(
    el("div", { class: "recipe-stats" },
      el("div", { class: "stat servings" },
        el("span", { class: "stat-label" }, "Servings"),
        el("div", { class: "stepper" },
          el("button", { class: "mini", "aria-label": "Fewer servings", disabled: view <= 1, onclick: () => ctx.commit((d) => { d._servingsView = Math.max(1, view - 1); }, `Scaled to ${view - 1} servings`, { coalesce: "servings" }) }, "−"),
          el("strong", { "aria-live": "polite" }, String(view)),
          el("button", { class: "mini", "aria-label": "More servings", onclick: () => ctx.commit((d) => { d._servingsView = view + 1; }, `Scaled to ${view + 1} servings`, { coalesce: "servings" }) }, "+"))),
      stat("Prep", `${r.prepMin} min`),
      stat("Cook", `${r.cookMin} min`),
      el("div", { class: "stat sugar" }, el("span", { class: "stat-label" }, "Sugar / serving"), el("strong", {}, `${sugarPerServing(r).toFixed(1)} g`), el("small", {}, r.sugarComparison))
    ),
    el("div", { class: "meta-row" }, el("span", { class: "chip" }, "🥗 ", r.diet), el("button", { class: "chip action", onclick: () => cookMode(r, factor) }, icon("play"), " Cook mode"), ctx.spawn ? el("button", { class: "chip action", onclick: () => ctx.spawn(`Make a shopping list for this recipe, for ${view} servings${r.ingredients.some((i) => i._swap != null) ? ", with my chosen swaps" : ""}.`) }, "🛒 Shopping list") : null)
  );

  // Ingredients, grouped
  const groups = new Map();
  r.ingredients.forEach((ing) => { if (!groups.has(ing.group)) groups.set(ing.group, []); groups.get(ing.group).push(ing); });
  const ingBlock = el("section", { class: "block" }, el("h3", { class: "block-title" }, "Ingredients"));
  for (const [group, items] of groups) {
    if (group) ingBlock.append(el("h4", { class: "group" }, group));
    ingBlock.append(el("ul", { class: "ingredients" }, items.map((ing) => ingredientRow(ing, factor, ctx))));
  }
  root.append(ingBlock);

  // Steps
  root.append(el("section", { class: "block" }, el("h3", { class: "block-title" }, "Method"),
    el("ol", { class: "steps" }, r.steps.map((s, i) =>
      el("li", { class: `step ${ctx.changed.has(s.id) ? "just-changed" : ""}` },
        el("span", { class: "step-n" }, String(i + 1)),
        el("div", {},
          editable("p", s.text, (v) => ctx.commit((d) => { d.steps.find((x) => x.id === s.id).text = v; }, `Edited step ${i + 1}`), { multiline: true }),
          el("div", { class: "row-actions" },
            s.timerMin ? timerButton(s.timerMin, `Step ${i + 1}`) : null,
            el("button", { class: "mini", title: "Point Claude at this", "aria-label": `Refine step ${i + 1}`, onclick: () => ctx.focus({ kind: "step", id: s.id, label: `Step ${i + 1}` }) }, icon("target")))))))));

  if (r.nutrition?.length) root.append(el("section", { class: "block" }, el("h3", { class: "block-title" }, "Per serving"), el("div", { class: "nutrition" }, r.nutrition.map((n) => el("div", {}, el("strong", {}, n.value), el("span", {}, n.label))))));
  const extras = [r.makeAhead && el("p", {}, el("strong", {}, "Make ahead: "), r.makeAhead), ...(r.tips || []).map((t) => el("p", {}, "💡 ", t))].filter(Boolean);
  if (extras.length) root.append(el("section", { class: "block notes" }, ...extras));
}

function stat(label, value) { return el("div", { class: "stat" }, el("span", { class: "stat-label" }, label), el("strong", {}, value)); }

function ingredientRow(ing, factor, ctx) {
  const active = ing._swap != null ? ing.swaps[ing._swap] : null;
  const shown = active || ing;
  const row = el("li", { class: `ingredient ${ctx.changed.has(ing.id) ? "just-changed" : ""} ${ing._have ? "have" : ""}` },
    el("label", { class: "have-box" }, el("input", { type: "checkbox", "aria-label": `Have ${shown.item}`, checked: !!ing._have, onchange: (e) => ctx.commit((d) => { d.ingredients.find((x) => x.id === ing.id)._have = e.target.checked; }, "Ticked an ingredient", { coalesce: "have", silent: true }) })),
    el("span", { class: "qty" }, `${fmtQty(shown.qty * factor, shown.unit)}${shown.unit ? ` ${shown.unit}` : ""}`),
    el("span", { class: "item" }, shown.item, active ? el("small", { class: "swapped" }, `Swapped for ${ing.item}`) : null, (shown.note) ? el("small", {}, shown.note) : null),
    el("span", { class: "ing-actions" },
      ing.swaps?.length ? el("button", { class: `chip swap ${active ? "on" : ""}`, "aria-expanded": "false", onclick: (e) => { const open = row.classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", open); } }, active ? "Swapped" : `Swap${ing.swaps.length > 1 ? ` (${ing.swaps.length})` : ""}`) : null,
      el("button", { class: "mini", title: "Point Claude at this", "aria-label": `Refine ${ing.item}`, onclick: () => ctx.focus({ kind: "ingredient", id: ing.id, label: ing.item }) }, icon("target")))
  );
  if (ing.swaps?.length) {
    row.append(el("div", { class: "swaps" },
      el("button", { class: `swap-opt ${!active ? "on" : ""}`, onclick: () => ctx.commit((d) => { d.ingredients.find((x) => x.id === ing.id)._swap = null; }, `Back to ${ing.item}`) }, el("strong", {}, ing.item), el("small", {}, "Original")),
      ing.swaps.map((s, k) => el("button", { class: `swap-opt ${ing._swap === k ? "on" : ""}`, onclick: () => ctx.commit((d) => { d.ingredients.find((x) => x.id === ing.id)._swap = k; }, `Swapped ${ing.item} for ${s.item}`) },
        el("strong", {}, s.item), el("small", {}, s.note), s.sugarDeltaG ? el("span", { class: `delta ${s.sugarDeltaG < 0 ? "good" : "bad"}` }, `${s.sugarDeltaG > 0 ? "+" : ""}${s.sugarDeltaG} g sugar total`) : null))));
  }
  return row;
}

// ---- Timers ----
function timerButton(min, label) {
  const btn = el("button", { class: "chip timer" }, `⏱ ${min} min`);
  let end = null, handle = null;
  btn.addEventListener("click", () => {
    if (handle) { clearInterval(handle); handle = null; btn.textContent = `⏱ ${min} min`; btn.classList.remove("running"); return; }
    end = Date.now() + min * 60000;
    btn.classList.add("running");
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      btn.textContent = `⏱ ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} · tap to stop`;
      if (!left) {
        clearInterval(handle); handle = null; btn.classList.remove("running"); btn.textContent = "✅ Done";
        navigator.vibrate?.([200, 100, 200]);
        speak(`${label} timer is done`);
        try { if (Notification.permission === "granted") new Notification(`${label} is done`); } catch {}
      }
    };
    try { if (window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch {}
    tick(); handle = setInterval(tick, 1000);
  });
  return btn;
}

// ---- Cook mode: one big step at a time, screen kept awake, read aloud on demand ----
async function cookMode(r, factor) {
  let i = 0, lock = null;
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
  const overlay = el("div", { class: "cook", role: "dialog", "aria-label": "Cook mode" });
  const close = () => { lock?.release?.(); overlay.remove(); document.removeEventListener("keydown", onKey); speechSynthesis?.cancel?.(); };
  const draw = () => {
    const s = r.steps[i];
    overlay.replaceChildren(
      el("div", { class: "cook-top" }, el("span", {}, `Step ${i + 1} of ${r.steps.length}`), el("button", { class: "icon-btn", "aria-label": "Close cook mode", onclick: close }, icon("x"))),
      el("p", { class: "cook-step" }, s.text),
      s.timerMin ? timerButton(s.timerMin, `Step ${i + 1}`) : el("span"),
      el("div", { class: "cook-nav" },
        el("button", { class: "ghost", disabled: i === 0, onclick: () => { i--; draw(); } }, "Back"),
        el("button", { class: "ghost", onclick: () => speak(s.text) }, icon("speaker"), " Read"),
        i < r.steps.length - 1 ? el("button", { class: "primary", onclick: () => { i++; draw(); } }, "Next") : el("button", { class: "primary", onclick: close }, "Finish")),
      el("details", { class: "cook-ings" }, el("summary", {}, "Ingredients"), el("ul", {}, r.ingredients.map((ing) => { const s2 = ing._swap != null ? ing.swaps[ing._swap] : ing; return el("li", {}, `${fmtQty(s2.qty * factor, s2.unit)} ${s2.unit} ${s2.item}`); })))
    );
  };
  const onKey = (e) => { if (e.key === "ArrowRight" && i < r.steps.length - 1) { i++; draw(); } if (e.key === "ArrowLeft" && i > 0) { i--; draw(); } if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  draw();
  document.body.append(overlay);
}

export function toText(r) {
  const f = (r._servingsView || r.servings) / r.servings;
  return [`Serves ${r._servingsView || r.servings} · ${r.diet} · ~${sugarPerServing(r).toFixed(1)} g sugar per serving`, "", "Ingredients:", ...r.ingredients.map((ing) => { const s = ing._swap != null ? ing.swaps[ing._swap] : ing; return `- ${fmtQty(s.qty * f, s.unit)} ${s.unit} ${s.item}`.replace(/\s+/g, " "); }), "", "Method:", ...r.steps.map((s, i) => `${i + 1}. ${s.text}`)].join("\n");
}
