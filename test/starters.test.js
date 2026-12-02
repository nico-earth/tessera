// Every starter card on the home screen must open the shape it advertises in demo mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { classify } from "../core/mock.js";

const EXPECTED = {
  "Plan a day trip": "itinerary",
  "Low-sugar holiday dessert": "recipe",
  "Sales presentation proposal": "document",
  "Can I afford it?": "calculator",
  "Help me choose": "decision",
  "Fix something": "guide",
  "Teach me": "lesson",
  "Find nearby": "places",
};

const src = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const starters = [...src.matchAll(/label: "([^"]+)", text: "([^"]+)"/g)].map(([, label, text]) => ({ label, text }));

test("starter cards are all covered by this test", () => {
  assert.deepEqual(starters.map((s) => s.label).sort(), Object.keys(EXPECTED).sort());
});

for (const { label, text } of starters) {
  test(`demo: "${label}" opens a ${EXPECTED[label]}`, () => assert.equal(classify(text), EXPECTED[label]));
}

test("demo: choice questions beat trip and recipe keywords", () => {
  assert.equal(classify("Which laptop should I buy for travel?"), "decision");
  assert.equal(classify("Should I get a stand mixer or a food processor for baking?"), "decision");
  assert.equal(classify("Plan a weekend in Ghent"), "itinerary");
});
