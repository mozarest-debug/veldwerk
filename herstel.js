/* Veldwerk v1.9 – veilig terugzetten.
   Een back-up komt eerst helemaal in een aparte opslag ("veldwerk-herstel") en wordt gecontroleerd. Pas daarna wordt er
   gewisseld. Wat er stond, blijft 7 dagen bewaard. Valt de app tijdens het wisselen uit, dan maakt hij het bij de
   volgende start af (kv "job"). Tot dat moment is er aan de echte gegevens niets veranderd.
     kv   job  { src:{slot,state,metas}, old:{slot,state,metas,at} }  – wisselen is begonnen
          old  { slot, state, metas, at }                             – vorige gegevens, om terug te kunnen
     in / oudA / oudB   { id, blob, thumb, orig }  alleen foto's die in de echte opslag anders zijn of ontbreken */
"use strict";
const HS = {
  db: null, DAYS: 7,
  open() {
    if (HS.db) return Promise.resolve();
    return new Promise((res, rej) => {
      const r = indexedDB.open("veldwerk-herstel", 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("kv"); for (const n of ["in", "oudA", "oudB"]) d.createObjectStore(n, { keyPath: "id" }); };
      r.onsuccess = () => { HS.db = r.result; res(); }; r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = HS.db.transaction(store, mode), out = fn(t.objectStore(store));
      t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("Opslaan afgebroken"));
    });
  },
  get: (st, k) => HS.tx(st, "readonly", s => s.get(k)), put: (st, v, k) => HS.tx(st, "readwrite", s => k === undefined ? s.put(v) : s.put(v, k)),
  del: k => HS.tx("kv", "readwrite", s => s.delete(k)), clear: st => HS.tx(st, "readwrite", s => s.clear()),
};
const photoIds = () => DB.tx("photos", "readonly", s => s.getAllKeys());
const photoMeta = p => { const { blob, thumb, orig, ...m } = p; return m; };
const samePhoto = (p, m, size, origSize) => !!p && (p.rev || "") === (m.rev || "") && p.blob.size === size && (p.orig ? p.orig.size : 0) === (origSize || 0);

/* Wisselen: mag vaker achter elkaar draaien, de uitkomst is steeds dezelfde */
async function herstelSwap(job) {
  const { src, old } = job, keep = new Set(src.metas.map(m => m.id));
  for (const m of src.metas) {
    const r = await HS.get(src.slot, m.id), p = r ? null : await DB.photoGet(m.id);
    if (r) await DB.photoPut(Object.assign({}, m, { blob: r.blob, thumb: r.thumb }, r.orig ? { orig: r.orig } : {}));
    else if (p) {
      const n = Object.assign({}, m, { blob: p.blob, thumb: p.thumb }, p.orig ? { orig: p.orig } : {});
      if (p.orig && !m.rev) { n.blob = p.orig; n.thumb = await makeThumb(p.orig); delete n.orig; } // later op getekend: terug naar het origineel
      await DB.photoPut(n);
    }
  }
  await DB.set("state", src.state);
  for (const id of await photoIds()) if (!keep.has(id)) await DB.photoDel(id);
  await HS.put("kv", old, "old"); await HS.del("job"); for (const n of ["in", "oudA", "oudB"]) if (n !== old.slot) await HS.clear(n);
}
/* Bij de start, vóór het inlezen van de gegevens */
async function herstelStart() {
  await HS.open();
  const job = await HS.get("kv", "job"); if (job) { await herstelSwap(job); return "af"; }
  await HS.clear("in"); // restje van een terugzetten dat niet is doorgegaan
  const old = await HS.get("kv", "old");
  for (const s of ["oudA", "oudB"]) if (!old || old.slot !== s) await HS.clear(s);
  if (old && Date.now() - old.at > HS.DAYS * 864e5) { await HS.del("old"); await HS.clear(old.slot); }
}
const herstelOld = async () => { await HS.open(); const o = await HS.get("kv", "old"); return o && Date.now() - o.at <= HS.DAYS * 864e5 ? o : null; };

/* Huidige gegevens apart zetten en daarna wisselen. src.slot bevat de nieuwe foto's al, gecontroleerd en wel. */
async function herstelApply(src) {
  const cur = await herstelOld(), slot = cur && cur.slot === "oudA" ? "oudB" : "oudA";
  await HS.clear(slot);
  const keep = new Set(src.metas.map(m => m.id)), metas = [];
  for (const id of await photoIds()) {
    const p = await DB.photoGet(id); if (!p) continue; metas.push(photoMeta(p));
    if (!keep.has(id) || await HS.get(src.slot, id)) await HS.put(slot, { id, blob: p.blob, thumb: p.thumb, orig: p.orig || null });
  }
  clearTimeout(saveT);
  const job = { src, old: { slot, state: JSON.parse(JSON.stringify(S)), metas, at: Date.now() } };
  await HS.put("kv", job, "job"); // vanaf hier maakt een herstart het af
  await herstelSwap(job);
  S = Object.assign(DEFAULT(), JSON.parse(JSON.stringify(src.state))); S.settings = Object.assign(DEFAULT().settings, src.state.settings || {});
  urlCache.forEach(u => URL.revokeObjectURL(u)); urlCache.clear();
}
async function herstelUndo() { const o = await herstelOld(); if (!o) throw new Error("De vorige gegevens zijn er niet meer"); await herstelApply({ slot: o.slot, state: o.state, metas: o.metas }); }

