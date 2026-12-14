/* Veldwerk v1.7 – meetlocaties
   - Statische meting met de telefoon (10/30/60/eigen aantal posities, uitschieters > 2σ eruit) of een pin op de PDOK-luchtfoto.
   - Locatie bij een meting (meting-scherm, einde werk) en bij KD-meetpunten (proef 8, steekring).
   - Export: overzichtskaart als PDF (luchtfoto / kaart / gecombineerd, scherm of 300 dpi), coördinaten in RD als CSV en/of DXF, weer per uur.
   - Einde werk: de vraag "Meting verricht?" gebruikt hetzelfde scherm als een nieuwe meting (R / M / ZB).
   RD: benaderingsformules (Schreutelkamp & Strang van Hees), nauwkeurig tot enkele decimeters; ruim voldoende voor telefoon-GPS (1–3 m). */

/* ---------- RD New (EPSG:28992), benadering ---------- */
const RD = (() => {
  const f0 = 52.15517440, l0 = 5.38720621;
  const R = [[0, 1, 190094.945], [1, 1, -11832.228], [2, 1, -114.221], [0, 3, -32.391], [1, 0, -0.705], [3, 1, -2.340], [1, 3, -0.608], [0, 2, -0.008], [2, 3, 0.148]];
  const Sx = [[1, 0, 309056.544], [0, 2, 3638.893], [2, 0, 73.077], [1, 2, -157.984], [3, 0, 59.788], [0, 1, 0.433], [2, 2, -6.439], [1, 1, -0.032], [0, 4, 0.092], [1, 4, -0.054]];
  const K = [[0, 1, 3235.65389], [2, 0, -32.58297], [0, 2, -0.24750], [2, 1, -0.84978], [0, 3, -0.06550], [2, 2, -0.01709], [1, 0, -0.00738], [4, 0, 0.00530], [2, 3, -0.00039], [4, 1, 0.00033], [1, 1, -0.00012]];
  const L = [[1, 0, 5260.52916], [1, 1, 105.94684], [1, 2, 2.45656], [3, 0, -0.81885], [1, 3, 0.05594], [3, 1, -0.05607], [0, 1, 0.01199], [3, 2, -0.00256], [1, 4, 0.00128], [0, 2, 0.00022], [2, 0, -0.00022], [5, 0, 0.00026]];
  return {
    fromWgs(lat, lng) {
      const df = 0.36 * (lat - f0), dl = 0.36 * (lng - l0);
      let x = 155000, y = 463000;
      for (const [p, q, c] of R) x += c * df ** p * dl ** q;
      for (const [p, q, c] of Sx) y += c * df ** p * dl ** q;
      return [x, y];
    },
    toWgs(x, y) {
      const dx = (x - 155000) * 1e-5, dy = (y - 463000) * 1e-5;
      let a = 0, b = 0;
      for (const [p, q, c] of K) a += c * dx ** p * dy ** q;
      for (const [p, q, c] of L) b += c * dx ** p * dy ** q;
      return [f0 + a / 3600, l0 + b / 3600];
    }
  };
})();
const rdNum = (v, d = 1) => typeof v === "number" && isFinite(v) ? v.toFixed(d).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "";
const locSrcName = s => ({ "gps-statisch": "statisch", luchtfoto: "op luchtfoto", gps: "GPS" }[s] || s || "");
/* zet een losse GPS-positie (KD-punt) om naar het locatie-formaat */
function locOf(p) {
  if (!p) return null;
  if (typeof p.x === "number") return p;
  if (typeof p.lat !== "number") return null;
  const [x, y] = RD.fromWgs(p.lat, p.lng);
  return { x, y, lat: p.lat, lng: p.lng, sigma: p.sigma ?? (p.acc ? p.acc / 2 : null), n: p.n || 1, src: p.src || "gps", at: p.at };
}

