// Checks the shape contract is valid for structured outputs and that every mock workspace satisfies it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { WORKSPACE_SCHEMA, TOOLS, workspaceFromTool, conforms as check, validateWorkspace } from "../core/schema.js";
import { MOCKS, classify } from "../core/mock.js";

function walkSchema(s, path = "$") {
  if (s.anyOf) return s.anyOf.forEach((x, i) => walkSchema(x, `${path}|${i}`));
  if (s.type === "object") {
    assert.equal(s.additionalProperties, false, `${path} needs additionalProperties:false`);
    assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort(), `${path} must require every key`);
    for (const [k, v] of Object.entries(s.properties)) walkSchema(v, `${path}.${k}`);
  }
  if (s.type === "array") walkSchema(s.items, `${path}[]`);
}

// Minimal JSON-schema conformance check for the subset we use.
function conforms(v, s, path = "$") {
  if (s.anyOf) {
    const errs = s.anyOf.map((x) => { try { conforms(v, x, path); return null; } catch (e) { return e; } });
    if (errs.every(Boolean)) throw errs[0];
    return;
  }
  const t = s.type;
  if (t === "null") return assert.equal(v, null, path);
  if (t === "string") { assert.equal(typeof v, "string", path); if (s.enum) assert.ok(s.enum.includes(v), `${path}=${v} not in enum`); return; }
  if (t === "integer") return assert.ok(Number.isInteger(v), `${path} integer`);
  if (t === "number") return assert.equal(typeof v, "number", path);
  if (t === "boolean") return assert.equal(typeof v, "boolean", path);
  if (t === "array") { assert.ok(Array.isArray(v), path); return v.forEach((x, i) => conforms(x, s.items, `${path}[${i}]`)); }
  if (t === "object") {
    assert.equal(typeof v, "object", path);
    for (const k of s.required) assert.ok(k in v, `${path}.${k} missing`);
    for (const k of Object.keys(v)) assert.ok(k in s.properties, `${path}.${k} not allowed`);
    for (const [k, sub] of Object.entries(s.properties)) conforms(v[k], sub, `${path}.${k}`);
  }
}

test("schema follows structured-output rules", () => walkSchema(WORKSPACE_SCHEMA));

const prompts = ["what's a good name for a cat?", "compare 3 laptops", "plan my gym week", "make me a budget"];
for (const [name, make] of Object.entries(MOCKS)) for (const prompt of prompts) {
  test(`mock ${name} (${prompt}) conforms to the schema`, () => {
    const ws = make(prompt);
    conforms(ws, WORKSPACE_SCHEMA);
    assert.deepEqual(validateWorkspace(ws), []);
  });
}

test("mock classifier routes the hero journeys", () => {
  assert.equal(classify("Plan a day trip to Ghent"), "itinerary");
  assert.equal(classify("low sugar holiday dessert"), "recipe");
  assert.equal(classify("write a proposal for a sales presentation"), "document");
  assert.equal(classify("why is the sky blue"), "canvas");
});

test("each show_* tool round-trips a mock into the same workspace", () => {
  for (const tool of TOOLS) {
    walkSchema(tool.input_schema);
    const shape = tool.name.replace("show_", "");
    const ws = MOCKS[shape]("make me a budget");
    const input = Object.fromEntries(Object.keys(tool.input_schema.properties).map((k) => [k, ws[k]]));
    assert.deepEqual(check(input, tool.input_schema), [], tool.name);
    const back = workspaceFromTool(tool.name, input);
    for (const k of Object.keys(back)) assert.deepEqual(back[k], ws[k], `${tool.name}.${k}`);
  }
});

test("validator reports wrong types and missing keys", () => {
  const tool = TOOLS.find((t) => t.name === "show_recipe");
  const errs = check({ title: 1, recipe: { servings: "8" } }, tool.input_schema);
  assert.ok(errs.some((e) => e.includes("$.title")));
  assert.ok(errs.some((e) => e.includes("missing \"summary\"")));
  assert.ok(errs.some((e) => e.includes("$.recipe.servings")));
});

test("canvas blocks are checked against their own kind", () => {
  const ws = MOCKS.canvas("compare laptops");
  ws.canvas.blocks[0].data = { columns: ["a"], rows: [], highlightRow: null }; // a table's data on a text block
  assert.ok(validateWorkspace(ws).some((e) => e.includes('block kind "text"')));
});

// ---- Preview layout first
import { PROPOSE_TOOL } from "../core/schema.js";
import { mockPropose, mockShape } from "../core/mock.js";
import { buildUserTurn } from "../core/prompt.js";

test("propose_layout tool follows the schema rules", () => walkSchema(PROPOSE_TOOL.input_schema));

for (const intent of ["Plan a day trip to Bruges", "Low sugar holiday dessert", "Sales proposal for Northwind", "Compare three laptops"]) {
  test(`mock plan conforms: ${intent}`, async () => {
    const plan = await mockPropose({ intent, memory: ["Vegetarian"] });
    assert.deepEqual(check(plan, PROPOSE_TOOL.input_schema), []);
    assert.ok(plan.outline.length > 0);
    assert.ok(plan.assumptions.some((a) => a.includes("Vegetarian")));
  });
}

test("an approved plan steers the build (shape + title)", async () => {
  const ws = await mockShape({ intent: "Plan a day trip to Bruges", plan: { shape: "canvas", title: "My custom title", outline: [{ id: "a", label: "Budget", detail: "" }], assumptions: [] } }, () => {});
  assert.equal(ws.shape, "canvas");
  assert.equal(ws.title, "My custom title");
  assert.deepEqual(validateWorkspace(ws), []);
});

test("user turn carries memory and the approved plan", () => {
  const t = buildUserTurn({ intent: "dessert", memory: ["Follows a low-sugar diet"], plan: { shape: "recipe", title: "Pie", outline: [{ id: "x", label: "Crust", detail: "nut base" }], assumptions: ["serves 8"], answer: "no nuts", note: "quick" } });
  const s = typeof t === "string" ? t : JSON.stringify(t);
  for (const bit of ["Follows a low-sugar diet", "Crust", "serves 8", "no nuts", "quick"]) assert.ok(s.includes(bit), bit);
});
