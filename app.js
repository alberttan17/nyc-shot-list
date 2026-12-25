"use strict";
/* NYC Shot List field map. Everything you record here stays in this phone's storage until you copy it back to the Claude page. */

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k.startsWith("--")) e.style.setProperty(k, v);
    else if (k in e && k !== "form") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false && x !== ""));
  return e;
}
const num = n => n.toLocaleString("en-US");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const dark = matchMedia("(prefers-color-scheme: dark)");
const wide = matchMedia("(min-width: 820px)");
const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
let toastT = 0;
function toast(t) { const b = $("toast"); b.textContent = t; b.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { b.hidden = true; }, 3600); }

/* ---------- kinds of subject: same colors and pictures as the Claude page ---------- */
const KIND = [["Houses", "🏠"], ["Apartments & hotels", "🏢"], ["Commercial & industrial", "🏬"], ["Houses of worship", "⛪"], ["Civic & institutional", "🏛️"],
  ["Schools, libraries & museums", "📚"], ["Theaters, clubs & recreation", "🎭"], ["Street furniture & monuments", "🗽"], ["Infrastructure", "🌉"],
  ["Parks, trees & cemeteries", "🌳"], ["Interiors", "🚪"], ["Historic districts", "🏘️"], ["", "📍"]];
const KIDX = Object.fromEntries(KIND.map((k, i) => [k[0], i]));
const GLYPH = [[/lamppost/i, "💡"], [/clock/i, "🕰️"], [/fountain/i, "⛲"], [/fire(house)?\b|engine (co|\d)|hook & ladder|^engine /i, "🚒"], [/police|precinct/i, "🚓"], [/synagogue|shul|temple (beth|emanu)/i, "🕍"],
  [/court ?house|supreme court|surrogate/i, "⚖️"], [/public school|\bschool\b|\bcollege\b|university/i, "🏫"], [/museum|gallery/i, "🖼️"], [/\bbank\b/i, "🏦"], [/hotel/i, "🏨"],
  [/hospital|dispensary|infirmary/i, "🏥"], [/subway|railroad|railway|\bterminal\b|grand central|control house|\b(avenue|street|square|plaza|heights) station\b/i, "🚉"],
  [/factory|mill\b|powerhouse|brewery|refinery/i, "🏭"], [/lighthouse|light station/i, "🗼"], [/cemetery|burial|graveyard/i, "🪦"]];
const TYPE = { i: "Individual landmark", n: "Interior landmark", s: "Scenic landmark", d: "Historic district" };
const BORO = { M: "Manhattan", BK: "Brooklyn", Q: "Queens", BX: "The Bronx", SI: "Staten Island" };
const BACK = { light: "better light", lens: "a different lens", people: "fewer people", sky: "a better sky or weather", season: "another season", night: "night or blue hour", other: "another try" };
const WHY = { scaffold: "Covered by scaffolding", closed: "Closed or no access", other: "Something else in the way" };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ym = d => { const m = /^(\d{4})-(\d{2})/.exec(d || ""); return m ? MON[+m[2] - 1] + " " + m[1] : ""; };

/* ---------- what you record, kept on this phone ---------- */
const LS = "nyc-field-map-v1";
const mine = { done: {}, notes: {}, back: {}, block: {}, lists: [], places: {}, unsent: {}, view: null, cam: null, tip: 0 };
try { const r = JSON.parse(localStorage.getItem(LS) || "null"); if (r && typeof r === "object") for (const k in mine) if (r[k] != null && typeof r[k] === typeof (mine[k] ?? r[k])) mine[k] = r[k]; } catch (e) { /* first visit, or storage is off */ }
let warned = false;
function save() {
  try { localStorage.setItem(LS, JSON.stringify(mine)); }
  catch (e) { if (!warned) { warned = true; toast("This browser isn't letting the page save. Your ticks will be lost when it closes."); } }
  $("unsent").hidden = !Object.keys(mine.unsent).length;
}
function touch(id) { mine.unsent[id] = 1; save(); }

/* ---------- places ---------- */
let P = [], BY = Object.create(null) /* no inherited names, so a pasted "constructor" is not a place */, HUNTS = [], HOODS = {}, SHEDS = "", AREAS = null, me = null, following = false;
const isDone = p => !!mine.done[p.id];
const isBad = p => !!(p.shed || mine.block[p.id]);
function prep(p) {
  p.ki = p.k in KIDX ? KIDX[p.k] : 12;
  if (!p.g) {
    if (p.id.startsWith("then-and-now")) p.g = "📷"; else if (p.t === "d") p.g = "🏘️"; else if (p.t === "n" || p.ki === 10) p.g = "🚪";
    else { const m = GLYPH.find(x => x[0].test(p.n)); p.g = m ? m[1] : KIND[p.ki][1]; }
  }
  p.hay = [p.n, p.a, p.note, p.when, p.credit, p.yrs, p.st, p.k, p.lp, TYPE[p.t], HOODS[p.nt], BORO[p.b], ...Object.keys(p.hunts || {}).map(i => HUNTS[i] && HUNTS[i].name), ...Object.values(p.hn || {})].filter(Boolean).join(" ").toLowerCase();
  return p;
}
function addOwn() { for (const id in mine.places) if (!BY[id]) { const o = mine.places[id], p = prep({ id, n: o.n, a: o.a, note: o.note, la: o.la, lo: o.lo, t: "c", g: "📍", own: 1 }); P.push(p); BY[id] = p; } }

/* distance and direction from where you stand, or from the middle of the map */
const RAD = Math.PI / 180;
function here() { if (me) return me; const c = map && map.getCenter(); return c ? { la: c.lat, lo: c.lng } : { la: 40.7527, lo: -73.9772 }; }
function feet(a, b) { const x = (b.lo - a.lo) * Math.cos(a.la * RAD), y = b.la - a.la; return Math.hypot(x, y) * 364566; }
function toward(a, b) { const d = (Math.atan2((b.lo - a.lo) * Math.cos(a.la * RAD), b.la - a.la) / RAD + 360) % 360; return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8]; }
const far = f => f < 1000 ? Math.max(10, Math.round(f / 10) * 10) + " ft" : (f / 5280).toFixed(f < 52800 ? 1 : 0) + " mi";
const walk = f => { const m = Math.max(1, Math.round(f * 1.3 / 265)); return m < 60 ? m + " min" : null; };   // blocks are not straight lines, so add 30%

