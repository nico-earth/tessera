// Guide shape: one step at a time. "check" steps branch on Yes/No, "do" steps move on, "end" steps close
// the path (solved, or get help). Routines run full screen with a countdown, voice cues and auto-advance.
import { el, editable, icon } from "../util.js";
import { speak } from "../input.js";

export const meta = { label: "Guide", glyph: "🧭", views: ["steps"] };

const progress = new Map(); // spaceKey -> [visited step ids]: where you are survives re-renders, not reloads
const nextOf = (g, s) => s.next ?? g.steps[g.steps.indexOf(s) + 1]?.id ?? null;
const KIND_ICON = { do: "👉", check: "❓", end: "🏁" };
export const fmtSecs = (n) => (n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : `${n}s`);

export function render(root, g, ctx) {
  const key = ctx.spaceId || ctx.title;
  const byId = new Map(g.steps.map((s) => [s.id, s]));
  let path = (progress.get(key) || []).filter((id) => byId.has(id));
  if (!path.length && g.steps[0]) path = [g.steps[0].id];
  const runner = el("section", { class: "guide-runner card", "aria-live": "polite" });

  const go = (id) => { if (id && byId.has(id)) { path = [...path, id]; progress.set(key, path); draw(); } };
  const back = () => { if (path.length > 1) { path = path.slice(0, -1); progress.set(key, path); draw(); } };
  const restart = () => { path = [g.steps[0].id]; progress.set(key, path); draw(); };

  function draw() {
    const s = byId.get(path.at(-1));
    const total = g.steps.filter((x) => x.kind !== "end").length;
    const n = path.filter((id) => byId.get(id)?.kind !== "end").length;
    const actions = s.kind === "check"
      ? [el("button", { class: "primary big", onclick: () => go(s.yes) }, "Yes"), el("button", { class: "ghost big", onclick: () => go(s.no) }, "No")]
      : s.kind === "do"
        ? [nextOf(g, s) ? el("button", { class: "primary big", onclick: () => go(nextOf(g, s)) }, "Done, next") : el("button", { class: "primary big", onclick: restart }, "Start over")]
        : [el("button", { class: "ghost big", onclick: restart }, "Start over"),
          s.outcome === "escalate" ? el("button", { class: "primary big", onclick: () => ctx.prompt("Write a short message to get help, saying what I've already tried") }, "Write to support") : null];
    runner.replaceChildren(...[
      el("div", { class: "guide-top" },
        el("span", { class: "eyebrow" }, s.kind === "end" ? (s.outcome === "solved" ? "✅ Done" : s.outcome === "escalate" ? "☎️ Time to get help" : "Finished") : g.mode === "troubleshoot" ? `Step ${n}` : `Step ${n} of ${total}`),
        el("span", { class: "spacer" }),
        el("button", { class: "icon-btn", "aria-label": "Read this step aloud", onclick: () => speak(`${s.title}. ${s.detail}${s.kind === "check" ? " Yes or no?" : ""}`) }, icon("speaker"))),
      el("h2", { class: `guide-title ${s.kind === "end" ? `end-${s.outcome}` : ""}` }, s.title),
      s.detail ? el("p", { class: "guide-detail" }, s.detail) : null,
      s.seconds && s.kind !== "end" ? countdown(s.seconds, s.title) : null,
      el("div", { class: "guide-actions" }, actions),
      path.length > 1 ? el("button", { class: "ghost tiny guide-back", onclick: back }, "← Back a step") : null].filter(Boolean));
  }

  root.append(...[
    g.safety?.length ? el("div", { class: "banner guide-safety", role: "note" }, "⚠️ ", g.safety.join(" ")) : null,
    g.intro ? el("p", { class: "guide-intro" }, g.intro) : null,
    g.mode === "routine" ? el("div", { class: "row" },
      el("button", { class: "primary", onclick: () => player(g) }, icon("play"), ` Start session · ${fmtSecs(g.steps.reduce((t, s) => t + (s.seconds || 0), 0))}`)) : null,
    runner,
    el("details", { class: "block guide-all" },
      el("summary", { class: "block-title" }, `All steps (${g.steps.length})`),
      el("ol", { class: "guide-list" }, g.steps.map((s, i) => el("li", { class: `card ${ctx.changed.has(s.id) ? "just-changed" : ""} ${s.id === path.at(-1) ? "here" : ""}` },
        el("span", { class: "guide-kind", title: s.kind }, KIND_ICON[s.kind]),
        el("div", { class: "guide-li-body" },
          editable("strong", s.title, (v) => ctx.commit((d) => { d.steps[i].title = v; }, `Renamed step “${s.title}”`)),
          editable("small", s.detail, (v) => ctx.commit((d) => { d.steps[i].detail = v; }, `Edited “${s.title}”`), { multiline: true, placeholder: "Details" }),
          el("small", { class: "guide-links" },
            s.kind === "check" ? `Yes → ${byId.get(s.yes)?.title ?? "?"} · No → ${byId.get(s.no)?.title ?? "?"}`
              : s.kind === "do" && s.next ? `Then → ${byId.get(s.next)?.title ?? "?"}` : "",
            s.seconds ? ` ⏱ ${fmtSecs(s.seconds)}` : "")),
        el("span", { class: "plan-tools" },
          el("button", { class: "mini", "aria-label": `Go to ${s.title}`, title: "Jump here", onclick: () => { go(s.id); runner.scrollIntoView({ behavior: "smooth", block: "center" }); } }, "↗"),
          el("button", { class: "mini", "aria-label": `Refine ${s.title}`, title: "Point the AI at this", onclick: () => ctx.focus({ kind: "step", id: s.id, label: s.title }) }, icon("target")))))),
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Add a step ") }, icon("plus"), " Add a step"))].filter(Boolean));
  draw();
}

// Small countdown for a timed step inside the runner (no auto-advance).
function countdown(total, label) {
  let left = total, t = null;
  const shown = el("strong", {}, fmtSecs(left));
  const btn = el("button", { class: "chip timer", onclick: () => {
    if (t) { clearInterval(t); t = null; btn.classList.remove("running"); return; }
    btn.classList.add("running");
    t = setInterval(() => {
      left -= 1; shown.textContent = fmtSecs(Math.max(0, left));
      if (left <= 0) { clearInterval(t); t = null; btn.classList.remove("running"); speak(`${label}: time's up`); navigator.vibrate?.(300); left = total; }
      if (!btn.isConnected) clearInterval(t);
    }, 1000);
  } }, "⏱ ", shown);
  return el("div", { class: "row" }, btn);
}

// Full-screen routine player: ring countdown, voice cue at each step, auto-advance, keeps the screen awake.
async function player(g) {
  const steps = g.steps.filter((s) => s.kind === "do");
  if (!steps.length) return;
  let i = 0, left = steps[0].seconds || 30, paused = false, lock = null, tick = null;
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
  const overlay = el("div", { class: "cook guide-player", role: "dialog", "aria-label": "Session" });
  const close = () => { clearInterval(tick); lock?.release?.(); overlay.remove(); document.removeEventListener("keydown", onKey); try { speechSynthesis?.cancel?.(); } catch {} };
  const onKey = (e) => { if (e.key === "Escape") close(); if (e.key === " ") { paused = !paused; draw(); e.preventDefault(); } };
  const goTo = (j) => {
    if (j >= steps.length) { overlay.replaceChildren(el("div", { class: "player-done" }, el("p", { class: "eyebrow" }, "Session complete"), el("h2", { class: "cook-step" }, "🎉 Well done"), el("button", { class: "primary", onclick: close }, "Close"))); speak("Session complete. Well done."); clearInterval(tick); return; }
    i = Math.max(0, j); left = steps[i].seconds || 30; speak(`${steps[i].title}. ${steps[i].detail}`); draw();
  };
  const R = 88, C = 2 * Math.PI * R;
  function draw() {
    const s = steps[i], total = s.seconds || 30;
    overlay.replaceChildren(
      el("div", { class: "cook-top" }, el("span", {}, `${i + 1} of ${steps.length}`), el("button", { class: "icon-btn", "aria-label": "End session", onclick: close }, icon("x"))),
      el("div", { class: "player-ring", html: `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="${R}" class="ring-bg"/><circle cx="100" cy="100" r="${R}" class="ring-fg" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - left / total)}"/></svg>` },
        el("strong", { class: "player-time", "aria-live": "off" }, fmtSecs(left))),
      el("h2", { class: "cook-step player-title" }, s.title),
      el("p", { class: "guide-detail" }, s.detail),
      steps[i + 1] ? el("p", { class: "hint" }, `Next: ${steps[i + 1].title}`) : el("p", { class: "hint" }, "Last one"),
      el("div", { class: "cook-nav" },
        el("button", { class: "ghost", disabled: i === 0, onclick: () => goTo(i - 1) }, "Back"),
        el("button", { class: "ghost", onclick: () => { paused = !paused; draw(); } }, paused ? "Resume" : "Pause"),
        el("button", { class: "primary", onclick: () => goTo(i + 1) }, i < steps.length - 1 ? "Skip" : "Finish")));
  }
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
  goTo(0);
  tick = setInterval(() => {
    if (paused || !overlay.isConnected) return;
    left -= 1;
    if (left === 3) speak("3, 2, 1");
    if (left <= 0) { navigator.vibrate?.(200); goTo(i + 1); return; }
    const t = overlay.querySelector(".player-time"); if (t) t.textContent = fmtSecs(left);
    const fg = overlay.querySelector(".ring-fg"); if (fg) fg.style.strokeDashoffset = String(C * (1 - left / (steps[i].seconds || 30)));
  }, 1000);
}

export function toText(g) {
  return [g.intro, ...g.steps.filter((s) => s.kind !== "end").map((s, i) => `Step ${i + 1}: ${s.title}. ${s.detail}`)].filter(Boolean).join(" ");
}
