// Itinerary shape: a map + a timeline you can reorder, retime and edit by hand.
import { el, editable, icon, uid } from "../util.js";

const KIND_EMOJI = { sight: "🏛️", food: "🍽️", coffee: "☕", activity: "🎟️", shop: "🛍️", nature: "🌿", transport: "🚆", rest: "🛋️" };
const SPEED = { walk: { kmh: 4.5, overhead: 0, detour: 1.3, verb: "walk" }, bike: { kmh: 14, overhead: 2, detour: 1.3, verb: "ride" }, transit: { kmh: 20, overhead: 6, detour: 1.4, verb: "by transit" }, drive: { kmh: 30, overhead: 6, detour: 1.4, verb: "drive" }, mixed: { kmh: 12, overhead: 3, detour: 1.35, verb: "travel" } };

export const meta = { label: "Itinerary", glyph: "🗺️", views: ["timeline"] };

function haversineKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function leg(a, b, mode = "walk") {
  if (!isFinite(a.lat) || !isFinite(b.lat)) return null;
  const s = SPEED[mode] || SPEED.walk;
  const km = haversineKm(a, b) * s.detour;
  const min = km < 0.05 ? 0 : Math.max(2, Math.round((km / s.kmh) * 60 + s.overhead));
  return { km, min, verb: s.verb };
}
const toMin = (hhmm) => { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const toHHMM = (min) => { min = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; };
const round5 = (n) => Math.ceil(n / 5) * 5;

// Re-flow start times after a structural edit: keep the first start, chain duration + travel.
export function reflow(it) {
  let t = toMin(it.stops[0]?.start || "09:00");
  it.stops.forEach((s, i) => {
    if (i > 0) {
      const prev = it.stops[i - 1];
      const l = leg(prev, s, it.transportMode);
      t = round5(toMin(prev.start) + prev.durationMin + (l?.min || 0));
    }
    s.start = toHHMM(t);
  });
}

export function render(root, data, ctx) {
  const it = data;
  const mapBox = el("div", { class: "map" });
  root.append(mapBox);
  drawMap(mapBox, it, ctx);

  root.append(
    el("div", { class: "meta-row" },
      chip("📍", editable("span", it.area, (v) => ctx.commit((d) => { d.area = v; }, "Renamed the area"))),
      chip("📅", editable("span", it.date, (v) => ctx.commit((d) => { d.date = v; }, "Changed the date"))),
      el("label", { class: "chip" }, "🧭 ",
        el("select", { "aria-label": "Getting around", onchange: (e) => ctx.commit((d) => { d.transportMode = e.target.value; reflow(d); }, `Switched to ${e.target.value}`) },
          ...Object.keys(SPEED).map((m) => el("option", { value: m, selected: m === it.transportMode }, m)))),
      it.budgetNote && chip("💶", editable("span", it.budgetNote, (v) => ctx.commit((d) => { d.budgetNote = v; }, "Edited the budget note")))
    )
  );

  const list = el("ol", { class: "timeline" });
  it.stops.forEach((s, i) => {
    if (i > 0) {
      const l = leg(it.stops[i - 1], s, it.transportMode);
      if (l && l.min > 0) list.append(el("li", { class: "leg", "aria-label": "travel" }, `${l.min} min ${l.verb} · ${l.km.toFixed(1)} km`));
    }
    list.append(stopCard(s, i, it, ctx));
  });
  root.append(el("section", { class: "block" }, el("h3", { class: "block-title" }, "Your day"), list,
    el("button", { class: "ghost add", onclick: () => ctx.prompt("Add a stop: ") }, icon("plus"), " Add a stop"),
  ));

  if (it.packing?.length) {
    root.append(el("section", { class: "block" }, el("h3", { class: "block-title" }, "Bring"),
      el("ul", { class: "checklist" }, it.packing.map((p, i) =>
        el("li", {}, el("label", {}, el("input", { type: "checkbox", checked: it._packed?.includes(i), onchange: (e) => ctx.commit((d) => {
          d._packed = new Set(d._packed || []);
          e.target.checked ? d._packed.add(i) : d._packed.delete(i);
          d._packed = [...d._packed];
        }, "Ticked the packing list", { coalesce: "packing", silent: true }) }), " ", p))))));
  }
  if (ctx.spawn) root.append(el("div", { class: "row" }, el("button", { class: "ghost add", onclick: () => ctx.spawn("Make a packing list for this trip.") }, "🎒 Make a packing list")));
}

function chip(emoji, child) { return el("span", { class: "chip" }, `${emoji} `, child); }

function stopCard(s, i, it, ctx) {
  const n = it.stops.length;
  const card = el("li", { class: `stop card ${ctx.changed.has(s.id) ? "just-changed" : ""}`, id: `stop-${s.id}`, "data-id": s.id },
    el("div", { class: "stop-time" },
      el("input", { type: "time", value: s.start, "aria-label": `Start time for ${s.name}`, onchange: (e) => ctx.commit((d) => {
        const st = d.stops.find((x) => x.id === s.id); st.start = e.target.value;
        // retime the rest of the day from this stop
        const idx = d.stops.indexOf(st);
        let t = toMin(st.start);
        for (let k = idx + 1; k < d.stops.length; k++) {
          const p = d.stops[k - 1]; const l = leg(p, d.stops[k], d.transportMode);
          t = round5(toMin(p.start) + p.durationMin + (l?.min || 0)); d.stops[k].start = toHHMM(t);
        }
      }, `Moved ${s.name} to ${e.target.value}`) }),
      el("div", { class: "dur" },
        el("button", { class: "mini", "aria-label": "Shorter", onclick: () => ctx.commit((d) => { const st = d.stops.find((x) => x.id === s.id); st.durationMin = Math.max(5, st.durationMin - 15); reflow(d); }, `Shortened ${s.name}`, { coalesce: `dur-${s.id}` }) }, "−"),
        el("span", {}, fmtDur(s.durationMin)),
        el("button", { class: "mini", "aria-label": "Longer", onclick: () => ctx.commit((d) => { const st = d.stops.find((x) => x.id === s.id); st.durationMin += 15; reflow(d); }, `Lengthened ${s.name}`, { coalesce: `dur-${s.id}` }) }, "+"))
    ),
    el("div", { class: "stop-body" },
      el("div", { class: "stop-head" },
        el("span", { class: "pin-num", "aria-hidden": "true" }, String(i + 1)),
        el("span", { class: "kind", title: s.kind }, KIND_EMOJI[s.kind] || "📍"),
        editable("strong", s.name, (v) => ctx.commit((d) => { d.stops.find((x) => x.id === s.id).name = v; }, `Renamed a stop to ${v}`), { cls: "stop-name" })),
      editable("p", s.description, (v) => ctx.commit((d) => { d.stops.find((x) => x.id === s.id).description = v; }, `Edited notes for ${s.name}`), { multiline: true, cls: "stop-desc", placeholder: "Notes" }),
      el("div", { class: "stop-foot" },
        s.cost && el("span", { class: "tag" }, s.cost),
        s.bookingNeeded && el("span", { class: "tag warn" }, "Book ahead"),
        el("a", { class: "tag link", target: "_blank", rel: "noopener", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${s.address}`)}` }, "Open in Maps ↗")),
      el("div", { class: "row-actions" },
        el("button", { class: "mini", "aria-label": "Move up", disabled: i === 0, onclick: () => ctx.commit((d) => { swap(d.stops, i, i - 1); reflow(d); }, `Moved ${s.name} earlier`) }, icon("up")),
        el("button", { class: "mini", "aria-label": "Move down", disabled: i === n - 1, onclick: () => ctx.commit((d) => { swap(d.stops, i, i + 1); reflow(d); }, `Moved ${s.name} later`) }, icon("down")),
        el("button", { class: "mini", "aria-label": `Refine ${s.name}`, title: "Point Claude at this", onclick: () => ctx.focus({ kind: "stop", id: s.id, label: s.name }) }, icon("target")),
        el("button", { class: "mini danger", "aria-label": `Remove ${s.name}`, onclick: () => ctx.commit((d) => { d.stops = d.stops.filter((x) => x.id !== s.id); reflow(d); }, `Removed ${s.name}`) }, icon("trash")))
    )
  );
  return card;
}

function swap(a, i, j) { [a[i], a[j]] = [a[j], a[i]]; }
function fmtDur(m) { return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`; }

// ---------- Map: real tiles with Leaflet when they load, otherwise a schematic SVG ----------
let leafletPromise;
export function loadLeaflet() {
  leafletPromise ??= new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    const css = el("link", { rel: "stylesheet", href: "/vendor/leaflet/leaflet.css" });
    const js = el("script", { src: "/vendor/leaflet/leaflet.js" });
    js.onload = () => resolve(window.L);
    js.onerror = reject;
    document.head.append(css, js);
  });
  return leafletPromise;
}
let tilesWork = null; // learned once per session

export function drawMap(box, it) {
  const pts = it.stops.filter((s) => isFinite(s.lat) && isFinite(s.lng));
  if (!pts.length) { box.remove(); return; }
  schematic(box, it, pts);
  if (tilesWork === false || !navigator.onLine) return;
  loadLeaflet().then((L) => {
    const holder = el("div", { class: "leaflet-holder" });
    box.append(holder);
    const map = L.map(holder, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
    let errors = 0, loaded = 0;
    const layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
    layer.on("tileerror", () => { if (++errors > 2 && !loaded) { tilesWork = false; holder.remove(); } });
    layer.on("tileload", () => { loaded++; if (loaded === 1) { tilesWork = true; box.classList.add("has-tiles"); } });
    layer.addTo(map);
    const latlngs = pts.map((s) => [s.lat, s.lng]);
    L.polyline(latlngs, { color: "var(--shape)", weight: 3, opacity: 0.8, dashArray: "6 6" }).addTo(map);
    pts.forEach((s) => {
      const idx = it.stops.indexOf(s) + 1;
      L.marker([s.lat, s.lng], { icon: L.divIcon({ className: "pin", html: `<span>${idx}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }) })
        .addTo(map).on("click", () => document.getElementById(`stop-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });
    map.fitBounds(latlngs, { padding: [28, 28] });
    setTimeout(() => map.invalidateSize(), 60);
  }).catch(() => { tilesWork = false; });
}

function schematic(box, it, pts) {
  const W = 360, H = 220, P = 26;
  const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const kx = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const spanX = Math.max((maxLng - minLng) * kx, 1e-4), spanY = Math.max(maxLat - minLat, 1e-4);
  const scale = Math.min((W - 2 * P) / spanX, (H - 2 * P) / spanY);
  const ox = (W - spanX * scale) / 2, oy = (H - spanY * scale) / 2;
  const xy = (p) => [ox + (p.lng - minLng) * kx * scale, H - (oy + (p.lat - minLat) * scale)];
  const line = pts.map((p) => xy(p).map((n) => n.toFixed(1)).join(",")).join(" ");
  const pins = pts.map((p) => { const [x, y] = xy(p); const n = it.stops.indexOf(p) + 1; return `<g class="spin" data-id="${p.id}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle r="11"/><text dy="4">${n}</text></g>`; }).join("");
  const svg = el("div", { class: "schematic", html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Schematic map of ${pts.length} stops"><defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="currentColor" stroke-opacity=".08"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/><polyline points="${line}" fill="none" stroke="var(--shape)" stroke-width="2.5" stroke-dasharray="5 5" stroke-linecap="round"/>${pins}</svg>` });
  svg.addEventListener("click", (e) => {
    const g = e.target.closest(".spin");
    if (g) document.getElementById(`stop-${g.dataset.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  box.append(svg, el("span", { class: "map-label" }, it.area));
}

export function toText(it) {
  return [`${it.area} · ${it.date}`, ...it.stops.map((s) => `${s.start}  ${s.name} (${fmtDur(s.durationMin)})${s.cost ? ` · ${s.cost}` : ""}\n       ${s.description}`), it.packing?.length ? `\nBring: ${it.packing.join(", ")}` : "", it.budgetNote].filter(Boolean).join("\n");
}
export function newStopId() { return uid("s"); }
