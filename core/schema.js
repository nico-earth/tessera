import { checkCalculator } from "../public/formula.js";
// The "shape contract": one JSON schema the model must fill.
// The model picks `shape`, fills exactly that shape's block, and sets the others to null.
// Every object has additionalProperties:false and lists all keys as required (structured-output rules);
// optional values are expressed as nullable instead.

const str = { type: "string" };
const int = { type: "integer" };
const num = { type: "number" };
const bool = { type: "boolean" };
const strArr = { type: "array", items: str };
const nullable = (schema) => ({ anyOf: [schema, { type: "null" }] });
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const SHAPES = ["itinerary", "recipe", "document", "calculator", "decision", "guide", "list", "lesson", "places", "canvas", "board"];
// Shapes Claude can create. "board" stays renderable for spaces saved before canvas existed.
export const TOOL_SHAPES = ["itinerary", "recipe", "document", "calculator", "decision", "guide", "list", "lesson", "places", "canvas"];

const itinerary = obj({
  area: str, // e.g. "Bruges, Belgium"
  date: str, // free text: "Saturday 6 Dec" or "Any day"
  transportMode: { type: "string", enum: ["walk", "transit", "drive", "bike", "mixed"] },
  stops: {
    type: "array",
    items: obj({
      id: str,
      start: str, // "HH:MM", 24h
      durationMin: int,
      name: str,
      kind: { type: "string", enum: ["sight", "food", "coffee", "activity", "shop", "nature", "transport", "rest"] },
      description: str,
      address: str,
      lat: num,
      lng: num,
      cost: str, // "Free", "€12 pp"
      bookingNeeded: bool,
    }),
  },
  packing: strArr,
  budgetNote: str,
});

const recipe = obj({
  servings: int,
  prepMin: int,
  cookMin: int,
  diet: str, // "Low sugar · ~6 g per slice"
  sugarPerServingG: num,
  sugarComparison: str, // "vs ~28 g in a classic version"
  ingredients: {
    type: "array",
    items: obj({
      id: str,
      group: str, // "Crust", "Filling" ...
      qty: num,
      unit: str, // "g", "tbsp", "" for countable
      item: str,
      note: str,
      swaps: {
        type: "array",
        items: obj({
          item: str,
          qty: num,
          unit: str,
          note: str,
          sugarDeltaG: num, // change in TOTAL recipe sugar if this swap is used (negative = less)
        }),
      },
    }),
  },
  steps: {
    type: "array",
    items: obj({ id: str, text: str, timerMin: nullable(int) }),
  },
  nutrition: { type: "array", items: obj({ label: str, value: str }) },
  makeAhead: str,
  tips: strArr,
});

const document = obj({
  docType: { type: "string", enum: ["proposal", "plan", "letter", "report", "pitch", "other"] },
  audience: str,
  goal: str,
  sections: {
    type: "array",
    items: obj({
      id: str,
      heading: str,
      body: str, // paragraphs separated by blank lines; may be ""
      bullets: strArr,
      speakerNotes: str,
      slideLayout: { type: "string", enum: ["title", "bullets", "big-number", "quote", "two-column"] },
    }),
  },
  callToAction: str,
});

// ---- Calculator: the model writes formulas, the app computes them (exact, instant what-ifs) ----
const calculator = obj({
  inputs: {
    type: "array",
    items: obj({
      id: str, // a formula name: letters, digits, underscore ("price", "rate_pct")
      label: str,
      value: num,
      unit: str, // "€", "%", "years", "" ...
      min: num, max: num, step: num, // slider range
      hint: str, // "" or a short note ("typical: 3-4%")
    }),
  },
  outputs: {
    type: "array",
    items: obj({
      id: str,
      label: str,
      formula: str, // uses input ids and EARLIER output ids
      unit: str,
      decimals: int,
      primary: bool, // the headline answer(s)
      explain: str, // one plain sentence: what this is and how it's worked out
    }),
  },
  breakdown: strArr, // output ids that add up to a whole, drawn as one stacked bar ([] for none)
  notes: strArr, // assumptions and caveats
});

