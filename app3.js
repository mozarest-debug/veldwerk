/* Veldwerk v1.2 – Kwaliteitsdienst: Troxler (proef 8) met lab, steekring en asfalt (nucleair).
   Vult het Excel-sjabloon van de KD; werkt in de webversie (iPhone) en de Android-app. */
"use strict";

const ASFLAGEN = ["Onderlaag", "Tussenlaag", "Deklaag", "Tijdelijke deklaag"];
const ASFSTEPS = [["gemeten", "Gemeten", "Gemeten"], ["rapport", "Gerapporteerd", "Rapport"]];
const SKRINGEN = { SK1: 585.25, SK2: 584.53, SK3: 582.08 };
const ONDERLAAG_Q = ["Is de fundering gemeten", "Is de fundering goedgekeurd", "Is de onderlaag voldoende vlak", "Is de fundering voldoende vochtig"];
const ASFALT_Q = ["Is er voldoende kleef aangebracht", "Is de kleef op een schoon/droog oppervlak aangebracht", "Zijn de naden voorzien van een kleeflaag", "Is de bitumenemulsie gebroken voordat asfalt is aangebracht", "Is er zichtbaar water op de weg", "Wordt er gebruikgemaakt van de voegverwarming", "Is de aanvoercapaciteit afgestemd op de verwerkingscapaciteit", "Liggen bij opeenvolgende lagen de langsnaden 15 cm uit elkaar", "Heeft het oppervlak achter de machine een gelijkmatige textuur", "Voldoet de maximale korrelafmeting bij de laagdikte", "Wordt bij langere onderbrekingen de machine leeg gedraaid"];

const nv = v => { const n = parseFloat(String(v ?? "").replace(",", ".")); return isFinite(n) ? n : null; };
const nl = (n, d) => n === null || !isFinite(n) ? "–" : n.toFixed(d).replace(".", ",");
const kdType = m => (m.kd && m.kd.type) || "p8";

stepsOf = m => m && m.kind === "kd" ? (kdType(m) === "asf" ? ASFSTEPS : KDSTEPS) : STEPS;

/* ---------- nieuwe KD-meting ---------- */
function kdNew(pid, type, laag) {
  const at = nowISO(), pr = P(pid) || {};
  const prev = S.meas.filter(x => x.kind === "kd").sort((a, b) => b.created.localeCompare(a.created));
  const same = prev.find(x => x.pids.includes(pid)) || prev[0];
  const sameT = prev.find(x => kdType(x) === type && x.pids.includes(pid)) || prev.find(x => kdType(x) === type);
  const sk = same && same.kd || {}, st = sameT && sameT.kd || {};
  const d = dkey(new Date()).split("-").reverse().join("-");
  const k = {
    type, opdrachtgever: sk.opdrachtgever || "", tav: same && same.pids.includes(pid) ? sk.tav || "" : "",
    project: same && same.pids.includes(pid) ? sk.project || pr.name || "" : (pr.name || ""), locatie: "", klantnr: woCode(pid),
    kwnr: same && same.pids.includes(pid) ? sk.kwnr || "" : "", datum: dkey(new Date()), points: []
  };
  if (type === "sk") Object.assign(k, { materiaal: st.materiaal || "Zand", ring: st.ring || "SK1", rings: Object.assign({}, SKRINGEN, st.rings || {}), mpd: "", eisInd: st.eisInd || 93, eisGem: st.eisGem || 98 });
  if (type === "asf") Object.assign(k, {
    laag: laag || ASFLAGEN[0], locatie: st.locatie || "", mengsel: st.mengsel || "", mengselnr: st.mengselnr || "", installatie: st.installatie || "", onderliggend: "N.V.T.", laagdikte: "",
    laborant: st.laborant || "", ref: st.ref || "", refMengsel: st.refMengsel || "", vmin: st.vmin || "", vmax: st.vmax || "",
    checks: {}, weer: { alg: "", temp: "", wind: "", at: "" }, asfTemp: { tijd: "", temp: "", gelijk: "" },
    machines: Object.assign({ afwerk: "", wals1: "", wals2: "", wals3: "", voldoende: "" }, st.machines ? { afwerk: st.machines.afwerk, wals1: st.machines.wals1, wals2: st.machines.wals2, wals3: st.machines.wals3 } : {}), opm: ""
  });
  const label = type === "sk" ? "steekring" : "asfalt " + k.laag.toLowerCase();
  const m = { id: uid("m"), kind: "kd", name: `${woCode(pid)} ${label} ${d}`, pids: [pid], steps: type === "asf" ? { gemeten: null, rapport: null } : { gemeten: null, lab: null, labklaar: null, rapport: null }, created: at, kd: k };
  S.meas.push(m); save();
  if (type === "asf") fetchWeather(m, false);
  return m;
}

