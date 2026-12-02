// Bundles the shared engine + native bridges for the browser/app into public/build/.
// npm run build          -> public/build (used by both the web server and the Android app)
// npm run build:android  -> build + copy public/ into www/ + `cap sync android`
import { build } from "esbuild";
import fs from "node:fs";
import { execSync } from "node:child_process";

await build({
  entryPoints: { engine: "client/engine-entry.js", native: "client/native-entry.js" },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["chrome100", "safari15"],
  outdir: "public/build",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  logLevel: "info",
});

if (process.argv.includes("--android")) {
  fs.rmSync("www", { recursive: true, force: true });
  fs.cpSync("public", "www", { recursive: true });
  fs.mkdirSync("www/vendor/leaflet", { recursive: true });
  fs.cpSync("node_modules/leaflet/dist", "www/vendor/leaflet", { recursive: true });
  fs.rmSync("www/sw.js", { force: true }); // the app ships its files; no service worker needed
  execSync("npx cap sync android", { stdio: "inherit" });
}
