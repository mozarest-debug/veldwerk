/* Veldwerk v1.9 – back-up naar de Pi (via Clippy), terugzetten, zoeken in alles en tekenen op een foto.
   Het adres en de sleutel van de Pi komen van Clippy op dezelfde telefoon (native.js/clippyWo). Ze staan nooit in deze code. */
"use strict";
Object.assign(I, {
  search: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20.500 20.500 16 16"/></svg>`,
  chev: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`,
  task: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/></svg>`,
  folder: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
});
document.head.insertAdjacentHTML("beforeend", `<style>
.notice.warn{background:var(--soft);border:1.5px solid var(--accent);color:var(--softink);font-weight:600;display:flex;align-items:center;gap:10px}.notice.warn b{color:var(--softink);font-size:15px}.notice.warn span{flex:1}
.bkst{display:flex;align-items:center;gap:14px}.bkst i{width:44px;height:44px;border-radius:50%;background:var(--ok);color:#fff;display:flex;align-items:center;justify-content:center;flex:none}.bkst i svg{width:22px;height:22px}.bkst i.old{background:var(--chip);color:var(--ink)}.bkst b{display:block;font-size:18px;font-weight:800}
.lrow{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;padding:8px 0;border:0;border-bottom:1px dashed var(--line);background:none;text-align:left;cursor:pointer}.lrow:last-child{border-bottom:0}.lrow input{width:20px;height:20px;accent-color:var(--accent);flex:none}.lrow>svg{flex:none}.lrow .ic{color:var(--accent);display:flex;flex:none}.lrow .ic svg{width:20px;height:20px}
.card.list{padding:2px 14px}#woSug{margin:6px 0 0;background:var(--bg)}#woSug .lrow{min-height:48px}#woSug .meta{padding:8px 0;font-size:13px}mark{background:var(--soft);color:var(--softink);border-radius:4px;padding:0 1px}
.modal{top:var(--vt,0px);bottom:auto;height:var(--vh,100dvh);box-shadow:0 0 0 100vmax rgba(0,0,0,.42)}.sheet{max-height:calc(var(--vh,100dvh) - max(10px,env(safe-area-inset-top)) - 6px)}
#draw{position:fixed;top:var(--vt,0px);left:0;right:0;z-index:25;background:#1D1B19;color:#F1ECE6;display:flex;flex-direction:column;height:var(--vh,100dvh);padding-top:env(safe-area-inset-top);box-shadow:0 0 0 100vmax #1D1B19}
#draw header{display:flex;align-items:center;gap:8px;padding:10px 14px}#draw header h1{flex:1;margin:0;font-size:18px;font-weight:800}
#draw .iconbtn{background:#272421;border-color:#5A534C;color:#F1ECE6;width:44px;height:44px}#draw .iconbtn[disabled]{opacity:.4}#draw .btn{background:#E8875F;color:#1D1B19}
#dwS{flex:1;min-height:0;position:relative;overflow:hidden}#dwS img,#dwS canvas{position:absolute;display:block}#dwS canvas{touch-action:none}
#dwB{padding:10px 14px calc(12px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
.dwc{display:flex;align-items:center;gap:4px}.dwc button{width:44px;height:44px;border:0;background:none;padding:0;display:grid;place-items:center;cursor:pointer}.dwc button span{width:26px;height:26px;border-radius:50%;box-shadow:0 0 0 1px #5A534C}.dwc button.on span{box-shadow:0 0 0 3px #1D1B19,0 0 0 5px #F1ECE6}.dwc small{flex:1;text-align:right;color:#C9BFB4;font-size:13px;font-weight:600}
.dwt{display:flex;gap:6px}.dwt button{flex:1;min-height:56px;border:0;border-radius:12px;background:none;color:#F1ECE6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:13px;font-weight:700;cursor:pointer}.dwt button.on{background:#F1ECE6;color:#1D1B19}
.dwi{display:flex;gap:8px}#draw .dwi input{background:#272421;border-color:#5A534C;color:#F1ECE6}
</style>`);
/* Met het toetsenbord open wordt alleen het zichtbare deel kleiner, niet de pagina. Vensters passen zich daarom aan het
   zichtbare deel aan; anders schuift de telefoon ze omhoog en staat het veld onder de klok. */
(() => {
  const v = window.visualViewport, st = document.documentElement.style; if (!v) return;
  const zet = () => {
    if (v.scale > 1.01 || v.height > innerHeight - 80) { st.removeProperty("--vt"); st.removeProperty("--vh"); } // ingezoomd of geen toetsenbord
    else { st.setProperty("--vt", v.offsetTop + "px"); st.setProperty("--vh", v.height + "px"); }
    inBeeld();
  };
  v.addEventListener("resize", zet); v.addEventListener("scroll", zet);
})();
/* Houd het veld waarin je typt, met de keuzelijst eronder, in beeld binnen het venster */
function inBeeld() {
  const f = document.activeElement; if (!f || !sheet.contains(f) || !/^(INPUT|TEXTAREA)$/.test(f.tagName)) return;
  const l = document.getElementById("woSug"), s = sheet.getBoundingClientRect(), a = f.getBoundingClientRect(), b = (l || f).getBoundingClientRect();
  const over = b.bottom + 10 - s.bottom, ruim = a.top - s.top - 30; // 30 = kopje boven het veld
  if (over > 0) sheet.scrollTop += Math.min(over, Math.max(0, ruim)); else if (ruim < 0) sheet.scrollTop += ruim;
}
const cnt = (n, a, b) => `${n} ${n === 1 ? a : b}`;

