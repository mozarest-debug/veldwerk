/* Veldwerk v1.8 – nieuw KD-sjabloon (AW-huisstijl, optie A)
   - Herkent het nieuwe sjabloon (bladen "Projectgegevens" en "Proef 8-1 invoer") en vult het op de vaste plekken.
   - Blad "Schets": overzichtskaart (PDOK) met de genummerde meetpunten, precies in het kader.
   - Bladen "Foto's grond" en "Foto's asfalt": tot 6 foto's per blad, zo groot mogelijk in het kader, met bijschrift.
   - Bij "Alleen de bladen van …" blijven alleen de gebruikte sets over (bijv. Proef 8-3 valt weg bij ≤ 20 punten).
   Het oude sjabloon blijft werken via kdFill (app3.js). */

let kdnTeller = 0;
const KDN = {
  frame: { w: 44.5 * 7 + 5, h: 12 * 14.81 * 96 / 72 },          // fotokader in Excel-pixels (4:3)
  schets: { w: 2 * (44.5 * 7 + 5) + (3 * 7 + 5), h: 32 * 10.03 * 96 / 72 },
  isNew: has => has("Projectgegevens") && has("Proef 8-1 invoer")
};

/* ---------- afbeelding voorbereiden: rechtop, max. 1600 px, JPEG ---------- */
async function kdnJpeg(blob, max = 1600) {
  const bmp = await createImageBitmap(blob);
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
  const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.86));
  return { data: new Uint8Array(await out.arrayBuffer()), w, h };
}

/* ---------- afbeeldingen in een blad zetten (aan de bestaande tekening van het blad) ---------- */
function kdnAddImages(files, sheetPath, imgs, warn) {
  if (!imgs.length) return;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const get = n => { const f = files.find(x => x.name === n); return f ? dec.decode(f.data) : null; };
  const set = (n, s) => { const f = files.find(x => x.name === n); if (f) f.data = typeof s === "string" ? enc.encode(s) : s; else files.push({ name: n, data: typeof s === "string" ? enc.encode(s) : s }); };
  const relsOf = p => p.replace(/([^/]+)$/, "_rels/$1.rels");
  const abs = (t, from) => t.startsWith("/") ? t.slice(1) : new URL(t, "http://x/" + from).pathname.slice(1);
  const srels = get(relsOf(sheetPath)) || "";
  const dm = srels.match(/<Relationship\b[^>]*Type="[^"]*\/drawing"[^>]*>/) || srels.match(/<Relationship\b[^>]*Target="[^"]*drawings\/[^"]*"[^>]*>/);
  if (!dm) { warn.push("een blad heeft geen tekenlaag; afbeeldingen overgeslagen"); return; }
  const dpath = abs(dm[0].match(/Target="([^"]+)"/)[1], sheetPath), drels = relsOf(dpath);
  let dx = get(dpath), dr = get(drels) || '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  const p = /<xdr:wsDr/.test(dx) ? "xdr:" : "";
  const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  let maxId = Math.max(0, ...[...dx.matchAll(/cNvPr id="(\d+)"/g)].map(m => +m[1]));
  const E = px => Math.round(px * 9525);
  for (const im of imgs) {
    const n = ++kdnTeller, media = `xl/media/vw${Date.now().toString(36)}${n}.jpeg`, rid = "rIdVW" + n + Math.random().toString(36).slice(2, 6);
    set(media, im.data);
    dr = dr.replace("</Relationships>", `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="/${media}"/></Relationships>`);
    // zo groot mogelijk in het kader: zelfde verhouding → aan de celhoeken (vult het kader altijd), anders passend en gecentreerd
    const ratio = (im.w / im.h) / (im.boxW / im.boxH);
    const sc = Math.min(im.boxW / im.w, im.boxH / im.h), w = im.w * sc, h = im.h * sc;
    const pic = `<${p}pic><${p}nvPicPr><${p}cNvPr id="${++maxId}" name="${xmlE(im.name || "Foto")}" descr="${xmlE(im.name || "")}"/><${p}cNvPicPr><a:picLocks ${A} noChangeAspect="1"/></${p}cNvPicPr></${p}nvPicPr><${p}blipFill><a:blip ${A} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch ${A}><a:fillRect/></a:stretch></${p}blipFill><${p}spPr><a:xfrm ${A}><a:off x="0" y="0"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom ${A} prst="rect"><a:avLst/></a:prstGeom></${p}spPr></${p}pic><${p}clientData/>`;
    const mk = (c, co, r, ro) => `<${p}col>${c}</${p}col><${p}colOff>${co}</${p}colOff><${p}row>${r}</${p}row><${p}rowOff>${ro}</${p}rowOff>`;
    const anchor = Math.abs(ratio - 1) < 0.03
      ? `<${p}twoCellAnchor editAs="oneCell"><${p}from>${mk(im.col, 0, im.row, 0)}</${p}from><${p}to>${mk(im.colEnd, 0, im.rowEnd, 0)}</${p}to>${pic}</${p}twoCellAnchor>`
      : `<${p}oneCellAnchor><${p}from>${mk(im.col, E((im.boxW - w) / 2), im.row, E((im.boxH - h) / 2))}</${p}from><${p}ext cx="${E(w)}" cy="${E(h)}"/>${pic}</${p}oneCellAnchor>`;
    dx = dx.replace(new RegExp(`</${p}wsDr>\\s*$`), anchor + `</${p}wsDr>`);
  }
  set(dpath, dx); set(drels, dr);
  let ct = get("[Content_Types].xml");
  if (!/Extension="jpeg"/i.test(ct)) set("[Content_Types].xml", ct.replace("<Default ", '<Default Extension="jpeg" ContentType="image/jpeg"/><Default '));
}

