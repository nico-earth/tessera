// A provider HTTP error with the same shape the UI already understands (status + message).
export class ProviderError extends Error {
  constructor(status, message, provider) {
    super(message || `Request failed (${status})`);
    this.name = "ProviderError";
    this.status = status;
    this.provider = provider;
  }
}

export async function postJson(fetchImpl, url, headers, body, provider) {
  let res;
  try {
    res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  } catch (e) {
    throw Object.assign(new Error("Connection error."), { cause: e });
  }
  if (!res.ok) throw new ProviderError(res.status, await errorText(res), provider);
  return res;
}

export async function errorText(res) {
  const t = await res.text().catch(() => "");
  try { const j = JSON.parse(t); return j.error?.message || j.message || t.slice(0, 300); } catch { return t.slice(0, 300); }
}

// Reads a text/event-stream body and yields each `data:` payload parsed as JSON.
export async function* sse(res) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value.replace(/\r\n/g, "\n");
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!data || data === "[DONE]") continue;
      try { yield JSON.parse(data); } catch { /* ignore keep-alives */ }
    }
  }
}

// Shared "peek": pull the title out of a partially streamed JSON object.
export function peekTitle(buf) {
  const m = buf.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
  if (!m) return null;
  try { return JSON.parse(`"${m}"`); } catch { return m; }
}