/* ---------- weer (Open-Meteo, gratis, alleen coördinaten) ---------- */
const WMO = c => c === 0 ? "Onbewolkt" : c <= 1 ? "Overwegend zonnig" : c === 2 ? "Half bewolkt" : c === 3 ? "Bewolkt" : c <= 48 ? "Mist" : c <= 57 ? "Motregen" : c <= 67 ? "Regen" : c <= 77 ? "Sneeuw" : c <= 82 ? "Regenbuien" : c <= 86 ? "Sneeuwbuien" : "Onweer";
const BFT = ms => [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].findIndex(x => ms < x) < 0 ? 12 : [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].findIndex(x => ms < x);
async function fetchWeather(m, loud) {
  const k = m.kd;
  try {
    let lat, lng;
    const pt = k.points.find(p => typeof p.lat === "number");
    if (pt) { lat = pt.lat; lng = pt.lng; } else { const pos = await getPos({ maximumAge: 120000 }); lat = pos.lat; lng = pos.lng; }
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=temperature_2m,weather_code,wind_speed_10m&wind_speed_unit=ms&timezone=auto`;
    const r = await fetch(u); if (!r.ok) throw new Error("weerdienst gaf " + r.status);
    const c = (await r.json()).current;
    k.weer = { alg: WMO(c.weather_code), temp: Math.round(c.temperature_2m) + " °C", wind: BFT(c.wind_speed_10m) + " bft", at: nowISO() };
    save(); if (view && view.id === m.id && !modal.classList.contains("open")) render();
    if (loud) toast("Weer ingevuld");
    return true;
  } catch (e) { if (loud) toast("Weer ophalen mislukt: " + (e.message || "geen locatie")); return false; }
}

/* ---------- berekeningen ---------- */
function p8Calc(k, p) {
  const rhon = nv(p.rhon), b = nv(p.wBak), wn = nv(p.wNat), wd = nv(p.wDroog);
  const lab = b !== null && wn !== null && wd !== null && wd > b;
  const v = lab ? (wn - wd) / (wd - b) * 100 : nv(p.vochtT);
  const ref = nv(p.ref) ?? nv(k.mpd);
  const rhod = rhon !== null && v !== null ? rhon / (1 + v / 100) : null;
  const vg = rhod !== null && ref ? rhod / ref * 100 : null;
  return { v, rhod, vg, lab, ref, voorlopig: !lab || !nv(p.ref) && !nv(k.mpd) };
}
function p8Line(k, p) {
  const c = p8Calc(k, p);
  if (c.v === null) return "Vul vocht % (Troxler) of de lab-gewichten in om de verdichtingsgraad te zien.";
  return `Vocht ${nl(c.v, 1)} % ${c.lab ? "(lab)" : "(Troxler, voorlopig)"} · droge dichtheid ${nl(c.rhod, 0)} kg/m³${c.vg !== null ? ` · verdichtingsgraad <b>${nl(c.vg, 1)} %</b>` : " · MPD/EPD nog onbekend"}`;
}
function vgSpan(vg, eis, voorl) {
  if (vg === null) return "";
  const bad = eis !== null && vg < eis;
  return `<span style="color:${bad ? "var(--danger)" : "var(--ok)"};font-weight:800">${nl(vg, 1)}</span>${voorl ? `<span class="meta">*</span>` : ""}`;
}
function p8VG(k, p) { const c = p8Calc(k, p); return vgSpan(c.vg, nv(k.eisInd), c.voorlopig); }

function skCalc(k, p) {
  const vol = nv(k.rings && k.rings[k.ring]) ?? nv(SKRINGEN[k.ring]);
  const pan = nv(p.pan), nat = nv(p.nat), dr = nv(p.droog);
  const G = pan !== null && nat !== null ? nat - pan : null, H = pan !== null && dr !== null ? dr - pan : null;
  const v = G !== null && H ? (G - H) / H * 100 : null;
  const dd = H !== null && vol ? H / vol * 1000 : null;
  const mpd = nv(p.mpd) ?? nv(k.mpd);
  const vg = dd !== null && mpd ? dd / mpd * 100 : null;
  return { v, dd, vg, mpd, vol };
}
function asfCalc(k, d) {
  const x = nv(d), ref = nv(k.ref), rm = nv(k.refMengsel);
  return { vg: x !== null && ref ? x / ref * 100 : null, hr: x !== null && rm ? (rm - x) / rm * 100 : null };
}

/* ---------- voorblad / kopgegevens ---------- */
kdHeaderSheet = function (m) {
  const k = m.kd, t = kdType(m);
  const mats = ["Zand", "Menggranulaat", "Betongranulaat", "Asfalt"];
  const inp = (id, label, val, ph, type) => `<div><label class="l" for="${id}">${label}</label><input type="${type || "text"}" id="${id}" value="${esc(val ?? "")}" ${ph ? `placeholder="${esc(ph)}"` : ""} ${type === "number" ? 'inputmode="decimal"' : ""}></div>`;
  let extra = "";
  if (t !== "asf") extra += `<label class="l">Materiaal</label><div class="seg" style="--n:2" id="kM">${mats.map(x => `<button data-v="${x}" class="${k.materiaal === x ? "on" : ""}">${x}</button>`).join("")}</div>
    <div class="pair">${inp("kE1", t === "sk" ? "Eis minimaal ≥ %" : "Eis per punt ≥ %", k.eisInd, "", "number")}${inp("kE2", "Eis gemiddeld ≥ %", k.eisGem, "", "number")}</div>
    <div class="pair">${inp("kMpd", "MPD/EPD lab (kg/m³)", k.mpd, "na labonderzoek", "number")}<div></div></div>`;
  if (t === "sk") extra += `<label class="l">Steekring</label><div class="seg" style="--n:3" id="kR">${Object.keys(k.rings).map(x => `<button data-v="${x}" class="${k.ring === x ? "on" : ""}">${x}</button>`).join("")}</div>
    <div class="pair">${inp("kVol", "Volume ring (cm³)", k.rings[k.ring], "", "number")}<div></div></div>`;
  if (t === "asf") extra += `<label class="l">Laag</label><div class="seg" style="--n:2" id="kLg">${ASFLAGEN.map(x => `<button data-v="${x}" class="${k.laag === x ? "on" : ""}">${x}</button>`).join("")}</div>
    <div class="pair">${inp("kMg", "Mengsel", k.mengsel, "AC 22 base/bind")}${inp("kMn", "Mengselnr.", k.mengselnr)}</div>
    <div class="pair">${inp("kIn", "Asfaltinstallatie", k.installatie)}${inp("kLd", "Laagdikte gewenst", k.laagdikte, "8 cm")}</div>
    <div class="pair">${inp("kOl", "Onderliggende laag", k.onderliggend)}${inp("kLb", "Laborant", k.laborant)}</div>
    <div class="pair">${inp("kRef", "Referentiedichtheid (kg/m³)", k.ref, "", "number")}${inp("kRm", "Ref. dichtheid mengsel (kg/m³)", k.refMengsel, "", "number")}</div>
    <div class="pair">${inp("kVmin", "Vmin typeonderzoek (%)", k.vmin, "", "number")}${inp("kVmax", "Vmax typeonderzoek (%)", k.vmax, "", "number")}</div>`;
  openSheet(`<h3>Gegevens rapport</h3>
    <label class="l" for="kO">Opdrachtgever</label><input type="text" id="kO" value="${esc(k.opdrachtgever)}" placeholder="bijv. AW Infrabouw">
    <label class="l" for="kT">T.a.v.</label><input type="text" id="kT" value="${esc(k.tav)}">
    <label class="l" for="kP">Project</label><input type="text" id="kP" value="${esc(k.project)}">
    <div class="pair">${inp("kL", "Meetlocatie", k.locatie, t === "asf" ? "bijv. Krijgsmanlaan" : "bijv. Cunet")}${inp("kK", "Projectnr. klant", k.klantnr)}</div>
    <div class="pair">${inp("kKw", "Projectnr. KD", k.kwnr, "KW23003-022")}${inp("kD", "Datum meting", k.datum, "", "date")}</div>
    ${extra}
    <div class="actions"><button class="btn ghost" data-act="close">Annuleer</button><button class="btn" id="kOk">Opslaan</button></div>`, () => {
    let mat = k.materiaal, ring = k.ring, laag = k.laag;
    const segs = (sel, f) => $$(sel + " button").forEach(b => b.onclick = () => { f(b.dataset.v); $$(sel + " button").forEach(x => x.classList.toggle("on", x === b)); });
    segs("#kM", v => mat = v);
    segs("#kLg", v => laag = v);
    segs("#kR", v => { k.rings[ring] = $("#kVol").value || k.rings[ring]; ring = v; $("#kVol").value = k.rings[v]; });
    const val = id => $(id) ? $(id).value.trim() : undefined;
    $("#kOk").onclick = () => {
      Object.assign(k, { opdrachtgever: val("#kO"), tav: val("#kT"), project: val("#kP"), locatie: val("#kL"), klantnr: val("#kK"), kwnr: val("#kKw"), datum: val("#kD") || k.datum });
      if (t !== "asf") Object.assign(k, { materiaal: mat, eisInd: val("#kE1"), eisGem: val("#kE2"), mpd: val("#kMpd") ? String(Math.round(nv(val("#kMpd")))) : "" });
      if (t === "sk") { k.ring = ring; k.rings[ring] = val("#kVol") || k.rings[ring]; }
      if (t === "asf") {
        const oldLaag = k.laag;
        Object.assign(k, { laag, mengsel: val("#kMg"), mengselnr: val("#kMn"), installatie: val("#kIn"), laagdikte: val("#kLd"), onderliggend: val("#kOl"), laborant: val("#kLb"), ref: val("#kRef"), refMengsel: val("#kRm"), vmin: val("#kVmin"), vmax: val("#kVmax") });
        if (oldLaag !== laag && m.name.includes("asfalt " + oldLaag.toLowerCase())) m.name = m.name.replace("asfalt " + oldLaag.toLowerCase(), "asfalt " + laag.toLowerCase());
      }
      save(); closeSheet(); render();
    };
  });
};

function headerCard(m) {
  const k = m.kd, t = kdType(m);
  const lines = [`${esc(k.opdrachtgever || "–")}${k.tav ? " · t.a.v. " + esc(k.tav) : ""}`, `<b>${esc(k.project || "–")}</b> · ${esc(k.locatie || "meetlocatie?")}`,
    `Klant ${esc(k.klantnr || "–")}${k.kwnr ? " · KD " + esc(k.kwnr) : ""} · ${k.datum ? dShort(k.datum) : ""}`];
  if (t === "sk") lines.push(`${esc(k.materiaal)} · ${esc(k.ring)} ${nl(nv(k.rings[k.ring]), 2)} cm³ · MPD ${esc(k.mpd || "nog onbekend")} · eis ≥ ${esc(k.eisInd)}% / gem ≥ ${esc(k.eisGem)}%`);
  if (t === "asf") lines.push(`${esc(k.laag)} · ${esc(k.mengsel || "mengsel?")} ${k.laagdikte ? "· " + esc(k.laagdikte) : ""}`, `Ref. ${esc(k.ref || "?")} · mengsel ${esc(k.refMengsel || "?")} · Vmin ${esc(k.vmin || "?")} · Vmax ${esc(k.vmax || "?")}`);
  if (t === "p8") lines.push(`${esc(k.materiaal)} · eisen per punt ≥ ${esc(k.eisInd)}% · gemiddeld ≥ ${esc(k.eisGem)}%${k.mpd ? " · MPD " + esc(k.mpd) : ""}`);
  return `<div class="card"><h2>Gegevens rapport <button class="mini" id="kdEd">Bewerk</button></h2><div class="meta" style="line-height:1.6;color:var(--ink)">${lines.join("<br>")}</div></div>`;
}
function stepCard(m) {
  const n = nextStep(m);
  return `<div class="card">${stepsBar(m)}${n ? `<button class="btn block" data-act="stepnow" data-k="${n[0]}" style="margin-top:12px">Markeer: ${esc(n[1].toLowerCase())}</button>` : `<div class="notice" style="margin:12px 0 0">Alle stappen afgerond.</div>`}</div>`;
}

/* ---------- Troxler (proef 8): kop vervangen + samenvatting ---------- */
const _rKD = rKD;
rKD = function (m) {
  const t = kdType(m);
  if (t === "sk") return rSK(m);
  if (t === "asf") return rASF(m);
  _rKD(m);
  setTop(m.name, "Kwaliteitsdienst · Troxler proef 8", { back: true });
  const old = [...$("#main").querySelectorAll(".card")].find(c => /Gegevens voorblad/.test(c.textContent));
  if (old) { old.outerHTML = headerCard(m); $("#kdEd").onclick = () => kdHeaderSheet(m); }
  const k = m.kd, cs = k.points.map(p => p8Calc(k, p)).filter(c => c.vg !== null);
  if (cs.length) {
    const avg = cs.reduce((a, c) => a + c.vg, 0) / cs.length, min = Math.min(...cs.map(c => c.vg));
    const sec = [...$("#main").querySelectorAll(".sec")].find(x => /Meetpunten/.test(x.textContent));
    const d = document.createElement("div"); d.className = "notice"; d.style.marginBottom = "12px";
    d.innerHTML = `Verdichtingsgraad gemiddeld <b>${nl(avg, 1)} %</b> (eis ${esc(k.eisGem)}) · laagste ${vgSpan(min, nv(k.eisInd))} %${cs.some(c => c.voorlopig) ? `<br><span class="meta">* voorlopig: vocht van de Troxler of MPD nog niet uit het lab</span>` : ""}`;
    if (sec) sec.before(d);
  }
};

/* ---------- Steekring ---------- */
function rSK(m) {
  const k = m.kd;
  setTop(m.name, "Kwaliteitsdienst · steekring", { back: true });
  const cs = k.points.map(p => skCalc(k, p)), ok = cs.filter(c => c.vg !== null);
  const dry = k.points.filter(p => nv(p.droog) !== null).length;
  const avg = ok.length ? ok.reduce((a, c) => a + c.vg, 0) / ok.length : null;
  $("#main").innerHTML = `${stepCard(m)}${headerCard(m)}
    <div class="sec">Meetpunten · ${k.points.length}/10</div>
    ${k.points.length && dry < 2 ? `<div class="notice" style="margin-bottom:10px">Droog gewicht: ${dry} van minimaal 2 monsters gewogen in het lab.</div>` : ""}
    <div class="card" style="padding:6px 14px"><table class="st"><thead><tr><th>#</th><th class="r">Diepte</th><th class="r">Vocht</th><th class="r">DD</th><th class="r">VG %</th></tr></thead><tbody>
      ${k.points.map((p, i) => { const c = cs[i]; return `<tr class="click" data-sp="${i}"><td><b>${p.nr}</b></td><td class="r num">${esc(p.diepte || "")}</td><td class="r num">${c.v !== null ? nl(c.v, 1) : `<span class="meta">${nv(p.nat) !== null ? "droog?" : "–"}</span>`}</td><td class="r num">${nl(c.dd, 0)}</td><td class="r num">${vgSpan(c.vg, nv(k.eisInd))}</td></tr>`; }).join("") || `<tr><td colspan="5" class="empty">Nog geen meetpunten.</td></tr>`}
    </tbody></table></div>
    ${avg !== null ? `<div class="notice" style="margin:10px 0">Gemiddeld <b style="color:${avg < nv(k.eisGem) ? "var(--danger)" : "var(--ok)"}">${nl(avg, 1)} %</b> · eis gemiddeld ${esc(k.eisGem)} % · minimaal ${esc(k.eisInd)} %</div>` : ""}
    ${k.points.length < 10 ? `<button class="btn block" id="skAdd" style="margin:12px 0">+ Meetpunt</button>` : ""}
    <button class="btn ghost block" id="kdExp">${I.share} Exporteer Excel</button>
    <div class="actions"><button class="btn ghost" data-act="renamemeas">Naam wijzigen</button><button class="btn danger" data-act="delmeas">Verwijder</button></div>`;
  $("#kdEd").onclick = () => kdHeaderSheet(m);
  if ($("#skAdd")) $("#skAdd").onclick = () => skPointSheet(m, -1);
  $$("[data-sp]").forEach(r => r.onclick = () => skPointSheet(m, +r.dataset.sp));
  $("#kdExp").onclick = () => kdExport(m);
  injectMeasTasks(m);
  setFab(k.points.length < 10 ? () => skPointSheet(m, -1) : null);
}
function skPointSheet(m, idx, pd) {
  const k = m.kd, isNew = idx < 0, last = k.points[k.points.length - 1];
  if (isNew && k.points.length >= 10) return toast("Het sjabloon heeft plek voor 10 punten");
  const p = pd || (isNew ? { id: uid("sp"), nr: k.points.length + 1, diepte: last ? last.diepte : "", pan: last ? last.pan : "", nat: "", droog: "", mpd: "", opm: "", lat: null, lng: null, at: nowISO() } : Object.assign({}, k.points[idx]));
  const locTxt = () => typeof p.x === "number" && p.src && p.src !== "gps" ? `RD ${rdNum(p.x)} · ${rdNum(p.y)} (${locSrcName(p.src)}${p.sigma != null ? ", σ " + rdNum(p.sigma) + " m" : ""})` : typeof p.lat === "number" ? `GPS ${fmtLL(p.lat, p.lng)}${p.acc ? " ±" + Math.round(p.acc) + " m" : ""}` : "GPS zoeken…";
  openSheet(`<h3>Steekring · punt ${p.nr}</h3>
    <div class="meta">${esc(k.ring)} · ${nl(nv(k.rings[k.ring]), 2)} cm³</div>
    <div class="meta num" style="margin:4px 0 4px"><span id="sGps">${locTxt()}</span> <button class="mini" id="sS" style="margin-left:6px">Statisch</button><button class="mini" id="sM" style="margin-left:6px">Luchtfoto</button></div>
    <div class="pair"><div><label class="l" for="sD">Diepte t.o.v. maaiveld (m)</label><input type="number" id="sD" value="${esc(p.diepte)}" inputmode="decimal"></div><div><label class="l" for="sPan">Pan (g)</label><input type="number" id="sPan" value="${esc(p.pan)}" inputmode="decimal"></div></div>
    <div class="pair"><div><label class="l" for="sNat">Pan + nat (g)</label><input type="number" id="sNat" value="${esc(p.nat)}" inputmode="decimal" style="border:2px solid var(--accent)"></div><div><label class="l" for="sDr">Pan + droog (g) · lab</label><input type="number" id="sDr" value="${esc(p.droog)}" inputmode="decimal"></div></div>
    <div class="pair"><div><label class="l" for="sMpd">MPD (kg/m³)</label><input type="number" id="sMpd" value="${esc(p.mpd)}" inputmode="numeric" placeholder="${esc(k.mpd || "uit lab")}"></div><div></div></div>
    <div class="meta" id="sCalc" style="margin-top:10px"></div>
    <label class="l" for="sO">Opmerking</label><input type="text" id="sO" value="${esc(p.opm)}">
    <div class="actions">${isNew ? `<button class="btn ghost" data-act="close">Annuleer</button>` : `<button class="btn danger" id="sDel">Verwijder</button>`}<button class="btn" id="sOk">Opslaan</button></div>
    ${isNew && k.points.length < 9 ? `<button class="btn ghost block" id="sNext" style="margin-top:8px">Opslaan + volgend punt</button>` : ""}`, () => {
    const keep = () => { p.diepte = $("#sD").value; p.pan = $("#sPan").value; p.nat = $("#sNat").value; p.droog = $("#sDr").value; p.mpd = $("#sMpd").value ? String(Math.round(+$("#sMpd").value)) : ""; p.opm = $("#sO").value; };
    const calc = () => { keep(); const c = skCalc(k, p); $("#sCalc").innerHTML = c.v === null ? (nv(p.nat) !== null ? "Droog gewicht volgt uit het lab." : "") : `Vocht ${nl(c.v, 1)} % · droge dichtheid ${nl(c.dd, 0)} kg/m³${c.vg !== null ? ` · verdichtingsgraad <b>${nl(c.vg, 1)} %</b>` : " · MPD nog onbekend"}`; };
    ["#sD", "#sPan", "#sNat", "#sDr", "#sMpd"].forEach(id => $(id).addEventListener("input", calc)); calc();
    if (isNew && !pd) getPos({ maximumAge: 30000 }).then(pos => { Object.assign(p, { lat: pos.lat, lng: pos.lng, acc: pos.acc }); const g = $("#sGps"); if (g) g.textContent = locTxt(); }).catch(() => { const g = $("#sGps"); if (g) g.textContent = "Geen GPS-positie"; });
    const setLoc = l => { if (l) Object.assign(p, { lat: l.lat, lng: l.lng, acc: l.sigma ?? null, x: l.x, y: l.y, sigma: l.sigma, n: l.n, src: l.src, locAt: l.at }); skPointSheet(m, idx, p); };
    $("#sS").onclick = () => { keep(); staticMeasure({ title: "Steekring punt " + p.nr, onDone: setLoc, onCancel: () => skPointSheet(m, idx, p) }); };
    $("#sM").onclick = () => { keep(); mapPick({ title: "Steekring punt " + p.nr, x: p.x, y: p.y, sigma: p.sigma, onDone: setLoc, onCancel: () => skPointSheet(m, idx, p) }); };
    const commit = () => {
      keep(); if (nv(p.nat) === null && nv(p.droog) === null) { toast("Vul minstens het natte gewicht in"); return false; }
      if (isNew) k.points.push(p); else k.points[idx] = p;
      if (!m.steps.gemeten) m.steps.gemeten = nowISO();
      save(); return true;
    };
    $("#sOk").onclick = () => { if (commit()) { closeSheet(); render(); } };
    if ($("#sNext")) $("#sNext").onclick = () => { if (commit()) { render(); skPointSheet(m, -1); } };
    if ($("#sDel")) $("#sDel").onclick = () => confirmSheet(`punt ${p.nr}`, () => { k.points.splice(idx, 1); k.points.forEach((x, i) => x.nr = i + 1); save(); closeSheet(); render(); });
  });
}

/* ---------- Asfalt (nucleair) ---------- */
function rASF(m) {
  const k = m.kd;
  setTop(m.name, "Kwaliteitsdienst · asfalt " + k.laag.toLowerCase(), { back: true });
  const cs = k.points.map(p => asfCalc(k, p.d)), vg = cs.filter(c => c.vg !== null), hr = cs.filter(c => c.hr !== null);
  const avg = vg.length ? vg.reduce((a, c) => a + c.vg, 0) / vg.length : null, avgHr = hr.length ? hr.reduce((a, c) => a + c.hr, 0) / hr.length : null;
  const nQ = Object.values(k.checks).filter(Boolean).length;
  const w = k.weer || {};
  $("#main").innerHTML = `${stepCard(m)}${headerCard(m)}
    <div class="sec">Metingen · ${k.points.length}${k.points.length > 80 ? " (max 80 in sjabloon)" : ""}</div>
    <div class="card">
      <div style="display:flex;gap:8px"><input type="number" id="aIn" inputmode="numeric" placeholder="Dichtheid kg/m³" style="flex:1;min-width:0;font-size:20px;font-weight:800;border:2px solid var(--accent)"><button class="btn ghost" id="aCam" style="min-width:52px;padding:12px" aria-label="Meting opslaan en foto maken">${I.cam}</button><button class="btn" id="aAdd" style="min-width:56px">+</button></div>
      <div class="meta" style="margin-top:4px">Camera: meting opslaan en meteen een foto maken · leeg veld = foto bij de laatste meting</div>
      <div class="meta" id="aLive" style="margin-top:6px">${k.ref ? "" : "Vul de referentiedichtheid in bij Gegevens rapport om de verdichtingsgraad te zien."}</div>
      ${avg !== null ? `<div class="notice" style="margin:10px 0 0">Gemiddeld <b style="color:${avg < 97 || avg > 103 ? "var(--danger)" : "var(--ok)"}">${nl(avg, 1)} %</b> (eis 97–103)${avgHr !== null ? ` · holle ruimte ${nl(avgHr, 1)} %` : ""}</div>` : ""}
      <table class="st" style="margin-top:6px"><thead><tr><th>#</th><th class="r">kg/m³</th><th class="r">VG %</th><th class="r">HR %</th><th class="r" aria-label="Foto's"></th></tr></thead><tbody>
      ${k.points.map((p, i) => { const c = cs[i]; return `<tr class="click" data-ap="${i}"><td><b>${p.nr}</b></td><td class="r num"><b>${esc(p.d)}</b></td><td class="r num">${c.vg !== null ? `<span style="color:${c.vg < 97 || c.vg > 103 ? "var(--danger)" : "var(--ok)"};font-weight:800">${nl(c.vg, 1)}</span>` : "–"}</td><td class="r num">${nl(c.hr, 1)}</td><td class="r">${(p.photos || []).length ? `<span class="pill warn" style="padding:2px 7px">${I.cam.replace(/width="\d+" height="\d+"/, 'width="12" height="12"')} ${p.photos.length}</span>` : ""}</td></tr>`; }).reverse().join("") || `<tr><td colspan="5" class="empty">Nog geen metingen.</td></tr>`}
      </tbody></table></div>
    <div class="sec">Uitvoering</div>
    <div class="card click" id="aDet" style="cursor:pointer"><div class="meta" style="line-height:1.6;color:var(--ink)">
      Weer: ${w.alg ? esc([w.alg, w.temp, w.wind].filter(Boolean).join(" · ")) : "<span class='meta'>nog niet ingevuld</span>"}<br>
      Asfalttemperatuur: ${k.asfTemp.temp ? esc(k.asfTemp.temp) + " om " + esc(k.asfTemp.tijd) : "<span class='meta'>–</span>"}<br>
      Walsen: ${esc([k.machines.afwerk, k.machines.wals1, k.machines.wals2, k.machines.wals3].filter(Boolean).join(" · ") || "–")}<br>
      Controlevragen: ${nQ} van ${ONDERLAAG_Q.length + ASFALT_Q.length} beantwoord (optioneel)</div>
      <div style="margin-top:8px"><span class="mini btn ghost">Bewerk uitvoering ›</span></div></div>
    <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div class="tx"><b>Foto's uitvoering</b><small>afwerker, walsen, naden · los van een meting</small></div><button class="mini" id="aUcam">${I.cam} Foto</button></div>
      ${(k.uitv || []).length ? `<div class="thumbs">${k.uitv.map(id => `<div class="thumb" data-uv="${id}"><img data-ph="${id}" alt="Foto uitvoering"></div>`).join("")}</div>` : ""}</div>
    <button class="btn ghost block" id="kdExp" style="margin-top:12px">${I.share} Exporteer Excel</button>
    <div class="actions"><button class="btn ghost" data-act="renamemeas">Naam wijzigen</button><button class="btn danger" data-act="delmeas">Verwijder</button></div>`;
  $("#kdEd").onclick = () => kdHeaderSheet(m);
  $("#aDet").onclick = () => asfDetailSheet(m);
  $("#kdExp").onclick = () => kdExport(m);
  const live = () => { const c = asfCalc(k, $("#aIn").value); if (k.ref) $("#aLive").textContent = c.vg !== null ? `Verdichtingsgraad ${nl(c.vg, 1)} %${c.hr !== null ? " · holle ruimte " + nl(c.hr, 1) + " %" : ""}` : ""; };
  $("#aIn").addEventListener("input", live);
  fillThumbs($("#main"));
  const snap = (arr, after) => { pendingPhotoNote = { draft: { photos: arr }, draw: () => { save(); after(); }, source: "camera" }; $("#camIn").value = ""; $("#camIn").click(); };
  $("#aUcam").onclick = () => { k.uitv = k.uitv || []; snap(k.uitv, render); };
  $$("[data-uv]").forEach(t => t.onclick = () => photoViewer(t.dataset.uv, { onRemove: async () => { k.uitv = k.uitv.filter(x => x !== t.dataset.uv); await DB.photoDel(t.dataset.uv); save(); closeSheet(); render(); }, onBack: () => { closeSheet(); } }));
  $("#aCam").onclick = () => {
    if (nv($("#aIn").value) !== null) { const p = add(); if (p) snap(p.photos, render); return; }
    const p = k.points[k.points.length - 1]; if (!p) return toast("Vul eerst een dichtheid in");
    p.photos = p.photos || []; snap(p.photos, render);
  };
  const add = () => {
    const v = nv($("#aIn").value); if (v === null) return toast("Vul de dichtheid in");
    const p = { id: uid("ap"), nr: k.points.length + 1, d: String(Math.round(v)), at: nowISO(), lat: null, lng: null, photos: [] };
    k.points.push(p); if (!m.steps.gemeten) m.steps.gemeten = nowISO(); save();
    getPos({ maximumAge: 30000 }).then(pos => { p.lat = pos.lat; p.lng = pos.lng; save(); if (!k.weer.alg) fetchWeather(m, false); }).catch(() => { });
    render(); setTimeout(() => { const i = $("#aIn"); if (i) i.focus(); }, 30);
    return p;
  };
  $("#aAdd").onclick = add;
  $("#aIn").addEventListener("keydown", e => { if (e.key === "Enter") add(); });
  const apSheet = i => {
    const p = k.points[i]; p.photos = p.photos || [];
    openSheet(`<h3>Meting ${p.nr}</h3><label class="l" for="apD">Dichtheid in situ (kg/m³)</label><input type="number" id="apD" value="${esc(p.d)}" inputmode="numeric">
      <div class="meta" style="margin-top:6px">${new Date(p.at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}${typeof p.lat === "number" ? " · GPS " + fmtLL(p.lat, p.lng) : ""}</div>
      <label class="l">Foto's</label>
      <div class="thumbs" style="margin-top:0">${p.photos.map(id => `<div class="thumb" data-vp="${id}"><img data-ph="${id}" alt="Foto"></div>`).join("")}
        <button class="thumb" id="apCam" style="border:1.5px dashed var(--line2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-weight:800;font-size:13px;background:var(--bg)">${I.cam}Camera</button></div>
      <div class="actions"><button class="btn danger" id="apDel">Verwijder</button><button class="btn" id="apOk">Opslaan</button></div>`, () => {
      fillThumbs(sheet);
      const keepD = () => { const v = nv($("#apD").value); if (v !== null) p.d = String(Math.round(v)); };
      $("#apCam").onclick = () => { keepD(); snap(p.photos, () => apSheet(i)); };
      $$("#sheet [data-vp]").forEach(t => t.onclick = () => { keepD(); photoViewer(t.dataset.vp, { onRemove: async () => { p.photos = p.photos.filter(x => x !== t.dataset.vp); await DB.photoDel(t.dataset.vp); save(); apSheet(i); }, onBack: () => apSheet(i) }); });
      $("#apOk").onclick = () => { const v = nv($("#apD").value); if (v === null) return toast("Vul de dichtheid in"); p.d = String(Math.round(v)); save(); closeSheet(); render(); };
      $("#apDel").onclick = () => confirmSheet(`meting ${p.nr}`, async () => { for (const id of p.photos) await DB.photoDel(id); k.points.splice(i, 1); k.points.forEach((x, j) => x.nr = j + 1); save(); closeSheet(); render(); });
    });
  };
  $$("[data-ap]").forEach(r => r.onclick = () => apSheet(+r.dataset.ap));
  injectMeasTasks(m);
  setFab(null);
}
function asfDetailSheet(m) {
  const k = m.kd, w = k.weer, at = k.asfTemp, mc = k.machines;
  const q3 = (key, label) => `<div style="padding:8px 0;border-bottom:1px dashed var(--line)"><div style="font-size:14px;margin-bottom:6px">${esc(label)}</div><div class="seg" style="--n:3" data-q="${key}">${["ja", "nee", "n.v.t."].map(v => `<button data-v="${v}" class="${k.checks[key] === v ? "on" : ""}">${v}</button>`).join("")}</div></div>`;
  const inp = (id, label, val, ph) => `<div><label class="l" for="${id}">${label}</label><input type="text" id="${id}" value="${esc(val || "")}" ${ph ? `placeholder="${esc(ph)}"` : ""}></div>`;
  openSheet(`<h3>Uitvoering asfalt</h3>
    <div class="q">Weer <button class="mini" id="dW" style="margin-left:6px">Ophalen</button></div>
    <div class="meta" id="dWm">${w.at ? "Opgehaald " + new Date(w.at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) + " via Open-Meteo, pas gerust aan." : "Wordt automatisch opgehaald bij de eerste meting."}</div>
    <div class="pair">${inp("dWa", "Algemeen", w.alg, "Zonnig")}${inp("dWt", "Temperatuur", w.temp, "18 °C")}</div>
    <div class="pair">${inp("dWw", "Windsnelheid", w.wind, "3 bft")}<div></div></div>
    <div class="q">Asfalttemperatuur</div>
    <div class="pair">${inp("dTt", "Tijdstip", at.tijd, "13:45")}${inp("dTv", "In auto", at.temp, "147 °C")}</div>
    <label class="l">Asfalt gelijkmatig van temperatuur?</label><div class="seg" style="--n:3" data-q="_gelijk">${["ja", "nee", "n.v.t."].map(v => `<button data-v="${v}" class="${at.gelijk === v ? "on" : ""}">${v}</button>`).join("")}</div>
    <div class="q">Walsinzet</div>
    <div class="pair">${inp("dMa", "Afwerkmachine", mc.afwerk)}${inp("dM1", "Wals 1", mc.wals1)}</div>
    <div class="pair">${inp("dM2", "Wals 2", mc.wals2)}${inp("dM3", "Wals 3", mc.wals3)}</div>
    <label class="l">Inzet walsen voldoende?</label><div class="seg" style="--n:3" data-q="_vold">${["ja", "nee", "n.v.t."].map(v => `<button data-v="${v}" class="${mc.voldoende === v ? "on" : ""}">${v}</button>`).join("")}</div>
    <details style="margin-top:14px"><summary class="q" style="cursor:pointer">Controlevragen (optioneel)</summary>
      <div class="meta" style="margin:6px 0">Onderlaag</div>${ONDERLAAG_Q.map((q, i) => q3("o" + i, q)).join("")}
      <div class="meta" style="margin:12px 0 6px">Asfalt</div>${ASFALT_Q.map((q, i) => q3("a" + i, q)).join("")}
    </details>
    <label class="l" for="dOpm">Opmerkingen / bijzonderheden</label><textarea id="dOpm" rows="3">${esc(k.opm || "")}</textarea>
    <div class="actions"><button class="btn ghost" data-act="close">Annuleer</button><button class="btn" id="dOk">Opslaan</button></div>`, () => {
    const ans = Object.assign({}, k.checks, { _gelijk: at.gelijk, _vold: mc.voldoende });
    $$("#sheet [data-q]").forEach(g => g.querySelectorAll("button").forEach(b => b.onclick = () => {
      const key = g.dataset.q, on = ans[key] === b.dataset.v; ans[key] = on ? "" : b.dataset.v;
      g.querySelectorAll("button").forEach(x => x.classList.toggle("on", !on && x === b));
    }));
    if (!at.tijd) $("#dTt").addEventListener("focus", e => { if (!e.target.value) e.target.value = new Date().toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }); }, { once: true });
    $("#dW").onclick = async () => { $("#dWm").textContent = "Weer ophalen…"; if (await fetchWeather(m, true)) { $("#dWa").value = k.weer.alg; $("#dWt").value = k.weer.temp; $("#dWw").value = k.weer.wind; $("#dWm").textContent = "Opgehaald via Open-Meteo, pas gerust aan."; } else $("#dWm").textContent = "Ophalen lukte niet. Vul het zelf in."; };
    $("#dOk").onclick = () => {
      k.weer = Object.assign({}, k.weer, { alg: $("#dWa").value.trim(), temp: $("#dWt").value.trim(), wind: $("#dWw").value.trim() });
      k.asfTemp = { tijd: $("#dTt").value.trim(), temp: $("#dTv").value.trim(), gelijk: ans._gelijk || "" };
      k.machines = { afwerk: $("#dMa").value.trim(), wals1: $("#dM1").value.trim(), wals2: $("#dM2").value.trim(), wals3: $("#dM3").value.trim(), voldoende: ans._vold || "" };
      const c = {}; Object.keys(ans).filter(x => !x.startsWith("_") && ans[x]).forEach(x => c[x] = ans[x]); k.checks = c;
      k.opm = $("#dOpm").value.trim();
      save(); closeSheet(); render();
    };
  });
}

/* ---------- Excel: formules en calcChain ---------- */
const _setCellXml = setCellXml;
setCellXml = function (xml, ref, val) {
  if (val && typeof val === "object" && val.f) {
    const tmp = _setCellXml(xml, ref, 0);
    return tmp.replace(new RegExp(`<c r="${ref}"((?:\\s[^>]*?)?)><v>0<\\/v><\\/c>`), (a, attrs) => `<c r="${ref}"${attrs}><f>${xmlE(val.f)}</f></c>`);
  }
  return _setCellXml(xml, ref, val);
};

/* ---------- Export: keuze hoe ---------- */
const KD_SHEETS = {
  base: ["Voorblad"],
  grond: ["Schets", "Foto's", "Foto's  (2)", "Foto's (2)"],
  p8: ["MPD-Inv 1", "MPD-Tab 1", "MPD-Inv 2", "MPD-Tab 2", "MPD-Inv 3", "MPD-Tab 3", "MPD-Inv 4", "MPD-Tab 4", "Invoer proef 8", "proef 8", "Invoer proef 8 (2)", "proef 8 (2)", "Invoer proef 8 (3)", "proef 8 (3)", "Invoer proef 8 (4)", "proef 8 (4)", "EPD - Invoer 1", "EPD - Invoer 2", "EPD - Invoer 3", "EPD - Invoer 4", "EPD-Tabel"],
  sk: ["MPD-Inv 1", "MPD-Tab 1", "MPD-Inv 2", "MPD-Tab 2", "MPD-Inv 3", "MPD-Tab 3", "MPD-Inv 4", "MPD-Tab 4", "Invoer SK1", "Rapportage SK1"],
  asf: ["Asfaltrapportage", "Asfaltrapportage (2)", "Asfaltrapportage (3)", "Asfaltrapportage (4)", "Asfalt-Foto's"]
};
const TYPENAAM = { p8: "Troxler (proef 8)", sk: "steekring", asf: "asfalt" };
kdExport = async function (m) {
  const k = m.kd, t = kdType(m);
  let tpl = null; try { tpl = await DB.get("kdTemplate"); } catch (e) { }
  if (!tpl) return openSheet(`<h3>Sjabloon ontbreekt</h3><p class="lead">Laad eerst het Excel-sjabloon in via Instellingen → Kwaliteitsdienst.</p><div class="actions"><button class="btn ghost" data-act="close">Sluit</button><button class="btn" data-act="settings">Naar instellingen</button></div>`);
  if (!k.points.length) return toast("Nog geen meetpunten");
  const pid = m.pids[0];
  const all = S.meas.filter(x => x.kind === "kd" && x.pids.includes(pid) && (x.kd.points || []).length);
  const types = [...new Set(all.map(kdType))];
  let mode = S.settings.kdExportMode || "deel";
  if (mode === "werk" && types.length < 2) mode = "deel";
  const opt = (v, title, sub) => `<label class="check card" style="margin:0 0 8px;align-items:flex-start;cursor:pointer"><input type="radio" name="xm" value="${v}" ${mode === v ? "checked" : ""} style="margin-top:3px"><span><b>${title}</b><br><span class="meta">${sub}</span></span></label>`;
  openSheet(`<h3>Exporteren naar Excel</h3><p class="lead">${esc(m.name)}</p>
    ${opt("deel", "Alleen de bladen van " + TYPENAAM[t], t === "asf" ? "Voorblad en de asfaltbladen. Kleiner en overzichtelijk." : t === "sk" ? "Voorblad, steekringbladen, schets en foto's." : "Voorblad, MPD, proef 8, EPD, schets en foto's.")}
    ${opt("vol", "Volledig sjabloon", "Alle bladen, alleen die van " + TYPENAAM[t] + " ingevuld.")}
    ${types.length > 1 ? opt("werk", "Alles van " + esc(pnr(pid)) + " in één rapport", "Samen met de andere KD-metingen op deze werkorder: " + types.map(x => TYPENAAM[x]).join(", ") + ".") : ""}
    <div class="meta" style="margin:2px 0 6px">De keuze wordt onthouden voor de volgende keer.</div>
    <div class="actions"><button class="btn ghost" data-act="close">Annuleer</button><button class="btn" id="xGo">Exporteer</button></div>`, () => {
    $("#xGo").onclick = () => {
      const v = (document.querySelector('#sheet input[name=xm]:checked') || {}).value || "deel";
      S.settings.kdExportMode = v; save(); closeSheet();
      kdBuild(m, v, tpl, all);
    };
  });
};

function kdFill(m, put, has, warn) {
  const k = m.kd, t = kdType(m), ref = k.points || [];
  if (t === "p8") {
    const p8 = ["Invoer proef 8", "Invoer proef 8 (2)", "Invoer proef 8 (3)", "Invoer proef 8 (4)"].filter(has), cols = "BCDEFGHIJK";
    ref.forEach((p, i) => {
      const sh = p8[Math.floor(i / 10)], c = cols[i % 10];
      if (!sh) { warn.push(`punt ${p.nr} past niet in het sjabloon`); return; }
      put(sh, c + "6", p.vak); put(sh, c + "9", numOr(p.diepte)); put(sh, c + "10", numOr(p.rhon));
      const r = nv(p.ref) ?? nv(k.mpd); if (r) put(sh, c + "15", Math.round(r));
      const b = nv(p.wBak), wn = nv(p.wNat), wd = nv(p.wDroog);
      if (b !== null && wn !== null && wd !== null) { put(sh, c + "27", wn); put(sh, c + "28", wd); put(sh, c + "29", b); }
      else if (nv(p.vochtT) !== null) put(sh, c + "11", nv(p.vochtT));
    });
    const mpd = ref.filter(p => p.monster && p.voor === "MPD"), epd = ref.filter(p => p.monster && p.voor === "EPD");
    mpd.slice(0, 4).forEach((p, i) => { put(`MPD-Inv ${i + 1}`, "I17", p.monster); put(`MPD-Inv ${i + 1}`, "E17", k.materiaal); });
    epd.slice(0, 4).forEach((p, i) => { put(`EPD - Invoer ${i + 1}`, "F3", p.monster); put(`EPD - Invoer ${i + 1}`, "C5", k.materiaal); });
    put("Schets", "C18", k.materiaal);
    return { B23: mpd.length > 0, B24: epd.length > 0 };
  }
  if (t === "sk") {
    const sh = "Invoer SK1";
    if (!has(sh)) throw new Error("het sjabloon heeft geen blad 'Invoer SK1'. Laad het nieuwe sjabloon in via Instellingen.");
    put(sh, "E15", k.materiaal); put(sh, "E23", k.ring); put(sh, "E24", nv(k.rings[k.ring])); put(sh, "F24", "cm³");
    put(sh, "E48", nv(k.eisInd)); put(sh, "E49", nv(k.eisGem));
    put(sh, "E45", { f: 'IFERROR(AVERAGEIF(L30:L39,">0"),"")' });
    for (let i = 0; i < 10; i++) {
      const r = 30 + i, p = ref[i];
      if (p && nv(p.droog) === null) warn.push(`steekring punt ${p.nr} zonder droog gewicht is niet opgenomen`);
      if (!p || nv(p.droog) === null) { ["D", "E", "F", "N"].forEach(c => put(sh, c + r, "")); continue; }
      put(sh, "D" + r, nv(p.pan) ?? ""); put(sh, "E" + r, nv(p.nat) ?? ""); put(sh, "F" + r, nv(p.droog) ?? "");
      const mp = nv(p.mpd) ?? nv(k.mpd); if (mp) put(sh, "K" + r, Math.round(mp));
      put(sh, "N" + r, nv(p.diepte) ?? "");
    }
    if (ref.length > 10) warn.push("alleen de eerste 10 steekringpunten passen in het sjabloon");
    put("Schets", "C18", k.materiaal);
    return { B25: true };
  }
  const shs = ["Asfaltrapportage", "Asfaltrapportage (2)", "Asfaltrapportage (3)", "Asfaltrapportage (4)"].filter(has);
  if (!shs.length) throw new Error("het sjabloon heeft geen blad 'Asfaltrapportage'. Laad het nieuwe sjabloon in via Instellingen.");
  const need = Math.max(1, Math.ceil(ref.length / 20));
  if (need > shs.length) warn.push(`${ref.length - shs.length * 20} asfaltmeting(en) passen niet (max ${shs.length * 20})`);
  const wn = m.pids[0] ? pnr(m.pids[0]) : "";
  shs.slice(0, need).forEach((sh, si) => {
    put(sh, "D15", wn); put(sh, "D19", k.laborant);
    put(sh, "P15", k.mengsel); put(sh, "P16", k.mengselnr); put(sh, "P17", k.installatie); put(sh, "P18", k.onderliggend); put(sh, "P19", k.laag); put(sh, "P20", k.laagdikte);
    put(sh, "E23", nv(k.ref) ?? ""); put(sh, "E24", nv(k.refMengsel) ?? ""); put(sh, "E25", nv(k.vmin) ?? ""); put(sh, "E26", nv(k.vmax) ?? "");
    ONDERLAAG_Q.forEach((q, i) => put(sh, "M" + (23 + i), k.checks["o" + i] || ""));
    ASFALT_Q.forEach((q, i) => put(sh, "P" + (29 + i), k.checks["a" + i] || ""));
    put(sh, "L42", k.weer.alg); put(sh, "L43", k.weer.temp); put(sh, "L44", k.weer.wind);
    put(sh, "L47", k.asfTemp.tijd ? k.asfTemp.tijd + " uur" : ""); put(sh, "L48", k.asfTemp.temp); put(sh, "M49", k.asfTemp.gelijk);
    put(sh, "L52", k.machines.afwerk); put(sh, "L53", k.machines.wals1); put(sh, "N52", k.machines.wals2); put(sh, "N53", k.machines.wals3); put(sh, "N54", k.machines.voldoende);
    if (si === 0) put(sh, "A58", k.opm || "");
    for (let i = 0; i < 20; i++) { const p = ref[si * 20 + i]; put(sh, "D" + (34 + i), p ? nv(p.d) : ""); }
  });
  return { B26: true, _asfSheets: shs.slice(need) };
}

/* Bladen uit een uitgepakt xlsx weghalen, met alles wat ernaar verwijst */
function dropSheets(files, sheets, drop) {
  if (!drop.length) return files;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const get = n => { const f = files.find(x => x.name === n); return f ? dec.decode(f.data) : null; };
  const set = (n, s) => { const f = files.find(x => x.name === n); if (f) f.data = enc.encode(s); };
  const dropPaths = new Set(drop.map(s => s.path)), dropNames = new Set(drop.map(s => s.name));
  const relsOf = p => p.replace(/([^/]+)$/, "_rels/$1.rels");
  // onderdelen die alleen door weggehaalde bladen gebruikt worden (tekeningen, opmerkingen)
  const used = new Map();
  for (const s of sheets) {
    const r = get(relsOf(s.path)); if (!r) continue;
    for (const m of r.matchAll(/Target="([^"]+)"/g)) {
      if (/^https?:/.test(m[1])) continue;
      const full = new URL(m[1], "http://x/" + s.path).pathname.slice(1);
      if (!used.has(full)) used.set(full, new Set()); used.get(full).add(s.path);
    }
  }
  const gone = new Set([...dropPaths, ...[...dropPaths].map(relsOf)]);
  for (const [part, by] of used) if ([...by].every(p => dropPaths.has(p)) && !/media\//.test(part)) { gone.add(part); gone.add(relsOf(part)); }
  // workbook.xml
  let wb = get("xl/workbook.xml");
  const list = [...wb.matchAll(/<sheet\b[^>]*\/>/g)].map(m => m[0]);
  const names = list.map(x => unXml((x.match(/name="([^"]*)"/) || [])[1] || ""));
  const keepIdx = []; names.forEach((n, i) => { if (!dropNames.has(n)) keepIdx.push(i); });
  const newIdx = new Map(keepIdx.map((o, i) => [o, i]));
  const ridsGone = list.filter((x, i) => dropNames.has(names[i])).map(x => (x.match(/r:id="([^"]+)"/) || [])[1]);
  list.forEach((x, i) => { if (dropNames.has(names[i])) wb = wb.replace(x, ""); });
  wb = wb.replace(/<definedName\b([^>]*)>([\s\S]*?)<\/definedName>/g, (a, attrs, body) => {
    const lm = attrs.match(/localSheetId="(\d+)"/);
    if (lm) { const o = +lm[1]; if (!newIdx.has(o)) return ""; attrs = attrs.replace(/localSheetId="\d+"/, `localSheetId="${newIdx.get(o)}"`); }
    for (const n of dropNames) if (body.includes(n.replace(/'/g, "''").replace(/&/g, "&amp;"))) return "";
    return `<definedName${attrs}>${body}</definedName>`;
  });
  wb = wb.replace(/activeTab="\d+"/, 'activeTab="0"').replace(/firstSheet="\d+"/, 'firstSheet="0"');
  set("xl/workbook.xml", wb);
  let rels = get("xl/_rels/workbook.xml.rels");
  for (const id of ridsGone) rels = rels.replace(new RegExp(`<Relationship\\b[^>]*Id="${id}"[^>]*/>`), "");
  set("xl/_rels/workbook.xml.rels", rels);
  let ct = get("[Content_Types].xml");
  for (const g of gone) ct = ct.replace(new RegExp(`<Override\\b[^>]*PartName="/${g.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*/>`), "");
  set("[Content_Types].xml", ct);
  return files.filter(f => !gone.has(f.name));
}

async function kdBuild(m, mode, tpl, all) {
  const k = m.kd, t = kdType(m);
  toast("Excel maken…");
  try {
    const files0 = await unzipXlsx(tpl), sheets = sheetMap(files0);
    if (typeof kdBuildNieuw === "function" && KDN.isNew(n => sheets.some(s => s.name.trim() === n))) return await kdBuildNieuw(m, mode, all, files0, sheets);
    const has = n => sheets.some(s => s.name.trim() === n.trim());
    const edits = {}, warn = [];
    const put = (sheetName, ref, val) => { const sh = sheets.find(s => s.name.trim() === sheetName.trim()); if (!sh) return false; (edits[sh.path] = edits[sh.path] || []).push([ref, val]); return true; };
    // welke metingen
    let list = [m];
    if (mode === "werk") {
      const byType = {};
      all.slice().sort((a, b) => b.created.localeCompare(a.created)).forEach(x => { const tt = kdType(x); (byType[tt] = byType[tt] || []).push(x); });
      list = Object.values(byType).map(arr => arr.includes(m) ? m : arr[0]);
      for (const [tt, arr] of Object.entries(byType)) if (arr.length > 1) warn.push(`${arr.length} ${TYPENAAM[tt]}-metingen: alleen ${arr.includes(m) ? "deze" : "de nieuwste"} past in één rapport`);
    }
    // voorblad uit de gekozen meting
    put("Voorblad", "D6", k.opdrachtgever); put("Voorblad", "D7", k.tav); put("Voorblad", "B14", k.project); put("Voorblad", "B15", k.locatie);
    if (k.kwnr) put("Voorblad", "B17", k.kwnr);
    put("Voorblad", "B18", k.klantnr); if (k.datum) put("Voorblad", "B20", excelDate(k.datum));
    put("Voorblad", "B19", excelDate(dkey(new Date())));
    const lab = list.map(x => x.steps.labklaar).filter(Boolean).sort().pop(); if (lab) put("Voorblad", "B21", excelDate(dkey(new Date(lab))));
    const marks = {}; let spareAsf = [];
    for (const x of list) { const r = kdFill(x, put, has, warn); Object.assign(marks, r); if (r._asfSheets) spareAsf = r._asfSheets; }
    ["B23", "B24", "B25", "B26"].forEach(c => put("Voorblad", c, marks[c] ? "x" : ""));
    // bladen bewaren
    let files = files0;
    if (mode !== "vol") {
      const tset = new Set(list.map(kdType));
      const keep = new Set(KD_SHEETS.base);
      if (tset.has("p8") || tset.has("sk")) KD_SHEETS.grond.forEach(n => keep.add(n));
      tset.forEach(tt => KD_SHEETS[tt].forEach(n => keep.add(n)));
      spareAsf.forEach(n => keep.delete(n));
      const drop = sheets.filter(s => !keep.has(s.name.trim()));
      if (drop.length >= sheets.length) throw new Error("geen bladen over om te exporteren");
      files = dropSheets(files0, sheets, drop);
    }
    // schrijven; calcChain weg zodat Excel alles opnieuw berekent zonder herstelmelding
    const enc = new TextEncoder(), dec = new TextDecoder();
    const out = files.filter(f => f.name !== "xl/calcChain.xml");
    for (const f of out) {
      if (edits[f.name]) { let x = dec.decode(f.data); for (const [r, v] of edits[f.name]) x = setCellXml(x, r, v); f.data = enc.encode(x); }
      if (f.name === "[Content_Types].xml") f.data = enc.encode(dec.decode(f.data).replace(/<Override[^>]*calcChain[^>]*\/>/g, ""));
      if (f.name === "xl/_rels/workbook.xml.rels") f.data = enc.encode(dec.decode(f.data).replace(/<Relationship[^>]*calcChain[^>]*\/>/g, ""));
      if (f.name === "xl/workbook.xml") {
        let x = dec.decode(f.data);
        x = /<calcPr\b[^>]*\/>/.test(x) ? x.replace(/<calcPr\b([^>]*?)\s*\/>/, (a, attrs) => `<calcPr${attrs.replace(/\sfullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`) : x.replace("</workbook>", `<calcPr fullCalcOnLoad="1"/></workbook>`);
        f.data = enc.encode(x);
      }
    }
    const xz = new VWLib.Zip(); out.forEach(f => xz.add(f.name, f.data));
    const xblob = await xz.blob("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const d = k.datum ? k.datum.split("-").reverse().join("-") : "";
    const soort = mode === "werk" ? "Rapportage" : t === "sk" ? "Steekring" : t === "asf" ? "Asfalt_" + k.laag : "Verdichting";
    const base = fnSafe(`${k.kwnr || k.klantnr}_${soort}_${k.locatie}_${d}`).replace(/\s+/g, "_");
    const p8s = list.filter(x => kdType(x) === "p8");
    const allPh = p8s.flatMap(x => x.kd.points.flatMap(p => p.photos || []));
    if (!allPh.length) deliver(xblob, base + ".xlsx");
    else {
      const z = new VWLib.Zip(); z.add(base + ".xlsx", xblob);
      const csv = [["punt", "vak", "diepte_cm", "rho_n", "vocht_troxler", "monster", "voor", "lat", "lon", "nauwkeurigheid_m", "opmerking"].join(";")];
      for (const x of p8s) for (const p of x.kd.points) {
        csv.push([p.nr, p.vak, p.diepte, p.rhon, p.vochtT || "", p.monster, p.monster ? p.voor : "", p.lat ?? "", p.lng ?? "", p.acc ? Math.round(p.acc) : "", p.opm].map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";"));
        let j = 0;
        for (const id of p.photos || []) { const ph = await DB.photoGet(id); if (!ph) continue; j++; z.add(`Fotos/Punt_${pad(p.nr)}${p.photos.length > 1 ? "_" + j : ""}.jpg`, await photoWithGps(ph), new Date(ph.taken)); }
      }
      z.add("Meetpunten.csv", "\uFEFF" + csv.join("\r\n"));
      deliver(await z.blob(), base + ".zip");
    }
    if (warn.length) setTimeout(() => toast("Let op: " + warn.slice(0, 2).join("; ")), 1200);
  } catch (e) { console.error(e); toast("Export mislukt: " + e.message); }
}

if (DB.db) render();