/* ---------- overzichtskaart als afbeelding voor het blad Schets ---------- */
async function kdnMapImage(set) {
  const items = set.items; if (!items.length) return null;
  const W = Math.round(KDN.schets.w * 2), H = Math.round(KDN.schets.h * 2), st = LOCSTYLE.aw, o = locOpts();
  const c = document.createElement("canvas"); c.width = W; c.height = H; const m = c.getContext("2d");
  m.fillStyle = "#e8e4de"; m.fillRect(0, 0, W, H);
  let bx = [Infinity, Infinity, -Infinity, -Infinity];
  items.forEach(i => { bx = [Math.min(bx[0], i.x), Math.min(bx[1], i.y), Math.max(bx[2], i.x), Math.max(bx[3], i.y)]; });
  const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
  const span = Math.max(60, (bx[2] - bx[0]) * 1.3, (bx[3] - bx[1]) * 1.3 * W / H), mpp = span / W;
  let missing = 0;
  if (o.layer !== "kaart") missing += await TILE.draw(m, "luchtfoto", cx, cy, mpp, W, H, { wait: 15000 });
  if (o.layer === "kaart") missing += await TILE.draw(m, "kaart", cx, cy, mpp, W, H, { wait: 15000 });
  if (o.layer === "gecombineerd") { m.globalAlpha = 0.38; await TILE.draw(m, "kaart", cx, cy, mpp, W, H, { wait: 15000 }); m.globalAlpha = 1; }
  const u = W / 1316, pr = 15 * u, toPx = i => [(i.x - cx) / mpp + W / 2, (cy - i.y) / mpp + H / 2];
  const col = i => i.ok === false ? "#B3261E" : i.ok === true ? "#2E7D32" : st.pin;
  m.textAlign = "center"; m.textBaseline = "middle";
  for (const i of items) { if (i.sigma && i.sigma / mpp > pr) { const [px, py] = toPx(i); m.beginPath(); m.arc(px, py, i.sigma / mpp, 0, 7); m.strokeStyle = "rgba(255,255,255,.9)"; m.lineWidth = 2 * u; m.setLineDash([6 * u, 5 * u]); m.stroke(); m.setLineDash([]); } }
  for (const i of items) {
    const [px, py] = toPx(i);
    m.beginPath(); m.arc(px, py, pr, 0, 7); m.fillStyle = col(i); m.fill(); m.lineWidth = 3 * u; m.strokeStyle = "#fff"; m.stroke();
    m.fillStyle = "#fff"; m.font = `700 ${(String(i.nr).length > 2 ? 11 : 14) * u}px Arial`; m.fillText(String(i.nr), px, py + u);
  }
  // schaalbalk, noordpijl, legenda
  const nice = v => { const q = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(f => f * q).filter(f => f <= v).pop(); };
  const bm = nice(span / 5), bp = bm / mpp;
  m.fillStyle = "rgba(255,255,255,.92)"; m.fillRect(16 * u, H - 56 * u, bp + 36 * u, 42 * u);
  m.fillStyle = "#1d1d1d"; m.fillRect(30 * u, H - 28 * u, bp / 2, 7 * u); m.strokeStyle = "#1d1d1d"; m.lineWidth = 1.5 * u; m.strokeRect(30 * u, H - 28 * u, bp, 7 * u);
  m.font = `400 ${13 * u}px Arial`; m.textAlign = "left"; m.fillText("0", 27 * u, H - 40 * u); m.textAlign = "right"; m.fillText(bm + " m", 30 * u + bp + 6 * u, H - 40 * u);
  m.textAlign = "center"; m.fillStyle = "rgba(255,255,255,.92)"; m.beginPath(); m.arc(W - 40 * u, 40 * u, 26 * u, 0, 7); m.fill();
  m.fillStyle = "#1d1d1d"; m.beginPath(); m.moveTo(W - 40 * u, 20 * u); m.lineTo(W - 29 * u, 50 * u); m.lineTo(W - 40 * u, 43 * u); m.lineTo(W - 51 * u, 50 * u); m.closePath(); m.fill();
  m.font = `700 ${12 * u}px Arial`; m.fillText("N", W - 40 * u, 58 * u);
  const leg = [["#2E7D32", "voldoet"], ["#B3261E", "voldoet niet"]].filter(([cc]) => items.some(i => col(i) === cc)); if (items.some(i => i.ok == null)) leg.push([st.pin, "meetpunt"]);
  const lw = 190 * u, lh = (16 + leg.length * 24 + 20) * u, lx = W - lw - 14 * u, ly = H - lh - 14 * u;
  m.fillStyle = "rgba(255,255,255,.94)"; m.fillRect(lx, ly, lw, lh);
  leg.forEach(([cc, t], k) => { const yy = ly + (20 + k * 24) * u; m.beginPath(); m.arc(lx + 18 * u, yy, 8 * u, 0, 7); m.fillStyle = cc; m.fill(); m.fillStyle = "#1d1d1d"; m.textAlign = "left"; m.font = `400 ${13 * u}px Arial`; m.fillText(t, lx + 34 * u, yy); });
  m.fillStyle = "#666"; m.font = `400 ${10 * u}px Arial`; m.fillText({ luchtfoto: "PDOK luchtfoto", kaart: "PDOK BRT-kaart", gecombineerd: "PDOK luchtfoto + BRT" }[o.layer] + " · RD New", lx + 12 * u, ly + lh - 10 * u);
  if (missing) { m.textAlign = "center"; m.fillStyle = "rgba(255,255,255,.88)"; m.fillRect(W / 2 - 260 * u, 12 * u, 520 * u, 30 * u); m.fillStyle = "#B3261E"; m.font = `700 ${14 * u}px Arial`; m.fillText(`${missing} kaarttegel${missing > 1 ? "s" : ""} niet geladen (geen internet?)`, W / 2, 27 * u); }
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.88));
  return { data: new Uint8Array(await blob.arrayBuffer()), w: W, h: H, missing };
}