/* =================== BACK-UP NAAR DE PI =================== */
let BK = { on: false, wifi: true }, bkBusy = "", bkErr = "", bkLinkC = null;
const bkSave = () => DB.set("backup", BK).catch(() => { });
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
async function bkLink() {
  const V = window.VW_NATIVE && Capacitor.Plugins.Veldwerk; if (!V || !V.clippyWo) return null;
  try {
    const l = await V.clippyWo(), u = new URL(l.url); if (!l.key || (u.protocol !== "https:" && u.hostname !== "localhost")) return null;
    return bkLinkC = { base: u.origin + "/api/veldwerk/", host: u.host, key: l.key };
  } catch (e) { return null; }
}
/* In de Android-app loopt het verkeer naar de Pi via het Android-deel (CapacitorHttp, zit standaard in het jasje).
   Op Jans telefoon brak het webdeel elke verbinding met de Pi meteen af (25-12-2026). Android geeft ook de echte reden. */
const natHttp = () => window.VW_NATIVE && Capacitor.Plugins.CapacitorHttp && Capacitor.Plugins.CapacitorHttp.request ? Capacitor.Plugins.CapacitorHttp : null;
let bkTech = "";
/* Geeft { status, data }; data = gelezen JSON, of een Blob bij o.blob */
async function piVraag(url, o = {}) {
  const N = natHttp(), ms = o.ms || 15000, body = o.json ? JSON.stringify(o.json) : o.body;
  if (N) {
    const q = { url, method: o.method || "GET", headers: Object.assign({ "Content-Type": "application/octet-stream" }, o.headers), connectTimeout: Math.min(ms, 15000), readTimeout: ms, responseType: o.blob ? "blob" : "json" };
    if (body !== undefined) Object.assign(q, { dataType: "file", data: await b64(body instanceof Blob ? body : new Blob([body])) }); // base64, dan komt elke byte precies aan
    const r = await N.request(q);
    return { status: r.status, data: o.blob && r.status === 200 ? unb64(r.data, "application/octet-stream") : r.data };
  }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { method: o.method || "GET", headers: Object.assign({}, o.headers, o.json ? { "Content-Type": "application/json" } : {}), body, cache: "no-store", signal: ac.signal });
    let data = null; if (o.blob && r.ok) data = await r.blob(); else try { data = await r.json(); } catch (e) { if (r.ok) throw e; }
    return { status: r.status, data };
  } catch (e) { throw ac.signal.aborted ? Object.assign(new Error("te lang geen antwoord"), { code: "SocketTimeoutException" }) : e; }
  finally { clearTimeout(t); }
}
function piWaarom(e) {
  const c = e.code || "";
  return /UnknownHost/.test(c) ? "Veldwerk kan het adres van de Pi niet vinden. Staat Tailscale aan, en is Veldwerk daar niet uitgesloten (App-based split tunneling)?"
    : /Timeout/.test(c) ? "De Pi antwoordt te langzaam of niet. Staat Tailscale aan?"
    : /SSL|Cert/.test(c) ? "De beveiligde verbinding met de Pi lukt niet." : "De Pi is niet bereikbaar vanuit Veldwerk. Staat Tailscale aan?";
}
async function pi(link, path, o = {}) {
  const t0 = Date.now(); bkTech = ""; let r;
  try { r = await piVraag(link.base + path, Object.assign({}, o, { headers: { "X-Veldwerk-Key": link.key } })); }
  catch (e) { bkTech = `${path.split(/[/?]/)[0]} · ${natHttp() ? "Android" : "web"} · ${e.code || e.name}: ${e.message} · ${((Date.now() - t0) / 1000).toFixed(1)} s`; throw new Error(piWaarom(e)); }
  if (r.status >= 200 && r.status < 300) return r.data;
  const m = r.data && r.data.error || "";
  throw Object.assign(new Error(r.status === 404 && !m.includes("gevonden") ? "Werk eerst Clippy op de Pi bij" : r.status === 403 ? "De Pi weigert de sleutel. Open Clippy een keer." : m || "Fout op de Pi (" + r.status + ")"), { pi: r.status });
}
async function bkManifest() {
  const photos = [], state = JSON.parse(JSON.stringify(S));
  for (const id of await photoIds()) {
    const p = await DB.photoGet(id); if (!p) continue;
    const m = photoMeta(p); m.blobs = [{ k: "blob", key: `${id}.${p.rev || "0"}`, size: p.blob.size }];
    if (p.orig) m.blobs.push({ k: "orig", key: id + ".0", size: p.orig.size }); // origineel = zelfde bestand als vóór het tekenen
    photos.push(m);
  }
  return { state, photos, fp: hash(JSON.stringify(state) + JSON.stringify(photos)) };
}
const bkEmpty = () => !S.meas.length && !S.notes.length && !S.segs.length;
const onWifi = () => { const t = navigator.connection && navigator.connection.type; return t === "wifi" || t === "ethernet"; };
const bkDone = (fp, where, wait) => { Object.assign(BK, { at: Date.now(), fp, where, wait: wait || 0, dirty: false }); bkErr = ""; return bkSave(); };
const bkDraw = () => { if (view.name === "backup") rBackup(); };