// ---- Decision: weighted criteria, live ranking, must-haves ----
const decision = obj({
  question: str, // "Which laptop should I buy?"
  options: { type: "array", items: obj({ id: str, name: str, note: str }) },
  criteria: {
    type: "array",
    items: obj({
      id: str,
      name: str,
      weight: int, // 0-10: how much it matters to this user
      mustHave: bool, // an option scoring below 5 here is ruled out
      scores: { type: "array", items: obj({ optionId: str, score: int, note: str }) }, // 0-10, one per option
    }),
  },
  verdict: str, // the recommendation in 1-2 sentences, given these weights
});

// ---- Guide: one step at a time, branching on yes/no, optional timers (troubleshooting, setups, routines) ----
const guide = obj({
  mode: { type: "string", enum: ["troubleshoot", "howto", "routine"] },
  intro: str,
  safety: strArr, // warnings shown before starting ([] if none)
  steps: {
    type: "array",
    items: obj({
      id: str,
      kind: { type: "string", enum: ["do", "check", "end"] }, // do = an action, check = a yes/no question, end = finished
      title: str,
      detail: str,
      seconds: nullable(int), // for timed steps (exercises, waiting), else null
      next: nullable(str), // do: the step after this (null = the next one in the list)
      yes: nullable(str), // check: where "yes" goes
      no: nullable(str), // check: where "no" goes
      outcome: { type: "string", enum: ["none", "solved", "escalate"] }, // end steps: solved, or get help
    }),
  },
});

// ---- List: shopping, packing, to-do. Often made FROM another space (a recipe, a trip) ----
const list = obj({
  listType: { type: "string", enum: ["shopping", "packing", "todo", "other"] },
  from: str, // title of the space it was made from, or ""
  sections: {
    type: "array",
    items: obj({
      id: str,
      name: str, // supermarket aisle, bag, or group ("Produce", "Carry-on", "This week")
      items: { type: "array", items: obj({ id: str, text: str, qty: str, note: str, done: bool }) },
    }),
  },
});

// ---- Lesson: a short course plan, and the current lesson taught as cards with quick checks ----
const lesson = obj({
  topic: str,
  level: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
  course: { type: "array", items: obj({ id: str, title: str, goal: str, done: bool }) }, // 3-8 lessons, in order
  current: str, // id of the course entry these cards teach
  cards: {
    type: "array",
    items: obj({
      id: str,
      kind: { type: "string", enum: ["explain", "example", "quiz", "recap"] },
      title: str,
      body: str, // explanation, example, quiz question or recap
      choices: strArr, // quiz only: 2-4 answers, else []
      answer: nullable(int), // quiz only: index of the right choice, else null
      why: str, // quiz only: why the right answer is right, else ""
    }),
  },
  flashcards: { type: "array", items: obj({ id: str, front: str, back: str, known: bool }) },
});

// ---- Places: live nearby places from OpenStreetMap, found by the tags the model chooses ----
const tag = obj({ key: str, value: str }); // OpenStreetMap tag, e.g. amenity=cafe; value "*" = any
const places = obj({
  query: str, // "brunch spots"
  near: obj({ label: str, lat: num, lng: num }), // the area the user named, else their home city, else a best guess
  useMyLocation: bool, // true when the user means where they are now ("near me", "around here")
  radiusM: int,
  osm: { type: "array", items: tag }, // any of these tags matches the kind of place
  filters: { type: "array", items: obj({ id: str, label: str, key: str, value: str, on: bool }) }, // optional toggles
  openNow: bool,
  picks: { type: "array", items: obj({ id: str, name: str, why: str, lat: num, lng: num }) }, // well-known suggestions from your own knowledge
  tips: strArr,
});

const board = obj({
  answer: str, // a direct answer when the intent is a quick question; "" otherwise
  cards: {
    type: "array",
    items: obj({
      id: str,
      title: str,
      body: str,
      tag: str,
      emphasis: { type: "string", enum: ["normal", "highlight"] },
    }),
  },
});

