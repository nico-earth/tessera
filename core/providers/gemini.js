// Google Gemini via generateContent (plain fetch). Tools are function declarations; mode ANY forces a call.
// The model's turn is sent back unchanged on retries so its thought signatures survive.
// Two compatibility fallbacks, each tried once and remembered:
//  - parametersJsonSchema (full JSON Schema) -> parameters (OpenAPI subset: nullable instead of type null)
//  - thinkingConfig.thinkingLevel -> no thinking config (models that don't accept it)
import { ProviderError, postJson, errorText } from "./errors.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

export function geminiProvider({ apiKey, baseURL = BASE, fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  const headers = { "x-goog-api-key": apiKey };
  let schemaMode = "json"; // "json" | "openapi"
  let thinking = true;
  return {
    id: "gemini",
    start({ system, tools, userText, effort, model, shapeOf }) {
      const contents = [{ role: "user", parts: [{ text: userText }] }];
      const body = () => ({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: tools.map((t) => schemaMode === "json"
          ? { name: t.name, description: t.description, parametersJsonSchema: t.input_schema }
          : { name: t.name, description: t.description, parameters: toOpenApi(t.input_schema) }) }],
        toolConfig: { functionCallingConfig: { mode: "ANY" } },
        generationConfig: { maxOutputTokens: 32000, ...(thinking ? { thinkingConfig: { thinkingLevel: effort || "medium" } } : {}) },
      });
      const call = async () => {
        for (;;) {
          try {
            const res = await postJson(fetchImpl, `${baseURL}/models/${encodeURIComponent(model)}:generateContent`, headers, body(), "gemini");
            return await res.json();
          } catch (err) {
            if (err.status === 400 && schemaMode === "json" && /parametersJsonSchema|parameters_json_schema/i.test(err.message)) { schemaMode = "openapi"; continue; }
            if (err.status === 400 && thinking && /thinking/i.test(err.message)) { thinking = false; continue; }
            throw err;
          }
        }
      };
      return {
        async next(emit) {
          emit?.({ type: "progress", phase: "thinking" });
          const j = await call();
          if (j.promptFeedback?.blockReason) return { stop: "refusal", call: null };
          const cand = j.candidates?.[0];
          const content = cand?.content || { role: "model", parts: [] };
          if (!content.role) content.role = "model";
          contents.push(content);
          const fcPart = (content.parts || []).find((p) => p.functionCall);
          const reason = cand?.finishReason || "";
          const stop = /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(reason) && !fcPart ? "refusal" : reason === "MAX_TOKENS" ? "max_tokens" : null;
          let c = null;
          if (fcPart) {
            const fc = fcPart.functionCall;
            const shape = shapeOf(fc.name);
            const args = fc.args && typeof fc.args === "object" ? fc.args : {};
            if (shape) emit?.({ type: "progress", shape, title: typeof args.title === "string" ? args.title : null, chars: JSON.stringify(args).length });
            c = { id: fc.id || null, name: fc.name, input: args };
          }
          return { stop, call: c, model: j.modelVersion || model, usage: j.usageMetadata };
        },
        toolError(c, text) {
          contents.push({ role: "user", parts: [{ functionResponse: { name: c.name, ...(c.id ? { id: c.id } : {}), response: { error: text } } }] });
        },
        nudge(text) { contents.push({ role: "user", parts: [{ text }] }); },
      };
    },
    isFinal: (err) => err instanceof ProviderError,
  };
}

// JSON Schema -> the OpenAPI 3 subset of the older `parameters` field.
export function toOpenApi(s) {
  if (!s || typeof s !== "object") return s;
  if (s.anyOf) {
    const nonNull = s.anyOf.filter((x) => x.type !== "null");
    const nullable = nonNull.length < s.anyOf.length;
    const base = nonNull.length === 1 ? toOpenApi(nonNull[0]) : { anyOf: nonNull.map(toOpenApi) };
    return nullable ? { ...base, nullable: true } : base;
  }
  const out = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "additionalProperties") continue;
    if (k === "properties") out.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, toOpenApi(pv)]));
    else if (k === "items") out.items = toOpenApi(v);
    else out[k] = v;
  }
  return out;
}

export async function geminiModelName({ apiKey, model, baseURL = BASE, fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  let res;
  try { res = await fetchImpl(`${baseURL}/models/${encodeURIComponent(model)}`, { headers: { "x-goog-api-key": apiKey } }); }
  catch (e) { throw Object.assign(new Error("Connection error."), { cause: e }); }
  if (!res.ok) throw new ProviderError(res.status, await errorText(res), "gemini");
  const j = await res.json();
  return j.displayName || j.name || model;
}