async function bkRun(manual) {
  if (bkBusy || rsBusy) return;
  bkBusy = "Bezig…"; bkErr = ""; bkDraw();
  try {
    const link = await bkLink(); if (!link) throw new Error("Open Clippy een keer, dan krijgt Veldwerk het adres van de Pi");
    if (BK.host && link.host !== BK.host) { BK.on = false; await bkSave(); throw new Error("Het adres van de Pi is veranderd. Zet de back-up opnieuw aan."); }
    const m = await bkManifest(), blobs = m.photos.flatMap(p => p.blobs);
    let miss = (await pi(link, "missing", { method: "POST", json: { blobs } })).missing;
    if (m.fp !== BK.fp || manual || BK.where !== "pi") await pi(link, "backup", { method: "POST", json: { app: "veldwerk", v: 2, made: nowISO(), state: m.state, photos: m.photos }, ms: 60000 }); // eerst de gegevens: die zijn klein en het belangrijkst
    const todo = [...new Set(miss)]; let n = 0;
    await bkDone(m.fp, "pi", todo.length);
    if (manual || !BK.wifi || onWifi()) for (const key of todo) {
      bkBusy = `Foto ${++n} van ${todo.length}`; bkDraw();
      const p = await DB.photoGet(key.split(".")[0]), b = p && (key.endsWith(".0") && p.orig ? p.orig : p.blob), want = blobs.find(x => x.key === key).size;
      if (!b || b.size !== want) continue; // intussen gewist of gewijzigd: volgende keer
      await pi(link, `foto/${key}?size=${want}`, { method: "PUT", body: b, ms: 180000 });
      BK.wait = todo.length - n; if (n % 5 === 0) await bkSave();
    }
    await bkSave();
  } catch (e) { bkErr = e.message; }
  bkBusy = ""; bkDraw();
}
/* Rustig op de achtergrond: hooguit eens per half uur, en alleen als er iets veranderd is */
let bkTry = 0;
async function bkAuto() {
  if (document.hidden || bkBusy || rsBusy || bkEmpty() || Date.now() - bkTry < 5 * 60e3) return;
  bkTry = Date.now();
  const m = await bkManifest(), was = BK.dirty; BK.dirty = m.fp !== BK.fp; if (was !== BK.dirty) await bkSave();
  const wait = BK.wait && (!BK.wifi || onWifi());
  if (BK.on && (wait || BK.where !== "pi" || (BK.dirty && Date.now() - (BK.at || 0) > 30 * 60e3))) await bkRun();
  if (view.name === "vandaag" && !modal.classList.contains("open")) bkNotice();
}
const bkWhen = t => { const d = new Date(t), k = dkey(d), y = new Date(); y.setDate(y.getDate() - 1); const s = k === dkey(new Date()) ? "Vandaag" : k === dkey(y) ? "Gisteren" : dShort(k); return s + ", " + hm(d); };
function bkNotice() {
  const ex = $("#bkN"); if (ex) ex.remove();
  if (bkEmpty() || BK.dirty === undefined) return;
  let t = "";
  if (!BK.at) { const f = S.segs.concat(S.meas).map(x => x.start || x.created).sort()[0]; if (f && Date.now() - new Date(f) > 7 * 864e5) t = "Nog geen back-up"; }
  else { const n = Math.floor((Date.now() - BK.at) / 864e5); if (BK.dirty && n >= 7) t = n + " dagen geen back-up"; }
  if (t) $("#main").insertAdjacentHTML("afterbegin", `<div class="notice warn click" id="bkN" data-act="backup" role="button"><span><b>${t}</b><br>${bkErr ? esc(bkErr) : BK.at ? "Laatste: " + bkWhen(BK.at) : "Alles staat alleen op dit toestel"}</span>${I.chev}</div>`);
}
const _rVandaag6 = rVandaag;
rVandaag = function () { _rVandaag6(); bkNotice(); };

function rBackup() {
  setTop("Back-up", "Instellingen", { back: true, bare: true });
  const l = bkLinkC;
  const st = BK.at ? `<b>${bkWhen(BK.at)}</b><span class="meta">${BK.where === "pi" ? "Op je Pi" : "Als bestand opgeslagen"}${BK.where === "pi" && BK.wait ? ` · ${cnt(BK.wait, "foto wacht", "foto's wachten")}${BK.wifi && !onWifi() ? " op wifi" : ""}` : ""}</span>` : `<b>Nog geen back-up</b><span class="meta">Alles staat alleen op dit toestel</span>`;
  let h = `<div class="card"><div class="bkst"><i class="${BK.at && !BK.dirty && !(BK.where === "pi" && BK.wait) ? "" : "old"}">${BK.at ? I.check : I.share}</i><div class="tx">${st}</div></div>${bkBusy ? `<div class="next" style="margin:12px 0 0">${esc(bkBusy)}</div>` : bkErr ? `<div class="next" style="margin:12px 0 0;color:var(--softink)">${esc(bkErr)}${bkTech ? `<div class="meta" style="margin-top:6px;overflow-wrap:anywhere">${esc(bkTech)}</div>` : ""}</div>` : ""}</div>`;
  if (l) {
    h += `<div class="card list"><label class="lrow"><span class="tx"><b>Automatisch naar je Pi</b><small>${esc(l.host)} · als Veldwerk open is en Tailscale aanstaat</small></span><input type="checkbox" id="bkOn" ${BK.on ? "checked" : ""}></label>
      ${BK.on ? `<label class="lrow"><span class="tx"><b>Foto's alleen via wifi</b><small>De rest gaat altijd mee</small></span><input type="checkbox" id="bkW" ${BK.wifi ? "checked" : ""}></label>` : ""}</div>`;
    if (BK.on) h += `<button class="btn block" id="bkGo" style="margin-bottom:12px" ${bkBusy ? "disabled" : ""}>Nu een back-up maken</button>`;
  }
  h += `<div class="card list"><button class="lrow" id="bkR"><span class="tx"><b>Back-up terugzetten</b></span>${I.chev}</button><button class="lrow" id="bkF"><span class="tx"><b>Opslaan als bestand</b>${l ? "" : `<small>Bewaar het buiten dit toestel, bijvoorbeeld in Drive of iCloud</small>`}</span>${I.share}</button></div>`;
  $("#main").innerHTML = h;
  if ($("#bkOn")) $("#bkOn").onchange = async e => { BK.on = e.target.checked; BK.host = BK.on ? l.host : ""; await bkSave(); rBackup(); if (BK.on) bkRun(); };
  if ($("#bkW")) $("#bkW").onchange = async e => { BK.wifi = e.target.checked; await bkSave(); rBackup(); if (!BK.wifi && BK.wait) bkRun(); };
  if ($("#bkGo")) $("#bkGo").onclick = () => bkRun(true);
  $("#bkR").onclick = () => go("terugzetten"); $("#bkF").onclick = backup;
}
const openBackup = async () => { closeSheet(); await bkLink(); go("backup"); };
backup = async function () {
  openSheet(`<h3>Back-up maken…</h3><p class="lead">Bij veel foto's duurt dit even.</p>`);
  try { const m = await bkManifest(), f = await backupFile(); deliver(f, `Veldwerk_backup_${stamp(nowISO())}.json`, async () => { if (BK.on && BK.where === "pi" && BK.at && !BK.dirty) return; await bkDone(m.fp, "bestand"); bkDraw(); }); }
  catch (e) { closeSheet(); toast("Back-up mislukt: " + e.message); }
};