const COMMON = {
  title: str,
  summary: str,
  why: str,
  changeNote: str,
  clarifyingQuestion: nullable(str),
  suggestions: strArr,
  remember: strArr, // durable facts/preferences learned from this request, for the user's Memory ([] if none)
};
// ---- Canvas: an open-ended layout Claude composes from familiar building blocks ----
const BLOCK_DATA = {
  text: obj({ body: str }),
  checklist: obj({ items: { type: "array", items: obj({ id: str, text: str, done: bool }) } }),
  table: obj({ columns: strArr, rows: { type: "array", items: strArr }, highlightRow: nullable(int) }),
  tiles: obj({ tiles: { type: "array", items: obj({ label: str, value: str, note: str }) } }),
  chart: obj({
    chartType: { type: "string", enum: ["bar", "line", "donut"] },
    unit: str, // "€", "kg", "%", ""
    points: { type: "array", items: obj({ label: str, value: num }) },
  }),
  timeline: obj({ entries: { type: "array", items: obj({ id: str, when: str, title: str, detail: str }) } }),
  map: obj({ places: { type: "array", items: obj({ id: str, name: str, note: str, lat: num, lng: num }) } }),
  cards: obj({ cards: { type: "array", items: obj({ id: str, title: str, body: str, tag: str }) } }),
  controls: obj({
    controls: {
      type: "array",
      items: obj({
        id: str,
        label: str,
        control: { type: "string", enum: ["slider", "toggle", "choice"] },
        min: nullable(num), max: nullable(num), step: nullable(num), unit: str, // slider
        options: strArr, // choice
        value: { anyOf: [num, bool, str] },
      }),
    },
  }),
};
export const BLOCK_KINDS = Object.keys(BLOCK_DATA);
const canvas = obj({
  blocks: {
    type: "array",
    items: obj({
      id: str,
      kind: { type: "string", enum: BLOCK_KINDS },
      title: str, // "" for none
      width: { type: "string", enum: ["full", "half"] },
      data: { anyOf: BLOCK_KINDS.map((k) => BLOCK_DATA[k]) },
    }),
  },
});
export function checkCanvas(c) {
  const errors = [];
  (c?.blocks || []).forEach((b, i) => {
    const sub = BLOCK_DATA[b.kind];
    if (sub) for (const e of conforms(b.data, sub, `$.canvas.blocks[${i}].data`)) errors.push(`${e} (block kind "${b.kind}")`);
  });
  return errors;
}

export const BLOCKS = { itinerary, recipe, document, calculator, decision, guide, list, lesson, places, canvas, board };

// One tool per shape. The model picks the shape by picking the tool, and each tool's schema
// only describes that shape, which keeps every schema small.
const TOOL_DESCRIPTIONS = {
  itinerary: "Show the workspace as an itinerary: a timeline of stops with a map. Use for day trips, outings, tours, errands, schedules.",
  recipe: "Show the workspace as a recipe card with scalable ingredients, swaps and timed steps. Use for cooking, baking, drinks.",
  document: "Show the workspace as a document whose sections double as slides with speaker notes. Use for proposals, presentations, plans, letters, reports.",
  calculator: "Show the workspace as a live calculator: adjustable inputs and outputs computed by the app from your formulas. Use whenever the answer is a number that depends on the user's numbers: affordability, loans and mortgages, savings, budgets, splitting costs, conversions, quantities, targets.",
  decision: "Show the workspace as a decision matrix: options scored against weighted criteria, ranked live as the user changes what matters. Use for choosing between 2-5 concrete options (which product, plan, school, job offer, place).",
  guide: "Show the workspace as a step-by-step guide the user follows one step at a time, with yes/no branches and optional timers. Use for troubleshooting (something isn't working), setting something up or doing a physical task, and timed routines (workouts, stretches, breathing).",
  list: "Show the workspace as a checklist people use in a shop or while packing: items grouped into sections (supermarket aisles, bags, groups), with quantities. Use for shopping lists, packing lists, to-do lists, and when asked to make a list FROM another space.",
  lesson: "Show the workspace as a lesson: a short course plan, and the current lesson taught as cards (explanations, examples, quick quizzes, recap) plus flashcards. Use when the user wants to learn or understand something, or be taught or quizzed.",
  places: "Show the workspace as a place finder: the app searches live OpenStreetMap data near the user for the kind of place you describe with tags, and shows a map and list with distance and opening hours. Use when the user is looking for real places nearby (cafes, parks, pharmacies, playgrounds, shops, restaurants).",
  canvas: "Show the workspace as a canvas you compose from building blocks (text, checklist, table, tiles, chart, timeline, map, cards, controls). Use for everything that isn't clearly an itinerary, recipe or document: questions, comparisons, schedules, trackers, budgets, decisions, explanations.",
};
export const TOOLS = TOOL_SHAPES.map((shape) => ({
  name: `show_${shape}`,
  description: TOOL_DESCRIPTIONS[shape],
  input_schema: obj({ ...COMMON, [shape]: BLOCKS[shape] }),
  eager_input_streaming: true,
}));