/* ---------- statische meting ---------- */
function staticMeasure(o) {
  o = o || {};
  let target = S.settings.statN || 30, samples = [], watch = null, done = null, t0 = Date.now();
  const stop = () => { if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; } };
  const finish = () => {
    stop();
    const pts = samples.map(s => ({ x: s.x, y: s.y }));
    const mean = a => { const x = a.reduce((t, p) => t + p.x, 0) / a.length, y = a.reduce((t, p) => t + p.y, 0) / a.length; return { x, y }; };
    const sig = (a, c) => a.length > 1 ? Math.sqrt(a.reduce((t, p) => t + (p.x - c.x) ** 2 + (p.y - c.y) ** 2, 0) / (a.length - 1)) : null;
    let c = mean(pts), s = sig(pts, c), keep = pts;
    if (s && pts.length >= 5) { keep = pts.filter(p => Math.hypot(p.x - c.x, p.y - c.y) <= 2 * s); if (keep.length >= 3) { c = mean(keep); s = sig(keep, c); } else keep = pts; }
    const [lat, lng] = RD.toWgs(c.x, c.y);
    done = { x: Math.round(c.x * 100) / 100, y: Math.round(c.y * 100) / 100, lat, lng, sigma: s !== null ? Math.round(s * 10) / 10 : null, n: keep.length, removed: pts.length - keep.length, src: "gps-statisch", at: nowISO(), acc: Math.round(samples.reduce((t, x) => t + x.acc, 0) / samples.length * 10) / 10 };
    live();
  };
  const start = () => {
    stop(); samples = []; done = null; t0 = Date.now(); paint();
    if (!navigator.geolocation) { toast("Geen locatie beschikbaar op dit toestel"); return; }
    let last = 0;
    watch = navigator.geolocation.watchPosition(p => {
      if (!$("#stRing")) return stop();
      const t = p.timestamp || Date.now(); if (t - last < 900) return; last = t;
      const [x, y] = RD.fromWgs(p.coords.latitude, p.coords.longitude);
      samples.push({ x, y, acc: p.coords.accuracy });
      if (samples.length >= target) finish(); else live();
    }, e => { stop(); toast(e.code === 1 ? "Geen toestemming voor locatie. Zet locatie aan voor deze app." : "Locatie niet gevonden, probeer opnieuw"); paint(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  };
  const ring = () => {
    const f = Math.min(1, samples.length / target), r = 34, C = 2 * Math.PI * r;
    return `<svg id="stRing" width="84" height="84" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/><text x="42" y="47" text-anchor="middle" font-size="15" font-weight="800" fill="var(--ink)">${samples.length}</text></svg>`;
  };
  const scatter = () => {
    const S2 = 150, sc = (S2 / 2 - 6) / 4; // 4 m tot de rand
    const c = done || (samples.length ? { x: samples.reduce((t, p) => t + p.x, 0) / samples.length, y: samples.reduce((t, p) => t + p.y, 0) / samples.length } : null);
    let dots = "";
    if (c) dots = samples.map(p => { let dx = (p.x - c.x) * sc, dy = -(p.y - c.y) * sc; const d = Math.hypot(dx, dy), m = S2 / 2 - 4; if (d > m) { dx *= m / d; dy *= m / d; } return `<circle cx="${(S2 / 2 + dx).toFixed(1)}" cy="${(S2 / 2 + dy).toFixed(1)}" r="2.6" fill="var(--accent)" opacity=".55"/>`; }).join("");
    return `<svg width="${S2}" height="${S2}" viewBox="0 0 ${S2} ${S2}" aria-label="Spreiding van de posities"><circle cx="${S2 / 2}" cy="${S2 / 2}" r="${2 * sc}" fill="none" stroke="var(--line2)" stroke-dasharray="3 3"/><circle cx="${S2 / 2}" cy="${S2 / 2}" r="${4 * sc}" fill="none" stroke="var(--line2)"/><line x1="${S2 / 2 - 6}" y1="${S2 / 2}" x2="${S2 / 2 + 6}" y2="${S2 / 2}" stroke="var(--ink)"/><line x1="${S2 / 2}" y1="${S2 / 2 - 6}" x2="${S2 / 2}" y2="${S2 / 2 + 6}" stroke="var(--ink)"/>${dots}</svg>`;
  };
  const body = () => {
    const left = Math.max(0, target - samples.length);
    return `<div class="card" style="margin-top:12px;display:flex;align-items:center;justify-content:space-around;gap:10px">
        <div style="text-align:center">${ring()}<div class="meta" style="margin-top:4px">${done ? "klaar" : watch !== null ? `nog ${left} s · telefoon stil houden` : "gestopt"}</div></div>
        <div style="text-align:center">${scatter()}<div class="meta">ring = 2 m · 4 m</div></div></div>
      ${done ? `<div class="pair"><div class="card" style="margin:0"><div class="meta">X (RD)</div><b class="num" style="font-size:18px">${rdNum(done.x)}</b></div><div class="card" style="margin:0"><div class="meta">Y (RD)</div><b class="num" style="font-size:18px">${rdNum(done.y)}</b></div></div>
        <div class="pair" style="margin-top:8px"><div class="card" style="margin:0"><div class="meta">Spreiding σ</div><b class="num">${done.sigma !== null ? rdNum(done.sigma) + " m" : "–"}</b></div><div class="card" style="margin:0"><div class="meta">Verwijderd</div><b class="num">${done.removed} van ${done.n + done.removed}</b></div></div>
        <div class="meta" style="margin-top:6px">Toestel meldt gemiddeld ±${rdNum(done.acc, 0)} m. Staat het punt zichtbaar op de luchtfoto? Dan is een pin op de luchtfoto vaak nauwkeuriger.</div>`
        : `<div class="notice" style="margin-top:4px">Leg de telefoon stil op het punt (of houd hem stil boven het punt), met zicht op de lucht.</div>`}
      <div class="actions" style="flex-wrap:wrap">${done ? `<button class="btn ghost" id="stAgain">Opnieuw</button><button class="btn ghost" id="stMap">Op luchtfoto</button><button class="btn" id="stOk">Opslaan</button>`
        : `<button class="btn ghost" id="stX">Annuleer</button>${watch !== null && samples.length >= 3 ? `<button class="btn ghost" id="stNow">Stop nu (${samples.length})</button>` : watch === null ? `<button class="btn" id="stAgain">Start</button>` : ""}`}</div>`;
  };
  const bind = () => {
    if ($("#stAgain")) $("#stAgain").onclick = start;
    if ($("#stNow")) $("#stNow").onclick = finish;
    if ($("#stX")) $("#stX").onclick = () => { stop(); closeSheet(); o.onCancel && o.onCancel(); };
    if ($("#stOk")) $("#stOk").onclick = () => { closeSheet(); o.onDone && o.onDone(done); };
    if ($("#stMap")) $("#stMap").onclick = () => mapPick({ title: o.title, x: done.x, y: done.y, sigma: done.sigma, onDone: o.onDone, onCancel: () => paint() });
  };
  /* alleen het bewegende deel verversen, zodat het scherm niet verspringt */
  const live = () => { const b = $("#stBody"); if (!b) return paint(); b.innerHTML = body(); bind(); };
  const paint = () => {
    openSheet(`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">${esc(o.title || "Locatie vastleggen")}</h3><span class="meta">statische meting</span></div>
      ${o.sub ? `<p class="lead" style="margin-top:4px">${esc(o.sub)}</p>` : ""}
      <label class="l">Aantal metingen</label>
      <div class="seg" style="--n:4" id="stN">${[10, 30, 60].map(n => `<button data-n="${n}" class="${target === n ? "on" : ""}">${n}</button>`).join("")}<button data-n="x" class="${[10, 30, 60].includes(target) ? "" : "on"}">${[10, 30, 60].includes(target) ? "Eigen" : target}</button></div>
      <div class="meta" style="margin-top:4px">1 positie per seconde · uitschieters &gt; 2σ eruit · je keuze wordt onthouden</div>
      <div id="stBody">${body()}</div>`, () => {
      $$("#stN button").forEach(b => b.onclick = () => {
        let n = b.dataset.n === "x" ? Math.round(+prompt("Aantal posities (3–600)", String(target)) || 0) : +b.dataset.n;
        if (!n || n < 3 || n > 600) return;
        target = n; S.settings.statN = n; save();
        if (done) start(); else if (samples.length >= target) finish(); else paint();
      });
      bind();
    });
  };
  start();
}

/* ---------- PDOK-tegels in RD ---------- */
const TILE = {
  O: [-285401.92, 903401.92], R0: 3440.64,
  src: {
    luchtfoto: { url: (z, x, y) => `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:28992/${z}/${x}/${y}.jpeg`, max: 19 },
    kaart: { url: (z, x, y) => `https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:28992/${z}/${x}/${y}.png`, max: 14 }
  },
  cache: new Map(),
  MAX: 200, // zoveel tegels bewaren (iPhone: anders loopt het geheugen vol na een paar keer de luchtfoto openen)
  get(layer, z, x, y, redraw) {
    const key = `${layer}/${z}/${x}/${y}`; let t = this.cache.get(key);
    if (!t) {
      t = { img: new Image(), ok: false, err: false, cb: redraw || null }; this.cache.set(key, t);
      t.img.crossOrigin = "anonymous";
      // na laden de terugroep loslaten, anders houdt elke tegel de kaart vast waarin hij geladen werd
      const klaar = () => { const cb = t.cb; t.cb = null; t.img.onload = t.img.onerror = null; cb && cb(); };
      t.img.onload = () => { t.ok = true; klaar(); };
      t.img.onerror = () => { t.err = true; if (layer === "luchtfoto" && z > 15 && this.src.luchtfoto.max > 15) this.src.luchtfoto.max = 15; klaar(); };
      t.img.src = this.src[layer].url(z, x, y);
      this.trim();
    } else {
      if (redraw && !t.ok && !t.err) t.cb = redraw;
      this.cache.delete(key); this.cache.set(key, t); // laatst gebruikt achteraan
    }
    return t;
  },
  /* alles loslaten: na het sluiten van de kaart en na een export (niets actief houden) */
  clear() { const m = this.MAX; this.MAX = 0; this.trim(); this.MAX = m; },
  trim() {
    while (this.cache.size > this.MAX) {
      const [k, t] = this.cache.entries().next().value; this.cache.delete(k);
      t.cb = null; t.img.onload = t.img.onerror = null; t.img.removeAttribute("src");
    }
  },
  /* teken laag op ctx; cx,cy = midden in RD, res = m per pixel, W,H in px. Geeft een belofte die wacht tot de tegels er zijn (max. ms). */
  draw(ctx, layer, cx, cy, res, W, H, opts = {}) {
    const S = this.src[layer]; let z = Math.round(Math.log2(this.R0 / (opts.zres || res)) + 0.3); z = Math.max(0, Math.min(S.max, z));
    const tr = this.R0 / 2 ** z, span = 256 * tr;
    const x0 = cx - W / 2 * res, y1 = cy + H / 2 * res, x1 = cx + W / 2 * res, y0 = cy - H / 2 * res;
    const c0 = Math.floor((x0 - this.O[0]) / span), c1 = Math.floor((x1 - this.O[0]) / span);
    const r0 = Math.floor((this.O[1] - y1) / span), r1 = Math.floor((this.O[1] - y0) / span);
    const list = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) list.push([c, r]);
    const paintAll = () => {
      for (const [c, r] of list) {
        const t = this.get(layer, z, c, r, opts.redraw);
        const tx = this.O[0] + c * span, ty = this.O[1] - r * span;
        const px = (tx - x0) / res, py = (y1 - ty) / res, sz = span / res;
        if (t.ok) ctx.drawImage(t.img, px, py, sz + 0.6, sz + 0.6);
        else for (let up = 1; up <= 4 && z - up >= 0; up++) { // grovere tegel als tijdelijke vulling
          const z2 = z - up, sp2 = 256 * this.R0 / 2 ** z2, c2 = Math.floor((tx + 1 - this.O[0]) / sp2), r2 = Math.floor((this.O[1] - ty + 1) / sp2);
          const p = this.cache.get(`${layer}/${z2}/${c2}/${r2}`);
          if (p && p.ok) { const f = 2 ** up, sx = (c - c2 * f) * 256 / f, sy = (r - r2 * f) * 256 / f; ctx.drawImage(p.img, sx, sy, 256 / f, 256 / f, px, py, sz + 0.6, sz + 0.6); break; }
        }
      }
    };
    paintAll();
    if (!opts.wait) return Promise.resolve();
    return new Promise(res2 => {
      const t1 = Date.now();
      const tick = () => {
        const ts = list.map(([c, r]) => this.get(layer, z, c, r));
        if (ts.every(t => t.ok || t.err) || Date.now() - t1 > opts.wait) { paintAll(); res2(ts.filter(t => t.err || !t.ok).length); }
        else setTimeout(tick, 150);
      };
      tick();
    });
  }
};

/* ---------- pin op de luchtfoto ---------- */
async function mapPick(o) {
  let cx = o.x, cy = o.y, res = 0.15, layer = "luchtfoto";
  if (typeof cx !== "number") { try { const p = await getPos({ maximumAge: 60000 }); [cx, cy] = RD.fromWgs(p.lat, p.lng); } catch (e) { [cx, cy] = [155000, 463000]; res = 20; } }
  openSheet(`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">${esc(o.title || "Pin op de luchtfoto")}</h3><span class="meta">schuif de kaart</span></div>
    <div class="vseg" id="mpL" style="margin:8px 0"><button data-l="luchtfoto" class="on">Luchtfoto</button><button data-l="kaart">Kaart</button></div>
    <div id="mpBox" style="position:relative;height:56vh;border-radius:12px;overflow:hidden;border:1px solid var(--line);touch-action:none;background:#ddd">
      <canvas id="mpC" style="display:block;width:100%;height:100%"></canvas>
      <svg width="44" height="44" viewBox="0 0 44 44" style="position:absolute;left:50%;top:50%;margin:-22px 0 0 -22px;pointer-events:none" aria-hidden="true"><circle cx="22" cy="22" r="9" fill="none" stroke="#fff" stroke-width="4"/><circle cx="22" cy="22" r="9" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12" stroke="#fff" stroke-width="4"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12" stroke="var(--accent)" stroke-width="2"/></svg>
      <div class="meta num" id="mpXY" style="position:absolute;left:8px;bottom:8px;background:var(--card);padding:4px 8px;border-radius:8px"></div>
      <div style="position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px"><button class="iconbtn" id="mpIn" aria-label="Inzoomen">+</button><button class="iconbtn" id="mpOut" aria-label="Uitzoomen">−</button></div>
    </div>
    <div class="meta" style="margin-top:6px">Zet het kruis precies op het meetpunt. Bron: PDOK luchtfoto (8 cm) en BRT-achtergrondkaart.</div>
    <div class="actions"><button class="btn ghost" id="mpX">Annuleer</button><button class="btn" id="mpOk">Gebruik dit punt</button></div>`, () => {
    const cv = $("#mpC"), box = $("#mpBox"), ctx = cv.getContext("2d"); let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio || 1), raf = 0;
    const draw = () => {
      raf = 0; if (!document.body.contains(cv)) { ro.disconnect(); freeCanvas(cv); return; }
      const r = box.getBoundingClientRect(); W = r.width; H = r.height;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#e8e4de"; ctx.fillRect(0, 0, W, H);
      TILE.draw(ctx, layer, cx, cy, res, W, H, { redraw: later, zres: res / dpr });
      if (typeof o.sigma === "number" && typeof o.x === "number") { const px = (o.x - cx) / res + W / 2, py = (cy - o.y) / res + H / 2; ctx.beginPath(); ctx.arc(px, py, Math.max(4, o.sigma / res), 0, 7); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]); }
      $("#mpXY").textContent = `X ${rdNum(cx)} · Y ${rdNum(cy)}`;
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const ro = new ResizeObserver(later);
    const ptr = new Map(); let pinch = null;
    box.addEventListener("pointerdown", e => { box.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), res }; } });
    box.addEventListener("pointermove", e => {
      if (!ptr.has(e.pointerId)) return; const prev = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 2 && pinch) { const [a, b] = [...ptr.values()]; res = Math.min(200, Math.max(0.01, pinch.res * pinch.d / Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])))); }
      else if (ptr.size === 1) { cx -= (e.clientX - prev[0]) * res; cy += (e.clientY - prev[1]) * res; }
      later();
    });
    const up = e => { ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null; };
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    box.addEventListener("wheel", e => { e.preventDefault(); res = Math.min(200, Math.max(0.01, res * (e.deltaY > 0 ? 1.25 : 0.8))); later(); }, { passive: false });
    $("#mpIn").onclick = () => { res = Math.max(0.01, res / 1.6); later(); };
    $("#mpOut").onclick = () => { res = Math.min(200, res * 1.6); later(); };
    $$("#mpL button").forEach(b => b.onclick = () => { layer = b.dataset.l; $$("#mpL button").forEach(x => x.classList.toggle("on", x === b)); later(); });
    $("#mpX").onclick = () => { closeSheet(); o.onCancel && o.onCancel(); };
    $("#mpOk").onclick = () => { const [lat, lng] = RD.toWgs(cx, cy); closeSheet(); o.onDone && o.onDone({ x: Math.round(cx * 100) / 100, y: Math.round(cy * 100) / 100, lat, lng, sigma: null, n: null, src: "luchtfoto", at: nowISO() }); };
    ro.observe(box); later();
    sheetCleanup.push(() => { ro.disconnect(); if (raf) cancelAnimationFrame(raf); raf = 1; freeCanvas(cv); TILE.clear(); });
  });
}

