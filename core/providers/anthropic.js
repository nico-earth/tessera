// Claude via the official SDK: adaptive thinking, effort, prompt caching, server-side refusal fallbacks, streamed tool input.
import Anthropic from "@anthropic-ai/sdk";
import { peekTitle } from "./errors.js";

export function anthropicProvider({ client, fallbacks = true }) {
  let useFallbacks = fallbacks;
  async function stream(params, emit, shapeOf) {
    const withFb = useFallbacks ? { ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : params;
    try {
      return await streamOnce(client, withFb, emit, shapeOf);
    } catch (err) {
      if (useFallbacks && err instanceof Anthropic.BadRequestError && /fallback/i.test(err.message)) {
        useFallbacks = false;
        return streamOnce(client, params, emit, shapeOf);
      }
      throw err;
    }
  }
  return {
    id: "anthropic",
    start({ system, tools, userText, effort, model, shapeOf }) {
      const messages = [{ role: "user", content: userText }];
      let last = null;
      return {
        async next(emit) {
          const message = await stream({
            model,
            max_tokens: 32000,
            thinking: { type: "adaptive" },
            output_config: { effort },
            system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
            tools,
            tool_choice: { type: "auto", disable_parallel_tool_use: true }, // forced tool_choice is a 400 on Opus 5.5
            messages,
          }, emit, shapeOf);
          messages.push({ role: "assistant", content: message.content });
          const stop = message.stop_reason === "refusal" ? "refusal" : message.stop_reason === "max_tokens" ? "max_tokens" : null;
          const tu = message.content.find((b) => b.type === "tool_use" && tools.some((t) => t.name === b.name));
          last = tu;
          return { stop, call: tu ? { id: tu.id, name: tu.name, input: typeof tu.input === "object" && tu.input ? tu.input : {} } : null, model: message.model, usage: message.usage };
        },
        toolError(call, text) { messages.push({ role: "user", content: [{ type: "tool_result", tool_use_id: call.id, is_error: true, content: text }] }); },
        nudge(text) { messages.push({ role: "user", content: text }); },
      };
    },
    // Typed API errors (auth, rate limit, bad request) are final; anything else (a garbled stream) is retried.
    isFinal: (err) => err instanceof Anthropic.APIError,
  };
}

async function streamOnce(client, params, emit, shapeOf) {
  const s = client.beta.messages.stream(params);
  let buf = "";
  let sentTitle = null;
  let lastEmit = 0;
  for await (const event of s) {
    if (event.type === "content_block_start" && event.content_block?.type === "tool_use") {
      const shape = shapeOf(event.content_block.name);
      if (shape) emit?.({ type: "progress", shape });
      buf = "";
    } else if (event.type === "content_block_start" && event.content_block?.type === "thinking") {
      emit?.({ type: "progress", phase: "thinking" });
    } else if (event.type === "content_block_delta" && event.delta?.type === "input_json_delta") {
      buf += event.delta.partial_json;
      const title = !sentTitle && peekTitle(buf);
      if (title) sentTitle = title;
      const now = Date.now();
      if (title || now - lastEmit > 250) { lastEmit = now; emit?.({ type: "progress", chars: buf.length, title: sentTitle }); }
    }
  }
  return s.finalMessage();
}

export async function anthropicModelName(client, model) {
  const m = await client.models.retrieve(model);
  return m.display_name || m.id;
}
