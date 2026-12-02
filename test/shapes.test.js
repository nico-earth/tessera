// Calculator formulas, decision ranking and guide validation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, computeAll, checkCalculator } from "../public/formula.js";
import { checkDecision, checkGuide, validateWorkspace } from "../core/schema.js";
import { MOCKS } from "../core/mock.js";

test("formula: precedence, right-assoc power, unary minus, comparisons, if()", () => {
  const v = (f, scope = {}) => computeAll({ inputs: Object.entries(scope).map(([id, value]) => ({ id, value })), outputs: [{ id: "r", formula: f }] }).values.r;
  assert.equal(v("1 + 2 * 3"), 7);
  assert.equal(v("2 ^ 3 ^ 2"), 512);
  assert.equal(v("-2 ^ 2"), -4);
  assert.equal(v("if(a > 3, 10, 20)", { a: 5 }), 10);
  assert.equal(v("round(10 / 3, 2)"), 3.33);
  assert.equal(v("clamp(15, 0, 10)"), 10);
});

test("formula: pmt matches a standard mortgage table", () => {
  const { values } = computeAll({ inputs: [{ id: "p", value: 280000 }], outputs: [{ id: "m", formula: "pmt(3.5/100/12, 25*12, p)" }] });
  assert.equal(Math.round(values.m * 100) / 100, 1401.75);
});

test("formula: never runs code, rejects unknown names and functions", () => {
  assert.throws(() => parse("constructor.constructor('x')()"));
  assert.throws(() => parse("alert(1)"));
  assert.deepEqual(checkCalculator({ inputs: [{ id: "a" }], outputs: [{ id: "b", formula: "a + later" }, { id: "later", formula: "1" }] }).length, 1);
  assert.match(computeAll({ inputs: [], outputs: [{ id: "x", formula: "1/0" }] }).errors.x, /finite/);
});

test("decision + guide validators catch broken references", () => {
  const d = structuredClone(MOCKS.decision().decision);
  d.criteria[0].scores.pop();
  assert.ok(checkDecision(d).some((e) => e.includes("missing a score")));
  const g = structuredClone(MOCKS.guide("wifi").guide);
  g.steps[0].yes = "nope";
  assert.ok(checkGuide(g).some((e) => e.includes('"nope"')));
});

test("every new sample workspace validates", () => {
  for (const ws of [MOCKS.calculator(""), MOCKS.calculator("split with friends"), MOCKS.decision(), MOCKS.guide("wifi"), MOCKS.guide("stretch")]) assert.deepEqual(validateWorkspace(ws), [], ws.title);
});