// Step 1 of "preview layout first": a light plan the user can edit before anything is built.
export const PROPOSE_TOOL = {
  name: "propose_layout",
  description: "Propose how the workspace will be laid out, before building it. The user reviews and edits this plan, then it gets built.",
  input_schema: obj({
    shape: { type: "string", enum: TOOL_SHAPES },
    title: str,
    why: str, // one sentence: why this layout
    outline: { type: "array", items: obj({ id: str, label: str, detail: str }) }, // stops / sections / blocks / recipe parts, in order
    assumptions: strArr, // things you're assuming that the user may want to change
    question: nullable(str), // the single most useful question, or null
  }),
  eager_input_streaming: true,
};

// Cross-reference checks the JSON Schema can't express. Errors go back to the model to fix.
export function checkDecision(d, path = "$.decision") {
  const errs = [];
  const ids = new Set(d.options.map((o) => o.id));
  if (d.options.length < 2) errs.push(`${path}.options: give at least 2 options`);
  d.criteria.forEach((c, i) => {
    if (c.weight < 0 || c.weight > 10) errs.push(`${path}.criteria[${i}].weight must be 0-10`);
    const seen = new Set(c.scores.map((s) => s.optionId));
    for (const id of ids) if (!seen.has(id)) errs.push(`${path}.criteria[${i}].scores: missing a score for option "${id}"`);
    c.scores.forEach((s, j) => {
      if (!ids.has(s.optionId)) errs.push(`${path}.criteria[${i}].scores[${j}].optionId "${s.optionId}" is not an option id`);
      if (s.score < 0 || s.score > 10) errs.push(`${path}.criteria[${i}].scores[${j}].score must be 0-10`);
    });
  });
  return errs;
}
export function checkGuide(g, path = "$.guide") {
  const errs = [];
  const ids = new Set(g.steps.map((s) => s.id));
  if (!g.steps.length) errs.push(`${path}.steps: empty`);
  g.steps.forEach((s, i) => {
    for (const k of ["next", "yes", "no"]) if (s[k] != null && !ids.has(s[k])) errs.push(`${path}.steps[${i}].${k} "${s[k]}" is not a step id`);
    if (s.kind === "check" && (s.yes == null || s.no == null)) errs.push(`${path}.steps[${i}]: a check step needs both yes and no`);
  });
  return errs;
}

export function checkLesson(l, path = "$.lesson") {
  const errs = [];
  if (!l.course.some((c) => c.id === l.current)) errs.push(`${path}.current "${l.current}" is not a course id`);
  l.cards.forEach((c, i) => {
    if (c.kind === "quiz") {
      if (c.choices.length < 2) errs.push(`${path}.cards[${i}]: a quiz needs 2-4 choices`);
      if (c.answer == null || c.answer < 0 || c.answer >= c.choices.length) errs.push(`${path}.cards[${i}].answer must be the index of one of its choices`);
    }
  });
  return errs;
}
const TAG_RE = /^[A-Za-z0-9_:.-]{1,40}$/;
export function checkPlaces(p, path = "$.places") {
  const errs = [];
  if (!p.osm.length) errs.push(`${path}.osm: give at least one OpenStreetMap tag, e.g. {"key":"amenity","value":"cafe"}`);
  [...p.osm, ...p.filters].forEach((t, i) => {
    if (!TAG_RE.test(t.key) || !(t.value === "*" || /^[A-Za-z0-9_:.;-]{1,40}$/.test(t.value))) errs.push(`${path}: tag ${i} "${t.key}=${t.value}" must be a plain OpenStreetMap key and value (letters, digits, _ : . -)`);
  });
  if (Math.abs(p.near.lat) > 90 || Math.abs(p.near.lng) > 180) errs.push(`${path}.near: lat/lng out of range`);
  if (p.radiusM < 100 || p.radiusM > 20000) errs.push(`${path}.radiusM should be between 100 and 20000`);
  return errs;
}

