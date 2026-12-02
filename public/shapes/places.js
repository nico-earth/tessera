// Places shape: the AI describes WHAT to look for (OpenStreetMap tags, area, filters); the app searches live data,
// so results are real places that exist, with distance and opening hours, not names the model half-remembers.
import { el, icon } from "../util.js";
import { loadLeaflet } from "./itinerary.js";
import { searchPlaces, openState, matches, distanceM } from "../places-search.js";

export const meta = { label: "Places", glyph: "📍", views: ["map"] };
const cache = new Map(); // query key -> { at, results } (5 minutes)
let myPos = null; // last known device position this session

const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
const walk = (m) => `${Math.max(1, Math.round(m / 80))} min walk`;
const dirUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;

function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location isn't available on this device."));
    navigator.geolocation.getCurrentPosition((pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? "Location permission was denied." : "Couldn't get your location.")), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
}

export function render(root, p, ctx) {
  const status = el("p", { class: "places-status", "aria-live": "polite" }, "Searching OpenStreetMap…");
  const mapBox = el("div", { class: "map places-map" });
  const listBox = el("ol", { class: "places-list" });
  const set = (mut, note) => ctx.commit(mut, note, { silent: true });
  const useMe = p.useMyLocation;

  const where = el("div", { class: "places-where" },
    el("span", {}, "📍 ", useMe ? "Near you" : `Near ${p.near.label}`),
    el("button", { class: "chip", onclick: () => set((d) => { d.useMyLocation = !useMe; }, useMe ? `Searching near ${p.near.label}` : "Searching near you") }, useMe ? `Use ${p.near.label}` : "Use my location"),
    el("select", { class: "chip", "aria-label": "Search radius", onchange: (e) => set((d) => { d.radiusM = Number(e.target.value); }, `Radius ${fmtDist(Number(e.target.value))}`) },
      [500, 1000, 1500, 3000, 5000, 10000].concat(p.radiusM).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b).map((v) => el("option", { value: String(v), selected: v === p.radiusM }, `within ${fmtDist(v)}`))));

  const chips = el("div", { class: "places-filters" },
    el("button", { class: `chip ${p.openNow ? "on" : ""}`, "aria-pressed": String(p.openNow), onclick: () => set((d) => { d.openNow = !p.openNow; }, p.openNow ? "Showing all" : "Open now only") }, "🕒 Open now"),
    p.filters.map((f, i) => el("button", { class: `chip ${f.on ? "on" : ""}`, "aria-pressed": String(f.on), onclick: () => set((d) => { d.filters[i].on = !f.on; }, `${f.on ? "Removed" : "Added"} filter: ${f.label}`) }, f.label)));

  root.append(...[where, chips, status, mapBox, listBox,
    p.picks.length ? el("section", { class: "block" }, el("h3", { class: "block-title" }, "AI suggestions · double-check details"),
      el("ul", { class: "places-picks" }, p.picks.map((x) => el("li", { class: "card" },
        el("div", {}, el("strong", {}, "✨ ", x.name), el("small", {}, x.why)),
        el("a", { class: "chip", href: dirUrl(x), target: "_blank", rel: "noopener" }, "Directions"))))) : null,
    p.tips.length ? el("section", { class: "block" }, el("h3", { class: "block-title" }, "Tips"), el("ul", { class: "calc-notes" }, p.tips.map((t) => el("li", {}, t)))) : null,
    el("p", { class: "hint small" }, "Live data © OpenStreetMap contributors. Hours can be out of date."),
  ].filter(Boolean));

  (async () => {
    let center = p.near;
    if (useMe) {
      try { status.textContent = "Finding where you are…"; myPos = await locate(); center = myPos; }
      catch (e) { status.textContent = `${e.message} Showing ${p.near.label} instead.`; center = p.near; }
    }
    const key = JSON.stringify([p.osm, p.radiusM, center.lat.toFixed(3), center.lng.toFixed(3)]);
    let results;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 300000) results = hit.results;
    else {
      if (!status.textContent.includes("instead")) status.textContent = "Searching OpenStreetMap…";
      try { results = await searchPlaces(p, center); cache.set(key, { at: Date.now(), results }); }
      catch (e) {
        if (!status.isConnected) return;
        status.replaceChildren(`Couldn't search live places (${navigator.onLine ? e.message : "you're offline"}). `, el("button", { class: "ghost tiny", onclick: () => { cache.delete(key); ctx.commit(() => {}, "Retried", { silent: true }); } }, "Retry"));
        drawMap(mapBox, center, [], p.picks);
        return;
      }
    }
    if (!status.isConnected) return;
    const active = p.filters.filter((f) => f.on);
    const now = new Date();
    const shown = results.map((r) => ({ ...r, hours: openState(r.tags.opening_hours, now) }))
      .filter((r) => active.every((f) => matches(r, f)))
      .filter((r) => !p.openNow || r.hours?.open !== false)
      .slice(0, 40);
    status.textContent = shown.length
      ? `${shown.length} place${shown.length > 1 ? "s" : ""} within ${fmtDist(p.radiusM)}${results.length > shown.length ? ` (${results.length - shown.length} hidden by filters)` : ""}`
      : results.length ? "Nothing matches these filters. Try removing one." : `No ${p.query} found within ${fmtDist(p.radiusM)}. Try a bigger radius.`;
    listBox.replaceChildren(...shown.map((r, i) => el("li", { class: "card place", id: `place-${i}` },
      el("span", { class: "place-n" }, String(i + 1)),
      el("div", { class: "place-body" },
        el("strong", {}, r.name),
        el("small", {}, [r.kind, `${fmtDist(r.distance)}${r.distance < 3000 ? ` · ${walk(r.distance)}` : ""}`].filter(Boolean).join(" · ")),
        el("small", { class: `place-hours ${r.hours ? (r.hours.open ? "open" : "closed") : ""}` },
          r.hours ? (r.hours.open ? `Open${r.hours.until ? ` until ${r.hours.until}` : " 24 hours"}` : `Closed${r.hours.opens ? ` · opens ${r.hours.opens}` : " today"}`) : r.tags.opening_hours ? `Hours: ${r.tags.opening_hours}` : "Hours unknown"),
        r.addr ? el("small", {}, r.addr) : null,
        el("div", { class: "place-actions" },
          el("a", { class: "chip action", href: dirUrl(r), target: "_blank", rel: "noopener" }, "Directions"),
          r.tags.phone ? el("a", { class: "chip", href: `tel:${r.tags.phone.replace(/[^+\d]/g, "")}` }, "Call") : null,
          r.tags.website ? el("a", { class: "chip", href: r.tags.website, target: "_blank", rel: "noopener" }, "Website") : null)))));
    drawMap(mapBox, center, shown, p.picks, useMe && center === myPos);
  })();
}

