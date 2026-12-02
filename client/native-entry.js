// Native bridges, only active inside the Android app (Capacitor). On the web these are inert.
import { Capacitor, registerPlugin } from "@capacitor/core";
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform();
export const SpeechRecognition = registerPlugin("SpeechRecognition");
export const TextToSpeech = registerPlugin("TextToSpeech");
export { SystemBars, SystemBarsStyle } from "@capacitor/core";