/* ---------- locatie bij een meting (meting-scherm) ---------- */
function locLine(l) {
  return `<span class="tx num"><b>X ${rdNum(l.x)} · Y ${rdNum(l.y)}</b><small>${locSrcName(l.src)}${l.sigma != null ? ` · σ ${rdNum(l.sigma)} m` : ""}${l.n > 1 ? ` · ${l.n} posities` : ""}${l.at ? " · " + dtShort(l.at) : ""}</small></span>`;
}
function measLocate(m, how, after) {
  const done = loc => { if (loc) { m.loc = loc; save(); toast("Locatie opgeslagen"); } after ? after() : render(); };
  if (how === "map") mapPick({ title: "Locatie " + m.name, x: m.loc && m.loc.x, y: m.loc && m.loc.y, sigma: m.loc && m.loc.sigma, onDone: done, onCancel: () => after ? after() : render() });
  else staticMeasure({ title: "Locatie " + m.name, onDone: done, onCancel: () => after ? after() : render() });
}
const _rMeting4 = rMeting;
rMeting = function () {
  _rMeting4();
  const m = M(view.id); if (!m || m.kind === "kd") return;
  const first = $("#main > .card"); if (!first) return;
  const div = document.createElement("div");
  div.innerHTML = `<div class="sec">Meetlocatie</div><div class="card">${m.loc ? `<div class="row" style="padding-top:0">${locLine(m.loc)}<button class="mini" id="locDel">Verwijder</button></div>` : `<div class="meta" style="margin-bottom:10px">Nog geen locatie. Een statische meting middelt de GPS-posities; een pin op de luchtfoto is vaak nauwkeuriger als het punt zichtbaar is.</div>`}
    <div class="grid2" style="margin-top:${m.loc ? 10 : 0}px"><button class="btn ghost" id="locS">${m.loc ? "Opnieuw meten" : "Statisch meten"}</button><button class="btn ghost" id="locM">Op luchtfoto</button></div></div>`;
  first.after(...div.childNodes);
  $("#locS").onclick = () => measLocate(m, "static");
  $("#locM").onclick = () => measLocate(m, "map");
  if ($("#locDel")) $("#locDel").onclick = () => { delete m.loc; save(); render(); };
};

/* ---------- einde werk: zelfde invoer als een nieuwe meting (R / M / ZB) ---------- */
departSheet = function () {
  const r = running(); if (!r) return;
  const k = dkey(new Date());
  const onP = segsOn(k).filter(s => s.pid === r.pid);
  const tot = onP.reduce((a, s) => a + segMins(s), 0), reis = onP.filter(s => s.kind === "reis").reduce((a, s) => a + segMins(s), 0);
  const linkedToday = S.notes.filter(n => n.pids.includes(r.pid) && dkey(n.created) === k).length;
  const ind = !!(P(r.pid) && P(r.pid).indirect), lm = mods().lm;
  const measToday = S.meas.filter(m => m.pids.includes(r.pid) && dkey(m.created) === k);
  const wantLoc = S.settings.departLoc !== false;
  openSheet(`<h3>Je verlaat ${esc(pnr(r.pid))}</h3>
    <p class="lead num">Vandaag hier ${dec(tot)} u${reis ? ` · incl. ${dec(reis)} reis` : ""}</p>
    ${measToday.length ? `<div class="notice" style="margin-top:12px">Vandaag al vastgelegd: <b>${measToday.map(m => esc(m.name)).join(", ")}</b></div>` : ""}
    <div class="${ind ? "hidden" : ""}"><div class="q">${measToday.length ? "Nog een meting verricht?" : "Meting verricht?"}</div>
    <div class="seg" id="dMv"><button data-v="1">Ja</button><button data-v="0" class="on">Nee</button></div>
    <div id="dMeas" class="hidden"></div>
    <button class="btn dash block hidden" id="dAdd" style="margin-top:10px">+ Nog een meting</button></div>
    ${linkedToday ? `<div class="notice" style="margin-top:12px"><b>${linkedToday} notitie${linkedToday > 1 ? "s" : ""}</b> vandaag bij deze werkorder gemaakt.</div>` : ""}
    <button class="btn ghost block" id="dNote" style="margin-top:12px">${I.cam} Nog iets noteren of fotograferen</button>
    <div class="actions" style="flex-direction:column"><button class="btn" id="dGo">Vertrek naar volgend project</button><button class="btn ghost" id="dEnd">Einde werkdag (geen reistijd)</button></div>`, () => {
    let did = false; const rows = [];
    const taken = i => rows.filter(x => x.i !== i).map(x => x.name);
    const nameFor = (row) => { if (!lm) return ""; const base = woCode(r.pid) + (row.type === "R" ? "R" : "M") + yymmdd() + (row.type === "ZB" ? "ZB" : ""); let n = base, j = 2; const used = taken(row.i); while (S.meas.some(m => m.name === n) || used.includes(n)) n = base + "-" + j++; row.dup = n !== base; return n; };
    const addRow = () => {
      const row = { i: rows.length, type: "M", st: 1, edited: false, name: "", loc: wantLoc }; rows.push(row); const i = row.i;
      const div = document.createElement("div"); div.className = "card"; div.style.cssText = "margin:12px 0 0;padding:12px";
      div.innerHTML = `${lm ? `<label class="l" style="margin-top:0">Type meting</label><div class="seg" style="--n:3" data-ty="${i}"><button data-t="R">R · revisie</button><button data-t="M" class="on">M · meting</button><button data-t="ZB">ZB · zakbaken</button></div>` : ""}
        <label class="l" ${lm ? "" : 'style="margin-top:0"'} for="dN${i}">Naam</label><input type="text" id="dN${i}" autocapitalize="characters" ${lm ? "" : 'placeholder="bijv. Bestaande toestand plein"'}><div class="meta" id="dNh${i}" style="margin-top:4px"></div>
        <div class="q" style="font-size:14px">Status</div><div class="seg" data-st="${i}"><button data-s="1" class="on">Gemeten</button><button data-s="2">Geëxporteerd</button></div>
        <label class="check" style="margin-top:6px"><input type="checkbox" id="dL${i}" ${row.loc ? "checked" : ""}> Locatie vastleggen (statische meting)</label>`;
      $("#dMeas").appendChild(div);
      const setName = () => { if (row.edited) return; row.name = nameFor(row); $("#dN" + i).value = row.name; $("#dNh" + i).textContent = lm ? (row.dup ? "Deze naam bestond al: achtervoegsel toegevoegd, pas gerust aan." : "Werknummer + type + datum van vandaag. Pas aan als dat nodig is.") : ""; };
      setName();
      $("#dN" + i).addEventListener("input", e => { row.edited = true; row.name = e.target.value; });
      div.querySelectorAll(`[data-ty] button`).forEach(b => b.onclick = () => { row.type = b.dataset.t; row.edited = false; div.querySelectorAll(`[data-ty] button`).forEach(x => x.classList.toggle("on", x === b)); setName(); });
      div.querySelectorAll(`[data-st] button`).forEach(b => b.onclick = () => { row.st = +b.dataset.s; div.querySelectorAll(`[data-st] button`).forEach(x => x.classList.toggle("on", x === b)); });
      $("#dL" + i).onchange = e => { row.loc = e.target.checked; S.settings.departLoc = row.loc; };
    };
    addRow();
    $("#dAdd").onclick = addRow;
    $$("#dMv button").forEach(b => b.onclick = () => { did = b.dataset.v === "1"; $$("#dMv button").forEach(x => x.classList.toggle("on", x === b)); $("#dMeas").classList.toggle("hidden", !did); $("#dAdd").classList.toggle("hidden", !did); });
    const commit = travel => {
      const at = nowISO(), toLocate = [];
      if (did) rows.forEach(row => {
        const name = ($("#dN" + row.i).value || "").trim(); if (!name) return;
        const m = { id: uid("m"), name, pids: [r.pid], steps: { gemeten: at, export: row.st >= 2 ? at : null, verwerkt: null, verzonden: null, projectmap: null }, created: at };
        S.meas.push(m); if (row.loc) toLocate.push(m);
      });
      const from = r.pid; stopRunning(at);
      S.travel = travel ? { since: at, fromPid: from } : null;
      save(); closeSheet(); go("vandaag", null, false);
      const msg = travel ? "Goede reis – reistijd loopt" : "Werkdag afgesloten";
      const next = () => { const m = toLocate.shift(); if (!m) { render(); return toast(msg); } staticMeasure({ title: "Locatie " + m.name, sub: toLocate.length ? `Daarna nog ${toLocate.length} meting${toLocate.length > 1 ? "en" : ""}.` : "", onDone: loc => { m.loc = loc; save(); next(); }, onCancel: next }); };
      if (toLocate.length) next(); else toast(msg);
    };
    $("#dGo").onclick = () => commit(true);
    $("#dEnd").onclick = () => commit(false);
    $("#dNote").onclick = () => { closeSheet(); noteSheet(newNote({ pids: [r.pid] }), { after: departSheet }); };
  });
};

