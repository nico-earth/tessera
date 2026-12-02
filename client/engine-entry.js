// Browser/app bundle of the shared engine: lets the phone call the model directly with the key from Settings.
import Anthropic from "@anthropic-ai/sdk";
import { createEngine, DEFAULT_MODEL } from "../core/engine.js";
import { makeProvider, modelName } from "../core/providers/index.js";
export { mockShape, mockPropose } from "../core/mock.js";

const anthropicClient = (apiKey) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });

export function directEngine({ provider = "anthropic", apiKey, model, effort }) {
  return createEngine({
    provider: makeProvider({ provider, apiKey, anthropicClient: provider === "anthropic" ? anthropicClient(apiKey) : null }),
    model,
    effort: effort || "medium",
  });
}

// Cheap key check: retrieving a model's metadata costs no tokens on any of the three providers.
export function testKey({ provider = "anthropic", apiKey, model }) {
  return modelName({ provider, apiKey, model, anthropicClient: provider === "anthropic" ? anthropicClient(apiKey) : null });
}

export { DEFAULT_MODEL, Anthropic };
