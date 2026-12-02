// The providers Tessera can use, and their models. Shared by Settings (browser), the engine (bundled) and the server.
// Model IDs checked against each provider's model pages in Nov 2026. "Custom…" in Settings accepts any other ID.
export const PROVIDERS = {
  anthropic: {
    label: "Claude", company: "Anthropic",
    keyUrl: "console.anthropic.com → API Keys", keyPlaceholder: "sk-ant-…", envKey: "ANTHROPIC_API_KEY",
    defaultModel: "claude-opus-5-5",
    models: [["claude-opus-5-5", "Claude Opus 5.5 (best)"], ["claude-sonnet-5-5", "Claude Sonnet 5.5 (faster, cheaper)"], ["claude-haiku-5-5", "Claude Haiku 5.5 (fastest)"]],
  },
  openai: {
    label: "OpenAI", company: "OpenAI",
    keyUrl: "platform.openai.com → API keys", keyPlaceholder: "sk-…", envKey: "OPENAI_API_KEY",
    defaultModel: "gpt-6.2-sol",
    models: [["gpt-6.2-astra", "GPT-6.2 Astra (best)"], ["gpt-6.2-sol", "GPT-6.2 Sol (balanced)"], ["gpt-6.1-terra", "GPT-6.1 Terra (cheaper)"], ["gpt-6-luna", "GPT-6 Luna (cheapest)"]],
  },
  gemini: {
    label: "Gemini", company: "Google",
    keyUrl: "aistudio.google.com → Get API key", keyPlaceholder: "AIza…", envKey: "GEMINI_API_KEY",
    defaultModel: "gemini-3.8-flash",
    models: [["gemini-4-argon", "Gemini 4 Argon (best)"], ["gemini-3.8-flash", "Gemini 3.8 Flash (fast)"], ["gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite (cheapest)"]],
  },
};
export const PROVIDER_IDS = Object.keys(PROVIDERS);