/* ---------- weer per uur ---------- */
async function hourlyWeather(lat, lng, day) {
  const q = `latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&hourly=temperature_2m,precipitation,wind_speed_10m,weather_code&wind_speed_unit=ms&timezone=Europe%2FAmsterdam&start_date=${day}&end_date=${day}`;
  for (const host of ["https://api.open-meteo.com/v1/forecast", "https://archive-api.open-meteo.com/v1/archive"]) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(`${host}?${q}`, { signal: ctl.signal }); clearTimeout(tm);
      if (!r.ok) continue; const h = (await r.json()).hourly; if (!h || !h.time) continue;
      return h.time.map((t, i) => ({ h: +t.slice(11, 13), temp: h.temperature_2m[i], neerslag: h.precipitation[i], bft: BFT(h.wind_speed_10m[i] ?? 0), oms: h.weather_code[i] == null ? "" : WMO(h.weather_code[i]) })).filter(x => x.temp != null);
    } catch (e) { }
  }
  return null;
}

/* ---------- PDF (pagina's als JPEG) ---------- */
/* canvas → JPEG-bytes; daarna het canvas vrijgeven (iPhone: canvasgeheugen is krap en wordt anders pas laat opgeruimd) */
async function canvasJpg(c, q = 0.9) {
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", q));
  const u = new Uint8Array(await b.arrayBuffer()); freeCanvas(c); return u;
}
function freeCanvas(c) { try { c.width = 0; c.height = 0; } catch (e) { } }
async function pdfFromCanvases(pages) { // pages: [{canvas, w, h}] of [{jpg, pw, ph, w, h}]; w/h in pt
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = x => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push(`\nendobj\n`); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  for (let i = 0; i < n; i++) {
    const p = pages[i], pn = 3 + i * 3;
    const jpg = p.jpg || await canvasJpg(p.canvas), pw = p.pw || p.canvas.width, ph = p.ph || p.canvas.height;
    const cs = `q ${p.w} 0 0 ${p.h} 0 0 cm /Im0 Do Q`;
    obj(pn, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /XObject << /Im0 ${pn + 2} 0 R >> >> /Contents ${pn + 1} 0 R >>`));
    obj(pn + 1, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(pn + 2, () => { push(`<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph}/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push("\nendstream"); });
  }
  const xref = len, total = 3 + n * 3;
  push(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

/* ---------- kaart-PDF ---------- */
/* set: { title, sub, style: "app"|"aw", layer, dpi, weer, items:[{nr,label,wo,at,x,y,lat,lng,sigma,n,src,ok,vg,info,opm}], cols } */
const LOCSTYLE = {
  app: { band: "#2B2724", line: "#C4532B", pin: "#C4532B", head: "#2B2724", font: 'Nunito, system-ui, -apple-system, "Segoe UI", sans-serif', brand: "Veldwerk", th: "#F0E9E1", thInk: "#2B2724" },
  aw: { band: "#014983", line: "#76B729", pin: "#014983", head: "#014983", font: "Arial, Helvetica, sans-serif", brand: "AW Kwaliteitsdienst", th: "#014983", thInk: "#FFFFFF" }
};
async function locPdf(set) {
  const st = LOCSTYLE[set.style || "app"], ppm = (set.dpi || 150) / 25.4; // pixels per mm
  const mk = (wmm, hmm) => { const c = document.createElement("canvas"); c.width = Math.round(wmm * ppm); c.height = Math.round(hmm * ppm); const x = c.getContext("2d"); x.scale(ppm, ppm); x.fillStyle = "#fff"; x.fillRect(0, 0, wmm, hmm); return { c, x, w: wmm * 72 / 25.4, h: hmm * 72 / 25.4 }; };
  const font = (x, sz, w) => { x.font = `${w || 400} ${sz}px ${st.font}`; };
  const head = (x, W, title, sub) => {
    x.fillStyle = st.band; x.fillRect(0, 0, W, 16); x.fillStyle = st.line; x.fillRect(0, 16, W, 1.2);
    font(x, 4.2, 700); const bw = x.measureText(st.brand).width + 8;
    x.fillStyle = "#fff"; font(x, 6.2, 700); x.textBaseline = "middle"; x.fillText(clip(x, title, W - 20 - bw), 10, 6.6);
    font(x, 3.4, 400); x.fillText(clip(x, sub || "", W - 20 - bw), 10, 12); x.textAlign = "right"; font(x, 4.2, 700); x.fillText(st.brand, W - 10, 8); x.textAlign = "left";
  };
  const foot = (x, W, H, txt, pg) => { x.fillStyle = "#666"; font(x, 2.6); x.textBaseline = "alphabetic"; x.fillText(txt, 10, H - 6); x.textAlign = "right"; x.fillText(pg, W - 10, H - 6); x.textAlign = "left"; };
  const items = set.items, pages = [];
  /* blad 1: overzichtskaart, A4 liggend */
  if (items.length) {
  const P1 = mk(297, 210), x = P1.x, MX = 10, MY = 22, MW = 205, MH = 170; P1.kind = "kaart";
  head(x, 297, set.title, set.sub);
  let bx = [Infinity, Infinity, -Infinity, -Infinity];
  items.forEach(i => { bx = [Math.min(bx[0], i.x), Math.min(bx[1], i.y), Math.max(bx[2], i.x), Math.max(bx[3], i.y)]; });
  const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
  const span = Math.max(60, (bx[2] - bx[0]) * 1.45, (bx[3] - bx[1]) * 1.45 * MW / MH);
  const mpp = span / (MW * ppm); // meter per pixel
  const scaleN = mpp * ppm * 1000; // 1 : N
  const mc = document.createElement("canvas"); mc.width = Math.round(MW * ppm); mc.height = Math.round(MH * ppm);
  const m = mc.getContext("2d"); m.fillStyle = "#e8e4de"; m.fillRect(0, 0, mc.width, mc.height);
  let missing = 0;
  const lay = set.layer || "luchtfoto";
  if (lay === "luchtfoto" || lay === "gecombineerd") missing += await TILE.draw(m, "luchtfoto", cx, cy, mpp, mc.width, mc.height, { wait: 15000 });
  if (lay === "kaart") missing += await TILE.draw(m, "kaart", cx, cy, mpp, mc.width, mc.height, { wait: 15000 });
  if (lay === "gecombineerd") { m.globalAlpha = 0.38; await TILE.draw(m, "kaart", cx, cy, mpp, mc.width, mc.height, { wait: 15000 }); m.globalAlpha = 1; }
  // punten
  const toPx = i => [(i.x - cx) / mpp + mc.width / 2, (cy - i.y) / mpp + mc.height / 2];
  const pr = 3.1 * ppm;
  m.textBaseline = "middle";
  for (const i of items) {
    const [px, py] = toPx(i), col = i.ok === false ? "#B3261E" : i.ok === true ? "#2E7D32" : st.pin;
    if (i.sigma && i.sigma / mpp > pr) { m.beginPath(); m.arc(px, py, i.sigma / mpp, 0, 7); m.fillStyle = "rgba(255,255,255,.18)"; m.fill(); m.strokeStyle = "rgba(255,255,255,.95)"; m.lineWidth = 0.35 * ppm; m.setLineDash([1.2 * ppm, 0.9 * ppm]); m.stroke(); m.setLineDash([]); }
  }
  for (const i of items) {
    const [px, py] = toPx(i), col = i.ok === false ? "#B3261E" : i.ok === true ? "#2E7D32" : st.pin;
    m.beginPath(); m.arc(px, py, pr, 0, 7); m.fillStyle = col; m.fill(); m.lineWidth = 0.6 * ppm; m.strokeStyle = "#fff"; m.stroke();
    m.fillStyle = "#fff"; m.font = `700 ${(String(i.nr).length > 2 ? 2.4 : 3) * ppm}px ${st.font}`; m.textAlign = "center"; m.fillText(String(i.nr), px, py + 0.15 * ppm);
    if (i.hasPhoto) { const cx2 = px + pr * 0.85, cy2 = py - pr * 0.85, u = ppm; m.beginPath(); m.arc(cx2, cy2, 1.7 * u, 0, 7); m.fillStyle = "#fff"; m.fill(); m.fillStyle = "#1d1d1d"; m.fillRect(cx2 - 1.05 * u, cy2 - 0.55 * u, 2.1 * u, 1.4 * u); m.fillRect(cx2 - 0.4 * u, cy2 - 0.85 * u, 0.8 * u, 0.4 * u); m.beginPath(); m.arc(cx2, cy2 + 0.15 * u, 0.45 * u, 0, 7); m.fillStyle = "#fff"; m.fill(); }
    if (items.length <= 40 && i.label) { m.textAlign = "left"; m.font = `700 ${2.5 * ppm}px ${st.font}`; m.lineWidth = 0.9 * ppm; m.strokeStyle = "rgba(255,255,255,.92)"; m.lineJoin = "round"; const lw = m.measureText(i.label).width, left = px + pr + 1 * ppm + lw > mc.width - 2 * ppm, lx = left ? px - pr - 1 * ppm - lw : px + pr + 1 * ppm; m.strokeText(i.label, lx, py); m.fillStyle = "#1d1d1d"; m.fillText(i.label, lx, py); }
  }
  // schaalbalk + noordpijl
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(f => f * p).filter(f => f <= v).pop(); };
  const barM = nice(span / 5), barPx = barM / mpp;
  m.fillStyle = "rgba(255,255,255,.9)"; m.fillRect(3 * ppm, mc.height - 11 * ppm, barPx + 6 * ppm, 8 * ppm);
  m.fillStyle = "#1d1d1d"; m.fillRect(6 * ppm, mc.height - 6 * ppm, barPx / 2, 1.2 * ppm); m.strokeStyle = "#1d1d1d"; m.lineWidth = 0.3 * ppm; m.strokeRect(6 * ppm, mc.height - 6 * ppm, barPx, 1.2 * ppm);
  m.font = `400 ${2.4 * ppm}px ${st.font}`; m.textAlign = "left"; m.fillText("0", 5.4 * ppm, mc.height - 8.4 * ppm); m.textAlign = "right"; m.fillText(barM + " m", 6 * ppm + barPx + 2 * ppm, mc.height - 8.4 * ppm);
  const nx = mc.width - 9 * ppm, ny = 6 * ppm;
  m.fillStyle = "rgba(255,255,255,.9)"; m.beginPath(); m.arc(nx, ny + 4 * ppm, 5 * ppm, 0, 7); m.fill();
  m.fillStyle = "#1d1d1d"; m.beginPath(); m.moveTo(nx, ny + 0.5 * ppm); m.lineTo(nx + 2.2 * ppm, ny + 6 * ppm); m.lineTo(nx, ny + 4.8 * ppm); m.lineTo(nx - 2.2 * ppm, ny + 6 * ppm); m.closePath(); m.fill();
  m.textAlign = "center"; m.font = `700 ${2.3 * ppm}px ${st.font}`; m.fillText("N", nx, ny + 7.6 * ppm);
  if (missing) { m.textAlign = "center"; m.fillStyle = "rgba(255,255,255,.85)"; m.fillRect(mc.width / 2 - 60 * ppm, 3 * ppm, 120 * ppm, 6 * ppm); m.fillStyle = "#B3261E"; m.font = `700 ${2.6 * ppm}px ${st.font}`; m.fillText(`${missing} kaarttegel${missing > 1 ? "s" : ""} niet geladen (geen internet?)`, mc.width / 2, 6 * ppm); }
  x.drawImage(mc, MX, MY, MW, MH); freeCanvas(mc); TILE.clear(); x.strokeStyle = "#999"; x.lineWidth = 0.25; x.strokeRect(MX, MY, MW, MH);
  // legenda rechts
  const LX = MX + MW + 6, LW = 297 - LX - 10;
  x.fillStyle = st.head; font(x, 3.8, 700); x.textBaseline = "alphabetic"; x.fillText("Meetlocaties", LX, MY + 4);
  font(x, 2.7); x.fillStyle = "#555"; x.fillText(`${items.length} punt${items.length === 1 ? "" : "en"} · schaal 1:${Math.round(scaleN / 50) * 50 >= 1000 ? (Math.round(scaleN / 50) * 50).toLocaleString("nl-NL") : Math.round(scaleN)}`, LX, MY + 9);
  let ly = MY + 15; const maxL = Math.floor((MH - 18) / 6.2);
  items.slice(0, maxL).forEach(i => {
    const col = i.ok === false ? "#B3261E" : i.ok === true ? "#2E7D32" : st.pin;
    x.beginPath(); x.arc(LX + 2.3, ly - 1, 2.3, 0, 7); x.fillStyle = col; x.fill();
    x.fillStyle = "#fff"; font(x, String(i.nr).length > 2 ? 1.8 : 2.3, 700); x.textAlign = "center"; x.fillText(String(i.nr), LX + 2.3, ly - 0.2); x.textAlign = "left";
    x.fillStyle = "#1d1d1d"; font(x, 2.7, 700); x.fillText(clip(x, i.label || "", LW - 7), LX + 6.5, ly - 0.6);
    x.fillStyle = "#666"; font(x, 2.3); x.fillText(clip(x, [i.at ? hm(new Date(i.at)) : "", i.info || "", i.sigma != null ? "σ " + rdNum(i.sigma) + " m" : locSrcName(i.src)].filter(Boolean).join(" · "), LW - 7), LX + 6.5, ly + 2.6);
    ly += 6.2;
  });
  if (items.length > maxL) { x.fillStyle = "#666"; font(x, 2.5); x.fillText(`+ ${items.length - maxL} meer, zie coördinatenlijst`, LX, ly); }
  const bron = { luchtfoto: "PDOK Luchtfoto Actueel ortho HR", kaart: "PDOK BRT-Achtergrondkaart", gecombineerd: "PDOK Luchtfoto + BRT-Achtergrondkaart" }[lay];

  pages.push(P1);
  }
  /* blad 2+: coördinaten en weer, A4 staand */
  const cols = set.cols || [["nr", 8, i => i.nr], ["Meting", 40, i => i.label], ["Werknr.", 22, i => i.wo || ""], ["Tijd", 11, i => i.at ? hm(new Date(i.at)) : ""], ["X (RD)", 21, i => rdNum(i.x), 1], ["Y (RD)", 21, i => rdNum(i.y), 1], ["σ m", 10, i => i.sigma != null ? rdNum(i.sigma) : "", 1], ["n", 8, i => i.n || "", 1], ["Bron", 19, i => locSrcName(i.src)]];
  const tw = cols.reduce((t, c) => t + c[1], 0), TX = (210 - tw) / 2;
  let P = null, y = 0, pg = 0;
  const newPage = (kind) => { P = mk(210, 297); P.kind = kind || "coord"; pages.push(P); pg++; head(P.x, 210, set.title, set.sub); y = 26; };
  const thead = () => { const x = P.x; x.fillStyle = st.th; x.fillRect(TX, y, tw, 6); x.fillStyle = st.thInk; font(x, 2.6, 700); x.textBaseline = "middle"; let cx = TX; cols.forEach(c => { if (c[3]) { x.textAlign = "right"; x.fillText(c[0], cx + c[1] - 1.5, y + 3); } else { x.textAlign = "left"; x.fillText(c[0], cx + 1.5, y + 3); } cx += c[1]; }); x.textAlign = "left"; y += 6; };
  const section = t => { const x = P.x; x.fillStyle = st.head; font(x, 4, 700); x.textBaseline = "alphabetic"; x.fillText(t, TX, y + 4); x.fillStyle = st.line; x.fillRect(TX, y + 5.5, tw, 0.5); y += 9; };
  if (items.length) { newPage(); section("Coördinaten (RD New, EPSG:28992)"); thead(); }
  items.forEach((i, k) => {
    if (y > 270) { newPage(); section("Coördinaten (vervolg)"); thead(); }
    const x = P.x; if (k % 2) { x.fillStyle = "#F4F4F4"; x.fillRect(TX, y, tw, 5.4); }
    if (i.ok === false) { x.fillStyle = "#FBE3E1"; x.fillRect(TX, y, tw, 5.4); }
    x.fillStyle = "#1d1d1d"; font(x, 2.6); x.textBaseline = "middle"; let cx = TX;
    cols.forEach(c => { const v = String(c[2](i) ?? ""); if (c[3]) { x.textAlign = "right"; x.fillText(v, cx + c[1] - 1.5, y + 2.7); } else { x.textAlign = "left"; x.fillText(clip(x, v, c[1] - 2.5), cx + 1.5, y + 2.7); } cx += c[1]; });
    x.textAlign = "left"; y += 5.4;
  });
  if (set.weer) {
    for (const w of set.weer) {
      const need = 12 + 6 + w.rows.length * 5.4;
      if (!P || y + need > 280) newPage(); else y += 8;
      section(`Weer ${w.titel}`);
      const x = P.x;
      if (!w.rows.length) { font(x, 2.8); x.fillStyle = "#666"; x.textBaseline = "alphabetic"; x.fillText("Weergegevens niet beschikbaar (geen verbinding met Open-Meteo).", TX, y + 3); y += 6; continue; }
      const wc = [["Uur", 18], ["Temp.", 18, 1], ["Neerslag", 22, 1], ["Wind", 16, 1], ["Omschrijving", 46], ["Metingen", tw - 120]];
      x.fillStyle = st.th; x.fillRect(TX, y, tw, 6); x.fillStyle = st.thInk; font(x, 2.6, 700); x.textBaseline = "middle";
      let cx = TX; wc.forEach(c => { x.textAlign = c[2] ? "right" : "left"; x.fillText(c[0], c[2] ? cx + c[1] - 1.5 : cx + 1.5, y + 3); cx += c[1]; }); y += 6;
      w.rows.forEach((r, k) => {
        if (r.meet) { x.fillStyle = set.style === "aw" ? "#E3F3D3" : "#FBE7DD"; x.fillRect(TX, y, tw, 5.4); } else if (k % 2) { x.fillStyle = "#F4F4F4"; x.fillRect(TX, y, tw, 5.4); }
        x.fillStyle = "#1d1d1d"; font(x, 2.6, r.meet ? 700 : 400);
        const vals = [`${pad(r.h)}:00`, rdNum(r.temp, 1) + " °C", rdNum(r.neerslag, 1) + " mm", r.bft + " bft", r.oms, r.meet || ""];
        let cx = TX; wc.forEach((c, j) => { x.textAlign = c[2] ? "right" : "left"; x.fillText(clip(x, vals[j], c[1] - 2.5), c[2] ? cx + c[1] - 1.5 : cx + 1.5, y + 2.7); cx += c[1]; });
        x.textAlign = "left"; y += 5.4;
      });
      font(x, 2.3); x.fillStyle = "#666"; x.textBaseline = "alphabetic"; x.fillText(`Bron: Open-Meteo (KNMI/DWD-modellen), uurwaarden op ${w.plaats}. Gemarkeerd: uren met een meting.`, TX, y + 4); y += 6;
    }
  }
  /* fotobladen: 6 per A4, bijschrift op de foto */
  const fotos = set.photos || [];
  /* elk blad meteen naar JPEG en het canvas vrijgeven: zo staat er nooit meer dan één fotoblad in het geheugen (iPhone) */
  const total = pages.length + Math.ceil(fotos.length / 6), done = [];
  const fin = async p => {
    const i = done.length, pg = `blad ${i + 1} van ${total}`;
    if (p.kind === "kaart") foot(p.x, 297, 210, `Achtergrond: ${{ luchtfoto: "PDOK Luchtfoto Actueel ortho HR", kaart: "PDOK BRT-Achtergrondkaart", gecombineerd: "PDOK Luchtfoto + BRT-Achtergrondkaart" }[set.layer || "luchtfoto"]} · coördinaten RD New (EPSG:28992), bepaald met telefoon-GPS (gemiddeld) of op de luchtfoto · gemaakt ${dtShort(nowISO())}`, pg);
    else if (p.kind === "foto") foot(p.x, 210, 297, `Nummer op de foto = nummer op de kaart · originele foto's in de map Fotos · gemaakt ${dtShort(nowISO())}`, pg);
    else foot(p.x, 210, 297, `RD-coördinaten: benadering van de officiële transformatie (enkele dm), ruim binnen de GPS-nauwkeurigheid · gemaakt ${dtShort(nowISO())}`, pg);
    const pw = p.c.width, ph = p.c.height;
    done.push({ jpg: await canvasJpg(p.c), pw, ph, w: p.w, h: p.h });
  };
  for (const p of pages) await fin(p);
  for (let f = 0; f < fotos.length; f += 6) {
    const F = mk(210, 297); F.kind = "foto";
    head(F.x, 210, set.photoTitle || "Foto's", set.sub);
    const cw = 92, ch = 83, gx = (210 - 2 * cw) / 3, y0 = 24;
    /* eerst alle bijschriften van dit blad bepalen: één balkhoogte per blad, zodat alles gelijk staat */
    const cells = [];
    for (let j = 0; j < 6 && f + j < fotos.length; j++) {
      const e = fotos[f + j]; let rec = null; try { rec = await DB.photoGet(e.id); } catch (er) { }
      const [l1, l2] = e.cap(rec); font(F.x, 2.9, 700); const w1 = wrap(F.x, l1, cw - 4); font(F.x, 2.5); const w2 = wrap(F.x, l2, cw - 4);
      cells.push({ e, rec, w1, w2 });
    }
    const bh = Math.max(...cells.map(c => 2.2 + c.w1.length * 3.5 + c.w2.length * 3.1)), boxH = ch - bh;
    for (let j = 0; j < 6 && f + j < fotos.length; j++) {
      const e = fotos[f + j], bx0 = gx + (j % 2) * (cw + gx), by0 = y0 + Math.floor(j / 2) * (ch + 5);
      const x = F.x, { rec, w1, w2 } = cells[j];
      let img = null; try { if (rec) img = await createImageBitmap(rec.blob); } catch (er) { }
      x.fillStyle = "#F2F2F2"; x.fillRect(bx0, by0, cw, boxH);
      let ix = bx0, iy = by0, iw = cw, ih = boxH;
      if (img) { const r = Math.min(cw / img.width, boxH / img.height); iw = img.width * r; ih = img.height * r; ix = bx0 + (cw - iw) / 2; iy = by0 + (boxH - ih) / 2; x.drawImage(img, ix, iy, iw, ih); img.close && img.close(); }
      else { x.fillStyle = "#999"; font(x, 3); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("foto niet gevonden", bx0 + cw / 2, by0 + boxH / 2); x.textAlign = "left"; }
      x.fillStyle = set.style === "aw" ? "#014983" : "#2B2724"; x.fillRect(bx0, by0 + boxH, cw, bh);
      x.fillStyle = "#fff"; x.textBaseline = "alphabetic"; let ty = by0 + boxH + 3.6;
      font(x, 2.9, 700); w1.forEach(t => { x.fillText(t, bx0 + 2, ty); ty += 3.5; });
      font(x, 2.5); w2.forEach(t => { x.fillText(t, bx0 + 2, ty - 0.3); ty += 3.1; });
      if (e.pin != null) {
        const col = e.ok === false ? "#B3261E" : e.ok === true ? "#2E7D32" : st.pin, px = ix + 5.5, py = iy + 5.5;
        x.beginPath(); x.arc(px, py, 3.6, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 0.6; x.strokeStyle = "#fff"; x.stroke();
        x.fillStyle = "#fff"; font(x, String(e.pin).length > 2 ? 2.4 : 3, 700); x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(e.pin), px, py + 0.15); x.textAlign = "left";
      }
    }
    await fin(F);
  }
  return pdfFromCanvases(done);
}
function wrap(x, s, w) {
  const out = []; let cur = "";
  for (const word of String(s || "").split(" ")) { const t = cur ? cur + " " + word : word; if (x.measureText(t).width <= w || !cur) cur = t; else { out.push(cur); cur = word; } }
  if (cur) out.push(cur); return out.length ? out.map(l => clip(x, l, w)) : [""];
}
function clip(x, s, w) { s = String(s || ""); if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; }

