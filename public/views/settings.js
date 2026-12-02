// Settings: Claude connection, behaviour, appearance, memory, data.
import { el, icon } from "../util.js";
import { settings, setSetting, memoryStore, ACCENTS, activeKey, activeModel, setProviderValue } from "../settings.js";
import { PROVIDERS } from "../providers.js";
import { testKey, mode } from "../api.js";
import { diagLog, diagReport, formatEntry } from "../diag.js";

export function settingsView({ rerender, toast, clearSpaces, spaceCount }) {
  const seg = (key, options) => el("div", { class: "seg", role: "radiogroup" }, options.map(([v, label]) =>
    el("button", { role: "radio", "aria-checked": String(settings[key] === v), class: settings[key] === v ? "on" : "", onclick: () => { setSetting(key, v); rerender(); } }, label)));
  const toggle = (key, label, hint) => el("label", { class: "set-row" },
    el("span", {}, el("strong", {}, label), hint ? el("small", {}, hint) : null),
    el("input", { type: "checkbox", role: "switch", checked: !!settings[key], onchange: (e) => { setSetting(key, e.target.checked); rerender(); } }));
  const row = (label, hint, control) => el("div", { class: "set-row" }, el("span", {}, el("strong", {}, label), hint ? el("small", {}, hint) : null), control);

  // --- API key ---
  const P = PROVIDERS[settings.provider];
  const keyInput = el("input", { type: "password", autocomplete: "off", spellcheck: "false", placeholder: P.keyPlaceholder, value: activeKey(), "aria-label": `${P.label} API key` });
  const keyStatus = el("small", { class: "key-status", "aria-live": "polite" }, activeKey() ? "Saved on this device." : "");
  const check = async () => {
    if (!activeKey()) return;
    keyStatus.textContent = "Checking…";
    try { const name = await testKey({ provider: settings.provider, apiKey: activeKey(), model: activeModel() }); keyStatus.textContent = `✓ Works. Connected to ${name}.`; keyStatus.className = "key-status ok"; }
    catch (e) { keyStatus.textContent = `✗ ${e.message}`; keyStatus.className = "key-status bad"; }
  };
  const saveKey = async () => {
    const v = keyInput.value.trim();
    setProviderValue("keys", settings.provider, v);
    if (!v) { keyStatus.textContent = "Removed."; rerender(); return; }
    check();
  };
  // Model picker: the provider's list plus "Custom…" for any other model ID (new models appear often).
  const known = P.models.some(([v]) => v === activeModel());
  const customInput = el("input", { type: "text", class: "custom-model", spellcheck: "false", placeholder: "Model ID, e.g. " + P.defaultModel, value: known ? "" : activeModel(), hidden: known,
    onchange: (e) => { const v = e.target.value.trim(); if (v) { setProviderValue("models", settings.provider, v); check(); } } });
  const modelSelect = el("select", { "aria-label": "Model", onchange: (e) => {
    if (e.target.value === "__custom") { customInput.hidden = false; customInput.focus(); return; }
    customInput.hidden = true; setProviderValue("models", settings.provider, e.target.value); check();
  } }, [...P.models, ["__custom", "Custom…"]].map(([v, l]) => el("option", { value: v, selected: v === "__custom" ? !known : settings.models[settings.provider] === v }, l)));
  const m = mode();
  const modeText = { direct: `This device talks to ${P.label} directly with your key.`, server: "Using the Tessera server's key (no key needed on this device).", "server-demo": `The server has no key and there's no ${P.label} key here, so you'll see sample results.`, demo: `No ${P.label} key yet, so you'll see sample results. Add your key below.` }[m];

  // --- memory ---
  const memInput = el("input", { type: "text", placeholder: "e.g. “I'm vegetarian”, “I live in Brussels”", "aria-label": "Add to memory", onkeydown: (e) => { if (e.key === "Enter") addMem(); } });
  const addMem = () => { if (memoryStore.add(memInput.value, "you")) { memInput.value = ""; rerender(); } };
  const mems = memoryStore.list();

  // --- diagnostics ---
  const errs = diagLog.list();
  const copyReport = async () => {
    const text = diagReport();
    try { await navigator.clipboard.writeText(text); toast("Copied. Paste it into a message."); }
    catch { try { await navigator.share({ title: "Tessera diagnostics", text }); } catch { toast("Couldn't copy on this device."); } }
  };

  let wipeArmed = false;
  return el("div", { class: "settings" },
    el("header", { class: "space-head" },
      el("div", { class: "toolbar" }, el("a", { class: "icon-btn", href: "#/", "aria-label": "Back" }, icon("back"))),
      el("h1", { class: "space-title" }, "Settings")),

    el("section", { class: "set-group card" }, el("h2", {}, "AI provider"),
      row("Provider", "Each provider keeps its own key and model", el("div", { class: "seg", role: "radiogroup" }, Object.entries(PROVIDERS).map(([id, p]) =>
        el("button", { role: "radio", "aria-checked": String(settings.provider === id), class: settings.provider === id ? "on" : "", onclick: () => { setSetting("provider", id); rerender(); } }, p.label, settings.keys[id] ? " ✓" : "")))),
      el("p", { class: "hint" }, modeText),
      el("div", { class: "key-row" }, keyInput,
        el("button", { class: "ghost", type: "button", onclick: () => { keyInput.type = keyInput.type === "password" ? "text" : "password"; } }, "Show"),
        el("button", { class: "primary", type: "button", onclick: saveKey }, "Save")),
      keyStatus,
      el("p", { class: "hint small" }, `Get a key at ${P.keyUrl}. It's stored only on this device and sent only to ${P.company}. Usage is billed to your ${P.company} account.`),
      row("Model", settings.provider === "anthropic" ? null : "Tessera was tuned on Claude; other models may pick layouts a little differently.", el("div", { class: "model-pick" }, modelSelect, customInput)),
      row("Thinking", "More thinking = better results, slower", seg("effort", [["low", "Quick"], ["medium", "Balanced"], ["high", "Thorough"]]))),

    el("section", { class: "set-group card" }, el("h2", {}, "Behaviour"),
      toggle("previewFirst", "Preview layout first", "The AI proposes a layout you can change before it builds anything."),
      toggle("speakAfterVoice", "Talk back after voice requests", "Reads out what changed when you used the mic."),
      row("Learn about me", "When the AI notices a lasting preference", seg("learn", [["ask", "Ask me"], ["auto", "Automatic"], ["off", "Off"]]))),

    el("section", { class: "set-group card" }, el("h2", {}, "Appearance"),
      row("Theme", null, seg("theme", [["system", "Auto"], ["light", "Light"], ["dark", "Dark"]])),
      row("Colour", "Auto gives each kind of space its own colour", el("div", { class: "swatches", role: "radiogroup" },
        el("button", { class: `swatch-btn auto ${settings.accent === "auto" ? "on" : ""}`, role: "radio", "aria-checked": String(settings.accent === "auto"), "aria-label": "Auto", onclick: () => { setSetting("accent", "auto"); rerender(); } }),
        Object.entries(ACCENTS).map(([k, [c]]) => el("button", { class: `swatch-btn ${settings.accent === k ? "on" : ""}`, role: "radio", "aria-checked": String(settings.accent === k), "aria-label": k, style: { background: c }, onclick: () => { setSetting("accent", k); rerender(); } })))),
      row("Text size", null, seg("textSize", [["s", "A−"], ["m", "A"], ["l", "A+"], ["xl", "A++"]])),
      toggle("reduceMotion", "Reduce motion", "Turns off animations and glows.")),

    el("section", { class: "set-group card", id: "memory" }, el("h2", {}, `Memory · ${mems.length}`),
      el("p", { class: "hint" }, "Things Tessera keeps in mind for every request. Claude suggests new ones as it learns; you decide."),
      el("div", { class: "key-row" }, memInput, el("button", { class: "primary", type: "button", onclick: addMem }, "Add")),
      mems.length ? el("ul", { class: "memory-list" }, mems.map((x) => el("li", {},
        el("span", { class: "mem-text", contenteditable: "true", onblur: (e) => { const t = e.target.textContent.trim(); if (t && t !== x.text) memoryStore.update(x.id, t); } }, x.text),
        el("small", {}, x.source === "claude" ? "learned" : "added"),
        el("button", { class: "mini danger", "aria-label": `Forget ${x.text}`, onclick: () => { memoryStore.remove(x.id); rerender(); } }, icon("trash"))))) : el("p", { class: "hint" }, "Nothing yet."),
      mems.length ? el("button", { class: "ghost tiny", onclick: () => { memoryStore.clear(); rerender(); toast("Memory cleared"); } }, "Forget everything") : null),

    el("section", { class: "set-group card", id: "diagnostics" }, el("h2", {}, `Diagnostics · ${errs.length}`),
      el("p", { class: "hint" }, "The full error behind the short message you see on screen, newest first. Keys are blanked out, so it's safe to share."),
      errs.length ? el("div", { class: "diag-list" }, errs.slice(0, 10).map((e, i) => el("details", { class: "diag", open: i === 0 },
        el("summary", {}, el("strong", {}, `${e.provider || e.mode} · ${e.stage}`), " ", el("small", {}, new Date(e.at).toLocaleString())),
        el("pre", {}, formatEntry(e))))) : el("p", { class: "hint" }, "No errors recorded."),
      errs.length ? el("div", { class: "key-row" },
        el("button", { class: "primary", type: "button", onclick: copyReport }, "Copy report"),
        el("button", { class: "ghost", type: "button", onclick: () => { diagLog.clear(); rerender(); } }, "Clear")) : null),

    el("section", { class: "set-group card" }, el("h2", {}, "Your data"),
      el("p", { class: "hint" }, `${spaceCount()} space${spaceCount() === 1 ? "" : "s"} saved on this device.`),
      el("button", { class: "ghost danger-text", onclick: (e) => {
        if (!wipeArmed) { wipeArmed = true; e.currentTarget.textContent = "Tap again to delete all spaces"; return; }
        clearSpaces(); toast("All spaces deleted"); rerender();
      } }, "Delete all spaces")),

    el("p", { class: "hint center" }, "Tessera · adaptive AI prototype"));
}
