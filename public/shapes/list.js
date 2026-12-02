// List shape: shopping / packing / to-do. Big tap targets for use in a shop, sections in aisle or bag order,
// quick add without the AI, share as text, and keep the screen awake while you shop.
import { el, editable, icon, uid } from "../util.js";

export const meta = { label: "List", glyph: "🛒", views: ["list"] };
const TYPE = { shopping: "🛒", packing: "🎒", todo: "✅", other: "📝" };
let wake = null;

export function render(root, l, ctx) {
  const all = l.sections.flatMap((s) => s.items);
  const done = all.filter((i) => i.done).length;
  const hide = !!l._hideDone;
  const tick = (sid, iid, v) => ctx.commit((d) => { d.sections.find((s) => s.id === sid).items.find((i) => i.id === iid).done = v; }, v ? "Ticked an item" : "Unticked an item", { coalesce: "tick", silent: true });

  root.append(...[
    l.from ? el("p", { class: "hint list-from" }, `${TYPE[l.listType] || "📝"} Made from “${l.from}”`) : null,
    el("div", { class: "list-progress card" },
      el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(all.length), "aria-valuenow": String(done) },
        el("span", { style: { width: `${all.length ? (done / all.length) * 100 : 0}%` } }), el("small", {}, done === all.length && all.length ? "All done 🎉" : `${done} of ${all.length} ${l.listType === "packing" ? "packed" : l.listType === "shopping" ? "in the basket" : "done"}`)),
      el("div", { class: "list-tools" },
        el("button", { class: `chip ${hide ? "on" : ""}`, "aria-pressed": String(hide), onclick: () => ctx.commit((d) => { d._hideDone = !hide; }, hide ? "Showing ticked items" : "Hiding ticked items", { silent: true }) }, hide ? "Show ticked" : "Hide ticked"),
        "wakeLock" in navigator ? el("button", { class: `chip ${wake ? "on" : ""}`, onclick: async (e) => {
          if (wake) { await wake.release().catch(() => {}); wake = null; e.target.classList.remove("on"); ctx.toast("Screen can sleep again"); return; }
          try { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); e.target.classList.add("on"); ctx.toast("Screen stays on while this is open"); } catch { ctx.toast("Couldn't keep the screen on"); }
        } }, "☀️ Keep screen on") : null,
        el("button", { class: "chip", onclick: () => share(ctx.title, l, ctx) }, "↗ Share"),
        done ? el("button", { class: "chip", onclick: () => ctx.commit((d) => { d.sections.forEach((s) => s.items.forEach((i) => { i.done = false; })); }, "Unticked everything") }, "Untick all") : null)),
    ...l.sections.map((s) => section(s)),
    el("div", { class: "row" },
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Add to the list: ") }, icon("spark"), " Ask the AI to add things"),
      el("button", { class: "ghost add", onclick: () => ctx.commit((d) => { d.sections.push({ id: uid("sec"), name: "More", items: [] }); }, "Added a section") }, icon("plus"), " Section"))].filter(Boolean));

  function section(s) {
    const left = s.items.filter((i) => !i.done).length;
    const items = hide ? s.items.filter((i) => !i.done) : s.items;
    const add = el("input", { type: "text", class: "list-add", placeholder: "Add item…", "aria-label": `Add to ${s.name}`, enterkeyhint: "done",
      onkeydown: (e) => { if (e.key === "Enter" && e.target.value.trim()) { const text = e.target.value.trim(); ctx.commit((d) => { d.sections.find((x) => x.id === s.id).items.push({ id: uid("i"), text, qty: "", note: "", done: false }); }, `Added “${text}”`); } } });
    return el("section", { class: `block list-sec ${left === 0 && s.items.length ? "sec-done" : ""}` },
      el("h3", { class: "block-title list-sec-head" },
        editable("span", s.name, (v) => ctx.commit((d) => { d.sections.find((x) => x.id === s.id).name = v; }, `Renamed “${s.name}”`)),
        el("small", {}, left === 0 && s.items.length ? "✓ done" : `${left} left`)),
      el("ul", { class: "list-items card" }, items.map((it) => el("li", { class: `${it.done ? "done" : ""} ${ctx.changed.has(it.id) ? "just-changed" : ""}` },
        el("label", { class: "list-check" },
          el("input", { type: "checkbox", checked: it.done, onchange: (e) => tick(s.id, it.id, e.target.checked) }),
          el("span", { class: "list-text" }, it.qty ? el("b", {}, it.qty, " ") : null, it.text, it.note ? el("small", {}, it.note) : null)),
        el("button", { class: "mini", "aria-label": `Remove ${it.text}`, onclick: () => ctx.commit((d) => { const sec = d.sections.find((x) => x.id === s.id); sec.items = sec.items.filter((x) => x.id !== it.id); }, `Removed “${it.text}”`) }, icon("x")))),
        el("li", { class: "list-add-row" }, add)));
  }
}

async function share(title, l, ctx) {
  const text = `${title}\n\n${toText(l)}`;
  try {
    if (navigator.share) { await navigator.share({ title, text }); return; }
    await navigator.clipboard.writeText(text);
    ctx.toast("Copied the list");
  } catch (e) { if (e?.name !== "AbortError") ctx.toast("Couldn't share the list"); }
}

export function toText(l) {
  return l.sections.map((s) => `${s.name}\n${s.items.map((i) => `${i.done ? "☑" : "☐"} ${i.qty ? `${i.qty} ` : ""}${i.text}${i.note ? ` (${i.note})` : ""}`).join("\n")}`).join("\n\n");
}