/* weer per dag voor een set punten (uurwaarden van een uur vóór de eerste tot een uur na de laatste meting) */
async function weerVoor(items) {
  const byDay = {};
  items.filter(i => i.at).forEach(i => (byDay[dkey(i.at)] = byDay[dkey(i.at)] || []).push(i));
  const out = [];
  for (const [d, list] of Object.entries(byDay).sort()) {
    const lat = list.reduce((t, i) => t + i.lat, 0) / list.length, lng = list.reduce((t, i) => t + i.lng, 0) / list.length;
    const hs = list.map(i => new Date(i.at).getHours()), h0 = Math.max(0, Math.min(...hs) - 1), h1 = Math.min(23, Math.max(...hs) + 1);
    const all = await hourlyWeather(lat, lng, d);
    const rows = (all || []).filter(r => r.h >= h0 && r.h <= h1).map(r => Object.assign(r, { meet: list.filter(i => new Date(i.at).getHours() === r.h).map(i => i.nr).join(", ") }));
    const dt = fromKey(d);
    out.push({ titel: `${DAYS[dt.getDay()]} ${dt.getDate()}-${dt.getMonth() + 1}-${dt.getFullYear()} · ${pad(h0)}:00–${pad(h1)}:59`, plaats: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, rows });
  }
  return out;
}

