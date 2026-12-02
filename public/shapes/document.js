// Document shape: the same content as an editable document OR a slide deck (one view toggle, no regeneration).
import { el, editable, icon, uid } from "../util.js";

export const meta = { label: "Document", glyph: "📄", views: ["doc", "slides"] };

export function render(root, data, ctx) {
  const d = data;
  const view = d._view || "doc";

  root.append(
    el("div", { class: "seg", role: "tablist", "aria-label": "View as" },
      ["doc", "slides"].map((v) => el("button", { role: "tab", "aria-selected": String(v === view), class: v === view ? "on" : "", onclick: () => ctx.commit((x) => { x._view = v; }, `Viewed as ${v}`, { silent: true, coalesce: "view" }) }, v === "doc" ? "📄 Document" : "🖼️ Slides"))),
    el("div", { class: "brief card" },
      el("div", {}, el("span", { class: "stat-label" }, "Audience"), editable("p", d.audience, (v) => ctx.commit((x) => { x.audience = v; }, "Edited the audience"))),
      el("div", {}, el("span", { class: "stat-label" }, "Goal"), editable("p", d.goal, (v) => ctx.commit((x) => { x.goal = v; }, "Edited the goal"))))
  );

  if (view === "slides") renderSlides(root, d, ctx);
  else renderDoc(root, d, ctx);

  root.append(el("section", { class: "block cta" }, el("span", { class: "stat-label" }, "Call to action"),
    editable("p", d.callToAction, (v) => ctx.commit((x) => { x.callToAction = v; }, "Edited the call to action"), { cls: "cta-text" })));

  root.append(el("div", { class: "doc-tools" },
    el("button", { class: "ghost", onclick: () => { navigator.clipboard?.writeText(toMarkdown(ctx.title, d)); ctx.toast("Copied as Markdown"); } }, icon("copy"), " Copy as Markdown"),
    el("button", { class: "ghost", onclick: () => present(d, 0) }, icon("play"), " Present")));
}

function renderDoc(root, d, ctx) {
  const n = d.sections.length;
  d.sections.forEach((s, i) => {
    root.append(el("section", { class: `doc-section card ${ctx.changed.has(s.id) ? "just-changed" : ""}`, id: `sec-${s.id}` },
      el("div", { class: "sec-head" },
        el("span", { class: "sec-n" }, String(i + 1).padStart(2, "0")),
        editable("h3", s.heading, (v) => ctx.commit((x) => { sec(x, s.id).heading = v; }, `Retitled section ${i + 1}`), { cls: "sec-title" })),
      editable("div", s.body, (v) => ctx.commit((x) => { sec(x, s.id).body = v; }, `Edited “${s.heading}”`), { multiline: true, cls: "sec-body", placeholder: "Write something…" }),
      s.bullets.length || true ? el("ul", { class: "bullets" },
        s.bullets.map((b, k) => el("li", {},
          editable("span", b, (v) => ctx.commit((x) => { const bs = sec(x, s.id).bullets; v ? (bs[k] = v) : bs.splice(k, 1); }, `Edited a point in “${s.heading}”`)))),
        el("li", { class: "add-bullet" }, el("button", { class: "ghost tiny", onclick: () => ctx.commit((x) => { sec(x, s.id).bullets.push("New point"); }, `Added a point to “${s.heading}”`) }, "+ point"))) : null,
      el("details", { class: "notes" }, el("summary", {}, "Speaker notes"),
        editable("p", s.speakerNotes, (v) => ctx.commit((x) => { sec(x, s.id).speakerNotes = v; }, `Edited notes for “${s.heading}”`), { multiline: true, placeholder: "What you'll say" })),
      el("div", { class: "row-actions" },
        el("button", { class: "mini", "aria-label": "Move up", disabled: i === 0, onclick: () => ctx.commit((x) => { mv(x.sections, i, i - 1); }, `Moved “${s.heading}” up`) }, icon("up")),
        el("button", { class: "mini", "aria-label": "Move down", disabled: i === n - 1, onclick: () => ctx.commit((x) => { mv(x.sections, i, i + 1); }, `Moved “${s.heading}” down`) }, icon("down")),
        el("button", { class: "mini", title: "Point Claude at this", "aria-label": `Refine ${s.heading}`, onclick: () => ctx.focus({ kind: "section", id: s.id, label: s.heading }) }, icon("target")),
        el("button", { class: "mini danger", "aria-label": `Delete ${s.heading}`, onclick: () => ctx.commit((x) => { x.sections = x.sections.filter((y) => y.id !== s.id); }, `Deleted “${s.heading}”`) }, icon("trash")))));
  });
  root.append(el("button", { class: "ghost add", onclick: () => ctx.commit((x) => { x.sections.push({ id: uid("d"), heading: "New section", body: "", bullets: [], speakerNotes: "", slideLayout: "bullets" }); }, "Added a section") }, icon("plus"), " Add a section"),
    el("button", { class: "ghost add", onclick: () => ctx.prompt("Add a section about ") }, icon("spark"), " Ask Claude to add one"));
}

