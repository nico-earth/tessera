// Input layer. Text, voice, taps and (later) spatial gestures all become the same thing:
// an "intent" event { text, mode, focus }. The rest of the app never cares where it came from.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
// Inside the Android app the WebView has no Web Speech API, so we use native plugins instead.
const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
let nativeP = null;
const native = () => (nativeP ??= import("./build/native.js"));

export const voice = {
  supported: Boolean(SR) || isNative,
  listening: false,
  _rec: null,
  /**
   * Start dictation. onInterim(text) fires while speaking; resolves with the final transcript.
   */
  listen({ onInterim, lang = navigator.language } = {}) {
    if (isNative) return this._listenNative({ onInterim, lang });
    if (!SR) return Promise.reject(new Error("Voice input isn't supported in this browser."));
    this.stop();
    return new Promise((resolve, reject) => {
      const rec = new SR();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;
      let finalText = "";
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        onInterim?.((finalText + interim).trim());
      };
      rec.onerror = (e) => { this.listening = false; reject(new Error(e.error === "not-allowed" ? "Microphone permission was denied." : `Voice error: ${e.error}`)); };
      rec.onend = () => { this.listening = false; resolve(finalText.trim()); };
      this._rec = rec;
      this.listening = true;
      rec.start();
    });
  },
  async _listenNative({ onInterim, lang }) {
    const { SpeechRecognition } = await native();
    const { available } = await SpeechRecognition.available();
    if (!available) throw new Error("Speech recognition isn't available on this phone.");
    const perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== "granted") throw new Error("Microphone permission was denied.");
    this.listening = true;
    let last = "";
    await SpeechRecognition.removeAllListeners();
    return new Promise(async (resolve, reject) => {
      await SpeechRecognition.addListener("partialResults", ({ matches }) => { last = matches?.[0] || last; onInterim?.(last); });
      await SpeechRecognition.addListener("listeningState", ({ status }) => { if (status === "stopped") { this.listening = false; resolve(last.trim()); } });
      SpeechRecognition.start({ language: lang, partialResults: true, popup: false, maxResults: 1 }).catch((e) => { this.listening = false; reject(e); });
      this._rec = { stop: () => SpeechRecognition.stop() };
    });
  },
  stop() { try { this._rec?.stop(); } catch {} this.listening = false; },
};

export function speak(text) {
  if (!text) return false;
  if (isNative) { native().then(({ TextToSpeech }) => TextToSpeech.speak({ text, lang: navigator.language, rate: 1.0 })).catch(() => {}); return true; }
  if (!("speechSynthesis" in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = navigator.language;
  speechSynthesis.speak(u);
  return true;
}

// Simple pub/sub so any surface (dock, chips, cook-mode voice commands) can emit intents.
const listeners = new Set();
export const intents = {
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(evt) { for (const fn of listeners) fn(evt); },
};