/* ---------- CSV en DXF in RD ---------- */
function locCsv(items, extraCols) {
  const ex = extraCols || [];
  const head = ["nr", "meting", "werknummer", "datum", "tijd", "x", "y", "sigma_m", "n", "bron", ...ex.map(c => c[0]), "notitie"];
  const num = (v, d) => typeof v === "number" && isFinite(v) ? v.toFixed(d).replace(".", ",") : "";
  const rows = items.map(i => { const d = i.at ? new Date(i.at) : null; return [i.nr, i.label, i.wo || "", d ? `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}` : "", d ? hm(d) : "", num(i.x, 2), num(i.y, 2), num(i.sigma, 1), i.n || "", i.src || "", ...ex.map(c => c[1](i) ?? ""), i.opm || ""]; });
  return "﻿" + [head, ...rows].map(r => r.map(c => { const s = String(c ?? ""); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(";")).join("\r\n");
}
function locDxf(items) {
  const L = ["VW_PUNT", "VW_NR", "VW_METING", "VW_SIGMA"], col = { VW_PUNT: 1, VW_NR: 7, VW_METING: 3, VW_SIGMA: 8 };
  const asc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7E]/g, "?");
  const f = v => v.toFixed(3);
  let xs = items.map(i => i.x), ys = items.map(i => i.y);
  const e = [];
  for (const i of items) {
    e.push("0", "POINT", "8", "VW_PUNT", "10", f(i.x), "20", f(i.y), "30", "0.0");
    e.push("0", "TEXT", "8", "VW_NR", "10", f(i.x + 0.4), "20", f(i.y + 0.4), "30", "0.0", "40", "0.5", "1", asc(i.nr));
    e.push("0", "TEXT", "8", "VW_METING", "10", f(i.x + 0.4), "20", f(i.y - 0.5), "30", "0.0", "40", "0.3", "1", asc(`${i.label}${i.at ? " " + hm(new Date(i.at)) : ""}`));
    if (i.sigma) e.push("0", "CIRCLE", "8", "VW_SIGMA", "10", f(i.x), "20", f(i.y), "30", "0.0", "40", f(i.sigma));
  }
  const ext = items.length ? [Math.min(...xs) - 5, Math.min(...ys) - 5, Math.max(...xs) + 5, Math.max(...ys) + 5] : [0, 0, 1, 1];
  const out = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "9", "$INSUNITS", "70", "6", "9", "$EXTMIN", "10", f(ext[0]), "20", f(ext[1]), "30", "0.0", "9", "$EXTMAX", "10", f(ext[2]), "20", f(ext[3]), "30", "0.0", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(L.length), ...L.flatMap(l => ["0", "LAYER", "2", l, "70", "0", "62", String(col[l]), "6", "CONTINUOUS"]), "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES", ...e, "0", "ENDSEC", "0", "EOF"];
  return out.join("\r\n") + "\r\n";
}
/* alle bestanden voor een set: [{path, data}] */
async function locFiles(set, base, o) {
  const files = [];
  if (!set.items.length && !(set.photos || []).length) return files;
  set.layer = o.layer || "luchtfoto"; set.dpi = o.dpi || 150;
  if (o.weer && set.items.length) set.weer = await weerVoor(set.items);
  if (o.pdf !== false) files.push({ path: `${base}_${(set.photos || []).length ? "kaart-en-fotos" : "kaart"}.pdf`, data: await locPdf(set) });
  if (set.items.length && (o.coord === "csv" || o.coord === "beide")) files.push({ path: `${base}_RD.csv`, data: locCsv(set.items, set.csvCols) });
  if (set.items.length && (o.coord === "dxf" || o.coord === "beide")) files.push({ path: `${base}_RD.dxf`, data: locDxf(set.items) });
  return files;
}
/* gekozen export-opties (onthouden) */
const locOpts = () => Object.assign({ layer: "luchtfoto", dpi: 150, coord: "beide", weer: true }, S.settings.locExport || {});
function locOptsHtml(pre) {
  const o = locOpts(), id = pre || "lo";
  return `<div id="${id}Box" style="padding:4px 0 10px">
    <div class="seg" style="--n:3" id="${id}L">${[["luchtfoto", "Luchtfoto"], ["kaart", "Kaart"], ["gecombineerd", "Gecombineerd"]].map(([v, l]) => `<button data-v="${v}" class="${o.layer === v ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="pair" style="margin-top:8px"><div><div class="meta" style="margin-bottom:4px">Kwaliteit kaart</div><div class="seg" id="${id}Q"><button data-v="150" class="${o.dpi === 150 ? "on" : ""}">Scherm</button><button data-v="300" class="${o.dpi === 300 ? "on" : ""}">Print</button></div></div>
    <div><div class="meta" style="margin-bottom:4px">Coördinaten RD</div><div class="seg" style="--n:3" id="${id}C">${[["csv", "CSV"], ["dxf", "DXF"], ["beide", "Beide"]].map(([v, l]) => `<button data-v="${v}" class="${o.coord === v ? "on" : ""}">${l}</button>`).join("")}</div></div></div>
    <label class="check"><input type="checkbox" id="${id}W" ${o.weer ? "checked" : ""}> Weer per uur bijvoegen</label></div>`;
}
function locOptsMount(pre) {
  const id = pre || "lo", o = locOpts();
  const segs = { L: "layer", Q: "dpi", C: "coord" };
  for (const [s, key] of Object.entries(segs)) $$(`#${id}${s} button`).forEach(b => b.onclick = () => { o[key] = key === "dpi" ? +b.dataset.v : b.dataset.v; $$(`#${id}${s} button`).forEach(x => x.classList.toggle("on", x === b)); S.settings.locExport = o; });
  $(`#${id}W`).onchange = e => { o.weer = e.target.checked; S.settings.locExport = o; };
}