/* =================== TERUGZETTEN =================== */
let rsBusy = false, rsList = null, rsErr = "", rsSel = "";
document.addEventListener("click", e => { if (rsBusy && e.target === modal) { e.stopPropagation(); e.preventDefault(); } }, true); // tijdens het wisselen niet wegklikken
async function rTerug() {
  setTop("Terugzetten", "Back-up", { back: true, bare: true });
  const l = bkLinkC, old = await herstelOld().catch(() => null); if (view.name !== "terugzetten") return;
  const row = b => `<label class="lrow"><input type="radio" name="rs" value="${esc(b.id)}" ${b.id === rsSel ? "checked" : ""}><span class="tx"><b>${bkWhen(b.made)}</b><small>${cnt(b.meas, "meting", "metingen")}, ${cnt(b.notes, "notitie", "notities")}, ${cnt(b.photos, "foto", "foto's")}</small></span></label>`;
  $("#main").innerHTML = (old ? `<div class="card"><h2>Vorige gegevens</h2><div class="meta" style="margin:-4px 0 10px;font-size:13px">Van vóór het terugzetten op ${dtShort(new Date(old.at).toISOString())}. Bewaard tot ${dShort(dkey(new Date(old.at + HS.DAYS * 864e5)))}.</div><button class="btn ghost block" id="rsU">Vorige gegevens terughalen</button></div>` : "")
    + (l ? `<div class="card list">${rsErr ? `<div class="empty" style="padding:14px 0">${esc(rsErr)}</div>` : !rsList ? `<div class="empty" style="padding:14px 0">Back-ups op de Pi zoeken…</div>` : rsList.length ? rsList.map(row).join("") : `<div class="empty" style="padding:14px 0">Nog geen back-up op de Pi</div>`}</div>` : "")
    + `<button class="btn dash block" id="rsF" style="margin-bottom:12px">Uit een bestand kiezen</button>
    <div class="card"><h2>Je kunt altijd terug</h2><div style="line-height:1.45">Veldwerk controleert eerst of de back-up compleet is. Wat nu op dit toestel staat, blijft ${HS.DAYS} dagen bewaard.</div></div>
    ${rsList && rsList.length ? `<button class="btn block" id="rsGo" ${rsSel ? "" : "disabled"}>Deze back-up terugzetten</button>` : ""}`;
  $$('[name="rs"]').forEach(r => r.onchange = () => { rsSel = r.value; $("#rsGo").disabled = false; });
  $("#rsF").onclick = () => { $("#restoreIn").value = ""; $("#restoreIn").click(); };
  if ($("#rsU")) $("#rsU").onclick = () => rsAsk("Vorige gegevens terughalen?", "Je krijgt terug wat er vóór het terugzetten stond. Wat er nu staat, blijft daarna ook 7 dagen bewaard.", async () => herstelUndo());
  if ($("#rsGo")) $("#rsGo").onclick = () => { const b = rsList.find(x => x.id === rsSel); if (b) rsPi(b); };
}
async function rsLoad() { rsList = null; rsErr = ""; rsSel = ""; const l = bkLinkC; if (!l) return; try { rsList = (await pi(l, "backup")).list; if (rsList[0]) rsSel = rsList[0].id; } catch (e) { rsErr = e.message; } if (view.name === "terugzetten") rTerug(); }
function rsAsk(title, text, work) {
  openSheet(`<h3>${title}</h3><p class="lead" id="rsT">${text}</p><div class="actions" id="rsA"><button class="btn ghost" data-act="close">Annuleer</button><button class="btn" id="rsY">Terugzetten</button></div>`, () => {
    $("#rsY").onclick = async () => {
      if (bkBusy) return toast("Er loopt nog een back-up, probeer het zo weer");
      rsBusy = true; $("#rsA").remove(); const say = t => { const e = $("#rsT"); if (e) e.textContent = t; }; say("Bezig… laat Veldwerk open staan.");
      try { await work(say); applyTheme(); BK.dirty = true; bkTry = 0; await bkSave(); closeSheet(); toast("Teruggezet"); back.length = 0; view = { name: "vandaag" }; render(); if (window.nativeSync) nativeSync(); }
      catch (e) {
        const half = await HS.get("kv", "job").catch(() => null);
        openSheet(`<h3>Terugzetten is niet gelukt</h3><p class="lead">${esc(e.message || "Onbekende fout")}<br>${half ? "Sluit Veldwerk en open het opnieuw, dan maakt het dit af." : "Er is niets veranderd aan je gegevens."}</p><div class="actions"><button class="btn" data-act="close">Sluit</button></div>`);
      }
      rsBusy = false;
    };
  });
}
function rsPi(b) {
  const l = bkLinkC;
  rsAsk("Back-up terugzetten?", `Back-up van ${bkWhen(b.made).toLowerCase()} met ${cnt(b.meas, "meting", "metingen")} en ${cnt(b.photos, "foto", "foto's")}.${b.missing ? ` Van ${cnt(b.missing, "foto", "foto's")} staat het beeld niet op de Pi; die ${b.missing === 1 ? "blijft" : "blijven"} alleen als ze nog op dit toestel staan.` : ""}`, async say => {
    const d = await pi(l, "backup/" + b.id, { ms: 60000 }); if (d.app !== "veldwerk" || !d.state || !Array.isArray(d.photos)) throw new Error("De back-up is beschadigd");
    await HS.open(); await HS.clear("in");
    const metas = [], need = [];
    for (const { blobs, ...m } of d.photos) { const a = blobs.find(x => x.k === "blob"), o = blobs.find(x => x.k === "orig"); const p = await DB.photoGet(m.id); if (!samePhoto(p, m, a.size, o && o.size)) need.push({ m, a, o, here: !!p }); metas.push(m); }
    await ruimte(need.reduce((t, x) => t + x.a.size + (x.o ? x.o.size : 0), 0));
    const drop = new Set(); let i = 0;
    const grab = async (x, type) => { const f = await pi(l, "foto/" + x.key, { blob: true, ms: 180000 }); if (f.size !== x.size) throw new Error("Een foto is niet compleet binnengekomen"); return f.slice(0, f.size, type); };
    for (const x of need) {
      say(`Foto ${++i} van ${need.length} ophalen…`);
      try { const blob = await grab(x.a, x.m.type), orig = x.o ? await grab(x.o, x.m.origType) : null; await HS.put("in", { id: x.m.id, blob, orig, thumb: await makeThumb(blob) }); }
      catch (e) { if (e.pi !== 404) throw e; if (!x.here) drop.add(x.m.id); else { const p = await DB.photoGet(x.m.id); metas[metas.findIndex(m => m.id === x.m.id)] = photoMeta(p); } } // beeld stond nooit op de Pi
    }
    say("Bijna klaar…"); await herstelApply({ slot: "in", state: d.state, metas: metas.filter(m => !drop.has(m.id)) });
  });
}
restore = async function (file) {
  try {
    openSheet(`<h3>Bestand controleren…</h3>`); const sc = await scanBackup(file);
    rsAsk("Back-up terugzetten?", `Back-up van ${dtShort(sc.head.made)} met ${cnt(sc.head.state.meas.length, "meting", "metingen")} en ${cnt(sc.items.length, "foto", "foto's")}.`, async say => {
      const src = await stageFile(file, sc, (i, n) => say(`Foto ${i + 1} van ${n} controleren…`)); say("Bijna klaar…"); await herstelApply(src);
    });
  } catch (e) { closeSheet(); toast("Terugzetten kan niet: " + e.message); }
};
rTerugzetten = () => { rTerug(); rsLoad(); };