/* ---------- which places, in what order ---------- */
const state = { view: { t: "all" }, q: "", kind: "", todo: true, clear: false, order: "near", open: null, limit: 40 };
if (mine.view && mine.view.t) Object.assign(state, { view: mine.view });
const planned = id => mine.lists.find(l => l.id === id);
function viewInfo(v) {
  if (v.t === "hunt" && HUNTS[v.v]) return { name: HUNTS[v.v].name, intro: HUNTS[v.v].intro, test: p => p.hunts && v.v in p.hunts, pos: p => p.hunts[v.v] };
  if (v.t === "type") return { name: { lm: "All landmarks", i: "Individual landmarks", n: "Interior landmarks", s: "Scenic landmarks", d: "Historic districts", b: "Named buildings in districts" }[v.v], test: v.v === "lm" ? p => !!p.lp : p => p.t === v.v };
  if (v.t === "list" && planned(v.v)) { const l = planned(v.v), at = {}; l.stops.forEach((s, i) => { if (!(s[0] in at)) at[s[0]] = i; }); return { name: l.name, intro: l.intro, list: l, test: p => p.id in at, pos: p => at[p.id], tip: p => l.stops[at[p.id]] && l.stops[at[p.id]][1] }; }
  if (v.t === "shot") return { name: "What I've shot", test: isDone, all: 1 };
  if (v.t === "back") return { name: "Go back list", test: p => !!mine.back[p.id], all: 1 };
  if (v.t === "bad") return { name: "Scaffolding or blocked", test: isBad, all: 1 };
  return { name: "Everything nearby", test: () => true };
}
let info = viewInfo(state.view), found = [];
function select() {
  info = viewInfo(state.view);
  const words = state.q.toLowerCase().split(/\s+/).filter(Boolean), at = here(), plan = !!info.list;
  found = P.filter(p => info.test(p) && (!state.kind || p.k === state.kind) && (plan || info.all || !state.todo || !isDone(p) || mine.back[p.id]) && (info.all || !state.clear || !isBad(p)) && words.every(w => p.hay.includes(w)));
  for (const p of found) p.d = feet(at, p);
  if (state.order === "list" && info.pos) found.sort((a, b) => info.pos(a) - info.pos(b)); else found.sort((a, b) => a.d - b.d);
}
function setView(v) {
  state.view = v; mine.view = v; save(); state.q = ""; state.kind = ""; state.limit = 40; state.open = null; info = viewInfo(v); if (v.t !== "all" && following) { following = false; paintLocate(); } state.order = v.t === "list" ? "list" : "near";
  if (sheetAt === "full") sheetAt = "half"; refresh(); if (v.t !== "all") fit(found); $("body").scrollTop = 0;
}

/* ---------- map ---------- */
const TILES = "https://tiles.openfreemap.org/styles/";
let map = null, meMark = null, styled = false, plain = false, HOODGEO = null;
const styleUrl = () => TILES + (dark.matches ? "dark" : "bright");
const plainStyle = () => ({ version: 8, sources: { hoods: { type: "geojson", data: HOODGEO || { type: "FeatureCollection", features: [] } } }, layers: [
  { id: "bg", type: "background", paint: { "background-color": dark.matches ? "#0c1118" : "#cfdbe3" } },
  { id: "hoods", type: "fill", source: "hoods", paint: { "fill-color": dark.matches ? "#222d3b" : "#fbfaf6", "fill-outline-color": dark.matches ? "#4a5a6e" : "#a9b2bd" } }] });
function startMap() {
  const c = mine.cam || { x: -73.9855, y: 40.7484, z: 13 };
  map = new maplibregl.Map({ container: "map", style: styleUrl(), center: [c.x, c.y], zoom: c.z, minZoom: 7.4, maxZoom: 19, maxBounds: [[-77, 38], [-71, 43.5]], attributionControl: false, dragRotate: false, pitchWithRotate: false, fadeDuration: 120 });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
  map.on("style.load", () => { styled = true; if (!plain) tune(); addLayers(); draw(); });
  map.on("error", e => { if (!styled && !plain) goPlain(); else if (e && e.error) console.warn(e.error.message || e.error); });
  setTimeout(() => { if (!styled && !plain) goPlain(); }, 9000);
  map.on("styleimagemissing", e => { const im = marker(e.id); if (im && !map.hasImage(e.id)) map.addImage(e.id, im.data, { pixelRatio: im.r }); });
  map.on("click", tap);
  map.on("dragstart", () => { if (following) { following = false; paintLocate(); } });
  let t = 0; map.on("moveend", () => { const m = map.getCenter(); mine.cam = { x: +m.lng.toFixed(5), y: +m.lat.toFixed(5), z: +map.getZoom().toFixed(2) }; clearTimeout(t); t = setTimeout(() => { save(); if (!me && state.order === "near" && !state.open) { select(); drawSheet(); } }, 250); });
}
async function goPlain() {   // the street tiles can't be reached: keep working over neighborhood outlines
  plain = true;
  if (!HOODGEO) try { HOODGEO = await (await fetch("data/hoods.json")).json(); } catch (e) { /* outlines are optional */ }
  map.setStyle(plainStyle(), { diff: false }); toast("Streets couldn't load. Showing neighborhood outlines until you're back online.");
}
addEventListener("online", () => { if (plain && map) { plain = false; styled = false; map.setStyle(styleUrl(), { diff: false }); } });
dark.addEventListener("change", () => { if (!map) return; styled = false; map.setStyle(plain ? plainStyle() : styleUrl(), { diff: false }); });