/* ---------- algemene export: meetlocaties van de metingen ---------- */
function measLocSet(o) {
  const list = S.meas.filter(m => m.kind !== "kd" && m.loc && (!o.pid || m.pids.includes(o.pid)) && inRange(m.loc.at || m.steps.gemeten || m.created, o))
    .sort((a, b) => (a.loc.at || "").localeCompare(b.loc.at || ""));
  const items = list.map((m, i) => Object.assign({}, m.loc, { nr: i + 1, label: m.name, wo: m.pids.map(woCode).join(" + "), at: m.loc.at || m.steps.gemeten, opm: "" }));
  const days = [...new Set(items.map(i => dkey(i.at)))].sort();
  const per = days.length === 1 ? (() => { const d = fromKey(days[0]); return `${DAYS[d.getDay()]} ${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`; })() : days.length ? `${days[0].split("-").reverse().join("-")} t/m ${days[days.length - 1].split("-").reverse().join("-")}` : "";
  return { title: "Meetlocaties", sub: `${o.pid ? pnr(o.pid) + " · " : ""}${per} · ${items.length} meetlocatie${items.length === 1 ? "" : "s"}`, style: "app", items };
}
const _exportSheet4 = exportSheet;
exportSheet = function (pre = {}) {
  _exportSheet4(pre);
  const box = $("#xT") && $("#xT").closest(".card"); if (!box) return;
  const n = S.meas.filter(m => m.kind !== "kd" && m.loc).length;
  const lab = document.createElement("label"); lab.className = "row check"; lab.style.margin = "0";
  lab.innerHTML = `<input type="checkbox" id="xL" ${!pre.only && n ? "checked" : ""}><span class="tx"><b>Meetlocaties</b><small>Overzichtskaart (PDF) en coördinaten in RD${n ? "" : " · nog geen metingen met locatie"}</small></span>`;
  box.appendChild(lab);
  const opt = document.createElement("div"); opt.innerHTML = locOptsHtml("xl"); opt.className = lab.querySelector("input").checked ? "" : "hidden"; box.appendChild(opt);
  locOptsMount("xl");
  $("#xL").onchange = e => opt.classList.toggle("hidden", !e.target.checked);
  // knop opnieuw koppelen: zelfde export, met meetlocaties
  const go = $("#xGo"), old = go.onclick;
  go.onclick = async () => {
    if (!$("#xL").checked) return old();
    const o = { pid: $("#xP").value, range: $("#xR").value, uren: $("#xU").checked, meas: $("#xM").checked, notes: $("#xN").checked, tasks: $("#xT").checked, locs: true };
    go.disabled = true; go.textContent = "Bezig…";
    try { await doExport(o); } catch (e) { console.error(e); toast("Export mislukt: " + e.message); go.disabled = false; go.textContent = "Exporteer"; }
  };
};