/* =================== ZOEKEN IN ALLES =================== */
const norm = s => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function hl(txt, words) { // tekens blijven op hun plek, dus zoeken per teken zonder accenten
  const t = String(txt || ""), chars = [...t], n = chars.map(c => norm(c).slice(0, 1) || c); const j = n.join(""), on = new Array(chars.length).fill(false);
  if (n.every(c => c.length === 1)) words.forEach(w => { for (let i = j.indexOf(w); w && i >= 0; i = j.indexOf(w, i + 1)) on.fill(true, i, i + w.length); });
  let h = "", o = false; chars.forEach((c, i) => { if (on[i] !== o) { h += on[i] ? "<mark>" : "</mark>"; o = on[i]; } h += esc(c); }); return h + (o ? "</mark>" : "");
}
function snip(txt, words, len = 80) { const t = String(txt || "").replace(/\s+/g, " ").trim(), at = Math.min(...words.map(w => { const i = norm(t).indexOf(w); return i < 0 ? 1e9 : i; })); const s = at < 1e9 && at > 40 ? at - 25 : 0; return (s ? "…" : "") + t.slice(s, s + len) + (t.length > s + len ? "…" : ""); }
function zoek(q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return null;
  const hit = (...f) => { const t = norm(f.join(" ")); return w.every(x => t.includes(x)); };
  const wo = p => p.map(pnr).join(" + "), ps = p => p.map(i => pnr(i) + " " + pname(i)).join(" ");
  const R = { w, meas: [], notes: [], tasks: [], projs: [] };
  const notes = S.notes.filter(n => hit(n.title, n.body, ps(n.pids))), nq = new Set(S.notes.filter(n => hit(n.title, n.body)).map(n => n.id));
  S.meas.forEach(m => { const own = hit(m.name, ps(m.pids)), n = own ? null : S.notes.find(x => nq.has(x.id) && x.mids.includes(m.id)); if (own || n) R.meas.push({ m, n }); });
  R.notes = notes; R.tasks = S.tasks.filter(t => hit(t.title, t.pid ? ps([t.pid]) : ""));
  R.projs = S.projects.filter(p => hit(p.nr, p.name));
  R.meas.sort((a, b) => (!a.n - !b.n) * -1 || b.m.created.localeCompare(a.m.created)); R.notes.sort((a, b) => b.created.localeCompare(a.created)); R.tasks.sort((a, b) => (a.done - b.done) || (a.due || "9999").localeCompare(b.due || "9999")); R.wo = wo;
  return R;
}
function zoekHtml(q) {
  const R = zoek(q); if (!R) return `<div class="empty">Zoek op puntnummer, werkorder, naam of tekst.</div>`;
  const w = R.w, all = ui.zAll || {}, sec = (k, t, l, f) => l.length ? `<div class="sec">${t}</div><div class="card list">${l.slice(0, all[k] ? 500 : 5).map(f).join("")}${!all[k] && l.length > 5 ? `<button class="lrow" data-zall="${k}"><span class="tx"><b>Alle ${l.length} tonen</b></span>${I.chev}</button>` : ""}</div>` : "";
  const row = (act, id, ic, t, s, r = "") => `<button class="lrow" data-act="${act}" data-id="${id}"><span class="ic">${ic}</span><span class="tx"><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span>${r}</button>`;
  const h = sec("p", "Werkorders", R.projs, p => row("openproj", p.id, I.folder, hl(p.nr, w), hl(p.name, w)))
    + sec("m", "Metingen", R.meas, ({ m, n }) => row("openmeas", m.id, I.meas, hl(m.name, w), n ? "Notitie: " + hl(snip(n.title + (n.body ? " – " + n.body : ""), w), w) : hl(m.pids.map(i => pnr(i) + (pname(i) ? " " + pname(i) : "")).join(" + "), w), measPill(m)))
    + sec("n", "Notities", R.notes, n => row("opennote", n.id, I.note, hl(n.title || "Notitie", w), [n.body ? hl(snip(n.body, w), w) : dtShort(n.created), hl(R.wo(n.pids), w)].filter(Boolean).join(" · ")))
    + sec("t", "Taken", R.tasks, t => row("opentask", t.id, I.task, hl(t.title, w), [t.done ? "Afgerond" : t.due ? dShort(t.due) : "", t.pid ? hl(pnr(t.pid), w) : ""].filter(Boolean).join(" · ")));
  return h || `<div class="empty">Niets gevonden.</div>`;
}
function rZoek() {
  $("#top").innerHTML = `<button class="iconbtn" data-act="back" aria-label="Terug">${I.back}</button><input type="search" id="zQ" placeholder="Zoek in alles…" aria-label="Zoek in alles" autocomplete="off" value="${esc(view.q || "")}" style="flex:1;min-width:0">`;
  const f = () => { $("#main").innerHTML = zoekHtml(view.q || ""); $$("[data-zall]").forEach(b => b.onclick = () => { ui.zAll = Object.assign({}, ui.zAll, { [b.dataset.zall]: true }); f(); }); };
  f(); $("#zQ").oninput = e => { view.q = e.target.value; ui.zAll = {}; f(); };
  $("#zQ").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  if (!view.q && !modal.classList.contains("open")) $("#zQ").focus();
}

