// Live place search for the "places" shape: OpenStreetMap via the Overpass API (free, no key, CORS-enabled),
// plus distance and a small opening_hours reader. Pure functions here so they can be tested in Node.
export const OVERPASS = "https://overpass-api.de/api/interpreter";
const SAFE = /^[A-Za-z0-9_:.;-]{1,40}$/;

export function buildQuery(p, center) {
  const r = Math.max(100, Math.min(20000, p.radiusM | 0));
  const lines = p.osm.filter((t) => SAFE.test(t.key) && (t.value === "*" || SAFE.test(t.value))).map((t) =>
    `  nwr["${t.key}"${t.value === "*" ? "" : `="${t.value}"`}]["name"](around:${r},${center.lat.toFixed(5)},${center.lng.toFixed(5)});`);
  return `[out:json][timeout:20];\n(\n${lines.join("\n")}\n);\nout center tags 120;`;
}

export function distanceM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function parseResults(json, center) {
  const seen = new Set();
  return (json?.elements || []).map((e) => {
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    const t = e.tags || {};
    if (!isFinite(lat) || !isFinite(lng) || !t.name) return null;
    const key = `${t.name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const addr = [t["addr:street"] && `${t["addr:street"]}${t["addr:housenumber"] ? ` ${t["addr:housenumber"]}` : ""}`, t["addr:city"]].filter(Boolean).join(", ");
    return { id: `${e.type}/${e.id}`, name: t.name, lat, lng, tags: t, addr, kind: kindOf(t), distance: distanceM(center, { lat, lng }) };
  }).filter(Boolean).sort((a, b) => a.distance - b.distance);
}

function kindOf(t) {
  const base = t.amenity || t.shop || t.leisure || t.tourism || t.sport || "";
  const cuisine = t.cuisine ? t.cuisine.split(";").slice(0, 2).join(", ") : "";
  return [base.replace(/_/g, " "), cuisine.replace(/_/g, " ")].filter(Boolean).join(" · ");
}

export function matches(place, filter) {
  const v = place.tags[filter.key];
  if (v == null) return false;
  if (filter.value === "*") return true;
  return String(v).split(";").map((x) => x.trim()).includes(filter.value);
}

// ---- opening_hours: the common subset ("Mo-Fr 08:00-18:00; Sa 09:00-14:00; Su off", "24/7", "10:00-22:00").
// Returns { open: boolean, until?: "HH:MM", opens?: "HH:MM" } or null when the format is beyond this reader.
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
function parseDays(spec) {
  const out = new Set();
  for (const part of spec.split(",")) {
    const p = part.trim();
    if (p === "PH" || p === "SH") continue;
    const m = p.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    const a = DAYS.indexOf(m[1]), b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return out;
}
function parseTimes(spec) {
  if (/^(off|closed)$/i.test(spec)) return [];
  const out = [];
  for (const part of spec.split(",")) {
    const m = part.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\+?$/);
    if (!m) return null;
    const s = +m[1] * 60 + +m[2];
    let e = +m[3] * 60 + +m[4];
    if (e <= s) e += 1440; // past midnight
    out.push([s, e]);
  }
  return out;
}
export function parseHours(oh) {
  if (!oh) return null;
  const txt = oh.trim();
  if (txt === "24/7") return Array.from({ length: 7 }, () => [[0, 1440]]);
  const week = Array.from({ length: 7 }, () => null);
  for (const rule of txt.split(";").map((r) => r.trim()).filter(Boolean)) {
    const m = rule.match(/^([A-Za-z,\- ]+?)\s+(.+)$/);
    let days, times;
    if (m && /^(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)/.test(m[1])) { days = parseDays(m[1].replace(/\s+/g, "")); times = parseTimes(m[2]); }
    else if (/^(Mo|Tu|We|Th|Fr|Sa|Su)[A-Za-z,-]*$/.test(rule)) { days = parseDays(rule); times = [[0, 1440]]; }
    else { days = new Set(DAYS.map((_, i) => i)); times = parseTimes(rule); }
    if (!days || !times) return null;
    for (const d of days) week[d] = times;
  }
  return week.map((w) => w || []);
}
const hhmm = (min) => `${String(Math.floor((min % 1440) / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export function openState(oh, now = new Date()) {
  const week = parseHours(oh);
  if (!week) return null;
  const d = (now.getDay() + 6) % 7; // Monday = 0
  const t = now.getHours() * 60 + now.getMinutes();
  for (const [s, e] of week[d]) if (t >= s && t < e) return { open: true, until: e - s >= 1440 ? null : hhmm(e) };
  for (const [s, e] of week[(d + 6) % 7]) if (e > 1440 && t < e - 1440) return { open: true, until: hhmm(e) };
  const later = week[d].filter(([s]) => s > t).sort((a, b) => a[0] - b[0])[0];
  return { open: false, opens: later ? hhmm(later[0]) : null };
}

export async function searchPlaces(p, center, { fetch: f = globalThis.fetch.bind(globalThis), signal } = {}) {
  const res = await f(OVERPASS, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `data=${encodeURIComponent(buildQuery(p, center))}`, signal });
  if (!res.ok) throw new Error(res.status === 429 ? "OpenStreetMap is busy. Try again in a minute." : `OpenStreetMap search failed (${res.status}).`);
  return parseResults(await res.json(), center);
}