function drawMap(box, center, results, picks, isMe = false) {
  const pts = [...results.map((r, i) => ({ ...r, n: i + 1 })), ...picks.map((x) => ({ ...x, pick: true }))];
  schematic(box, center, pts, isMe);
  if (!navigator.onLine) return;
  loadLeaflet().then((L) => {
    if (!box.isConnected) return;
    const holder = el("div", { class: "leaflet-holder" });
    box.append(holder);
    const map = L.map(holder, { zoomControl: false, scrollWheelZoom: false });
    let loaded = 0, errors = 0;
    const layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" });
    layer.on("tileload", () => { if (++loaded === 1) box.classList.add("has-tiles"); });
    layer.on("tileerror", () => { if (++errors > 2 && !loaded) holder.remove(); });
    layer.addTo(map);
    L.marker([center.lat, center.lng], { icon: L.divIcon({ className: "pin me", html: "<span>●</span>", iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map);
    pts.forEach((x) => L.marker([x.lat, x.lng], { icon: L.divIcon({ className: `pin ${x.pick ? "pick" : ""}`, html: `<span>${x.pick ? "★" : x.n}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }) })
      .addTo(map).on("click", () => { if (!x.pick) document.getElementById(`place-${x.n - 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }));
    const all = [[center.lat, center.lng], ...pts.slice(0, 15).map((x) => [x.lat, x.lng])];
    if (all.length > 1) map.fitBounds(all, { padding: [24, 24], maxZoom: 16 }); else map.setView(all[0], 15);
    setTimeout(() => map.invalidateSize(), 60);
  }).catch(() => {});
}

function schematic(box, center, pts, isMe) {
  const W = 360, H = 220, P = 22;
  const all = [center, ...pts.slice(0, 20)];
  const maxD = Math.max(200, ...all.map((x) => distanceM(center, x)));
  const k = (Math.min(W, H) / 2 - P) / maxD;
  const xy = (x) => [W / 2 + (x.lng - center.lng) * 111320 * Math.cos(center.lat * Math.PI / 180) * k, H / 2 - (x.lat - center.lat) * 110540 * k];
  const dots = pts.slice(0, 20).map((x) => { const [px, py] = xy(x); return `<g class="spin${x.pick ? " pick" : ""}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})"><circle r="10"/><text dy="4">${x.pick ? "★" : x.n}</text></g>`; }).join("");
  box.replaceChildren(el("div", { class: "schematic", html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of ${pts.length} places"><defs><pattern id="pgrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="currentColor" stroke-opacity=".08"/></pattern></defs><rect width="100%" height="100%" fill="url(#pgrid)"/><circle cx="${W / 2}" cy="${H / 2}" r="${(Math.min(W, H) / 2 - P).toFixed(1)}" fill="none" stroke="var(--shape)" stroke-opacity=".25" stroke-dasharray="4 4"/><circle cx="${W / 2}" cy="${H / 2}" r="6" class="me-dot"/>${dots}</svg>` }),
    el("span", { class: "map-label" }, isMe ? "You" : "Search centre"));
}

export function toText(p) {
  return `Looking for ${p.query} ${p.useMyLocation ? "near you" : `near ${p.near.label}`}. ${p.picks.map((x) => `${x.name}: ${x.why}`).join(" ")}`;
}