/* =================== TEKENEN OP EEN FOTO ===================
   Bij de foto staat het origineel (orig) en wat je tekende (marks, in delen van de breedte en hoogte). De getekende foto
   vervangt blob, dus exports en rapporten nemen hem vanzelf mee. Alles weghalen en opslaan geeft het origineel terug. */
const DWC = [["#D93A1C", "Rood"], ["#FFD23F", "Geel"], ["#FFFFFF", "Wit"], ["#1F6FD6", "Blauw"]], light = c => c === "#FFD23F" || c === "#FFFFFF";
function labelBox(x, m, W, H) { const u = Math.max(W, H), fs = Math.max(11, u * .034); x.font = `800 ${fs}px Nunito, system-ui, sans-serif`; const w = x.measureText(m.t).width + fs * 1.100, h = fs * 1.700; return { fs, w, h }; }
function labelAt(x, m, W, H) {
  const b = labelBox(x, m, W, H); let cx = m.a[0] * W, cy = m.a[1] * H;
  if (m.k === "maat") { const bx = m.b[0] * W, by = m.b[1] * H, dx = bx - cx, dy = by - cy, L = Math.hypot(dx, dy) || 1; cx = (cx + bx) / 2; cy = (cy + by) / 2; if (Math.abs(dx) / L * b.w + Math.abs(dy) / L * b.h > L * .600) { const o = Math.abs(dy) / L * b.w / 2 + Math.abs(dx) / L * b.h / 2 + b.fs * .600, s = cx + dy / L * o > W - b.w / 2 || cy - dx / L * o < b.h / 2 ? -1 : 1; cx += dy / L * o * s; cy -= dx / L * o * s; } }
  const pad = b.fs * .200; return Object.assign(b, { cx: Math.min(Math.max(cx, b.w / 2 + pad), Math.max(W - b.w / 2 - pad, b.w / 2 + pad)), cy: Math.min(Math.max(cy, b.h / 2 + pad), H - b.h / 2 - pad) });
}
function drawMarks(x, marks, W, H) {
  const u = Math.max(W, H); x.lineCap = x.lineJoin = "round";
  for (const m of marks) {
    const edge = light(m.c) ? "#2B2724" : "#FFFFFF", P2 = p => [p[0] * W, p[1] * H], path = new Path2D();
    if (m.k === "vrij") m.p.forEach((p, i) => { const [a, b] = P2(p); i ? path.lineTo(a, b) : path.moveTo(a, b); });
    if (m.k === "pijl" || m.k === "maat") {
      const [ax, ay] = P2(m.a), [bx, by] = P2(m.b), t = Math.atan2(by - ay, bx - ax); path.moveTo(ax, ay); path.lineTo(bx, by);
      if (m.k === "pijl") { const l = u * .042; for (const s of [-1, 1]) { path.moveTo(bx, by); path.lineTo(bx - l * Math.cos(t + s * .550), by - l * Math.sin(t + s * .550)); } }
      else { const l = u * .018; for (const [px, py] of [[ax, ay], [bx, by]]) { path.moveTo(px - l * Math.sin(t), py + l * Math.cos(t)); path.lineTo(px + l * Math.sin(t), py - l * Math.cos(t)); } }
    }
    if (m.k !== "tekst") { x.strokeStyle = edge; x.lineWidth = u * .0135; x.stroke(path); x.strokeStyle = m.c; x.lineWidth = u * .0075; x.stroke(path); }
    if (m.t) { const b = labelAt(x, m, W, H), r = b.h * .260; x.beginPath(); x.roundRect ? x.roundRect(b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h, r) : x.rect(b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h); x.fillStyle = m.c; x.fill(); x.lineWidth = u * .0035; x.strokeStyle = edge; x.stroke(); x.fillStyle = light(m.c) ? "#2B2724" : "#FFFFFF"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(m.t, b.cx, b.cy + b.fs * .040); }
  }
}
async function drawSheet(id, after) {
  const p = await DB.photoGet(id); if (!p) return;
  const url = URL.createObjectURL(p.orig || p.blob), img = new Image(); img.alt = "Foto"; img.src = url;
  try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); return toast("Deze foto kan niet geopend worden"); }
  let marks = JSON.parse(JSON.stringify(p.marks || [])), tool = "pijl", color = DWC[0][0], cur = null, ask = null, W = 0, H = 0, busy = false; const hist = marks.map((m, i) => JSON.stringify(marks.slice(0, i))); // ook een eerder bewaarde tekening is stap voor stap weg te halen
  const T = { pijl: ["Pijl", `<path d="M5 19 19 5M10 5h9v9"/>`], maat: ["Maat", `<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>`], tekst: ["Tekst", `<path d="M5 6h14M12 6v13"/>`], vrij: ["Vrij", `<path d="M4 17c3-9 6-9 7-4s4 4 9-6"/>`] }, svg = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const el = document.createElement("div"); el.id = "draw"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Tekenen op foto");
  el.innerHTML = `<header><button class="iconbtn" id="dwX" aria-label="Sluiten zonder opslaan">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button><h1>Tekenen</h1><button class="iconbtn" id="dwU" aria-label="Ongedaan maken">${svg('<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button><button class="btn" id="dwOk">Opslaan</button></header><div id="dwS"><canvas></canvas></div><div id="dwB"></div>`;
  document.body.appendChild(el); const st = el.querySelector("#dwS"), cv = st.querySelector("canvas"), x = cv.getContext("2d"); st.insertBefore(img, cv);
  const paint = () => { const d = cv.width / W; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); drawMarks(x, cur ? marks.concat(cur) : marks, W, H); el.querySelector("#dwU").disabled = !hist.length; };
  const fit = () => { const w = st.clientWidth, h = st.clientHeight; if (!w || !h) return; const s = Math.min(w / img.naturalWidth, h / img.naturalHeight); W = img.naturalWidth * s; H = img.naturalHeight * s; for (const e of [img, cv]) Object.assign(e.style, { width: W + "px", height: H + "px", left: (w - W) / 2 + "px", top: (h - H) / 2 + "px" }); const d = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * d); cv.height = Math.round(H * d); paint(); };
  const push = () => { hist.push(JSON.stringify(marks)); };
  const bar = () => {
    el.querySelector("#dwB").innerHTML = ask ? `<div class="dwi"><input type="text" id="dwT" maxlength="40" autocomplete="off" aria-label="${ask.m.k === "maat" ? "Maat" : "Tekst"}" placeholder="${ask.m.k === "maat" ? "bijv. 0,06 m" : "bijv. Put 14"}" value="${esc(ask.m.t || "")}"><button class="btn" id="dwTok">Klaar</button></div>`
      : `<div class="dwc">${DWC.map(([c, n]) => `<button data-c="${c}" class="${c === color ? "on" : ""}" aria-label="${n}" aria-pressed="${c === color}"><span style="background:${c}"></span></button>`).join("")}<small>Origineel blijft bewaard</small></div><div class="dwt">${Object.entries(T).map(([k, v]) => `<button data-t="${k}" class="${k === tool ? "on" : ""}" aria-pressed="${k === tool}">${svg(v[1])}${v[0]}</button>`).join("")}</div>`;
    el.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { color = b.dataset.c; bar(); }); el.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { tool = b.dataset.t; bar(); });
    if (ask) { const t = el.querySelector("#dwT"); t.focus(); t.onkeydown = e => { if (e.key === "Enter") finish(); }; t.oninput = () => { ask.m.t = t.value; paint(); }; el.querySelector("#dwTok").onclick = finish; }
  };
  const finish = () => { if (!ask) return; const m = ask.m; m.t = (m.t || "").trim(); if (!m.t && m.k === "tekst") marks = marks.filter(y => y !== m); if (JSON.stringify(marks) === hist[hist.length - 1]) hist.pop(); ask = null; bar(); paint(); };
  const pt = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / W)), Math.min(1, Math.max(0, (e.clientY - r.top) / H))]; };
  const dist = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H);
  let drag = null, pid = null;
  cv.onpointerdown = e => {
    if (pid !== null || busy) return; if (ask) return finish(); e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (er) { } const a = pt(e);
    if (tool === "tekst") { const hitM = marks.slice().reverse().find(m => { if (!m.t) return false; const b = labelAt(x, m, W, H); return Math.abs(a[0] * W - b.cx) < b.w / 2 + 8 && Math.abs(a[1] * H - b.cy) < b.h / 2 + 8; }); drag = { m: hitM || null, a, o: hitM ? hitM.a.slice() : null, moved: false }; return; }
    cur = tool === "vrij" ? { k: "vrij", c: color, p: [a] } : { k: tool, c: color, a, b: a };
  };
  cv.onpointermove = e => {
    if (e.pointerId !== pid) return; const b = pt(e);
    if (drag) { if (drag.m && drag.m.k === "tekst" && (drag.moved || dist(drag.a, b) > 8)) { if (!drag.moved) { push(); drag.moved = true; } drag.m.a = [drag.o[0] + b[0] - drag.a[0], drag.o[1] + b[1] - drag.a[1]].map(v => Math.min(1, Math.max(0, v))); paint(); } return; }
    if (!cur) return; if (cur.k === "vrij") { if (dist(cur.p[cur.p.length - 1], b) > 3) cur.p.push(b); } else cur.b = b; paint();
  };
  const up = e => {
    if (e.pointerId !== pid) return; pid = null;
    if (drag) { const d = drag; drag = null; if (d.moved || e.type === "pointercancel") return; push(); let m = d.m; if (!m) { m = { k: "tekst", c: color, a: d.a, t: "" }; marks.push(m); } ask = { m }; bar(); return; }
    const m = cur; cur = null; if (!m || e.type === "pointercancel") return paint();
    if (m.k === "vrij" ? m.p.length < 3 : dist(m.a, m.b) < 14) { paint(); return toast(m.k === "vrij" ? "Teken met je vinger over de foto" : "Sleep over de foto"); }
    push(); marks.push(m); if (m.k === "maat") { ask = { m }; bar(); } paint();
  };
  cv.onpointerup = cv.onpointercancel = up;
  const ro = new ResizeObserver(fit); ro.observe(st);
  const close = () => { ro.disconnect(); el.remove(); img.removeAttribute("src"); URL.revokeObjectURL(url); cv.width = cv.height = 0; after(); };
  el.querySelector("#dwX").onclick = close;
  el.querySelector("#dwU").onclick = () => { if (ask) { ask = null; bar(); } if (hist.length) marks = JSON.parse(hist.pop()); paint(); };
  el.querySelector("#dwOk").onclick = async () => {
    if (busy) return; finish(); if (JSON.stringify(marks) === JSON.stringify(p.marks || [])) return close(); busy = true; el.querySelector("#dwOk").disabled = true;
    try {
      const r = await DB.photoGet(id);
      if (!marks.length) { r.blob = r.orig; r.type = r.origType; r.exifGps = r.origExif; for (const k of ["orig", "origType", "origExif", "marks", "rev"]) delete r[k]; }
      else {
        const s = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); // origineel blijft op volle grootte bewaard
        const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height); drawMarks(g, marks, c.width, c.height); const out = await new Promise(f => c.toBlob(f, "image/jpeg", .900)); c.width = c.height = 0; if (!out) throw new Error("te weinig geheugen");
        if (!r.orig) { r.orig = r.blob; r.origType = r.type; r.origExif = !!r.exifGps; }
        Object.assign(r, { blob: out, type: "image/jpeg", exifGps: false, marks, rev: uid("r") }); // de plaats komt bij export uit lat/lng
      }
      r.thumb = await makeThumb(r.blob); await DB.photoPut(r); for (const k of [id, id + ":f"]) if (urlCache.has(k)) { URL.revokeObjectURL(urlCache.get(k)); urlCache.delete(k); }
      toast(marks.length ? "Tekening opgeslagen" : "Tekening weggehaald"); if (BK.at) BK.dirty = true; close();
    } catch (e) { busy = false; el.querySelector("#dwOk").disabled = false; toast("Opslaan mislukt: " + e.message); }
  };
  bar(); fit(); if (document.fonts && document.fonts.load) document.fonts.load("800 20px Nunito").then(paint).catch(() => { });
}
const _photoViewer6 = photoViewer;
photoViewer = async function (id, o = {}) {
  await _photoViewer6(id, o); const a = sheet.querySelector(".viewer ~ .actions"); if (!a) return;
  a.insertAdjacentHTML("beforebegin", `<button class="btn block" id="vDr" style="margin-top:14px">${I.pen} Tekenen</button>`);
  $("#vDr").onclick = () => drawSheet(id, () => photoViewer(id, o));
};

/* =================== Start =================== */
(async function start6() {
  while (!window.VW_READY) await new Promise(r => setTimeout(r, 100));
  try { BK = Object.assign(BK, await DB.get("backup") || {}); } catch (e) { return; }
  await bkLink(); if (view.name === "vandaag") bkNotice();
  setTimeout(bkAuto, 6000); setInterval(bkAuto, 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(bkAuto, 3000); });
})();
