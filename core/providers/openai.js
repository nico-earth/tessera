// OpenAI via the Responses API (plain fetch, works in Node 20+ and in the app's WebView).
// Same tools (JSON Schema function parameters, non-strict: a strict grammar for these schemas is too large),
// tool_choice "required", streamed function arguments for the early title, previous_response_id for retries
// so the server keeps the model's reasoning between attempts.
import { ProviderError, postJson, sse, peekTitle, errorText } from "./errors.js";

const EFFORT = { low: "low", medium: "medium", high: "high" };

export function openaiProvider({ apiKey, baseURL = "https://api.openai.com/v1", fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  const headers = { authorization: `Bearer ${apiKey}` };
  return {
    id: "openai",
    start({ system, tools, userText, effort, model, shapeOf }) {
      let previous = null;
      let input = [{ role: "user", content: userText }];
      const fnTools = tools.map((t) => ({ type: "function", name: t.name, description: t.description, parameters: t.input_schema, strict: false }));
      // Compatibility fallbacks, learned on the first 400 and kept for the rest of the conversation:
      // some accounts can't stream reasoning models until the organization is verified, and some
      // models reject the reasoning parameter.
      let stream = true;
      let reasoning = true;
      const request = async (body) => {
        for (let i = 0; i < 3; i++) {
          try { return await postJson(fetchImpl, `${baseURL}/responses`, headers, { ...body, stream, ...(reasoning ? {} : { reasoning: undefined }) }, "openai"); }
          catch (err) {
            if (!(err instanceof ProviderError) || err.status !== 400) throw err;
            if (stream && /verif|stream/i.test(err.message)) { stream = false; continue; }
            if (reasoning && /reasoning/i.test(err.message)) { reasoning = false; continue; }
            throw err;
          }
        }
        throw new ProviderError(400, "OpenAI rejected the request.", "openai");
      };
      return {
        async next(emit) {
          const body = {
            model,
            instructions: system,
            input,
            tools: fnTools,
            tool_choice: "required",
            parallel_tool_calls: false,
            reasoning: { effort: EFFORT[effort] || "medium" },
            max_output_tokens: 32000,
            ...(previous ? { previous_response_id: previous } : {}),
          };
          const res = await request(body);
          let final = null;
          if (!stream) {
            emit?.({ type: "progress", phase: "thinking" });
            final = await res.json();
          } else {
            let buf = "";
            let sentTitle = null;
            let lastEmit = 0;
            for await (const evt of sse(res)) {
              const t = evt.type || "";
              if (t === "response.output_item.added" && evt.item?.type === "function_call") {
                const shape = shapeOf(evt.item.name);
                if (shape) emit?.({ type: "progress", shape });
                buf = "";
              } else if (t === "response.output_item.added" && evt.item?.type === "reasoning") {
                emit?.({ type: "progress", phase: "thinking" });
              } else if (t === "response.function_call_arguments.delta" && typeof evt.delta === "string") {
                buf += evt.delta;
                const title = !sentTitle && peekTitle(buf);
                if (title) sentTitle = title;
                const now = Date.now();
                if (title || now - lastEmit > 250) { lastEmit = now; emit?.({ type: "progress", chars: buf.length, title: sentTitle }); }
              } else if (t === "response.completed" || t === "response.incomplete" || t === "response.failed") {
                final = evt.response;
              } else if (t === "error") {
                throw new ProviderError(Number(evt.code) || 500, evt.message || evt.error?.message, "openai");
              }
            }
          }
          if (!final) throw new Error("The OpenAI stream ended early.");
          if (final.status === "failed") throw new ProviderError(500, final.error?.message || "OpenAI request failed", "openai");
          previous = final.id;
          const output = final.output || [];
          const fc = output.find((o) => o.type === "function_call");
          const refused = output.some((o) => o.type === "message" && (o.content || []).some((c) => c.type === "refusal"));
          const stop = final.status === "incomplete" && final.incomplete_details?.reason === "max_output_tokens" ? "max_tokens" : !fc && refused ? "refusal" : null;
          let call = null;
          if (fc) {
            let args = {};
            let parseError = null;
            try { args = JSON.parse(fc.arguments || "{}"); } catch (e) { parseError = `arguments were not valid JSON (${e.message})`; }
            call = { id: fc.call_id, name: fc.name, input: args, parseError };
          }
          return { stop, call, model: final.model, usage: final.usage };
        },
        toolError(call, text) { input = [{ type: "function_call_output", call_id: call.id, output: text }]; },
        nudge(text) { input = [{ role: "user", content: text }]; },
      };
    },
    isFinal: (err) => err instanceof ProviderError,
  };
}

export async function openaiModelName({ apiKey, model, baseURL = "https://api.openai.com/v1", fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  let res;
  try { res = await fetchImpl(`${baseURL}/models/${encodeURIComponent(model)}`, { headers: { authorization: `Bearer ${apiKey}` } }); }
  catch (e) { throw Object.assign(new Error("Connection error."), { cause: e }); }
  if (!res.ok) throw new ProviderError(res.status, await errorText(res), "openai");
  const j = await res.json();
  return j.id || model;
}