/* ---------- invullen ---------- */
function kdnFill(list, put, warn) {
  const cnt = { mpd: 0, epd: 0, p8: 0, sk: 0, asf: 0 };
  for (const m of list) {
    const k = m.kd, t = kdType(m), ref = k.points || [];
    if (t === "p8") {
      if (ref.length > 30) warn.push(`${ref.length - 30} proef 8-punt(en) passen niet (max 30)`);
      cnt.p8 = Math.min(3, Math.ceil(ref.length / 10));
      ref.slice(0, 30).forEach((p, i) => {
        const sh = `Proef 8-${Math.floor(i / 10) + 1} invoer`, c = "CDEFGHIJKL"[i % 10];
        put(sh, c + "9", p.vak || ""); put(sh, c + "10", nv(p.rhon) ?? ""); put(sh, c + "11", nv(p.diepte) ?? ""); put(sh, c + "12", nv(p.vochtT) ?? "");
        const b = nv(p.wBak), wn = nv(p.wNat), wd = nv(p.wDroog);
        if (b !== null && wn !== null && wd !== null) { put(sh, c + "14", b); put(sh, c + "15", wn); put(sh, c + "16", wd); }
        const r = nv(p.ref) ?? nv(k.mpd); if (r) put(sh, c + "21", Math.round(r));
      });
      for (let s = 0; s < cnt.p8; s++) {   // meetvakken per set
        const vakken = [...new Set(ref.slice(s * 10, s * 10 + 10).map(p => p.vak).filter(Boolean))].slice(0, 4);
        vakken.forEach((v, j) => put(`Proef 8-${s + 1} invoer`, "CDEF"[j] + "30", v));
      }
      const mpd = ref.filter(p => p.monster && p.voor === "MPD"), epd = ref.filter(p => p.monster && p.voor === "EPD");
      if (mpd.length > 4 || epd.length > 4) warn.push("maximaal 4 MPD- en 4 EPD-monsters passen in het sjabloon");
      mpd.slice(0, 4).forEach((p, i) => { put(`MPD-${i + 1} invoer`, "D8", p.monster); });
      if (mpd.length) put("MPD-1 invoer", "D9", k.materiaal || "");
      epd.slice(0, 4).forEach((p, i) => { put(`EPD-${i + 1} invoer`, "C8", p.monster); });
      if (epd.length) put("EPD-1 invoer", "C9", k.materiaal || "");
      cnt.mpd = Math.max(cnt.mpd, Math.min(4, mpd.length)); cnt.epd = Math.min(4, epd.length);
    } else if (t === "sk") {
      const sh = "Steekring invoer"; cnt.sk = 1;
      put(sh, "D8", k.materiaal || ""); put(sh, "D9", k.ring || ""); const vol = nv((k.rings || {})[k.ring]); if (vol) put(sh, "D10", vol);
      if (nv(k.mpd)) put(sh, "J8", Math.round(nv(k.mpd)));
      if (nv(k.eisInd)) put(sh, "J9", nv(k.eisInd)); if (nv(k.eisGem)) put(sh, "J10", nv(k.eisGem));
      if (ref.length > 10) warn.push("alleen de eerste 10 steekringpunten passen in het sjabloon");
      ref.slice(0, 10).forEach((p, i) => {
        const r = 16 + i;
        put(sh, "C" + r, nv(p.diepte) ?? ""); put(sh, "D" + r, nv(p.pan) ?? ""); put(sh, "E" + r, nv(p.nat) ?? ""); put(sh, "F" + r, nv(p.droog) ?? "");
        const mp = nv(p.mpd); if (mp) put(sh, "K" + r, Math.round(mp));
      });
    } else {
      const sh = "Asfalt-1 invoer";
      if (ref.length > 80) warn.push(`${ref.length - 80} asfaltmeting(en) passen niet (max 80)`);
      cnt.asf = Math.max(1, Math.min(4, Math.ceil(ref.length / 20)));
      [k.mengsel, k.mengselnr, k.installatie, k.onderliggend, k.laag, k.laagdikte].forEach((v, i) => put(sh, "C" + (8 + i), v || ""));
      if (k.laborant) put(sh, "C14", k.laborant);
      [k.ref, k.refMengsel, k.vmin, k.vmax].forEach((v, i) => put(sh, "G" + (8 + i), nv(v) ?? ""));
      ONDERLAAG_Q.forEach((q, i) => put(sh, "D" + (17 + i), k.checks["o" + i] || ""));
      ASFALT_Q.forEach((q, i) => put(sh, "D" + (21 + i), k.checks["a" + i] || ""));
      const w = k.weer || {}, at = k.asfTemp || {}, mc = k.machines || {};
      [w.alg, w.temp, w.wind, at.tijd ? at.tijd + " uur" : "", at.temp, at.gelijk, mc.afwerk, mc.wals1, mc.wals2, mc.wals3, mc.voldoende].forEach((v, i) => put(sh, "G" + (17 + i), v || ""));
      put(sh, "F30", k.opm || "");
      ref.slice(0, 80).forEach((p, i) => { const s = Math.floor(i / 20); put(`Asfalt-${s + 1} invoer`, "C" + ((s === 0 ? 34 : 10) + i % 20), nv(p.d) ?? ""); });
    }
  }
  return cnt;
}

