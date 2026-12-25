/* Veldwerk – koppeling met de Android-app (Capacitor).
   Doet niets in een gewone browser. In de Android-app:
   - geeft de lopende klok door aan melding, statusbalk, snelmenutegel en herinnering
   - voert acties uit van meldingsknoppen en tegel (Vertrek, Wissel, Notitie, Pin)
   - slaat exports op in Downloads/Veldwerk en deelt ze via het Android-deelmenu */
"use strict";
(function () {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const V = C.Plugins && C.Plugins.Veldwerk;
  if (!V) return;
  window.VW_NATIVE = true;

  function stateObj() {
    const o = { running: null, travel: null, reminderHour: S.settings.reminderHour || 18 };
    const r = running();
    if (r) {
      const onP = segsOn(dkey(new Date())).filter(s => s.pid === r.pid);
      const first = onP.length ? onP[0].start : r.start;
      o.running = { nr: pnr(r.pid), name: pname(r.pid), start: new Date(first).getTime(), since: hm(first) };
    } else if (S.travel) {
      o.travel = { since: new Date(S.travel.since).getTime(), from: S.travel.fromPid ? pnr(S.travel.fromPid) : "" };
    }
    // gegevens voor de widgets
    const dark = S.settings.theme === "dark" || (S.settings.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    o.theme = dark ? "dark" : "light";
    const k = dkey(new Date());
    o.meas = S.meas.filter(m => nextStep(m)).sort((a, b) => (b.steps.gemeten || b.created).localeCompare(a.steps.gemeten || a.created)).slice(0, 40).map(m => {
      const n = nextStep(m);
      const lbl = m.kind === "kd" ? n[1] : (n[0] === "gemeten" ? "Gepland" : NEXTLBL[n[0]]);
      return { id: m.id, title: m.name, sub: (m.pids.map(pnr).join(" + ") || "") + (m.steps.gemeten ? " · " + dtShort(m.steps.gemeten) : ""), pill: lbl, warn: n[0] === "export" };
    });
    o.tasks = S.tasks.filter(t => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).slice(0, 40).map(t => ({
      id: t.id, title: t.title, sub: [t.due ? (t.due === k ? "vandaag" : t.due < k ? "te laat · " + dShort(t.due) : dShort(t.due)) : "", t.mid && M(t.mid) ? M(t.mid).name : ""].filter(Boolean).join(" · "),
      pill: t.pid && P(t.pid) ? woCode(t.pid) : "", warn: !!(t.due && t.due <= k) }));
    o.notes = S.notes.slice().sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created)).slice(0, 30).map(n => ({
      id: n.id, title: n.title || "Notitie", sub: dtShort(n.created) + (n.photos.length ? " · " + n.photos.length + " foto" + (n.photos.length > 1 ? "'s" : "") : ""),
      pill: n.pids[0] ? woCode(n.pids[0]) : "", warn: !!(n.action && !n.actionDone) }));
    o.radius = S.settings.radius || 150;
    o.projects = activeProjects().map(p => ({ id: p.id, nr: p.nr, name: p.name || "", code: woCode(p.id), indirect: !!p.indirect, locs: (p.locs || []).slice(-20).map(l => [l.lat, l.lng]) }))
      .sort((a, b) => lastUse(b.id).localeCompare(lastUse(a.id)) || a.nr.localeCompare(b.nr));
    o.runningPid = r ? r.pid : "";
    o.dayMins = Math.round(segsOn(k).reduce((a, s) => a + segMins(s), 0));
    // voor Clippy: uren van de laatste 6 weken (agenda en urenportaal) en de taken met werkorder
    const since = dkey(new Date(Date.now() - 41 * 864e5));
    o.segsSince = since;
    o.segs = S.segs.filter(s => dkey(s.start) >= since).sort((a, b) => a.start.localeCompare(b.start)).map(s => ({
      id: s.id, d: dkey(s.start), nr: pnr(s.pid), code: woCode(s.pid), name: pname(s.pid), kind: s.kind || "werk",
      start: new Date(s.start).getTime(), end: s.end ? new Date(s.end).getTime() : 0 }));
    o.dayKey = k;
    o.dayAt = Date.now();
    // voor de kennisbank in Clippy: werkorders met hun laatst gepinde locatie
    o.projs = S.projects.filter(p => !p.indirect && (p.locs || []).length).map(p => { const l = p.locs[p.locs.length - 1]; return { nr: woCode(p.id), name: p.name || "", lat: l.lat, lon: l.lng }; }).slice(0, 300);
    // voor de werkpagina in Clippy: alle metingen van het laatste jaar met hun volgende stap
    const jaar = new Date(Date.now() - 365 * 864e5).toISOString();
    o.measAll = S.meas.filter(m => nextStep(m) || (m.steps.gemeten || m.created) >= jaar).sort((a, b) => (b.steps.gemeten || b.created).localeCompare(a.steps.gemeten || a.created)).slice(0, 250).map(m => {
      const n = nextStep(m); return { id: m.id, ti: m.name, wn: m.pids.map(woCode).filter(Boolean), d: m.steps.gemeten ? dkey(m.steps.gemeten) : "", next: n ? n[0] : "", nextTi: n ? n[1] : "" };
    });
    return o;
  }
  let last = "";
  window.nativeSync = function () {
    const s = JSON.stringify(stateObj());
    if (s === last) return;
    last = s;
    V.sync(JSON.parse(s)).catch(() => { });
  };
  const _save = save;
  save = function () { _save(); nativeSync(); };

  function applyPin(op) {
    const p = P(op.pid); if (!p) return;
    const at = new Date(op.at).toISOString();
    if (op.link && typeof op.lat === "number") p.locs.push({ lat: op.lat, lng: op.lng, at });
    const tr = S.travel;
    stopRunning(at);
    if (tr && new Date(at) - new Date(tr.since) >= 60000) startSeg(p.id, tr.since, "reis").end = at;
    S.travel = null;
    startSeg(p.id, at, "werk", typeof op.lat === "number" ? { lat: op.lat, lng: op.lng } : null);
  }
  function applyAdd(op) {
    const d = op.data || {}, at = new Date(op.at || Date.now()).toISOString();
    if (op.kind === "task") S.tasks.push({ id: uid("t"), title: d.title || "Taak", due: d.due || "", done: false, pid: d.pid || "", mid: "", noteId: "", created: at });
    else if (op.kind === "note") { const n = newNote({ title: d.title || "", body: d.body || "", pids: d.pid ? [d.pid] : [], action: !!d.action, created: at }); n.id = uid("n"); if (!n.title) n.title = (n.body.split("\n")[0] || "Notitie").slice(0, 60); S.notes.push(n); syncActionTask(n); }
    else if (op.kind === "meas") S.meas.push({ id: uid("m"), name: d.name || "Meting", pids: d.pid ? [d.pid] : [], steps: { gemeten: d.gemeten === false ? null : at, export: null, verwerkt: null, verzonden: null, projectmap: null }, created: at });
  }
  async function applyOps() {
    try {
      const r = await V.pendingOps(); const ops = JSON.parse((r && r.ops) || "[]");
      let n = 0;
      ops.sort((a, b) => (a.at || 0) - (b.at || 0));
      for (const op of ops) if (op.type === "pin") { applyPin(op); n++; }
      else if (op.type === "add") { applyAdd(op); n++; }
      else if (op.type === "depart") { const rr = running(); if (rr) { const at = new Date(op.at).toISOString(); if (op.meas && !(P(rr.pid) || {}).indirect) S.meas.push({ id: uid("m"), name: genName(rr.pid, "M"), pids: [rr.pid], steps: { gemeten: at, export: null, verwerkt: null, verzonden: null, projectmap: null }, created: at }); stopRunning(at); S.travel = op.travel === false ? null : { since: at, fromPid: rr.pid }; n++; } }
      else if (op.type === "switch") { const rr = running(); if (P(op.pid)) { const at = new Date(op.at).toISOString(); stopRunning(at); S.travel = null; startSeg(op.pid, at, "werk", rr && rr.lat ? { lat: rr.lat, lng: rr.lng } : null); n++; } }
      else if (op.type === "stoptravel") { if (S.travel) { S.travel = null; n++; } }
      else if (op.type === "taskdone") { const t = T(op.id); if (t && !t.done) { t.done = true; t.doneAt = new Date(op.at || Date.now()).toISOString(); if (t.noteId && N(t.noteId)) N(t.noteId).actionDone = true; n++; } }
      if (n) { save(); render(); toast(n === 1 ? "Widget-actie verwerkt" : n + " widget-acties verwerkt"); }
    } catch (e) { }
  }
  async function doAction() {
    await applyOps();
    let a = null;
    try { const r = await V.pendingAction(); a = r && r.action; } catch (e) { return; }
    if (!a) return;
    closeSheet(); back.length = 0; view = { name: "vandaag" }; render();
    const r = running();
    if (a === "depart") { if (r) departSheet(); }
    else if (a === "switch") { if (r) switchSheet(); }
    else if (a === "note") { noteSheet(newNote({ pids: r ? [r.pid] : [] })); }
    else if (a === "pin") { if (!r) doPin(); }
    else if (a === "stoptravel") { S.travel = null; save(); render(); toast("Reistijd gestopt"); }
    else if (a === "editday") { go("dagbewerken", { k: dkey(new Date()) }); }
    else if (a.startsWith("editday:")) { go("dagbewerken", { k: a.slice(8) }); }
    else if (a.startsWith("start:")) { let pre = {}; try { pre = JSON.parse(a.slice(6)); } catch (e) { pre = { nr: a.slice(6) }; } doPin(pre); }
    else if (a.startsWith("meas:")) { if (M(a.slice(5))) go("meting", { id: a.slice(5) }); }
    else if (a.startsWith("task:")) { if (T(a.slice(5))) taskSheet(T(a.slice(5))); }
    else if (a.startsWith("note:")) { if (N(a.slice(5))) noteSheet(N(a.slice(5))); }
    else if (a === "new:meas") { measNewSheet(r ? r.pid : ""); }
    else if (a === "new:task") { taskSheet(null, { pid: r ? r.pid : "" }); }
    else if (a === "new:note") { noteSheet(newNote({ pids: r ? [r.pid] : [] })); }
  }
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => nativeSync()); } catch (e) { }
  setInterval(() => { if (!document.hidden) applyOps().then(() => nativeSync()); }, 60000);
  try { V.addListener("ops", () => applyOps().then(() => nativeSync())); } catch (e) { }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) doAction().then(() => nativeSync()); });

  // Exports: opslaan in Downloads/Veldwerk + delen via Android
  deliver = function (blob, name, done) {
    const mime = blob.type || "application/octet-stream";
    openSheet(`<h3>Opslaan…</h3><p class="lead">${esc(name)}</p>`);
    b64(blob).then(data => V.saveFile({ name, mime, data })).then(res => {
      if (done) done();
      openSheet(`<h3>Export klaar</h3><p class="lead">${esc(name)} · ${(blob.size / 1048576).toFixed(1)} MB${res && res.saved ? "<br>Opgeslagen in Downloads/Veldwerk" : ""}</p>
        <div class="actions" style="flex-direction:column"><button class="btn" id="nShare">${I.share} Delen (mail, Teams, Drive…)</button><button class="btn ghost" data-act="close">Sluit</button></div>`, () => {
        $("#nShare").onclick = () => V.shareFile({ name, mime }).catch(e => toast(e.message || "Delen mislukt"));
      });
    }).catch(e => { closeSheet(); toast("Opslaan mislukt: " + (e.message || e)); });
  };

  const _settings = settingsSheet;
  settingsSheet = async function () {
    await _settings();
    const acts = sheet.querySelector(".actions"); if (!acts || !V.openWidgetSettings) return;
    const d = document.createElement("div");
    d.innerHTML = `<div class="q">Widgets</div><button class="btn ghost block" id="wSet">Widgets aanpassen (kleuren, dekking, grootte)</button>`;
    acts.before(d);
    $("#wSet").onclick = () => V.openWidgetSettings().then(r => { if (r && r.count === 0) toast("Plaats eerst een Veldwerk-widget op je startscherm"); }).catch(e => toast(e.message || "Widgets aanpassen mislukt"));
  };
  /* Werkorderlijst uit Clippy (de Pi haalt hem uit het AW-portaal). Bij het typen van een werkorder krijg je suggesties,
     en de omschrijving wordt ingevuld als die nog leeg is. Wordt bewaard, werkt dus ook zonder verbinding. */
  const WK = "vw-wo";
  const woCache = () => { try { return JSON.parse(localStorage.getItem(WK) || "null"); } catch { return null; } };
  async function loadWo(force) {
    if (!V.clippyWo) return;
    const c = woCache(); if (!force && c && Date.now() - c.at < 12 * 3600e3) return;
    try {
      const l = await V.clippyWo(); if (!l || !l.url || !l.key) return;
      const r = await piVraag(l.url + "?key=" + encodeURIComponent(l.key), { ms: 60000 }); if (r.status !== 200) return; // zie app6.js
      const j = r.data; if (j && Array.isArray(j.list) && j.list.length) { localStorage.setItem(WK, JSON.stringify({ at: Date.now(), list: j.list })); }
    } catch (e) { }
  }
  /* Eigen lijst onder het veld: zoekt op nummer en op omschrijving, hooguit 5 regels. De lijst van Android zelf
     (datalist) lag door het scherm heen en paste niet bij de stijl. */
  const NAME_OF = { pNr: "pNm", eNr: "eNm" };
  const woEl = () => document.getElementById("woSug"), woWeg = () => { const e = woEl(); if (e) e.remove(); };
  const woOms = (t, w) => { const nm = document.getElementById(NAME_OF[t.id]); if (nm && (!nm.value.trim() || nm.value === nm.dataset.auto)) { nm.value = w.oms || ""; nm.dataset.auto = nm.value; } };
  function woZoek(q) {
    const c = woCache(), w = norm(q).split(/\s+/).filter(Boolean); if (!c || !w.length) return { w, hits: [] };
    const nq = norm(q).trim(), hits = [];
    for (const x of c.list) { const nr = norm(x.nr), oms = norm(x.oms), all = nr + " " + oms; if (w.every(k => all.includes(k))) hits.push({ x, s: nr.startsWith(nq) ? 0 : nr.includes(nq) ? 1 : 2 }); }
    return { w, hits: hits.sort((a, b) => a.s - b.s || a.x.nr.localeCompare(b.x.nr)) };
  }
  function woToon(t) {
    woWeg(); const { w, hits } = woZoek(t.value), v = t.value.trim().toUpperCase();
    if (!hits.length || (hits.length === 1 && hits[0].x.nr.toUpperCase() === v)) return;
    const d = document.createElement("div"); d.id = "woSug"; d.className = "card list";
    d.innerHTML = hits.slice(0, 5).map((h, i) => `<button type="button" class="lrow" data-i="${i}"><span class="tx"><b>${hl(h.x.nr, w)}</b>${h.x.oms ? `<small>${hl(h.x.oms, w)}</small>` : ""}</span></button>`).join("") + (hits.length > 5 ? `<div class="meta">Nog ${hits.length - 5}: typ verder</div>` : "");
    (t.closest(".pair") || t).after(d);
    inBeeld();
    d.onpointerdown = e => e.preventDefault(); // veld houdt de focus, anders verdwijnt de lijst vóór de tik
    d.querySelectorAll("[data-i]").forEach(b => b.onclick = () => { const x = hits[+b.dataset.i].x; t.value = x.nr; woOms(t, x); woWeg(); t.blur(); });
  }
  document.addEventListener("focusin", e => { const t = e.target; if (t && NAME_OF[t.id] && woCache()) { t.autocomplete = "off"; woToon(t); } });
  document.addEventListener("focusout", e => { if (e.target && NAME_OF[e.target.id]) woWeg(); });
  document.addEventListener("input", e => {
    const t = e.target; if (!t || !NAME_OF[t.id]) return;
    const c = woCache(); if (!c) return;
    const w = c.list.find(x => x.nr.toUpperCase() === t.value.trim().toUpperCase()); if (w) woOms(t, w);
    woToon(t);
  });
  window.vwWoReload = () => loadWo(true);

  /* Pin zonder bekende werkorder in de buurt? Kijk in de werkorderlijst (met werkadressen uit het portaal en
     locaties die eerder in Veldwerk zijn gepind) welke werkorder hier ligt, en vul die alvast in. */
  const _pin = pinSheet;
  pinSheet = function (pos, at, pre) {
    _pin(pos, at, pre);
    try {
      if (pre && pre.nr) return;
      const near = nearestProject(pos.lat, pos.lng);
      if (near && near.d <= (S.settings.radius || 150)) return;
      const c = woCache(); if (!c) return;
      let best = null;
      for (const w of c.list) { if (w.lat == null || w.lon == null) continue; const d = distM({ lat: pos.lat, lng: pos.lng }, { lat: w.lat, lng: w.lon }); if (d <= 400 && (!best || d < best.d)) best = { w, d }; }
      if (!best) return;
      const w = best.w, ex = S.projects.find(p => woCode(p.id) === w.nr.toUpperCase());
      if (ex && $("#pWo")) { $("#pWo").value = ex.id; $("#pWo").dispatchEvent(new Event("change")); }
      else {
        const b = sheet.querySelector('[data-m="nieuw"]'); if (b) b.click();
        if ($("#pNr")) $("#pNr").value = w.nr; if ($("#pNm") && !$("#pNm").value) $("#pNm").value = w.oms || "";
      }
      const lead = sheet.querySelector(".lead");
      if (lead) lead.insertAdjacentHTML("afterend", `<p class="lead" style="color:var(--accent)">Werkadres van ${esc(w.nr)} ligt op ${Math.round(best.d)} m: alvast ingevuld.</p>`);
    } catch (e) { }
  };

  const boot = () => {
    if (!window.VW_READY) { setTimeout(boot, 300); return; }
    if (!S.settings.mods) { S.settings.mods = { lm: true, kd: false }; _save(); }
    V.requestNotify().catch(() => { });
    doAction().then(() => nativeSync());
    setTimeout(() => loadWo(false), 2500);
  };
  boot();
})();