function renderSlides(root, d, ctx) {
  const strip = el("div", { class: "slides", tabindex: "0", "aria-label": "Slides" },
    d.sections.map((s, i) => el("button", { class: `slide-wrap ${ctx.changed.has(s.id) ? "just-changed" : ""}`, "aria-label": `Present from slide ${i + 1}`, onclick: () => present(d, i) }, slide(s, i, d.sections.length))));
  root.append(strip, el("p", { class: "hint" }, "Swipe through. Tap a slide to present it with speaker notes. Switch to Document to edit."));
}

export function slide(s, i, total) {
  const layout = s.slideLayout || "bullets";
  const big = layout === "big-number" ? (s.heading.match(/[$€£]?\d[\d.,]*\s?(%|[kKmMbB]n?|x)?/)?.[0] || "") : "";
  return el("div", { class: `slide layout-${layout}` },
    layout === "big-number" && big ? el("div", { class: "big" }, big) : null,
    el("h4", {}, layout === "big-number" && big ? s.heading.replace(big, "").trim() || s.heading : s.heading),
    layout === "quote" ? el("blockquote", {}, s.body) : s.body && layout !== "bullets" ? el("p", {}, s.body.split("\n\n")[0]) : null,
    s.bullets.length ? el("ul", {}, s.bullets.slice(0, 5).map((b) => el("li", {}, b))) : layout === "bullets" && s.body ? el("p", {}, s.body.split("\n\n")[0]) : null,
    el("span", { class: "slide-n" }, `${i + 1}/${total}`));
}

function present(d, start) {
  let i = start;
  const overlay = el("div", { class: "present", role: "dialog", "aria-label": "Presenting" });
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); document.exitFullscreen?.().catch(() => {}); };
  const go = (k) => { i = Math.max(0, Math.min(d.sections.length - 1, k)); draw(); };
  const draw = () => {
    const s = d.sections[i];
    overlay.replaceChildren(
      el("div", { class: "present-stage", onclick: (e) => go(e.clientX > innerWidth / 2 ? i + 1 : i - 1) }, slide(s, i, d.sections.length)),
      el("div", { class: "present-bar" },
        el("button", { class: "icon-btn", "aria-label": "Previous", onclick: () => go(i - 1) }, icon("back")),
        el("p", { class: "present-notes" }, s.speakerNotes || "No notes"),
        el("button", { class: "icon-btn", "aria-label": "Next", onclick: () => go(i + 1) }, el("span", { style: { display: "inline-block", transform: "rotate(180deg)" } }, icon("back"))),
        el("button", { class: "icon-btn", "aria-label": "Close", onclick: close }, icon("x"))));
  };
  const onKey = (e) => { if (["ArrowRight", " ", "PageDown"].includes(e.key)) go(i + 1); if (["ArrowLeft", "PageUp"].includes(e.key)) go(i - 1); if (e.key === "Escape") close(); };
  let x0 = null;
  overlay.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  overlay.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? i + 1 : i - 1); x0 = null; });
  document.addEventListener("keydown", onKey);
  draw();
  document.body.append(overlay);
  overlay.requestFullscreen?.().catch(() => {});
}

const sec = (x, id) => x.sections.find((y) => y.id === id);
function mv(a, i, j) { [a[i], a[j]] = [a[j], a[i]]; }

export function toMarkdown(title, d) {
  return [`# ${title}`, "", `**Audience:** ${d.audience}  `, `**Goal:** ${d.goal}`, "",
    ...d.sections.flatMap((s) => [`## ${s.heading}`, "", s.body, "", ...s.bullets.map((b) => `- ${b}`), s.bullets.length ? "" : null, s.speakerNotes ? `> Notes: ${s.speakerNotes}` : null, ""].filter((x) => x !== null)),
    `**Next step:** ${d.callToAction}`].join("\n");
}
export const toText = (d) => toMarkdown("", d);