/* ---------- bouwen met het nieuwe sjabloon ---------- */
async function kdBuildNieuw(m, mode, all, files0, sheets) {
  const k = m.kd, t = kdType(m), warn = [], edits = {};
  const has = n => sheets.some(s => s.name.trim() === n);
  const put = (name, ref, val) => { const sh = sheets.find(s => s.name.trim() === name); if (!sh) return false; (edits[sh.path] = edits[sh.path] || []).push([ref, val]); return true; };
  let list = [m];
  if (mode === "werk") {
    const byType = {};
    all.slice().sort((a, b) => b.created.localeCompare(a.created)).forEach(x => { const tt = kdType(x); (byType[tt] = byType[tt] || []).push(x); });
    list = Object.values(byType).map(arr => arr.includes(m) ? m : arr[0]);
    for (const [tt, arr] of Object.entries(byType)) if (arr.length > 1) warn.push(`${arr.length} ${TYPENAAM[tt]}-metingen: alleen ${arr.includes(m) ? "deze" : "de nieuwste"} past in één rapport`);
  }
  // projectgegevens (één keer, alle bladen rekenen ermee)
  const P = "Projectgegevens", pid = m.pids[0];
  put(P, "C8", k.opdrachtgever || ""); put(P, "C9", k.tav || ""); put(P, "C10", k.project || pname(pid)); put(P, "C11", k.locatie || "");
  if (k.kwnr) put(P, "C12", k.kwnr); put(P, "C13", k.klantnr || ""); put(P, "C14", pid ? pnr(pid) : "");
  if (k.datum) put(P, "C15", excelDate(k.datum));
  const lab = list.map(x => x.steps.labklaar).filter(Boolean).sort().pop(); if (lab) put(P, "C16", excelDate(dkey(new Date(lab))));
  put(P, "C17", excelDate(dkey(new Date())));
  if (k.laborant) put(P, "C18", k.laborant);
  const cnt = kdnFill(list, put, warn);
  // bladen kiezen
  const tset = new Set(list.map(kdType));
  const set = kdLocSet(list);
  const grondF = set.photos.filter(e => !/^Asfalt/.test(e.proef)), asfF = set.photos.filter(e => /^Asfalt/.test(e.proef));
  let files = files0;
  if (mode !== "vol") {
    const keep = new Set(["Voorblad", "Projectgegevens", "Lijsten"]);
    if (set.items.length) keep.add("Schets");
    const pair = (pre, n) => { keep.add(`${pre}-${n} invoer`); keep.add(`${pre}-${n} rapport`); };
    if (tset.has("p8") || tset.has("sk")) for (let n = 1; n <= cnt.mpd; n++) pair("MPD", n);
    if (cnt.mpd) pair("MPD", 1);                                   // MPD-2..4 lezen gegevens van MPD-1
    if (cnt.epd) { for (let n = 1; n <= 4; n++) keep.add(`EPD-${n} invoer`); keep.add("EPD rapport"); }
    for (let n = 1; n <= cnt.p8; n++) pair("Proef 8", n);
    if (cnt.sk) { keep.add("Steekring invoer"); keep.add("Steekring rapport"); }
    for (let n = 1; n <= (tset.has("asf") ? cnt.asf : 0); n++) pair("Asfalt", n);
    if (grondF.length) keep.add("Foto's grond");
    if (asfF.length) keep.add("Foto's asfalt");
    // voorblad: bijlagen als vaste vinkjes (de formules zouden naar weggehaalde bladen wijzen)
    [cnt.mpd > 0, cnt.epd > 0, cnt.p8 > 0, cnt.sk > 0, tset.has("asf")].forEach((on, i) => put("Voorblad", "B" + (22 + i), on ? "☑" : "☐"));
    const drop = sheets.filter(s => !keep.has(s.name.trim()));
    files = dropSheets(files0, sheets, drop);
  }
  const live = new Set(sheetMap(files).map(s => s.path));
  // cellen schrijven
  const enc = new TextEncoder(), dec = new TextDecoder();
  let out = files.filter(f => f.name !== "xl/calcChain.xml");
  for (const f of out) {
    if (edits[f.name] && live.has(f.name)) { let x = dec.decode(f.data); for (const [r, v] of edits[f.name]) x = setCellXml(x, r, v); f.data = enc.encode(x); }
    if (f.name === "[Content_Types].xml") f.data = enc.encode(dec.decode(f.data).replace(/<Override[^>]*calcChain[^>]*\/>/g, ""));
    if (f.name === "xl/_rels/workbook.xml.rels") f.data = enc.encode(dec.decode(f.data).replace(/<Relationship[^>]*calcChain[^>]*\/>/g, ""));
    if (f.name === "xl/workbook.xml") {
      let x = dec.decode(f.data);
      x = /<calcPr\b[^>]*\/>/.test(x) ? x.replace(/<calcPr\b([^>]*?)\s*\/>/, (a, attrs) => `<calcPr${attrs.replace(/\sfullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`) : x.replace("</workbook>", `<calcPr fullCalcOnLoad="1"/></workbook>`);
      f.data = enc.encode(x);
    }
  }
  // schets en foto's
  const pathOf = n => (sheetMap(out).find(s => s.name.trim() === n) || {}).path;
  const cellTxt = (n, ref, v) => { const p = pathOf(n); if (!p) return; const f = out.find(x => x.name === p); f.data = enc.encode(setCellXml(dec.decode(f.data), ref, v)); };
  if (pathOf("Schets") && set.items.length) {
    toast("Kaart maken…");
    const img = await kdnMapImage(set);
    if (img) {
      kdnAddImages(out, pathOf("Schets"), [Object.assign(img, { name: "Overzichtskaart", col: 1, row: 8, colEnd: 4, rowEnd: 40, boxW: KDN.schets.w, boxH: KDN.schets.h })], warn);
      cellTxt("Schets", "B9", "");
      if (img.missing) warn.push(`${img.missing} kaarttegel(s) niet geladen`);
    }
  }
  const fotoBlad = async (name, lijst) => {
    const p = pathOf(name); if (!p || !lijst.length) return;
    if (lijst.length > 6) warn.push(`${name}: ${lijst.length} foto's, de eerste 6 staan in Excel (alles in de PDF)`);
    const imgs = [];
    for (const [i, e] of lijst.slice(0, 6).entries()) {
      const rec = await DB.photoGet(e.id); if (!rec) continue;
      const j = await kdnJpeg(rec.blob), col = i % 2 === 0 ? 1 : 3, r = 9 + Math.floor(i / 2) * 14, colL = i % 2 === 0 ? "B" : "D";
      const naam = [e.wnr, e.pcode, e.code, "F" + e.j].filter(Boolean).join("_"), [l1, l2] = e.cap(rec);
      imgs.push(Object.assign(j, { name: naam, col, row: r - 1, colEnd: col + 1, rowEnd: r + 11, boxW: KDN.frame.w, boxH: KDN.frame.h }));
      cellTxt(name, colL + r, ""); cellTxt(name, colL + (r + 12), `${naam} · ${l1} · ${l2}`);
    }
    for (let i = lijst.length; i < 6; i++) { const colL = i % 2 === 0 ? "B" : "D", r = 9 + Math.floor(i / 2) * 14; cellTxt(name, colL + r, ""); cellTxt(name, colL + (r + 12), ""); }
    kdnAddImages(out, p, imgs, warn);
    // afdrukbereik inkorten tot de gebruikte rijen met foto's (2 per rij)
    const rows = Math.ceil(Math.min(6, lijst.length) / 2), end = 9 + rows * 14 - 1;
    const wf = out.find(x => x.name === "xl/workbook.xml"), q = "'" + name.replace(/'/g, "''") + "'";
    const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp('(<definedName name="_xlnm\\.Print_Area"[^>]*>)' + reEsc(q).replace(/'/g, "(?:'|&apos;)") + '!\\$A\\$1:\\$E\\$\\d+(</definedName>)');
    wf.data = enc.encode(dec.decode(wf.data).replace(re, (a, b, c) => b + xmlE(q) + "!$A$1:$E$" + end + c));
  };
  toast("Foto's plaatsen…");
  await fotoBlad("Foto's grond", grondF); await fotoBlad("Foto's asfalt", asfF);
  // inpakken
  const xz = new VWLib.Zip(); out.forEach(f => xz.add(f.name, f.data));
  const xblob = await xz.blob("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const d = k.datum ? k.datum.split("-").reverse().join("-") : "";
  const soort = mode === "werk" ? "Rapportage" : t === "sk" ? "Steekring" : t === "asf" ? "Asfalt_" + k.laag : "Verdichting";
  deliver(xblob, fnSafe(`${k.kwnr || k.klantnr || pnr(pid)}_${soort}_${k.locatie || ""}_${d}`).replace(/\s+/g, "_").replace(/_+/g, "_") + ".xlsx");
  if (warn.length) setTimeout(() => toast("Let op: " + warn.slice(0, 2).join("; ")), 1500);
}
