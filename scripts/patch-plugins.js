// Keeps third-party Capacitor plugins building with newer Android Gradle Plugin versions.
// Runs automatically after `npm install` (postinstall).
import fs from "node:fs";
const files = ["node_modules/@capacitor-community/speech-recognition/android/build.gradle", "node_modules/@capacitor-community/text-to-speech/android/build.gradle"];
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, "utf8");
  const t = s.replace(/getDefaultProguardFile\('proguard-android\.txt'\)/g, "getDefaultProguardFile('proguard-android-optimize.txt')");
  if (t !== s) { fs.writeFileSync(f, t); console.log(`patched ${f}`); }
}