/* Quieten the base map so your places stand out: subway stations stay, bus stops and shops go. At night, lift the streets and their names. */
function tune() {
  const has = id => map.getLayer(id), set = (id, k, v) => { if (has(id)) map.setPaintProperty(id, k, v); };
  for (const id of ["poi_r20", "poi_r7", "poi_r1"]) if (has(id)) map.setLayoutProperty(id, "visibility", "none");
  const rail = ["==", ["get", "class"], "rail"];
  if (has("poi_transit")) { map.setFilter("poi_transit", rail); return; }
  set("background", "background-color", "#151d28"); set("landuse_residential", "fill-color", "#17202c"); set("landcover_wood", "fill-color", "#1b2a26"); set("landuse_park", "fill-color", "#1b2f28"); set("water", "fill-color", "#0b1a2b");
  set("building", "fill-color", "#1e2937"); set("building", "fill-outline-color", "#2a3747");
  for (const id of ["highway_minor", "highway_major_subtle", "highway_major_inner", "highway_motorway_inner", "highway_motorway_subtle"]) set(id, "line-color", id.includes("minor") ? "#33425a" : "#465a78");
  for (const id of ["highway_major_casing", "highway_motorway_casing"]) set(id, "line-color", "#2b394c"); set("highway_path", "line-color", "#2c3a4c");
  for (const l of map.getStyle().layers) if (l.type === "symbol") { map.setPaintProperty(l.id, "text-color", /highway_name/.test(l.id) ? "#c3cddb" : "#93a1b5"); map.setPaintProperty(l.id, "text-halo-color", "#0f1620"); map.setPaintProperty(l.id, "text-halo-width", 1.3); }
  if (!has("stations")) map.addLayer({ id: "stations", type: "symbol", source: "openmaptiles", "source-layer": "poi", minzoom: 14, filter: rail, layout: { "icon-image": "rail", "icon-size": .7, "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-anchor": "top", "text-offset": [0, .7], "text-max-width": 9, "text-optional": true }, paint: { "text-color": "#8fb8e8", "text-halo-color": "#0f1620", "text-halo-width": 1.3 } });
}
function addLayers() {
  const geo = d => ({ type: "geojson", data: d || { type: "FeatureCollection", features: [] } });
  for (const [id, s] of [["areas", geo(AREAS)], ["route", geo()], ["acc", geo()], ["places", geo()], ["sel", geo()]]) if (!map.getSource(id)) map.addSource(id, s);
  const add = l => { if (!map.getLayer(l.id)) map.addLayer(l); };
  add({ id: "areaFill", type: "fill", source: "areas", filter: ["in", "id", ""], paint: { "fill-color": cssVar("--k11"), "fill-opacity": .14 } });
  add({ id: "areaLine", type: "line", source: "areas", filter: ["in", "id", ""], paint: { "line-color": cssVar("--k11"), "line-width": 1.6 } });
  add({ id: "route", type: "line", source: "route", layout: { "line-cap": "round" }, paint: { "line-color": cssVar("--ink"), "line-width": 2.5, "line-dasharray": [.1, 2.2], "line-opacity": .75 } });
  add({ id: "acc", type: "fill", source: "acc", paint: { "fill-color": cssVar("--me"), "fill-opacity": .13 } });
  add({ id: "sel", type: "circle", source: "sel", paint: { "circle-radius": 25, "circle-color": cssVar("--sel"), "circle-opacity": .22, "circle-stroke-width": 3, "circle-stroke-color": cssVar("--sel") } });
  add({ id: "dots", type: "circle", source: "places", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2, 12, 4, 15, 7], "circle-color": ["get", "c"], "circle-opacity": ["case", ["get", "done"], .35, 1], "circle-stroke-width": 1.2, "circle-stroke-color": cssVar("--panel") } });
  add({ id: "pics", type: "symbol", source: "places", layout: { "icon-image": ["get", "i"], "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["get", "o"], "symbol-z-order": "source" } });
}
const point = p => ({ type: "Point", coordinates: [p.lo, p.la] });
function draw() {
  if (!styled || !map.getSource("places")) return;
  const numbered = !!info.list, few = found.length <= 90, cols = KIND.map((k, i) => cssVar("--k" + i)), theme = dark.matches ? "d" : "l";
  map.getSource("places").setData({ type: "FeatureCollection", features: found.map((p, i) => ({ type: "Feature", geometry: point(p),
    properties: { id: p.id, c: isBad(p) ? cssVar("--sel") : cols[p.ki], done: isDone(p), o: found.length - i,
      i: [theme, p.ki, isDone(p) ? "done" : isBad(p) ? "bad" : "todo", numbered ? "#" + (info.pos(p) + 1) : isBad(p) ? "🚧" : p.g].join("|") } })) });
  map.setLayerZoomRange("pics", few ? 0 : 14.6, 24); map.setLayerZoomRange("dots", 0, few ? .01 : 14.6);
  const ids = found.filter(p => p.area || p.t === "d").map(p => p.id);
  map.setFilter("areaFill", ["in", "id", ...ids]); map.setFilter("areaLine", ["in", "id", ...ids]);
  const stops = numbered ? found.slice().sort((a, b) => info.pos(a) - info.pos(b)) : [];
  map.getSource("route").setData({ type: "FeatureCollection", features: stops.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: stops.map(p => [p.lo, p.la]) } }] : [] });
  const o = state.open && BY[state.open]; map.getSource("sel").setData({ type: "FeatureCollection", features: o ? [{ type: "Feature", properties: {}, geometry: point(o) }] : [] });
  drawMe();
}
/* map pictures are drawn when first needed: theme | kind | state | emoji or #number */
function marker(id) {
  const [theme, ki, st, g] = id.split("|"); if (!g) return null;
  const r = Math.min(3, Math.ceil(devicePixelRatio || 2)), s = 36, c = document.createElement("canvas"); c.width = c.height = s * r;
  const x = c.getContext("2d"), col = st === "done" ? cssVar("--shot") : st === "bad" ? cssVar("--sel") : cssVar("--k" + ki), isNum = g[0] === "#"; x.scale(r, r);
  x.beginPath(); x.arc(18, 18, 14.5, 0, 7); x.fillStyle = isNum || st === "done" ? col : cssVar("--panel"); x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 3; x.shadowOffsetY = 1; x.fill(); x.shadowColor = "transparent";
  x.lineWidth = isNum || st === "done" ? 2 : 2.6; x.strokeStyle = isNum || st === "done" ? cssVar("--panel") : col; if (st === "bad" && !isNum) x.setLineDash([4, 2.5]); x.stroke();
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = cssVar("--panel");
  if (st === "done") { x.font = "700 17px sans-serif"; x.fillText("✓", 18, 19); }
  else if (isNum) { x.font = "700 " + (g.length > 3 ? 13 : 16) + "px ArchivoV,Arial,sans-serif"; x.fillText(g.slice(1), 18, 19); }
  else { x.font = "17px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; x.fillStyle = "#000"; x.fillText(g, 18, 19.5); }
  return { data: x.getImageData(0, 0, s * r, s * r), r };
}
function tap(e) {   // a fingertip is wider than a dot: take the nearest place within reach
  let best = null, bd = 30;
  for (const p of found) { const q = map.project([p.lo, p.la]), d = Math.hypot(q.x - e.point.x, q.y - e.point.y); if (d < bd) { bd = d; best = p; } }
  if (best) openPlace(best.id); else if (state.open) closePlace();
}
function pad() { return wide.matches ? { top: 90, bottom: 40, left: 440, right: 60 } : { top: 90, bottom: Math.min(innerHeight * .62, shown()) + 30, left: 40, right: 40 }; }
function fit(list) {
  const l = list.slice(0, 400); if (!map || !l.length) return;
  let use = l; if (l.length > 1) { const near = l.filter(p => feet(l[0], p) < 5280 * 30); if (near.length > 1) use = near; }
  const b = new maplibregl.LngLatBounds(); use.forEach(p => b.extend([p.lo, p.la])); map.fitBounds(b, { padding: pad(), maxZoom: 16, duration: 500 });
}
function goTo(p, z) { map.easeTo({ center: [p.lo, p.la], zoom: Math.max(map.getZoom(), z || 16), offset: mid(), duration: 450 }); }
const mid = () => { const q = pad(); return [(q.left - q.right) / 2, (q.top - q.bottom) / 2]; };   // the middle of the map that the sheet leaves visible

/* ---------- where you are ---------- */
let watch = null, aim = null;
const locate = $("locate");
function paintLocate() { locate.setAttribute("aria-pressed", following); locate.setAttribute("aria-label", me ? (following ? "Following you. Tap for compass" : "Center on me") : "Show where I am"); }
locate.onclick = async () => {
  if (!navigator.geolocation) { toast("This browser can't share your location."); return; }
  if (me && following) { compass(); return; }
  following = true; paintLocate();
  if (me) { goTo(me, 15.5); return; }
  locate.classList.add("wait");
  if (watch == null) watch = navigator.geolocation.watchPosition(gotFix, noFix, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
};
let lastSort = null;
function gotFix(pos) {
  const first = !me; me = { la: pos.coords.latitude, lo: pos.coords.longitude, acc: pos.coords.accuracy }; locate.classList.remove("wait"); paintLocate(); drawMe();
  if (first) { if (me.la < 40.3 || me.la > 41.1 || me.lo < -74.6 || me.lo > -73.4) { toast("You're outside the city, so the map stays on New York."); following = false; paintLocate(); } else { goTo(me, 15.5); toast("Tap the arrow again to see which way you're facing."); } }
  else if (following) map.easeTo({ center: [me.lo, me.la], offset: mid(), duration: 400 });
  if (first || !lastSort || feet(lastSort, me) > 60) { lastSort = me; select(); draw(); drawSheet(); }
}
function noFix(e) {
  locate.classList.remove("wait"); following = !!me && following; paintLocate();
  if (e.code === 1) { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; toast("Location is off for this page. On iPhone: Settings, Privacy & Security, Location Services, Safari Websites, While Using."); }
  else if (!me) toast("Can't find you yet. Step away from tall buildings and tap the arrow again.");
}
function drawMe() {
  if (!me || !map) return;
  if (!meMark) meMark = new maplibregl.Marker({ element: h("div", { class: "me" }, h("i")), pitchAlignment: "map" }).setLngLat([me.lo, me.la]).addTo(map); else meMark.setLngLat([me.lo, me.la]);
  if (styled && map.getSource("acc")) { const ring = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 2 * Math.PI; ring.push([me.lo + me.acc * Math.sin(a) / (111320 * Math.cos(me.la * RAD)), me.la + me.acc * Math.cos(a) / 111320]); }
    map.getSource("acc").setData({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }); }
}
async function compass() {
  if (aim) { removeEventListener("deviceorientation", aim); aim = null; if (meMark) meMark.getElement().classList.remove("aim"); return; }
  try { const D = window.DeviceOrientationEvent; if (!D) throw 0; if (D.requestPermission && await D.requestPermission() !== "granted") throw 0; } catch (e) { toast("Compass isn't available here."); return; }
  aim = e => { const d = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null; if (d == null || !meMark) return; const m = meMark.getElement(); m.classList.add("aim"); m.style.setProperty("--h", Math.round(d) + "deg"); };
  addEventListener("deviceorientation", aim);
}

/* ---------- the sheet ---------- */
const sheet = $("sheet"), grab = $("grab"); let sheetAt = "peek", y0 = 0;
const peekH = () => Math.max(150, grab.offsetHeight + 8);
function shown() { const full = sheet.offsetHeight; return sheetAt === "full" ? full : sheetAt === "half" ? Math.min(full, Math.round(innerHeight * .56)) : Math.min(full, peekH()); }
function place(px, glide) { sheet.classList.toggle("glide", !!glide); sheet.style.transform = "translateY(" + Math.round(innerHeight - px) + "px)"; }
function setSheet(s, glide = true) { sheetAt = s; document.documentElement.style.setProperty("--peek", peekH() + "px"); if (!wide.matches) place(shown(), glide); $("handle").setAttribute("aria-expanded", s !== "peek"); }
let drag = null;
grab.addEventListener("pointerdown", e => { if (wide.matches || e.target.closest("input,.chips,a,.icon,.btn,select")) return; drag = { y: e.clientY, h: shown(), t: performance.now(), moved: 0, last: e.clientY, v: 0, id: e.pointerId }; });
addEventListener("pointermove", e => { if (!drag || e.pointerId !== drag.id) return; const n = performance.now(); drag.v = (e.clientY - drag.last) / Math.max(1, n - drag.t); drag.last = e.clientY; drag.t = n; drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y)); if (drag.moved > 4) place(Math.max(90, Math.min(sheet.offsetHeight, drag.h + drag.y - e.clientY))); });
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.moved <= 4) return;
  const at = d.h + d.y - e.clientY, order = ["peek", "half", "full"], sizes = [peekH(), innerHeight * .56, sheet.offsetHeight];
  let i = sizes.reduce((b, s, j) => Math.abs(s - at) < Math.abs(sizes[b] - at) ? j : b, 0);
  if (Math.abs(d.v) > .5) { const cur = order.indexOf(sheetAt); i = Math.max(0, Math.min(2, d.v < 0 ? Math.max(i, cur + 1) : Math.min(i, cur - 1))); }
  setSheet(order[i]);
}
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
$("handle").onclick = () => setSheet(sheetAt === "peek" ? "half" : sheetAt === "half" ? "full" : "peek");
addEventListener("resize", () => setSheet(sheetAt, false));

