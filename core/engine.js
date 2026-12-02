// The shape engine, shared by the Node server and the Android app (bundled with esbuild).
// intent (+ current workspace, memory, approved plan) in -> a validated workspace out, streamed.
// The model picks the shape by calling one of the show_* tools (one small schema per shape).
// Provider-neutral: the loop below talks to an adapter (core/providers/*) for Claude, OpenAI or Gemini.
import { TOOLS, BLOCKS, PROPOSE_TOOL, workspaceFromTool, conforms, validateWorkspace } from "./schema.js";
import { SYSTEM_PROMPT, PROPOSE_PROMPT, buildUserTurn } from "./prompt.js";
import { PROVIDERS } from "../public/providers.js";

export const DEFAULT_MODEL = PROVIDERS.anthropic.defaultModel;
const MAX_ATTEMPTS = 3;
const shapeOf = (toolName) => { const s = toolName?.replace(/^show_/, ""); return BLOCKS[s] ? s : null; };

/**
 * @param {object} o
 * @param {object} o.provider  an adapter from core/providers (anthropicProvider / openaiProvider / geminiProvider)
 * @param {string} [o.model]
 * @param {"low"|"medium"|"high"} [o.effort]  UI generation is latency sensitive; medium is the default
 */
export function createEngine({ provider, model, effort = "medium" }) {
  model ||= PROVIDERS[provider.id]?.defaultModel || DEFAULT_MODEL;

  // Shared loop: call -> find the tool call -> validate -> feed errors back (up to 3 attempts).
  async function callTool({ system, tools, userText, effortLevel, validate, emit }) {
    const conv = provider.start({ system, tools, userText, effort: effortLevel, model, shapeOf });
    // What went wrong on each attempt, attached to the final error so Settings › Diagnostics can show it.
    const trace = [];
    const fail = (err) => Object.assign(err, { trace });
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let turn;
      try {
        turn = await conv.next(emit);
      } catch (err) {
        trace.push(`attempt ${attempt}: ${err.status ? `HTTP ${err.status} ` : ""}${err.message}`);
        if (provider.isFinal(err) || attempt === MAX_ATTEMPTS) throw fail(err);
        continue;
      }
      const { call, stop } = turn;
      if (stop === "refusal") throw fail(Object.assign(new Error("The model declined this request."), { code: "refusal" }));
      if (stop === "max_tokens") throw fail(Object.assign(new Error("That was too large to finish. Try a narrower request."), { code: "max_tokens" }));
      const tool = call && tools.find((t) => t.name === call.name);
      if (!tool) {
        trace.push(`attempt ${attempt}: no tool call${call ? ` (unknown tool "${call.name}")` : " (the model answered in text)"}`);
        conv.nudge(`Please answer by calling ${tools.length > 1 ? "exactly one of the tools" : tools[0].name}.`);
        continue;
      }
      const errors = call.parseError ? [call.parseError] : conforms(call.input, tool.input_schema);
      let result;
      if (!errors.length) {
        result = validate(call.name, call.input, turn);
        if (result.errors?.length) errors.push(...result.errors);
      }
      if (!errors.length) return result.value;
      trace.push(`attempt ${attempt}: ${errors.length} schema problem${errors.length === 1 ? "" : "s"}: ${errors.slice(0, 8).join("; ")}`);
      emit?.({ type: "progress", phase: "fixing" });
      conv.toolError(call, `The input didn't match the schema. Fix these and call the tool again with the complete input:\n${errors.slice(0, 20).join("\n")}`);
    }
    throw fail(new Error("The model couldn't produce a valid result. Try rephrasing."));
  }

  return {
    info: { provider: provider.id, model, effort },

    /** Build or refine a workspace. req: { intent, workspace?, focus?, context?, memory?, plan? } */
    shape(req, emit = () => {}) {
      return callTool({
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        userText: buildUserTurn(req),
        effortLevel: effort,
        emit,
        validate: (name, input, turn) => {
          const ws = workspaceFromTool(name, input);
          const errors = validateWorkspace(ws);
          ws._meta = { provider: provider.id, model: turn.model || model, usage: turn.usage };
          return { value: ws, errors };
        },
      });
    },

    /** Sketch a layout plan the user can edit before it's built. */
    propose(req, emit = () => {}) {
      return callTool({
        system: `${SYSTEM_PROMPT}\n\n${PROPOSE_PROMPT}`,
        tools: [PROPOSE_TOOL],
        userText: buildUserTurn(req),
        effortLevel: "low",
        emit,
        validate: (name, input) => ({ value: input, errors: input.outline?.length ? [] : ["outline must not be empty"] }),
      });
    },
  };
}
