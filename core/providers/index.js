// Build a provider adapter from { provider, apiKey }. The Anthropic SDK client is passed in (server and app create it differently).
import { anthropicProvider, anthropicModelName } from "./anthropic.js";
import { openaiProvider, openaiModelName } from "./openai.js";
import { geminiProvider, geminiModelName } from "./gemini.js";
export { PROVIDERS, PROVIDER_IDS } from "../../public/providers.js";

export function makeProvider({ provider = "anthropic", apiKey, anthropicClient, fallbacks = true, fetch }) {
  if (provider === "openai") return openaiProvider({ apiKey, ...(fetch ? { fetch } : {}) });
  if (provider === "gemini") return geminiProvider({ apiKey, ...(fetch ? { fetch } : {}) });
  return anthropicProvider({ client: anthropicClient, fallbacks });
}

export function modelName({ provider, apiKey, model, anthropicClient }) {
  if (provider === "openai") return openaiModelName({ apiKey, model });
  if (provider === "gemini") return geminiModelName({ apiKey, model });
  return anthropicModelName(anthropicClient, model);
}
