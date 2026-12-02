// Decision shape: options scored 0-10 against weighted criteria. Drag a weight and the ranking re-sorts live;
// a must-have rules out any option scoring under 5 on it. All maths happens here, not in the model.
import { el, editable, icon } from "../util.js";

export const meta = { label: "Decision", glyph: "⚖️", views: ["matrix"] };

export function rank(d) {
  const totalW = d.criteria.reduce((s, c) => s + Math.max(0, c.weight), 0);
  return d.options.map((o) => {
    let sum = 0;
    const fails = [];
    for (const c of d.criteria) {
      const s = c.scores.find((x) => x.optionId === o.id)?.score ?? 0;
      sum += Math.max(0, c.weight) * s;
      if (c.mustHave && s < 5) fails.push(c.name);
    }
    return { option: o, score: totalW ? Math.round((sum / (totalW * 10)) * 100) : 0, fails };
  }).sort((a, b) => (a.fails.length > 0) - (b.fails.length > 0) || b.score - a.score);
}

export function render(root, d, ctx) {
  const live = structuredClone(d);
  const rankingBox = el("ol", { class: "dec-ranking card", "aria-live": "polite" });
  const leadLine = el("p", { class: "dec-lead" });

  const drawRanking = () => {
    const r = rank(live);
    const best = r.find((x) => !x.fails.length);
    rankingBox.replaceChildren(...r.map((x, i) => el("li", { class: `${x.fails.length ? "out" : ""} ${x === best ? "best" : ""} ${ctx.changed.has(x.option.id) ? "just-changed" : ""}` },
      el("span", { class: "dec-rank" }, x.fails.length ? "✕" : String(i + 1)),
      el("div", { class: "dec-opt" },
        el("div", { class: "dec-opt-top" },
          editable("strong", x.option.name, (v) => ctx.commit((w) => { w.options.find((o) => o.id === x.option.id).name = v; }, `Renamed “${x.option.name}”`)),
          x === best ? el("span", { class: "dec-badge" }, "Best fit") : null),
        x.option.note ? el("small", {}, x.option.note) : null,
        el("div", { class: "dec-bar" }, el("span", { style: { width: `${x.score}%` } })),
        x.fails.length ? el("small", { class: "dec-fail" }, `Ruled out: below 5 on ${x.fails.join(", ")}`) : null),
      el("span", { class: "dec-score" }, String(x.score)))));
    const ok = r.filter((x) => !x.fails.length);
    leadLine.textContent = !ok.length ? "Every option fails a must-have. Relax one, or ask for more options."
      : ok.length === 1 ? `${ok[0].option.name} is the only option that meets your must-haves.`
      : ok[0].score === ok[1].score ? `${ok[0].option.name} and ${ok[1].option.name} are tied with your current weights.`
      : `With your weights, ${ok[0].option.name} leads ${ok[1].option.name} by ${ok[0].score - ok[1].score} points.`;
  };

  const weights = el("section", { class: "block" }, el("h3", { class: "block-title" }, "What matters to you"),
    el("div", { class: "dec-weights card" }, d.criteria.map((c, i) => {
      const val = el("output", { class: "dec-w-val" }, String(c.weight));
      return el("div", { class: `dec-w ${ctx.changed.has(c.id) ? "just-changed" : ""}` },
        el("div", { class: "dec-w-top" },
          editable("span", c.name, (v) => ctx.commit((w) => { w.criteria[i].name = v; }, `Renamed “${c.name}”`), { cls: "dec-w-name" }),
          el("button", { class: `chip must ${c.mustHave ? "on" : ""}`, "aria-pressed": String(c.mustHave), title: "Rule out options scoring under 5 here",
            onclick: () => ctx.commit((w) => { w.criteria[i].mustHave = !c.mustHave; }, `${c.mustHave ? "Relaxed" : "Made"} “${c.name}” ${c.mustHave ? "" : "a must-have"}`.trim()) }, c.mustHave ? "Must-have ✓" : "Must-have"),
          val),
        el("input", { type: "range", min: "0", max: "10", step: "1", value: String(c.weight), "aria-label": `How much ${c.name} matters`,
          oninput: (e) => { live.criteria[i].weight = Number(e.target.value); val.textContent = e.target.value; drawRanking(); },
          onchange: (e) => ctx.commit((w) => { w.criteria[i].weight = Number(e.target.value); }, `${c.name} matters ${e.target.value}/10`, { coalesce: `w-${c.id}` }) }),
        el("div", { class: "dec-w-scale" }, el("small", {}, "Doesn't matter"), el("small", {}, "Matters a lot")));
    })));

  const matrix = el("section", { class: "block" }, el("h3", { class: "block-title" }, "Scores (0-10)"),
    el("div", { class: "table-scroll card", tabindex: "0", role: "region", "aria-label": "Scores" },
      el("table", { class: "ctable dec-matrix" },
        el("thead", {}, el("tr", {}, el("th", { scope: "col" }, ""), d.options.map((o) => el("th", { scope: "col" }, o.name)))),
        el("tbody", {}, d.criteria.map((c, ci) => el("tr", {},
          el("th", { scope: "row" }, c.name, c.mustHave ? el("small", { class: "must-dot", title: "Must-have" }, " ●") : null),
          d.options.map((o) => {
            const s = c.scores.find((x) => x.optionId === o.id) || { score: 0, note: "" };
            return el("td", { class: "dec-cell", style: { "--s": String(s.score / 10) } },
              el("select", { "aria-label": `${o.name}, ${c.name}`, onchange: (e) => ctx.commit((w) => {
                const crit = w.criteria[ci];
                const x = crit.scores.find((y) => y.optionId === o.id);
                if (x) x.score = Number(e.target.value); else crit.scores.push({ optionId: o.id, score: Number(e.target.value), note: "" });
              }, `Scored ${o.name} ${e.target.value}/10 on ${c.name}`) },
                Array.from({ length: 11 }, (_, n) => el("option", { value: String(n), selected: n === s.score }, String(n)))),
              s.note ? el("small", {}, s.note) : null);
          })))))));

  root.append(...[
    el("p", { class: "dec-question" }, d.question),
    rankingBox, leadLine,
    d.verdict ? el("div", { class: "dec-verdict card" }, el("span", { class: "ask-icon" }, "💡"), el("p", {}, d.verdict)) : null,
    weights, matrix,
    el("div", { class: "row" },
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Add an option: ") }, icon("plus"), " Add an option"),
      el("button", { class: "ghost add", onclick: () => ctx.prompt("Also compare on ") }, icon("plus"), " Add a criterion"),
      el("button", { class: "ghost add", onclick: () => ctx.run("Re-check the scores and update the verdict for my current weights") }, icon("spark"), " Update the verdict"))].filter(Boolean));
  drawRanking();
}

export function toText(d) {
  const r = rank(d);
  return `${d.question} ${r.map((x, i) => `${i + 1}. ${x.option.name}, ${x.score} points${x.fails.length ? `, ruled out on ${x.fails.join(" and ")}` : ""}.`).join(" ")} ${d.verdict}`;
}
