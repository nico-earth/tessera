// Server side: the provider and key come from environment variables.
//   PROVIDER=anthropic|openai|gemini  (optional: defaults to whichever key is set, Claude first)
//   ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY,  MODEL (or CLAUDE_MODEL),  EFFORT (or CLAUDE_EFFORT)
import Anthropic from "@anthropic-ai/sdk";
import { createEngine } from "../core/engine.js";
import { makeProvider, PROVIDERS } from "../core/providers/index.js";

export function serverProvider(env = process.env) {
  if (env.PROVIDER && PROVIDERS[env.PROVIDER]) return env.PROVIDER;
  return ["anthropic", "openai", "gemini"].find((p) => env[PROVIDERS[p].envKey]) || "anthropic";
}
export const hasServerKey = (env = process.env) => !!env[PROVIDERS[serverProvider(env)].envKey];

const id = serverProvider();
const engine = createEngine({
  provider: makeProvider({
    provider: id,
    apiKey: process.env[PROVIDERS[id].envKey],
    anthropicClient: id === "anthropic" ? new Anthropic() : null,
    fallbacks: process.env.CLAUDE_FALLBACKS !== "off",
  }),
  model: process.env.MODEL || process.env.CLAUDE_MODEL || undefined,
  effort: process.env.EFFORT || process.env.CLAUDE_EFFORT || "medium",
});

export const shapeIntent = (req, emit) => engine.shape(req, emit);
export const proposeLayout = (req, emit) => engine.propose(req, emit);
export const engineInfo = engine.info;