// Turn a tool call into the workspace object the UI stores and renders.
export function workspaceFromTool(name, input) {
  const shape = name.replace(/^show_/, "");
  const ws = { shape };
  for (const k of Object.keys(COMMON)) ws[k] = input[k];
  for (const s of SHAPES) ws[s] = s === shape ? input[shape] : null;
  return ws;
}

// Full-workspace schema (documentation + tests): the union of all four tools.
export const WORKSPACE_SCHEMA = obj({
  shape: { type: "string", enum: SHAPES },
  ...COMMON,
  itinerary: nullable(itinerary),
  canvas: nullable(canvas),
  recipe: nullable(recipe),
  document: nullable(document),
  calculator: nullable(calculator),
  decision: nullable(decision),
  guide: nullable(guide),
  list: nullable(list),
  lesson: nullable(lesson),
  places: nullable(places),
  board: nullable(board),
});

// Schema conformance for the subset of JSON Schema used here. Tools are not strict (a strict grammar
// for these schemas is too large), so the server checks the model's output itself and retries once.
export function conforms(v, s, path = "$", errors = []) {
  if (s.anyOf) {
    const attempts = s.anyOf.map((x) => conforms(v, x, path, []));
    if (attempts.every((e) => e.length)) errors.push(...attempts[0]);
    return errors;
  }
  const t = s.type;
  const bad = (msg) => errors.push(`${path}: ${msg}`);
  if (t === "null") { if (v !== null) bad("expected null"); }
  else if (t === "string") { if (typeof v !== "string") bad("expected string"); else if (s.enum && !s.enum.includes(v)) bad(`"${v}" is not one of ${s.enum.join(", ")}`); }
  else if (t === "integer") { if (!Number.isInteger(v)) bad("expected integer"); }
  else if (t === "number") { if (typeof v !== "number" || !isFinite(v)) bad("expected number"); }
  else if (t === "boolean") { if (typeof v !== "boolean") bad("expected boolean"); }
  else if (t === "array") { if (!Array.isArray(v)) bad("expected array"); else v.forEach((x, i) => conforms(x, s.items, `${path}[${i}]`, errors)); }
  else if (t === "object") {
    if (!v || typeof v !== "object" || Array.isArray(v)) bad("expected object");
    else {
      for (const k of s.required) if (!(k in v)) bad(`missing "${k}"`);
      for (const [k, sub] of Object.entries(s.properties)) if (k in v) conforms(v[k], sub, `${path}.${k}`, errors);
    }
  }
  return errors;
}

// Light runtime validation (structured outputs already guarantee the schema;
// this guards mock data, client-supplied workspaces, and truncated output).
export function validateWorkspace(ws) {
  const errors = [];
  if (!ws || typeof ws !== "object") return ["workspace is not an object"];
  if (!SHAPES.includes(ws.shape)) errors.push(`unknown shape ${ws.shape}`);
  if (typeof ws.title !== "string" || !ws.title) errors.push("missing title");
  if (ws.shape && !ws[ws.shape]) errors.push(`shape is ${ws.shape} but ${ws.shape} block is empty`);
  if (!Array.isArray(ws.suggestions)) errors.push("suggestions must be an array");
  if (ws.shape === "canvas") errors.push(...checkCanvas(ws.canvas));
  if (ws.shape === "calculator" && ws.calculator) errors.push(...checkCalculator(ws.calculator));
  if (ws.shape === "decision" && ws.decision) errors.push(...checkDecision(ws.decision));
  if (ws.shape === "guide" && ws.guide) errors.push(...checkGuide(ws.guide));
  if (ws.shape === "lesson" && ws.lesson) errors.push(...checkLesson(ws.lesson));
  if (ws.shape === "places" && ws.places) errors.push(...checkPlaces(ws.places));
  return errors;
}
