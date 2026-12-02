// Provider adapters, driven by a fake fetch that replays the wire format of each API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createEngine } from "../core/engine.js";
import { openaiProvider } from "../core/providers/openai.js";
import { geminiProvider, toOpenApi } from "../core/providers/gemini.js";
import { MOCKS } from "../core/mock.js";
import { TOOLS, conforms } from "../core/schema.js";

const ws = MOCKS.recipe("Low sugar holiday dessert");
const args = Object.fromEntries(["title", "summary", "why", "changeNote", "clarifyingQuestion", "suggestions", "remember", "recipe"].map((k) => [k, ws[k]]));

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : null, headers: init?.headers });
    const r = responses.shift();
    if (r.status && r.status !== 200) return new Response(JSON.stringify({ error: { message: r.message } }), { status: r.status });
    if (r.sse) return new Response(r.sse.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
    return new Response(JSON.stringify(r.json), { headers: { "content-type": "application/json" } });
  };
  fn.calls = calls;
  return fn;
}

const openaiStream = (argsJson, id = "resp_1") => {
  const half = Math.floor(argsJson.length / 2);
  return { sse: [
    { type: "response.created", response: { id } },
    { type: "response.output_item.added", item: { type: "reasoning" } },
    { type: "response.output_item.added", item: { type: "function_call", name: "show_recipe", call_id: "call_1" } },
    { type: "response.function_call_arguments.delta", delta: argsJson.slice(0, half) },
    { type: "response.function_call_arguments.delta", delta: argsJson.slice(half) },
    { type: "response.completed", response: { id, status: "completed", model: "gpt-6.2-sol", output: [{ type: "reasoning" }, { type: "function_call", name: "show_recipe", call_id: "call_1", arguments: argsJson }], usage: {} } },
  ] };
};

test("OpenAI: streams shape + title, returns a valid workspace", async () => {
  const f = fakeFetch([openaiStream(JSON.stringify(args))]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "sk-test", fetch: f }), model: "gpt-6.2-sol" });
  const events = [];
  const out = await engine.shape({ intent: "dessert" }, (e) => events.push(e));
  assert.equal(out.shape, "recipe");
  assert.equal(out.title, ws.title);
  assert.ok(events.some((e) => e.shape === "recipe"));
  assert.ok(events.some((e) => e.title === ws.title));
  const body = f.calls[0].body;
  assert.equal(f.calls[0].url, "https://api.openai.com/v1/responses");
  assert.equal(f.calls[0].headers.authorization, "Bearer sk-test");
  assert.equal(body.tool_choice, "required");
  assert.equal(body.tools.length, TOOLS.length);
  assert.equal(body.tools[0].type, "function");
  assert.equal(body.reasoning.effort, "medium");
});

test("OpenAI: schema errors go back as function_call_output on the same response chain", async () => {
  const bad = { ...args, recipe: { ...args.recipe, servings: "eight" } };
  const f = fakeFetch([openaiStream(JSON.stringify(bad), "resp_1"), openaiStream(JSON.stringify(args), "resp_2")]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "k", fetch: f }) });
  const out = await engine.shape({ intent: "dessert" });
  assert.equal(out.recipe.servings, ws.recipe.servings);
  const retry = f.calls[1].body;
  assert.equal(retry.previous_response_id, "resp_1");
  assert.equal(retry.input[0].type, "function_call_output");
  assert.equal(retry.input[0].call_id, "call_1");
  assert.match(retry.input[0].output, /servings/);
});

test("OpenAI: a bad key is a final error with status 401", async () => {
  const f = fakeFetch([{ status: 401, message: "Incorrect API key provided" }]);
  const engine = createEngine({ provider: openaiProvider({ apiKey: "bad", fetch: f }) });
  await assert.rejects(engine.shape({ intent: "x" }), (e) => e.status === 401);
  assert.equal(f.calls.length, 1);
});

const geminiReply = (a, extra = {}) => ({ json: { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "show_recipe", args: a }, thoughtSignature: "sig123" }] }, finishReason: "STOP" }], modelVersion: "gemini-3.8-flash", ...extra } });

