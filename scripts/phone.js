// npm run phone: start Tessera and open it to your phone over HTTPS, with a QR code.
//
// Why HTTPS: Android Chrome only allows the microphone and "Install app" on secure origins.
// A free Cloudflare quick tunnel gives the local server a temporary https://….trycloudflare.com
// address. Because that address is public, the server requires an access code (in the QR link),
// so nobody else can spend your API credits.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import qrcode from "qrcode-terminal";
import { bin, install } from "cloudflared";

const PORT = process.env.PORT || "3000";
const CODE = process.env.ACCESS_CODE || crypto.randomBytes(9).toString("base64url");

const server = spawn(process.execPath, ["server/index.js", ...process.argv.slice(2)], { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, PORT, ACCESS_CODE: CODE } });

if (!fs.existsSync(bin)) {
  console.log("Downloading cloudflared (one time)…");
  await install(bin);
}
const tunnel = spawn(bin, ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });

let shown = false;
const onData = (buf) => {
  const m = String(buf).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (!m || shown) return;
  shown = true;
  const url = `${m[0]}/?code=${CODE}`;
  console.log("\n📱  Scan with your phone's camera (or open the link in Chrome):\n");
  qrcode.generate(url, { small: true });
  console.log(`\n   ${url}\n`);
  console.log("   Tip: in Chrome's ⋮ menu choose \"Add to Home screen\" / \"Install app\".");
  console.log("   The link works while this window stays open. Press Ctrl+C to stop.\n");
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === "IPv4" && !i.internal);
  if (lan) console.log(`   Same Wi-Fi without a tunnel: http://${lan.address}:${PORT}/?code=${CODE} (no microphone: not HTTPS)\n`);
};
tunnel.stdout.on("data", onData);
tunnel.stderr.on("data", onData);
tunnel.on("exit", (code) => { if (!shown) console.error(`cloudflared exited (${code}). Check your internet connection, or use USB: see README "Test on Android".`); });

const stop = () => { tunnel.kill(); server.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", () => { tunnel.kill(); process.exit(0); });
setTimeout(() => { if (!shown) console.log("Still waiting for the tunnel… (it usually takes 5-15 seconds)"); }, 20000);