/* ---------- KD: meetpunten op de kaart + fotobladen (AW-huisstijl) ---------- */
const LAAGCODE = { Onderlaag: "OL", Tussenlaag: "TL", Deklaag: "DL", "Tijdelijke deklaag": "TDL" };
const kdCode = m => { const t = kdType(m); return t === "p8" ? "P8" : t === "sk" ? "SK" : "A_" + (LAAGCODE[m.kd.laag] || (m.kd.laag || "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()); };
const kdProef = (m) => { const t = kdType(m); return t === "p8" ? "Proef 8" : t === "sk" ? "Steekring" : "Asfalt " + (m.kd.laag || "").toLowerCase(); };
const xyTxt = l => l && typeof l.x === "number" ? `X ${rdNum(l.x)} · Y ${rdNum(l.y)}` : "geen locatie";
function recLoc(rec) { if (!rec || typeof rec.lat !== "number") return null; const [x, y] = RD.fromWgs(rec.lat, rec.lng); return { x, y }; }
function kdLocSet(list) {
  const items = [], photos = []; let nr = 0;
  for (const m of list) {
    const k = m.kd, t = kdType(m), proef = kdProef(m);
    k.points.forEach(p => {
      let ok = null, vg = null, info = "";
      if (t === "p8") { const c = p8Calc(k, p); vg = c.vg; const eis = nv(k.eisInd); ok = vg !== null && eis ? vg >= eis : null; info = `vak ${p.vak || "–"} · ${p.diepte || "–"} cm${vg !== null ? " · " + nl(vg, 1) + " %" : ""}`; }
      else if (t === "sk") { const c = skCalc(k, p); vg = c.vg; const eis = nv(k.eisInd); ok = vg !== null && eis ? vg >= eis : null; info = `${p.diepte || "–"} m${vg !== null ? " · " + nl(vg, 1) + " %" : ""}`; }
      else if (t === "asf") { const c = asfCalc(k, p.d); vg = c.vg; ok = vg !== null ? vg >= 97 && vg <= 103 : null; info = `${k.laag || ""}${vg !== null ? " · " + nl(vg, 1) + " %" : ""}`; }
      const l = locOf(p), ph = p.photos || [];
      let pin = null;
      if (l) { pin = ++nr; items.push(Object.assign({}, l, { nr: pin, label: `${t === "p8" ? "P8" : t === "sk" ? "SK" : "ASF"} ${p.nr}`, wo: woCode(m.pids[0]), at: l.at || p.at, ok, vg, info, opm: p.opm || "", vak: p.vak || "", diepte: p.diepte ? p.diepte + (t === "sk" ? " m" : " cm") : "", hasPhoto: ph.length > 0 })); }
      const wat = t === "asf" ? `Meting ${p.nr}` : `Punt ${p.nr}`;
      const det = t === "p8" ? `vak ${p.vak || "–"} · ${p.diepte || "–"} cm` : t === "sk" ? `${p.diepte || "–"} m` : "";
      ph.forEach((id, j) => photos.push({ id, pin, ok, proef, wat, nrP: p.nr, j: j + 1, n: ph.length, loc: l, wnr: woCode(m.pids[0]), pcode: kdCode(m), code: (t === "asf" ? "M-" : "P-") + pad(p.nr),
        cap: rec => [[wat, vg !== null ? nl(vg, 1) + " %" : "", ok === false ? "voldoet niet" : "", rec ? hm(rec.taken) : "", ph.length > 1 ? `foto ${j + 1}/${ph.length}` : ""].filter(Boolean).join(" · "), [proef, det, xyTxt(l || recLoc(rec))].filter(Boolean).join(" · ")] }));
    });
    (k.uitv || []).forEach((id, j) => photos.push({ id, pin: null, proef, wat: "Uitvoering", j: j + 1, uitv: true, wnr: woCode(m.pids[0]), pcode: kdCode(m), code: "U",
      cap: rec => [["Uitvoering", rec ? hm(rec.taken) : ""].filter(Boolean).join(" · "), [proef, xyTxt(recLoc(rec))].join(" · ")] }));
  }
  const k0 = list[0].kd;
  const per = k0.datum ? k0.datum.split("-").reverse().join("-") : "";
  const proeven = [...new Set(list.map(kdProef))].join(", ");
  return {
    title: "Meetlocaties verdichtingsmeting", photoTitle: "Foto's " + proeven.toLowerCase().replace("proef 8", "proef 8"), sub: [k0.project || pname(list[0].pids[0]), k0.locatie, per, `${items.length} meetpunten`].filter(Boolean).join(" · "), style: "aw", items, photos,
    cols: [["nr", 8, i => i.nr], ["Punt", 16, i => i.label], ["Vak", 12, i => i.vak], ["Diepte", 13, i => i.diepte, 1], ["VG %", 14, i => i.vg != null ? rdNum(i.vg, 1) : "", 1], ["Tijd", 11, i => i.at ? hm(new Date(i.at)) : ""], ["X (RD)", 23, i => rdNum(i.x), 1], ["Y (RD)", 23, i => rdNum(i.y), 1], ["σ m", 11, i => i.sigma != null ? rdNum(i.sigma) : "", 1], ["Bron", 19, i => locSrcName(i.src)]],
    csvCols: [["vak", i => i.vak], ["diepte", i => i.diepte], ["verdichtingsgraad_pct", i => i.vg != null ? i.vg.toFixed(1).replace(".", ",") : ""], ["voldoet", i => i.ok === true ? "ja" : i.ok === false ? "nee" : ""]]
  };
}
/* losse foto's met een naam die naar proef, meting en locatie verwijst */
async function kdPhotoFiles(set) {
  const out = [];
  for (const e of set.photos) {
    const rec = await DB.photoGet(e.id); if (!rec) continue;
    const t = new Date(rec.taken);
    const name = `Fotos/${fnSafe([e.wnr, e.pcode, e.code, "F" + e.j].filter(Boolean).join("_"))}.jpg`; // datum en locatie staan al in de EXIF
    out.push({ path: name, data: await photoWithGps(rec), date: t });
  }
  return out;
}
/* KD-exportscherm: keuze meetlocaties erbij */
const _kdExport4 = kdExport;
kdExport = async function (m) {
  await _kdExport4(m);
  const go = $("#xGo"); if (!go || !$("#sheet input[name=xm]")) return;
  const pid = m.pids[0];
  const all = S.meas.filter(x => x.kind === "kd" && x.pids.includes(pid) && (x.kd.points || []).length);
  const n = all.flatMap(x => x.kd.points).filter(p => typeof p.lat === "number" || typeof p.x === "number").length;
  const nf = all.flatMap(x => x.kd.points).reduce((t, p) => t + (p.photos || []).length, 0) + all.reduce((t, x) => t + (x.kd.uitv || []).length, 0);
  const div = document.createElement("div");
  div.innerHTML = `<label class="check card" style="margin:0 0 8px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="kxL" ${(n || nf) && S.settings.kdLoc !== false ? "checked" : ""} style="margin-top:3px"><span><b>Kaart en fotobladen (PDF)</b><br><span class="meta">${n || nf ? `${n ? `Kaart met de ${n} meetpunten (groen = voldoet, rood = voldoet niet), coördinaten in RD` : "Geen meetpunten met een locatie"}${nf ? ` en ${nf} foto${nf > 1 ? "'s" : ""} op fotobladen, 6 per blad` : ""}.` : "Nog geen meetpunten met een locatie of foto's."}</span></span></label><div id="kxBox" class="${(n || nf) && S.settings.kdLoc !== false ? "" : "hidden"}">${locOptsHtml("kl")}</div>`;
  go.closest(".actions").before(div);
  locOptsMount("kl");
  $("#kxL").onchange = e => { S.settings.kdLoc = e.target.checked; $("#kxBox").classList.toggle("hidden", !e.target.checked); };
};
/* deliver tijdelijk onderscheppen: Excel/zip van de KD-export aanvullen met kaart, coördinaten, fotobladen en losse foto's */
const _kdBuild4 = kdBuild;
kdBuild = async function (m, mode, tpl, all) {
  const list = (mode === "werk" ? all : [m]).filter(x => (x.kd.points || []).length || (x.kd.uitv || []).length);
  const set = kdLocSet(list);
  const wantPdf = S.settings.kdLoc !== false && (set.items.length || set.photos.length);
  if (!wantPdf && !set.photos.length) return _kdBuild4(m, mode, tpl, all);
  const realDeliver = deliver;
  let got = null;
  deliver = (blob, name) => { got = { blob, name }; };
  try { await _kdBuild4(m, mode, tpl, all); } finally { deliver = realDeliver; }
  if (!got) return;
  toast(wantPdf ? "Kaart en fotobladen maken…" : "Foto's toevoegen…");
  try {
    const base = got.name.replace(/\.(xlsx|zip)$/i, "");
    const z = new VWLib.Zip();
    if (/\.zip$/i.test(got.name)) { const inner = await unzipXlsx(got.blob); inner.filter(f => !/^Fotos\//.test(f.name)).forEach(f => z.add(f.name, f.data)); }
    else z.add(got.name, got.blob);
    if (wantPdf) (await locFiles(set, "Meetlocaties_" + base, locOpts())).forEach(f => z.add(f.path, f.data));
    (await kdPhotoFiles(set)).forEach(f => z.add(f.path, f.data, f.date));
    deliver(await z.blob(), base + ".zip");
  } catch (e) { console.error(e); toast("Kaart maken mislukt: " + e.message); deliver(got.blob, got.name); }
};