const SVG = { x: "M6 6l12 12M18 6 6 18", back: "M15 5l-7 7 7 7", search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M20 20l-4.5-4.5", next: "M9 5l7 7-7 7" };
function pic(d) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", SVG[d]); s.append(p); return s; }
const iconBtn = (d, label, fn) => h("button", { type: "button", class: "icon", "aria-label": label, onclick: fn }, pic(d));
function badge(p) {
  const n = info.list && info.test(p) ? info.pos(p) + 1 : 0, done = isDone(p), bad = isBad(p);
  return h("span", { class: "badge" + (done ? " done" : bad ? " bad" : n ? " num" : ""), "--kc": "var(--k" + p.ki + ")", "aria-hidden": "true" }, done ? "✓" : n ? String(n) : bad ? "🚧" : p.g);
}
function row(p) {
  const about = [info.tip && info.tip(p), huntText(p, "hn", "note"), p.credit, p.a].find(Boolean);
  return h("li", null, h("button", { type: "button", class: "place", onclick: () => openPlace(p.id) }, badge(p),
    h("span", { style: "flex:1;min-width:0" }, h("span", { class: "pn", style: "display:block" }, p.n), h("span", { class: "pd" }, about || HOODS[p.nt] || "")),
    h("span", { class: "dist" }, far(p.d), me && h("small", null, toward(here(), p)))));
}
const huntText = (p, per, base) => state.view.t === "hunt" && p[per] && p[per][state.view.v] || p[base] || "";
function drawSheet() {
  const head = $("head"), body = $("body"), typing = document.activeElement && document.activeElement.id === "q";
  $("listName").textContent = info.name;
  if (state.open && BY[state.open]) { drawPlace(BY[state.open]); return; }
  const l = info.list, shotN = l ? found.filter(isDone).length : 0, next = l ? found.find(p => !isDone(p) && !mine.block[p.id]) : null;
  $("listSub").textContent = l ? shotN + " of " + found.length + " shot" : num(found.length) + (state.view.t === "all" ? " places" : found.length === 1 ? " place" : " places") + (state.kind ? ", " + state.kind.toLowerCase() : "");
  const chip = (label, on, fn) => h("button", { type: "button", class: "chip", "aria-pressed": on, onclick: fn }, label);
  const chips = h("div", { class: "chips" },
    info.pos && chip(state.order === "list" ? "Order: as listed" : "Order: nearest", false, () => { state.order = state.order === "list" ? "near" : "list"; refresh(); }),
    !l && !info.all && chip("Not shot yet", state.todo, () => { state.todo = !state.todo; refresh(); }),
    !info.all && chip("Hide scaffolding", state.clear, () => { state.clear = !state.clear; refresh(); }),
    chip(state.kind ? KIND[KIDX[state.kind]][1] + " " + state.kind : "Any kind", !!state.kind, kindPanel));
  let top;
  if (l) top = h("div", null, next ? h("button", { type: "button", class: "place", style: "border:0;padding:2px 0", onclick: () => openPlace(next.id) }, badge(next), h("span", { style: "flex:1;min-width:0" }, h("span", { class: "sub", style: "display:block" }, "Next stop"), h("span", { class: "pn" }, next.n)), h("span", { class: "dist" }, far(next.d), me ? h("small", null, toward(here(), next) + (walk(next.d) ? ", " + walk(next.d) : "")) : null))
      : h("div", null, h("h2", null, found.length ? "That's every stop" : "No stops to show"), h("p", { class: "sub" }, found.length ? "Copy your shots back to Claude from the menu." : "")),
    h("div", { class: "meter", role: "img", "aria-label": shotN + " of " + found.length + " shot" }, h("i", { style: "width:" + (found.length ? 100 * shotN / found.length : 0) + "%" })));
  else top = h("div", { class: "hrow" }, h("div", { class: "grow" }, h("input", { type: "search", id: "q", placeholder: state.view.t === "all" ? "Search name, architect, style" : "Search this list", value: state.q, "aria-label": "Search places", autocomplete: "off", enterKeyHint: "search", style: "margin:0",
    oninput: e => { state.q = e.target.value; state.limit = 40; clearTimeout(qT); qT = setTimeout(() => { select(); draw(); drawSheet(); }, 160); }, onfocus: () => { if (sheetAt !== "full") setSheet("full"); }, onkeydown: e => { if (e.key === "Enter") { e.target.blur(); setSheet("half"); fit(found); } } })));
  const sel = typing ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  head.replaceChildren(top, chips);
  if (sel) { const q = $("q"); if (q) { q.focus({ preventScroll: true }); q.setSelectionRange(...sel); } }
  const list = h("ul", null, found.slice(0, state.limit).map(row));
  body.replaceChildren(...[info.intro && h("p", { class: "sub", style: "padding:4px 0 10px" }, info.intro), !me && state.order === "near" && found.length > 0 && h("p", { class: "sub", style: "padding:2px 0 6px" }, "Sorted from the middle of the map. Tap the arrow button to sort from where you are."),
    found.length ? list : h("p", { class: "empty" }, state.q || state.kind || state.clear ? "Nothing matches. Clear the search or a filter." : state.view.t === "shot" ? "Nothing ticked off yet." : state.view.t === "back" ? "Nothing to go back to. Set it on any place." : info.all ? "Nothing here." : "You've shot everything in this list."),
    found.length > state.limit && h("button", { type: "button", class: "btn", style: "width:100%;margin-top:10px", onclick: () => { state.limit += 40; drawSheet(); } }, "Show more")].filter(Boolean));
  if (!drag) setSheet(sheetAt);
}
let qT = 0;
function refresh() { select(); draw(); drawSheet(); }

/* ---------- one place ---------- */
let backScroll = 0, noteT = 0;
function openPlace(id) { if (following) { following = false; paintLocate(); } if (!state.open) backScroll = $("body").scrollTop; state.open = id; if (!BY[id]) return; if (sheetAt !== "half") sheetAt = "half"; draw(); drawSheet(); $("body").scrollTop = 0; goTo(BY[id]); }
function closePlace() { state.open = null; refresh(); $("body").scrollTop = backScroll; }
function drawPlace(p) {
  const l = info.list, i = l ? info.pos(p) : -1, order = l ? found.slice().sort((a, b) => info.pos(a) - info.pos(b)) : [], at = order.indexOf(p); p.d = feet(here(), p);
  const done = isDone(p), where = [p.a, HOODS[p.nt], BORO[p.b]].filter(Boolean).join(", "), w = walk(p.d);
  $("head").replaceChildren(h("div", { class: "hrow" }, badge(p), h("div", { class: "grow" }, h("h2", null, p.n), h("p", { class: "sub" }, (me ? far(p.d) + " " + toward(here(), p) + (w ? ", about " + w + " on foot" : "") : HOODS[p.nt] || BORO[p.b] || ""))), iconBtn("x", "Close", closePlace)),
    h("div", { class: "two" }, h("button", { type: "button", class: "btn " + (done ? "good" : "main"), "aria-pressed": done, onclick: () => shoot(p) }, done ? "✓ Shot" : "Got the shot"),
      h("a", { class: "btn", href: "https://maps.apple.com/?daddr=" + p.la + "," + p.lo + "&dirflg=w", target: "_blank", rel: "noopener" }, "Walk there")));
  const tip = info.tip && info.tip(p), note = huntText(p, "hn", "note"), when = huntText(p, "hw", "when"), b = mine.block[p.id], fact = (label, t, c) => t && h("p", { class: "fact" + (c ? " " + c : "") }, h("b", null, label + " "), t);
  const ta = h("textarea", { id: "noteBox", placeholder: "Light, lens, access, what to try next time", value: mine.notes[p.id] || "", oninput: e => { const v = e.target.value; if (v.trim()) mine.notes[p.id] = v; else delete mine.notes[p.id]; clearTimeout(noteT); noteT = setTimeout(() => touch(p.id), 500); }, onblur: () => { clearTimeout(noteT); if (mine.notes[p.id]) touch(p.id); }, onfocus: () => setSheet("full") });
  const pick = (id, first, map0, val, set) => h("select", { id, onchange: e => { set(e.target.value); touch(p.id); select(); draw(); drawPlace(p); } }, h("option", { value: "" }, first), Object.keys(map0).map(k => h("option", { value: k, selected: k === val }, map0[k][0].toUpperCase() + map0[k].slice(1))));
  const q = encodeURIComponent([p.n, p.a, "New York, NY"].filter(Boolean).join(", "));
  $("body").replaceChildren(...[
    l && order.length > 1 && h("div", { class: "two", style: "margin:0 0 4px" }, h("button", { type: "button", class: "btn", disabled: at <= 0, onclick: () => openPlace(order[at - 1].id) }, "Previous stop"), h("button", { type: "button", class: "btn", disabled: at >= order.length - 1, onclick: () => openPlace(order[at + 1].id) }, "Next stop")),
    fact("Shot idea:", tip, "idea"), note && h("p", { class: "fact" }, note),
    p.shed && fact("🚧", (p.shed.t === "scaffold" ? "Scaffold" : "Sidewalk shed") + " permit active" + (p.shed.p ? " on at least part of the site" : "") + (p.shed.e ? ", runs to " + ym(p.shed.e) : "") + ". City records from " + SHEDS + ".", "bad"),
    b && fact("🚧", WHY[b.why] + " when I went on " + b.on + ".", "bad"), fact("Best time:", when),
    p.lp && fact("Landmark:", TYPE[p.t] + (p.dd ? ", designated " + p.dd : "")), !p.lp && fact("Landmark:", p.lmx),
    fact("Built:", [p.credit, p.yrs, p.st].filter(Boolean).join(", ")), where && h("p", { class: "fact sub" }, where), done && h("p", { class: "fact sub" }, "Shot on " + mine.done[p.id]),
    h("div", { class: "links" }, h("a", { href: "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=" + p.la + "," + p.lo, target: "_blank", rel: "noopener" }, "Google directions"), h("a", { href: "https://www.google.com/maps/search/?api=1&query=" + q, target: "_blank", rel: "noopener" }, "Hours and photos")),
    h("label", { htmlFor: "noteBox" }, "My note", ta),
    h("label", { htmlFor: "backSel" }, "Go back for", pick("backSel", "No need", BACK, mine.back[p.id], v => { if (v) mine.back[p.id] = v; else delete mine.back[p.id]; })),
    h("label", { htmlFor: "blockSel" }, "Couldn't shoot it", pick("blockSel", "No problem", WHY, b && b.why, v => { if (v) mine.block[p.id] = { why: v, on: today() }; else delete mine.block[p.id]; }))
  ].filter(Boolean));
  if (!drag) setSheet(sheetAt);
}
function shoot(p) {
  const on = !isDone(p); if (on) mine.done[p.id] = today(); else delete mine.done[p.id]; touch(p.id);
  if (on && navigator.vibrate) navigator.vibrate(15);
  const l = info.list; if (on && l) { select(); const n = found.find(x => !isDone(x) && !mine.block[x.id]); toast(n ? "Got it. Next: " + n.n : "Got it. That's every stop."); }
  select(); draw(); drawSheet();
}

/* ---------- panels ---------- */
let lastFocus = null;
function panel(title, ...kids) {
  if ($("modal").hidden) lastFocus = document.activeElement;
  $("panel").replaceChildren(h("div", { class: "hrow" }, h("h2", { id: "panelTitle", class: "grow" }, title), iconBtn("x", "Close", closePanel)), h("div", { class: "scroll" }, kids)); $("modal").hidden = false; $("panel").querySelector("button").focus({ preventScroll: true });
}
function closePanel() { $("modal").hidden = true; $("panel").replaceChildren(); if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); }
$("modal").addEventListener("click", e => { if (e.target === $("modal")) closePanel(); });
addEventListener("keydown", e => { if (e.key === "Escape") { if (!$("modal").hidden) closePanel(); else if (state.open) closePlace(); } });
const same = v => state.view.t === v.t && String(state.view.v) === String(v.v);
const option = (e, name, small, v) => h("button", { type: "button", class: "opt", "aria-current": same(v), onclick: () => { closePanel(); setView(v); } }, e && h("span", { class: "e", "aria-hidden": "true" }, e), h("span", { class: "grow" }, name), small && h("small", null, small));
const tally = test => { let n = 0, d = 0; for (const p of P) if (test(p)) { n++; if (isDone(p)) d++; } return d ? d + "/" + num(n) : num(n); };
function listPanel() {
  const T = v => option("", viewInfo({ t: "type", v }).name, tally(viewInfo({ t: "type", v }).test), { t: "type", v });
  const hunts = HUNTS.map((x, i) => { const one = P.find(p => p.hunts && i in p.hunts && p.g); return { i, name: x.name, e: one ? one.g : "📍" }; }), box = h("div");
  const fill = q => { const m = hunts.filter(x => x.name.toLowerCase().includes(q.toLowerCase())); box.replaceChildren(...(m.length ? m.map(x => option(x.e, x.name, tally(p => p.hunts && x.i in p.hunts), { t: "hunt", v: x.i })) : [h("p", { class: "empty" }, "No themed list by that name.")])); };
  fill("");
  panel("Choose a list", option("📍", "Everything nearby", num(P.length), { t: "all" }),
    h("h3", null, "From Claude"), mine.lists.length ? mine.lists.map(l => option("🧭", l.name, l.stops.filter(s => mine.done[s[0]]).length + "/" + l.stops.length, { t: "list", v: l.id })) : h("p", { class: "sub", style: "padding-bottom:8px" }, "Lists you plan on the Claude page show up here once you send them over."),
    h("button", { type: "button", class: "opt", onclick: pastePanel }, h("span", { class: "e", "aria-hidden": "true" }, "＋"), h("span", { class: "grow" }, "Paste a list from Claude")),
    h("h3", null, "Mine"), option("✓", "What I've shot", num(P.filter(isDone).length), { t: "shot" }), option("↩", "Go back list", num(Object.keys(mine.back).length), { t: "back" }), option("🚧", "Scaffolding or blocked", num(P.filter(isBad).length), { t: "bad" }),
    h("h3", null, "Themed lists"), h("input", { type: "search", id: "hq", placeholder: "Find a theme", "aria-label": "Find a themed list", autocomplete: "off", style: "margin-bottom:6px", oninput: e => fill(e.target.value) }), box,
    h("h3", null, "City landmarks"), ["lm", "i", "n", "s", "d", "b"].map(T));
}
function kindPanel() {
  const base = P.filter(p => info.test(p)), n = {}; base.forEach(p => { if (p.k) n[p.k] = (n[p.k] || 0) + 1; });
  const set = k => () => { state.kind = k; state.limit = 40; closePanel(); refresh(); if (k && state.view.t !== "all") fit(found); };
  panel("Kind of subject", h("button", { type: "button", class: "opt", "aria-current": !state.kind, onclick: set("") }, h("span", { class: "e" }, "📍"), h("span", { class: "grow" }, "Any kind"), h("small", null, num(base.length))),
    KIND.filter(k => k[0] && n[k[0]]).map(k => h("button", { type: "button", class: "opt", "aria-current": state.kind === k[0], onclick: set(k[0]) }, h("span", { class: "e", "aria-hidden": "true" }, k[1]), h("span", { class: "grow" }, k[0]), h("small", null, num(n[k[0]])))));
}
function menuPanel() {
  const n = Object.keys(mine.unsent).length, ios = /iPhone|iPad/.test(navigator.userAgent), l = info.list;
  panel("Menu",
    h("h3", null, "Send what you shot to Claude"), h("p", { class: "sub" }, n ? n + (n === 1 ? " place has" : " places have") + " changes the Claude page hasn't seen." : "Everything here has been copied at least once."),
    h("button", { type: "button", class: "btn main", style: "width:100%;margin-top:10px", onclick: sendBack }, "Copy my shots and notes"), h("p", { class: "sub", style: "margin-top:8px" }, "Then open the shot list in Claude, tap Field map, and paste."),
    h("h3", null, "Bring in a list"), h("button", { type: "button", class: "btn", style: "width:100%", onclick: pastePanel }, "Paste from Claude"),
    l && [h("h3", null, "This list"), h("button", { type: "button", class: "btn warn", style: "width:100%", onclick: e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to remove \u201c" + l.name + "\u201d"; return; } mine.lists = mine.lists.filter(x => x !== l); closePanel(); setView({ t: "all" }); toast("List removed. Your shots and notes stay."); } }, "Remove this list from the phone")],
    !installed() && [h("h3", null, "Put it on your Home Screen"), h("p", { class: "sub" }, ios ? "In Safari, tap Share, then Add to Home Screen. Do this before your first walk: the Home Screen version keeps its own records and Safari can clear pages you haven't opened for a week." : "Use your browser's menu to install this page as an app.")],
    h("h3", null, "About"), h("p", { class: "sub" }, "Your location, ticks and notes stay on this phone. The street map loads from OpenFreeMap, which sees which map squares you view. Landmarks: NYC Landmarks Preservation Commission. Scaffolding: NYC Department of Buildings, " + SHEDS + ". Themed lists are hand-compiled and pins can be a block off."));
}

/* ---------- to and from the Claude page ---------- */
const enc = o => { const b = new TextEncoder().encode(JSON.stringify(o)); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const dec = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
function sendBack() {
  const text = "SHOTLIST1." + enc({ v: 1, k: "shots", at: today(), done: mine.done, notes: mine.notes, back: mine.back, block: mine.block }), box = h("textarea", { id: "outBox", readOnly: true, value: text, "aria-label": "Text to paste into Claude" });
  const ok = () => { mine.unsent = {}; save(); closePanel(); toast("Copied. Open the shot list in Claude, tap Field map, and paste."); };
  const fail = () => { panel("Copy this text", h("p", { class: "sub" }, "Press and hold the text, choose Select All, then Copy."), box, h("button", { type: "button", class: "btn main", style: "width:100%;margin-top:10px", onclick: ok }, "I've copied it")); box.select(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fail); else fail();
}
function pastePanel() {
  const box = h("textarea", { id: "inBox", placeholder: "Paste here", "aria-label": "Text from Claude" }), msg = h("p", { class: "sub", role: "status", style: "margin-top:8px" });
  const go = t => { try { const r = take(t); closePanel(); toast(r); } catch (e) { msg.textContent = e.message; msg.style.color = "var(--sel)"; } };
  panel("Paste from Claude", h("p", { class: "sub" }, "On the Claude page, open a list and tap Copy for field map."),
    navigator.clipboard && navigator.clipboard.readText && h("button", { type: "button", class: "btn main", style: "width:100%;margin-top:10px", onclick: () => navigator.clipboard.readText().then(t => { box.value = t; go(t); }, () => { msg.textContent = "Paste into the box instead."; box.focus(); }) }, "Paste"), box,
    h("button", { type: "button", class: "btn", style: "width:100%;margin-top:8px", onclick: () => go(box.value) }, "Add it"), msg);
}
const str = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
const day = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : today();
/* Accepts a list link, a list code, or this app's own export. Whatever arrives is treated as text, never as markup. */
function take(text) {
  const m = /(?:#list=|SHOTLIST1\.)([A-Za-z0-9_-]{8,})/.exec(String(text).replace(/\s+/g, "")); let d = null;
  if (m) try { d = dec(m[1]); } catch (e) { /* falls through to the message below */ }
  if (!d || d.v !== 1) throw new Error("That doesn't look like a list from the Claude page. Copy it again and paste the whole thing.");
  if (d.places && typeof d.places === "object") for (const id of Object.keys(d.places).slice(0, 300)) { const o = d.places[id]; if (/^my-[\w-]{1,60}$/.test(id) && o && Number.isFinite(o.la) && Number.isFinite(o.lo)) mine.places[id] = { n: str(o.n, 120) || "My place", a: str(o.a, 160), note: str(o.note, 600), la: o.la, lo: o.lo }; }
  addOwn(); let n = 0;
  if (d.done && typeof d.done === "object") for (const id in d.done) if (BY[id] && !mine.done[id]) { mine.done[id] = day(d.done[id]); n++; }
  if (d.k === "shots") {
    for (const id in d.notes || {}) if (BY[id] && !mine.notes[id] && str(d.notes[id], 2000)) mine.notes[id] = str(d.notes[id], 2000);
    for (const id in d.back || {}) if (BY[id] && Object.hasOwn(BACK, d.back[id])) mine.back[id] = d.back[id];
    for (const id in d.block || {}) if (BY[id] && d.block[id] && Object.hasOwn(WHY, d.block[id].why)) mine.block[id] = { why: d.block[id].why, on: day(d.block[id].on) };
    save(); refresh(); return "Added " + n + " shot" + (n === 1 ? "" : "s") + " and your notes.";
  }
  const stops = (Array.isArray(d.stops) ? d.stops : []).filter(s => Array.isArray(s) && BY[s[0]]).slice(0, 200).map(s => [s[0], str(s[1], 300)]), lost = (d.stops || []).length - stops.length;
  if (!stops.length) throw new Error("None of the places in that list are on this map.");
  const id = str(d.id, 60).replace(/[^\w-]/g, "") || "l" + Date.now().toString(36), l = { id, name: str(d.name, 80) || "List from Claude", intro: str(d.intro, 600), stops };
  mine.lists = [l, ...mine.lists.filter(x => x.id !== id)].slice(0, 60); save(); setView({ t: "list", v: id }); setSheet("peek");
  return "\u201c" + l.name + "\u201d is ready, " + stops.length + " stops." + (lost > 0 ? " " + lost + " couldn't be matched." : "");
}
function fromLink() { if (!/^#list=/.test(location.hash)) return false; const t = location.hash; history.replaceState(null, "", location.pathname + location.search); try { toast(take(t)); return true; } catch (e) { toast(e.message); return false; } }
addEventListener("hashchange", () => { if (P.length) fromLink(); });

/* ---------- start ---------- */
$("pickList").onclick = listPanel; $("menuBtn").onclick = menuPanel;
(async () => {
  setSheet("peek", false);
  try {
    const [d, a] = await Promise.all([fetch("data/places.json").then(r => { if (!r.ok) throw 0; return r.json(); }), fetch("data/areas.json").then(r => r.ok ? r.json() : null).catch(() => null)]);
    HUNTS = d.hunts; HOODS = d.hoods; SHEDS = d.shedsAsOf; AREAS = a; P = d.places.map(prep); for (const p of P) BY[p.id] = p; addOwn();
  } catch (e) { $("listSub").textContent = "Couldn't load"; $("head").replaceChildren(h("h2", null, "The places didn't load"), h("p", { class: "sub" }, "Check your connection and reload.")); return; }
  startMap(); info = viewInfo(state.view); if (info.name === "Everything nearby") state.view = { t: "all" }; if (state.view.t === "list") state.order = "list";
  save(); refresh(); fromLink();
  if (navigator.permissions) navigator.permissions.query({ name: "geolocation" }).then(s => { if (s.state === "granted" && !me) locate.click(); }, () => {});
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