/* ---------- Back-up als bestand ---------- */
/* Zoekt per foto het begin en einde in het bestand, zonder het hele bestand in het geheugen te laden */
async function scanBackup(file) {
  const items = []; let depth = 0, inStr = false, slash = 0, strAt = 0, key = "", arr = false, done = false, start = 0, headEnd = 0;
  const SZ = 4 * 1024 * 1024;
  for (let off = 0; off < file.size && !done; off += SZ) {
    const u = new Uint8Array(await file.slice(off, off + SZ).arrayBuffer()), n = u.length;
    for (let i = 0; i < n; i++) {
      if (inStr) {
        const q = u.indexOf(34, i), e = q < 0 ? n : q; let b = 0; while (e - 1 - b >= i && u[e - 1 - b] === 92) b++;
        if (b === e - i) b += slash;
        if (q < 0) { slash = b; break; }
        slash = 0; i = q; if (b % 2) continue;
        inStr = false; if (!arr && depth === 1 && off + q - strAt < 40) key = await file.slice(strAt + 1, off + q).text(); continue;
      }
      const c = u[i];
      if (c === 34) { inStr = true; slash = 0; strAt = off + i; }
      else if (c === 123 || c === 91) { if (c === 91 && depth === 1 && key === "photos" && !arr) { arr = true; headEnd = off + i; } else if (arr && depth === 2) start = off + i; depth++; }
      else if (c === 125 || c === 93) { depth--; if (arr && depth === 2) items.push([start, off + i + 1]); if (arr && depth === 1) { done = true; break; } }
    }
  }
  if (!done) throw new Error(arr ? "Het bestand is niet compleet" : "Dit is geen back-up van Veldwerk");
  let head; try { head = JSON.parse(await file.slice(0, headEnd).text() + "[]}"); } catch (e) { throw new Error("Dit is geen back-up van Veldwerk"); }
  if (head.app !== "veldwerk" || !head.state || !Array.isArray(head.state.meas)) throw new Error("Dit is geen back-up van Veldwerk");
  return { head, items };
}
async function ruimte(need) {
  try { const e = await navigator.storage.estimate(); if (e.quota && e.quota - e.usage < need * 1.1) throw Object.assign(new Error(`Te weinig ruimte: er is ${Math.ceil(need / 1048576)} MB nodig`), { vol: 1 }); } catch (e) { if (e.vol) throw e; }
}
async function stageFile(file, sc, prog) {
  await HS.open(); await HS.clear("in"); await ruimte(file.size * .75);
  const metas = [], ids = new Set();
  for (let i = 0; i < sc.items.length; i++) {
    prog(i, sc.items.length);
    const { data, origData, thumb, ...m } = JSON.parse(await file.slice(...sc.items[i]).text());
    if (!m.id || !data || ids.has(m.id)) throw new Error("Een foto in de back-up is beschadigd");
    ids.add(m.id); const blob = unb64(data, m.type), orig = origData ? unb64(origData, m.origType || "image/jpeg") : null;
    if (!samePhoto(await DB.photoGet(m.id), m, blob.size, orig && orig.size)) await HS.put("in", { id: m.id, blob, orig, thumb: await makeThumb(blob) });
    metas.push(m);
  }
  return { slot: "in", state: sc.head.state, metas };
}
/* Zelfde bestandsopbouw als altijd; per foto weggeschreven, zodat niet alles tegelijk in het geheugen staat */
async function backupFile() {
  const parts = [JSON.stringify({ app: "veldwerk", v: 1, made: nowISO(), state: S }).slice(0, -1) + ',"photos":['];
  let first = true;
  for (const id of await photoIds()) {
    const p = await DB.photoGet(id); if (!p) continue;
    const s = JSON.stringify(photoMeta(p)).slice(0, -1);
    parts.push(new Blob([first ? "" : ",", s, ',"data":"', await b64(p.blob), '"', ...(p.orig ? [',"origData":"', await b64(p.orig), '"'] : []), "}"])); first = false;
  }
  parts.push("]}");
  return new Blob(parts, { type: "application/json" });
}
