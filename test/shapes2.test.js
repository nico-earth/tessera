// List / lesson / places: validators, OSM query safety, opening hours, and list-from-recipe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLesson, checkPlaces, validateWorkspace } from "../core/schema.js";
import { MOCKS, mockShape } from "../core/mock.js";
import { buildQuery, openState, parseResults, matches } from "../public/places-search.js";
import { buildUserTurn } from "../core/prompt.js";

test("samples validate", () => {
  for (const ws of [MOCKS.list("shopping list"), MOCKS.list("packing"), MOCKS.lesson(), MOCKS.places()]) assert.deepEqual(validateWorkspace(ws), [], ws.title);
});

test("lesson: quiz answer must point at a choice; current must be in the course", () => {
  const l = structuredClone(MOCKS.lesson().lesson);
  l.cards.find((c) => c.kind === "quiz").answer = 7;
  l.current = "zzz";
  const errs = checkLesson(l);
  assert.ok(errs.some((e) => e.includes("answer")));
  assert.ok(errs.some((e) => e.includes("current")));
});

test("places: tags can't inject Overpass QL", () => {
  const p = structuredClone(MOCKS.places().places);
  p.osm.push({ key: 'amenity"];out;(node', value: "x" });
  assert.ok(checkPlaces(p).length);
  const q = buildQuery(p, p.near);
  assert.ok(!q.includes('out;(node'));
  assert.match(q, /nwr\["amenity"="cafe"\]\["name"\]\(around:1500,50\.84670,4\.35250\)/);
});

test("opening hours: weekdays, overrides, past midnight, unknown formats", () => {
  const mon10 = new Date(2026, 10, 30, 10, 0), sun10 = new Date(2026, 10, 29, 10, 0), tue1am = new Date(2026, 11, 1, 1, 0);
  assert.deepEqual(openState("Mo-Fr 08:00-18:00; Sa 09:00-14:00; Su off", mon10), { open: true, until: "18:00" });
  assert.equal(openState("Mo-Fr 08:00-18:00; Su off", sun10).open, false);
  assert.deepEqual(openState("Mo-Sa 18:00-02:00", tue1am), { open: true, until: "02:00" });
  assert.equal(openState("Mo-Su 08:00-20:00; Tu off", new Date(2026, 11, 1, 12, 0)).open, false);
  assert.equal(openState("Jan-Mar Mo 10:00-12:00"), null);
  assert.equal(openState(undefined), null);
});

test("places: Overpass results become sorted, de-duplicated places with filters", () => {
  const json = { elements: [
    { type: "node", id: 1, lat: 50.85, lon: 4.36, tags: { name: "Far Cafe", amenity: "cafe" } },
    { type: "way", id: 2, center: { lat: 50.8468, lon: 4.3526 }, tags: { name: "Near Cafe", amenity: "cafe", outdoor_seating: "yes", cuisine: "coffee_shop;breakfast" } },
    { type: "node", id: 3, lat: 50.8468, lon: 4.3526, tags: { name: "Near Cafe", amenity: "cafe" } },
    { type: "node", id: 4, lat: 50.84, lon: 4.35, tags: { amenity: "cafe" } },
  ] };
  const r = parseResults(json, { lat: 50.8467, lng: 4.3525 });
  assert.deepEqual(r.map((x) => x.name), ["Near Cafe", "Far Cafe"]);
  assert.ok(matches(r[0], { key: "cuisine", value: "breakfast" }));
  assert.ok(!matches(r[1], { key: "outdoor_seating", value: "yes" }));
});

test("list from a recipe: current servings and chosen swaps", async () => {
  const recipe = MOCKS.recipe("dessert");
  recipe.recipe._servingsView = recipe.recipe.servings * 2;
  const ing = recipe.recipe.ingredients.find((i) => i.swaps.length);
  ing._swap = 0;
  const ws = await mockShape({ intent: "Make a shopping list", source: recipe }, () => {});
  assert.equal(ws.shape, "list");
  assert.equal(ws.list.from, recipe.title);
  const items = ws.list.sections.flatMap((s) => s.items);
  assert.ok(items.some((i) => i.text === ing.swaps[0].item), "uses the swap");
  assert.deepEqual(validateWorkspace(ws), []);
  assert.match(buildUserTurn({ intent: "list", source: recipe }), /Source workspace/);
});
