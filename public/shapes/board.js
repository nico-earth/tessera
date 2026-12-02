// Board shape: the catch-all. A direct answer up top, then cards you can edit, pin or point at.
import { el, editable, icon } from "../util.js";

export const meta = { label: "Board", glyph: "🧩", views: ["cards"] };

export function render(root, b, ctx) {
  if (b.answer) {
    root.append(el("section", { class: "answer card" }, el("span", { class: "stat-label" }, "Answer"),
      editable("p", b.answer, (v) => ctx.commit((x) => { x.answer = v; }, "Edited the answer"), { multiline: true })));
  }
  root.append(el("div", { class: "cards" }, b.cards.map((c) =>
    el("article", { class: `bcard card ${c.emphasis === "highlight" ? "hl" : ""} ${ctx.changed.has(c.id) ? "just-changed" : ""}` },
      c.tag && el("span", { class: "tag" }, c.tag),
      editable("h4", c.title, (v) => ctx.commit((x) => { x.cards.find((y) => y.id === c.id).title = v; }, "Edited a card")),
      editable("p", c.body, (v) => ctx.commit((x) => { x.cards.find((y) => y.id === c.id).body = v; }, `Edited “${c.title}”`), { multiline: true }),
      el("div", { class: "row-actions" },
        el("button", { class: "mini", "aria-label": c.emphasis === "highlight" ? "Unpin" : "Pin", title: "Pin", onclick: () => ctx.commit((x) => { const y = x.cards.find((z) => z.id === c.id); y.emphasis = y.emphasis === "highlight" ? "normal" : "highlight"; }, `Pinned “${c.title}”`) }, "📌"),
        el("button", { class: "mini", title: "Point Claude at this", "aria-label": `Refine ${c.title}`, onclick: () => ctx.focus({ kind: "card", id: c.id, label: c.title }) }, icon("target")),
        el("button", { class: "mini danger", "aria-label": `Remove ${c.title}`, onclick: () => ctx.commit((x) => { x.cards = x.cards.filter((y) => y.id !== c.id); }, `Removed “${c.title}”`) }, icon("trash")))))));
}

export const toText = (b) => [b.answer, ...b.cards.map((c) => `• ${c.title}: ${c.body}`)].filter(Boolean).join("\n");