test("Gemini: forced function call becomes a valid workspace", async () => {
  const f = fakeFetch([geminiReply(args)]);
  const engine = createEngine({ provider: geminiProvider({ apiKey: "AIza-test", fetch: f }), model: "gemini-3.8-flash", effort: "low" });
  const events = [];
  const out = await engine.shape({ intent: "dessert" }, (e) => events.push(e));
  assert.equal(out.shape, "recipe");
  assert.ok(events.some((e) => e.shape === "recipe" && e.title === ws.title));
  const c = f.calls[0];
  assert.match(c.url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(c.headers["x-goog-api-key"], "AIza-test");
  assert.equal(c.body.toolConfig.functionCallingConfig.mode, "ANY");
  assert.ok(c.body.tools[0].functionDeclarations[0].parametersJsonSchema);
  assert.equal(c.body.generationConfig.thinkingConfig.thinkingLevel, "low");
});

test("Gemini: retry resends the model turn (with thought signature) plus a functionResponse", async () => {
  const bad = { ...args, title: 42 };
  const f = fakeFetch([geminiReply(bad), geminiReply(args)]);
  const engine = createEngine({ provider: geminiProvider({ apiKey: "k", fetch: f }) });
  await engine.shape({ intent: "dessert" });
  const contents = f.calls[1].body.contents;
  assert.equal(contents.length, 3);
  assert.equal(contents[1].parts[0].thoughtSignature, "sig123");
  assert.match(contents[2].parts[0].functionResponse.response.error, /title/);
});

test("Gemini: falls back to OpenAPI parameters, then drops thinking config, if the API rejects them", async () => {
  const f = fakeFetch([{ status: 400, message: "Unknown name \"parametersJsonSchema\"" }, { status: 400, message: "thinking_level is not supported" }, geminiReply(args)]);
  const engine = createEngine({ provider: geminiProvider({ apiKey: "k", fetch: f }) });
  const out = await engine.shape({ intent: "dessert" });
  assert.equal(out.shape, "recipe");
  const last = f.calls[2].body;
  assert.ok(last.tools[0].functionDeclarations[0].parameters);
  assert.equal(last.generationConfig.thinkingConfig, undefined);
});

test("Gemini: blocked prompt is reported as a refusal", async () => {
  const f = fakeFetch([{ json: { promptFeedback: { blockReason: "SAFETY" } } }]);
  const engine = createEngine({ provider: geminiProvider({ apiKey: "k", fetch: f }) });
  await assert.rejects(engine.shape({ intent: "x" }), (e) => e.code === "refusal");
});

test("toOpenApi: nullable and no additionalProperties, and mock data still conforms", () => {
  const s = toOpenApi(TOOLS.find((t) => t.name === "show_recipe").input_schema);
  const json = JSON.stringify(s);
  assert.ok(!json.includes("additionalProperties"));
  assert.ok(!json.includes('"null"'));
  assert.ok(json.includes('"nullable":true'));
  assert.deepEqual(conforms(args, TOOLS.find((t) => t.name === "show_recipe").input_schema), []);
});

import { anthropicProvider } from "../core/providers/anthropic.js";
test("Claude: adapter streams the tool input and returns a valid workspace", async () => {
  const json = JSON.stringify(args);
  const seen = [];
  const client = { beta: { messages: { stream(params) {
    seen.push(params);
    const events = [
      { type: "content_block_start", content_block: { type: "thinking" } },
      { type: "content_block_start", content_block: { type: "tool_use", name: "show_recipe" } },
      { type: "content_block_delta", delta: { type: "input_json_delta", partial_json: json } },
    ];
    return { async *[Symbol.asyncIterator]() { yield* events; }, finalMessage: async () => ({ model: "claude-opus-5-5", stop_reason: "tool_use", usage: {}, content: [{ type: "tool_use", id: "tu1", name: "show_recipe", input: args }] }) };
  } } } };
  const engine = createEngine({ provider: anthropicProvider({ client }) });
  const events = [];
  const out = await engine.shape({ intent: "dessert" }, (e) => events.push(e));
  assert.equal(out.shape, "recipe");
  assert.equal(engine.info.model, "claude-opus-5-5");
  assert.ok(events.some((e) => e.title === ws.title));
  assert.equal(seen[0].thinking.type, "adaptive");
  assert.deepEqual(seen[0].betas, ["server-side-fallback-2026-07-01"]);
});
