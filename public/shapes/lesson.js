// Lesson shape: a course plan (the "planner") and the current lesson taught one card at a time (the "giver"),
// with quick quizzes, an "explain it differently" escape hatch, and flip-card flashcards that remember what you know.
import { el, editable, icon } from "../util.js";
import { speak } from "../input.js";

export const meta = { label: "Lesson", glyph: "🎓", views: ["lesson"] };
const position = new Map(); // `${space}:${lesson}` -> card index (survives re-renders)
const KIND = { explain: "Idea", example: "Example", quiz: "Quick check", recap: "Recap" };

export function render(root, l, ctx) {
  const key = `${ctx.spaceId || ctx.title}:${l.current}`;
  const answers = l._answers || {};
  const cur = l.course.find((c) => c.id === l.current) || l.course[0];
  const curIdx = l.course.indexOf(cur);
  const quizzes = l.cards.filter((c) => c.kind === "quiz");
  const right = quizzes.filter((q) => answers[q.id] === q.answer).length;
  let i = Math.min(position.get(key) ?? 0, l.cards.length - 1);
  const runner = el("section", { class: "lesson-runner card", "aria-live": "polite" });

  const course = el("section", { class: "block" }, el("h3", { class: "block-title" }, `Course · ${l.level}`),
    el("ol", { class: "lesson-course" }, l.course.map((c, n) => el("li", { class: `${c.done ? "done" : ""} ${c.id === cur.id ? "current" : ""}` },
      el("button", { class: "lesson-step", title: c.goal, onclick: () => { if (c.id !== cur.id) ctx.run(`Teach lesson ${n + 1}: ${c.title}`); } },
        el("span", { class: "lesson-dot" }, c.done ? "✓" : String(n + 1)),
        el("span", {}, el("strong", {}, c.title), el("small", {}, c.goal)))))));

  function draw() {
    position.set(key, i);
    const c = l.cards[i];
    const picked = answers[c.id];
    const last = i === l.cards.length - 1;
    const body = [el("p", { class: "lesson-body" }, c.body)];
    if (c.kind === "quiz") {
      body.push(el("div", { class: "lesson-choices", role: "group", "aria-label": "Choices" }, c.choices.map((ch, k) => el("button", {
        class: `lesson-choice ${picked == null ? "" : k === c.answer ? "right" : k === picked ? "wrong" : "dim"}`, disabled: picked != null,
        onclick: () => ctx.commit((d) => { d._answers = { ...(d._answers || {}), [c.id]: k }; }, k === c.answer ? "Answered correctly" : "Answered a quiz", { silent: true }),
      }, ch))));
      if (picked != null) body.push(el("div", { class: `lesson-feedback ${picked === c.answer ? "ok" : "no"}` },
        el("strong", {}, picked === c.answer ? "✓ Right." : `✗ Not quite: it's “${c.choices[c.answer]}”.`), " ", c.why,
        picked !== c.answer ? el("button", { class: "ghost tiny", onclick: () => ctx.run(`I got this wrong: "${c.body}" (I chose "${c.choices[picked]}"). Explain that idea differently, with a new example and a new quick check, in this lesson.`) }, "Explain it differently") : null));
    }
    runner.replaceChildren(...[
      el("div", { class: "guide-top" },
        el("span", { class: "eyebrow" }, `Lesson ${curIdx + 1} · ${KIND[c.kind]} · ${i + 1} of ${l.cards.length}`),
        el("span", { class: "spacer" }),
        el("button", { class: "icon-btn", "aria-label": "Read aloud", onclick: () => speak(`${c.title}. ${c.body}${c.kind === "quiz" ? ` ${c.choices.map((x, k) => `${"ABCD"[k]}: ${x}`).join(". ")}` : ""}`) }, icon("speaker"))),
      el("div", { class: "lesson-dots", "aria-hidden": "true" }, l.cards.map((x, k) => el("span", { class: `${k === i ? "on" : ""} ${x.kind === "quiz" ? (answers[x.id] == null ? "q" : answers[x.id] === x.answer ? "q ok" : "q no") : ""}` }))),
      el("h2", { class: "guide-title" }, c.title),
      ...body,
      c.kind === "recap" && quizzes.length ? el("p", { class: "lesson-score" }, `You got ${right} of ${quizzes.length} quick checks right.`) : null,
      el("div", { class: "guide-actions" },
        el("button", { class: "ghost big", disabled: i === 0, onclick: () => { i--; draw(); } }, "Back"),
        !last ? el("button", { class: "primary big", disabled: c.kind === "quiz" && picked == null, onclick: () => { i++; draw(); } }, "Next")
          : cur.done ? el("button", { class: "primary big", onclick: () => ctx.run(`Teach the next lesson after "${cur.title}".`) }, "Next lesson")
          : el("button", { class: "primary big", onclick: () => ctx.commit((d) => { d.course.find((x) => x.id === cur.id).done = true; }, `Finished “${cur.title}”`) }, "Finish lesson")),
    ].filter(Boolean));
  }

  const toReview = l.flashcards.filter((f) => !f.known).length;
  const cards = l.flashcards.length ? el("section", { class: "block" },
    el("h3", { class: "block-title" }, `Flashcards · ${toReview ? `${toReview} to review` : "all known"}`),
    el("div", { class: "flash-grid" }, l.flashcards.map((f, n) => {
      const card = el("button", { class: `flash ${f.known ? "known" : ""}`, "aria-label": `Flashcard: ${f.front}. Tap to flip`, onclick: () => card.classList.toggle("flipped") },
        el("span", { class: "flash-front" }, f.front), el("span", { class: "flash-back" }, f.back));
      return el("div", { class: "flash-wrap" }, card,
        el("button", { class: `chip ${f.known ? "on" : ""}`, onclick: () => ctx.commit((d) => { d.flashcards[n].known = !f.known; }, f.known ? "Back to review" : "Marked as known", { silent: true }) }, f.known ? "✓ Known" : "I know this"));
    }))) : null;

  root.append(...[course, runner, cards,
    el("div", { class: "row" },
      el("button", { class: "ghost add", onclick: () => ctx.run("Quiz me on everything so far with 5 new questions") }, icon("spark"), " Quiz me"),
      el("button", { class: "ghost add", onclick: () => ctx.prompt("I don't get ") }, "🤔 I don't get…"),
      el("button", { class: "ghost add", onclick: () => ctx.run("Make this lesson easier, with simpler words and more examples") }, "Easier"),
      el("button", { class: "ghost add", onclick: () => ctx.run("Make this lesson more advanced") }, "Harder"))].filter(Boolean));
  draw();
}

export function toText(l) {
  return l.cards.filter((c) => c.kind !== "quiz").map((c) => `${c.title}. ${c.body}`).join(" ");
}
