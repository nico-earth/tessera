// "Preview layout first": Claude sketches the layout, you reshape it, then it gets built.
import { el, editable, icon, uid } from "../util.js";

const SHAPE_INFO = {
  itinerary: ["🗺️", "Itinerary", "Timeline + map"],
  recipe: ["🥧", "Recipe", "Ingredients + steps"],
  document: ["📄", "Document", "Doc or slides"],
  calculator: ["🧮", "Calculator", "Live numbers + sliders"],
  decision: ["⚖️", "Decision", "Options vs what matters"],
  guide: ["🧭", "Guide", "Step by step, yes/no"],
  list: ["🛒", "List", "Shopping, packing, to-do"],
  lesson: ["🎓", "Lesson", "Course + quizzes"],
  places: ["📍", "Places", "Live map nearby"],
  canvas: ["✨", "Canvas", "Tables, charts, lists…"],
};

/**
 * @param {object} p  { intent, loading, error, plan, note }
 * @param {object} h  handlers: { update(), build(), resketch(), cancel(), skip() }
 */
export function planView(p, h) {
  if (p.loading) {
    return el("div", { class: "forming plan-view" },
      el("p", { class: "eyebrow", "aria-live": "polite" }, "Sketching a layout for you to check…"),
      el("h1", { class: "shimmer-text" }, "Proposing a layout"),
      el("blockquote", {}, p.intent),
      el("div", { class: "skeleton" }, ...[1, 2, 3, 4].map(() => el("div", { class: "sk-row" }, el("span", { class: "sk", style: { width: "28px", height: "28px" } }), el("span", { class: "sk", style: { width: "70%", height: "14px" } })))),
      el("button", { class: "ghost", onclick: h.cancel }, "Cancel"));
  }
  if (p.error) {
    return el("div", { class: "forming error plan-view" },
      el("p", { class: "eyebrow" }, "Couldn't sketch a layout"),
      el("h1", {}, p.error),
      el("blockquote", {}, p.intent),
      el("div", { class: "row" }, el("button", { class: "primary", onclick: h.resketch }, "Try again"), el("button", { class: "ghost", onclick: h.skip }, "Skip preview and build"), el("button", { class: "ghost", onclick: h.cancel }, "Cancel")));
  }
  const plan = p.plan;
  const set = (fn) => { fn(plan); h.update(); };
  return el("div", { class: "plan-view", "data-shape": plan.shape },
    el("p", { class: "eyebrow" }, "Proposed layout · nothing is built yet"),
    editable("h1", plan.title, (v) => set((x) => { x.title = v; }), { cls: "space-title" }),
    el("blockquote", {}, p.intent),
    el("p", { class: "summary" }, plan.why),

    el("section", { class: "block" }, el("h3", { class: "block-title" }, "Shape"),
      el("div", { class: "plan-shapes", role: "radiogroup", "aria-label": "Layout" }, Object.entries(SHAPE_INFO).map(([k, [g, label, sub]]) =>
        el("button", { class: `shape-opt card ${k === plan.shape ? "on-pick" : ""}`, role: "radio", "aria-checked": String(k === plan.shape), onclick: () => set((x) => { x.shape = k; }) },
          el("span", { class: "space-glyph" }, g), el("strong", {}, label), el("small", {}, sub))))),

    el("section", { class: "block" }, el("h3", { class: "block-title" }, "Parts, in order"),
      el("ol", { class: "plan-outline" }, plan.outline.map((o, i) => el("li", { class: "card" },
        el("span", { class: "step-n" }, String(i + 1)),
        el("div", { class: "plan-text" },
          editable("strong", o.label, (v) => set((x) => { x.outline[i].label = v; }), { placeholder: "Part" }),
          editable("small", o.detail, (v) => set((x) => { x.outline[i].detail = v; }), { placeholder: "Details (optional)" })),
        el("span", { class: "plan-tools" },
          el("button", { class: "mini", "aria-label": "Move up", disabled: i === 0, onclick: () => set((x) => { [x.outline[i - 1], x.outline[i]] = [x.outline[i], x.outline[i - 1]]; }) }, icon("up")),
          el("button", { class: "mini", "aria-label": "Move down", disabled: i === plan.outline.length - 1, onclick: () => set((x) => { [x.outline[i + 1], x.outline[i]] = [x.outline[i], x.outline[i + 1]]; }) }, icon("down")),
          el("button", { class: "mini danger", "aria-label": `Remove ${o.label}`, onclick: () => set((x) => { x.outline.splice(i, 1); }) }, icon("trash")))))),
      el("button", { class: "ghost tiny", onclick: () => set((x) => { x.outline.push({ id: uid("o"), label: "New part", detail: "" }); }) }, "+ part")),

    plan.assumptions?.length ? el("section", { class: "block" }, el("h3", { class: "block-title" }, "Assumptions (edit or remove)"),
      el("ul", { class: "plan-assumptions" }, plan.assumptions.map((a, i) => el("li", {},
        editable("span", a, (v) => set((x) => { if (v) x.assumptions[i] = v; else x.assumptions.splice(i, 1); })),
        el("button", { class: "mini", "aria-label": "Remove assumption", onclick: () => set((x) => { x.assumptions.splice(i, 1); }) }, icon("x")))))) : null,

    plan.question ? el("section", { class: "ask card" }, el("span", { class: "ask-icon" }, "💬"), el("p", {}, plan.question),
      el("input", { class: "plan-answer", type: "text", placeholder: "Your answer (optional)", value: plan.answer || "", oninput: (e) => { plan.answer = e.target.value; } })) : null,

    el("section", { class: "block" }, el("h3", { class: "block-title" }, "Anything else?"),
      el("textarea", { class: "plan-note", rows: "2", placeholder: "e.g. “add a rainy-day option”, “fewer sections”, “make it a table”", oninput: (e) => { p.note = e.target.value; } }, p.note || "")),

    el("div", { class: "plan-actions" },
      el("button", { class: "primary", onclick: h.build }, icon("spark"), " Build it"),
      el("button", { class: "ghost", onclick: h.resketch, title: "Ask Claude for a new sketch using your note" }, "Re-sketch"),
      el("button", { class: "ghost", onclick: h.cancel }, "Cancel")));
}
