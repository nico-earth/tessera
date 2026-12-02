// OpenAI compatibility fallbacks, the per-attempt error trace, and key redaction in diagnostics.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createEngine } from "../core/engine.js";
import { openaiProvider } from "../core/providers/openai.js";
import { MOCKS } from "../core/mock.js";
import { redact, formatEntry, logError } from "../public/diag.js";

const ws = MOCKS.recipe("Low sugar holiday dessert");
const args = Object.fromEntries(["title", "summary", "why", "changeNote", "clarifyingQuestion", "suggestions", "remember", "recipe"].map((k) => [k, ws[k]]));
const final = (a, id = "resp_1") => ({ id, status: "completed", model: "gpt-6.2-sol", output: [{ type: "function_call", name: "show_recipe", call_id: "call_1", arguments: JSON.stringify(a) }], usage: {} });

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push(JSON.parse(init.body));
    const r = responses.shift();
    if (r.status) return new Response(JSON.stringify({ error: { message: r.message } }), { status: r.status });
    return new Response(JSON.stringify(r.json));
  };
  fn.calls = calls;
  return fn;
}

test("OpenAI: falls back to non-streaming when the org can't stream the model", async () => {
  const f = fakeFetch([{ status: 400, message: "Your organization must be verified to stream this model." }, { json: final(args) }, { json: final(args, "resp_2") }]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "k", fetch: f }) });
  const out = await engine.shape({ intent: "dessert" });
  assert.equal(out.shape, "recipe");
  assert.equal(f.calls[0].stream, true);
  assert.equal(f.calls[1].stream, false);
});

test("OpenAI: drops the reasoning parameter when the model rejects it", async () => {
  const f = fakeFetch([{ status: 400, message: "Unsupported parameter: 'reasoning.effort' is not supported with this model." }, { status: 400, message: "Stream not supported with this model" }, { json: final(args) }]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "k", fetch: f }) });
  await engine.shape({ intent: "dessert" });
  assert.ok(f.calls[0].reasoning);
  assert.equal(f.calls[1].reasoning, undefined);
  assert.equal(f.calls[2].stream, false);
});

test("Engine: a failure carries the per-attempt trace", async () => {
  const bad = { ...args, recipe: { ...args.recipe, servings: "eight" } };
  const f = fakeFetch([{ status: 400, message: "stream" }, { json: final(bad) }, { json: final(bad, "r2") }, { json: final(bad, "r3") }]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "k", fetch: f }) });
  const err = await engine.shape({ intent: "dessert" }).catch((e) => e);
  assert.match(err.message, /valid result/);
  assert.equal(err.trace.length, 3);
  assert.match(err.trace[0], /^attempt 1: .*servings/);
});

test("Diagnostics: keys are scrubbed and the entry formats", () => {
  assert.equal(redact("Incorrect API key provided: sk-proj-abcdefghijklmnop1234"), "Incorrect API key provided: sk-proj…");
  assert.equal(redact("key AIzaSyA1234567890abcdef"), "key AIzaSy…");
  assert.equal(redact("Authorization: Bearer sk-abc123"), "Authorization: Bearer …");
  const e = logError("build", Object.assign(new Error("Bad sk-ant-api03-SECRETSECRET"), { status: 400, trace: ["attempt 1: x"] }), { provider: "openai", model: "gpt-6.2-sol", effort: "medium", mode: "direct" });
  const text = formatEntry(e);
  assert.match(text, /openai \/ gpt-6\.2-sol/);
  assert.match(text, /HTTP 400/);
  assert.ok(!text.includes("SECRET"));
});
