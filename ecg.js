/* ECG e HRV della fascia Polar H10, per le pagine Dati (la misura del mattino) ed ECG (le registrazioni libere).
   La fascia manda l'ECG grezzo (130 campioni al secondo, in microvolt) su un servizio Bluetooth suo, il PMD
   (Polar Measurement Data), separato dal servizio standard del battito da cui arrivano gli intervalli RR.
   Protocollo dal documento di Polar "Polar Measurement Data", polar-ble-sdk, technical_documentation/online_measurement.pdf.
   L'ECG serve a guardare: l'rMSSD resta calcolato sugli intervalli RR della fascia, più precisi (1 ms contro 7,7 ms). */

var ECG_FS = 130;
var DEMO_SPEED = 8; // in prova (#demo) la fascia simulata va 8 volte più veloce
var PMD_SVC = "fb005c80-02e7-f387-1cad-8acd2d8df0c8";
var PMD_CP = "fb005c81-02e7-f387-1cad-8acd2d8df0c8";
var PMD_DATA = "fb005c82-02e7-f387-1cad-8acd2d8df0c8";
// Avvio: 0x02 avvia, 0x00 ECG, poi impostazione 0 (frequenza) = 130 Hz e impostazione 1 (risoluzione) = 14 bit.
var PMD_START_ECG = [0x02, 0x00, 0x00, 0x01, 0x82, 0x00, 0x01, 0x01, 0x0E, 0x00];
var PMD_STOP_ECG = [0x03, 0x00];

function ecgCss(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

/* ---------- Collegamento ---------- */
// Avvia l'ECG su una connessione già aperta. Ogni pacchetto di dati va a onFrame.
async function ecgStart(server, onFrame) {
  var svc = await server.getPrimaryService(PMD_SVC);
  var cp = await svc.getCharacteristic(PMD_CP);
  var data = await svc.getCharacteristic(PMD_DATA);
  var waiting = null;
  var onCp = function (e) { var v = e.target.value; if (waiting && v.byteLength >= 4 && v.getUint8(0) === 0xF0) { var w = waiting; waiting = null; w(v); } };
  var onData = function (e) { onFrame(e.target.value); };
  cp.addEventListener("characteristicvaluechanged", onCp);
  await cp.startNotifications();
  data.addEventListener("characteristicvaluechanged", onData);
  await data.startNotifications();
  // La fascia risponde sul punto di controllo: F0, comando, tipo di misura, codice di errore (0 = tutto bene).
  var resp = await new Promise(function (res) {
    var timer = setTimeout(function () { waiting = null; res(null); }, 3000);
    waiting = function (v) { clearTimeout(timer); res(v); };
    var buf = new Uint8Array(PMD_START_ECG);
    (cp.writeValueWithResponse ? cp.writeValueWithResponse(buf) : cp.writeValue(buf)).catch(function () { clearTimeout(timer); waiting = null; res(null); });
  });
  return {
    code: resp ? resp.getUint8(3) : null,
    stop: function () {
      try { cp.removeEventListener("characteristicvaluechanged", onCp); data.removeEventListener("characteristicvaluechanged", onData); } catch (e) {}
      try { var p = cp.writeValue(new Uint8Array(PMD_STOP_ECG)); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  };
}

// Un pacchetto: byte 0 tipo di misura (0 = ECG), byte 1–8 istante dell'ultimo campione in nanosecondi,
// byte 9 tipo di pacchetto (0 = non compresso), poi un campione ogni 3 byte, intero con segno, in microvolt.
function ecgParse(dv) {
  if (dv.byteLength < 13 || (dv.getUint8(0) & 0x3F) !== 0 || dv.getUint8(9) !== 0) return null;
  var ts = dv.getUint32(1, true) + dv.getUint32(5, true) * 4294967296, v = [];
  for (var i = 10; i + 2 < dv.byteLength; i += 3) {
    var x = dv.getUint8(i) | (dv.getUint8(i + 1) << 8) | (dv.getUint8(i + 2) << 16);
    if (x & 0x800000) x -= 0x1000000;
    v.push(x);
  }
  return { ts: ts, v: v };
}

/* ---------- Memoria della misura in corso ---------- */
// s: campioni grezzi (null dove manca un pacchetto); f: gli stessi filtrati per lo schermo; fr: istanti dei pacchetti.
function ecgBuffer() { return { s: [], f: [], fr: [], px: null, py: 0, lastTs: null, bad: 0, err: null, code: null }; }

// Filtro passa-alto a 0,5 Hz, come sui monitor: toglie la deriva della linea di base dovuta al respiro.
var HP_A = 0.976;
function ecgAdd(E, x) {
  E.s.push(x);
  if (x == null) { E.f.push(null); E.px = null; return; }
  E.py = E.px == null ? 0 : HP_A * (E.py + x - E.px);
  E.px = x; E.f.push(E.py);
}
function ecgHighpass(s) {
  var f = [], px = null, py = 0;
  for (var i = 0; i < s.length; i++) {
    var x = s[i];
    if (x == null) { f.push(null); px = null; continue; }
    py = px == null ? 0 : HP_A * (py + x - px);
    px = x; f.push(py);
  }
  return f;
}

function ecgPush(E, dv) {
  var fr = ecgParse(dv);
  if (!fr) { E.bad++; return; }
  // Se si è perso un pacchetto, l'istante salta: riempio il buco, così il tempo dopo resta giusto.
  if (E.lastTs != null) {
    var miss = Math.round((fr.ts - E.lastTs) * ECG_FS / 1e9) - fr.v.length;
    if (miss > fr.v.length / 2 && miss < ECG_FS * 5) for (var j = 0; j < miss; j++) ecgAdd(E, null);
  }
  E.lastTs = fr.ts;
  for (var i = 0; i < fr.v.length; i++) ecgAdd(E, fr.v[i]);
  E.fr.push({ i: E.s.length - 1, ts: fr.ts });
}

// Frequenza vera dei campioni, dagli istanti dei pacchetti (stesso orologio degli intervalli RR).
function ecgRate(E) {
  var fr = E.fr;
  if (fr.length < 10) return ECG_FS;
  var a = fr[Math.floor(fr.length * 0.1)], b = fr[fr.length - 1];
  var fs = (b.i - a.i) / ((b.ts - a.ts) / 1e9);
  return fs > 126 && fs < 134 ? fs : ECG_FS;
}

/* ---------- Battiti della fascia sul tracciato ---------- */
// Quanto è ripido il segnale intorno a ogni campione: alto sui complessi QRS, basso su onde P e T.
function ecgEnergy(s) {
  var N = s.length, d = new Float32Array(N), q = new Float32Array(N), i, j;
  for (i = 1; i < N - 1; i++) d[i] = s[i - 1] == null || s[i + 1] == null ? 0 : Math.abs(s[i + 1] - s[i - 1]);
  for (i = 0; i < N; i++) { var t = 0; for (j = i - 2; j <= i + 2; j++) if (j >= 0 && j < N) t += d[j]; q[i] = t; }
  return q;
}
function peakNear(q, p, w) {
  var bi = -1, bv = -1;
  for (var i = Math.max(0, p - w); i <= Math.min(q.length - 1, p + w); i++) if (q[i] > bv) { bv = q[i]; bi = i; }
  return { i: bi, v: Math.max(0, bv) };
}

// Mette sul tracciato i battiti da cui la fascia ha calcolato gli intervalli RR.
// Prima cerca lo spostamento per cui gli istanti dei battiti (somma degli intervalli) cadono proprio sui picchi R
// (entro 1 campione), poi li segue uno per uno agganciando ogni battito al QRS vicino.
// Non allinea se meno del 70% si aggancia, o se spostando tutto di un battito combacia quasi altrettanto bene:
// succede con battiti regolarissimi, e allora meglio niente rosso che il rosso sul battito sbagliato.
function ecgAlign(rr, s, fs) {
  var N = s.length, q = ecgEnergy(s), f = ecgHighpass(s), a = new Float32Array(N), c = [0], k, p, i;
  for (i = 0; i < N; i++) a[i] = f[i] == null ? 0 : Math.abs(f[i]);
  for (k = 0; k < rr.length; k++) c.push(c[k] + rr[k] * fs / 1000);
  var lo = Math.round(-2 * fs), hi = Math.round(10 * fs), sc = [], bi = 0;
  for (var s0 = lo; s0 <= hi; s0++) {
    var v = 0;
    for (k = 0; k < c.length; k++) { p = Math.round(s0 + c[k]); if (p >= 1 && p < N - 1) v += Math.max(a[p - 1], a[p], a[p + 1]); }
    sc.push(v);
    if (v > sc[bi]) bi = sc.length - 1;
  }
  var second = 0, b0 = lo + bi;
  for (i = 0; i < sc.length; i++) if (Math.abs(i - bi) > 0.35 * fs && sc[i] > second) second = sc[i];
  if (second > 0.85 * sc[bi]) return { pos: [], ok: false, amb: true };
  var ref = [];
  for (k = 0; k < c.length; k++) { p = Math.round(b0 + c[k]); if (p >= 0 && p < N) ref.push(peakNear(q, p, 3).v); }
  var thr = 0.3 * (median(ref) || 0), pos = [], cur = b0, inR = 0, hit = 0;
  for (k = 0; k < c.length; k++) {
    if (k > 0) cur += rr[k - 1] * fs / 1000;
    p = Math.round(cur);
    if (p >= 0 && p < N) {
      inR++;
      var pk = peakNear(q, p, k === 0 ? 4 : 8);
      if (thr > 0 && pk.v >= thr) { cur = pk.i; hit++; }
    }
    pos.push(Math.round(cur));
  }
  return { pos: pos, ok: inR >= 20 && hit >= 0.7 * inR, amb: false };
}

// Il tracciato da salvare: il minuto registrato, con i battiti della fascia e gli intervalli scartati.
// bad: [{ k: indice dell'intervallo, md: mediana dei vicini o null se fuori da 300–2000 ms }]
// amb: battiti troppo regolari per capire quale battito della fascia va su quale QRS.
function ecgRecord(rr, bad, E, recIdx, t) {
  if (!E || E.s.length - recIdx < ECG_FS * 10) return null;
  var fs = ecgRate(E), s = E.s.slice(Math.max(0, recIdx - Math.round(5 * fs)));
  var al = ecgAlign(rr, s, fs), beats = null;
  if (al.ok) {
    var a = Math.max(0, al.pos[0] - Math.round(0.6 * fs)), b = Math.min(s.length, al.pos[al.pos.length - 1] + Math.round(0.6 * fs));
    s = s.slice(a, b); beats = al.pos.map(function (p) { return p - a; });
  } else s = E.s.slice(recIdx);
  return { t: t, fs: Math.round(fs * 1000) / 1000, s: s, rr: rr.map(Math.round), bad: bad, beats: beats, amb: !!al.amb };
}

/* ---------- HRV dagli intervalli RR ---------- */
// Scarta gli intervalli impossibili (fuori da 300–2000 ms) e quelli lontani più del 20% dalla mediana
// dei 3 battiti prima e dei 3 dopo. bad dice quali e perché (md = la mediana dei vicini).
function filterRR(rr) {
  var ok = [], bad = [];
  for (var k = 0; k < rr.length; k++) {
    var x = rr[k];
    if (x < 300 || x > 2000) { ok.push(null); bad.push({ k: k, md: null }); continue; }
    var nb = rr.slice(Math.max(0, k - 3), k).concat(rr.slice(k + 1, k + 4)).filter(function (v) { return v >= 300 && v <= 2000; });
    var md = median(nb);
    if (md && Math.abs(x - md) / md > 0.2) { ok.push(null); bad.push({ k: k, md: Math.round(md) }); continue; }
    ok.push(x);
  }
  return { ok: ok, bad: bad };
}
// rMSSD sulle coppie di battiti validi consecutivi, SDNN, FC media, durata (somma degli intervalli).
function hrvStats(rr) {
  var fl = filterRR(rr), ok = fl.ok, valid = ok.filter(function (v) { return v != null; }), s = 0, n = 0, tot = 0;
  for (var j = 1; j < ok.length; j++) if (ok[j] != null && ok[j - 1] != null) { var d = ok[j] - ok[j - 1]; s += d * d; n++; }
  rr.forEach(function (x) { tot += x; });
  var m = mean(valid);
  return { n: rr.length, removed: fl.bad.length, bad: fl.bad, pairs: n, rmssd: n ? Math.sqrt(s / n) : null, sdnn: sd(valid), hr: m ? 60000 / m : null, dur: tot / 1000 };
}

// Battito dal servizio standard: FC e intervalli RR (in 1/1024 di secondo).
function parseHrm(dv) {
  var flags = dv.getUint8(0), i = 1, hr;
  if (flags & 1) { hr = dv.getUint16(i, true); i += 2; } else { hr = dv.getUint8(i); i += 1; }
  if (flags & 8) i += 2;
  var rr = [];
  if (flags & 16) for (; i + 1 < dv.byteLength; i += 2) rr.push(dv.getUint16(i, true) * 1000 / 1024);
  return { hr: hr, rr: rr };
}

/* ---------- La fascia: battito ed ECG sulla stessa connessione ---------- */
// h: { onHr(dv), onEcg(dv), onLost() }; alive(): false se intanto la misura è stata annullata.
// Restituisce { stop, ecgErr }; se l'ECG non parte, ecgErr lo dice e il battito arriva lo stesso.
// Se la misura viene annullata mentre si collega, chiude tutto e lancia { cancelled: true }.
async function strapConnect(h, alive) {
  if (DEMO) { var dm = demoStrap(h.onHr, h.onEcg); return { stop: dm.stop, ecgErr: null }; }
  var fns = [], closed = false;
  var stop = function () { if (closed) return; closed = true; fns.forEach(function (f) { try { f(); } catch (e) {} }); };
  var check = function () { if (!alive()) { stop(); throw { cancelled: true }; } };
  var device = await navigator.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }], optionalServices: [PMD_SVC] });
  check();
  var server = await device.gatt.connect();
  fns.push(function () { try { device.gatt.disconnect(); } catch (e) {} });
  check();
  var svc = await server.getPrimaryService("heart_rate");
  var ch = await svc.getCharacteristic("heart_rate_measurement");
  var onHr = function (e) { h.onHr(e.target.value); };
  ch.addEventListener("characteristicvaluechanged", onHr);
  await ch.startNotifications();
  fns.unshift(function () { ch.removeEventListener("characteristicvaluechanged", onHr); ch.stopNotifications().catch(function () {}); });
  device.addEventListener("gattserverdisconnected", function () { if (!closed && h.onLost) h.onLost(); });
  check();
  var res = { stop: stop, ecgErr: null };
  try { var e = await ecgStart(server, h.onEcg); fns.unshift(e.stop); }
  catch (err) { res.ecgErr = "ECG non disponibile: l'HRV si misura lo stesso"; }
  check();
  return res;
}

/* ---------- Memoria: tutte le registrazioni, senza scadenza ---------- */
// IndexedDB, separata dalla memoria dei dati (localStorage, pochi MB): un minuto di ECG occupa circa 30 KB.
// Due archivi: "meta" (il riassunto, per l'elenco) e "data" (campioni e intervalli).
// Una registrazione: { id, t, kind: "mattino" | "libera", day, note, dur, fs, s, rr, bad, beats, amb }.
// I campioni si salvano come Int32Array; ECG_NULL segna i buchi (pacchetti persi).
var ECG_DB = "recupero-ecg", ECG_NULL = -2147483648, ecgDbP = null;
function ecgDb() {
  if (!ecgDbP) ecgDbP = new Promise(function (res, rej) {
    var r = indexedDB.open(ECG_DB, 1);
    r.onupgradeneeded = function () { var db = r.result; db.createObjectStore("meta", { keyPath: "id" }); db.createObjectStore("data", { keyPath: "id" }); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  }).then(function (db) { return ecgMigrate(db).then(function () { return db; }, function () { return db; }); });
  return ecgDbP;
}
function txDone(tx) { return new Promise(function (res, rej) { tx.oncomplete = function () { res(); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; }); }
function reqDone(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
function packS(s) { var a = new Int32Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s[i] == null ? ECG_NULL : s[i]; return a; }
function unpackS(a) { var s = new Array(a.length); for (var i = 0; i < a.length; i++) s[i] = a[i] === ECG_NULL ? null : a[i]; return s; }
function ecgSplit(rec) {
  var st = hrvStats(rec.rr || []), s = rec.s || [];
  return {
    meta: { id: rec.id, t: rec.t || rec.id, kind: rec.kind || "libera", day: rec.day || null, note: rec.note || "", dur: rec.dur || st.dur, hr: st.hr, rmssd: st.rmssd, n: st.n, removed: st.removed, ecg: s.length > 0 },
    data: { id: rec.id, fs: rec.fs || ECG_FS, s: packS(s), rr: rec.rr || [], bad: rec.bad || st.bad, beats: rec.beats || null, amb: !!rec.amb }
  };
}
function ecgPut(rec) {
  return ecgDb().then(function (db) {
    var p = ecgSplit(rec), tx = db.transaction(["meta", "data"], "readwrite");
    tx.objectStore("meta").put(p.meta); tx.objectStore("data").put(p.data);
    return txDone(tx).then(function () { return p.meta; });
  });
}
function ecgList() {
  return ecgDb().then(function (db) { return reqDone(db.transaction("meta").objectStore("meta").getAll()); })
    .then(function (L) { return L.sort(function (a, b) { return a.t < b.t ? 1 : a.t > b.t ? -1 : 0; }); });
}
function ecgLoad(id) {
  return ecgDb().then(function (db) {
    var tx = db.transaction(["meta", "data"]);
    return Promise.all([reqDone(tx.objectStore("meta").get(id)), reqDone(tx.objectStore("data").get(id))]);
  }).then(function (r) {
    if (!r[0] || !r[1]) return null;
    var rec = Object.assign({}, r[0], r[1]);
    rec.s = unpackS(r[1].s || []);
    return rec;
  });
}
function ecgDelete(id) {
  return ecgDb().then(function (db) {
    var tx = db.transaction(["meta", "data"], "readwrite");
    tx.objectStore("meta").delete(id); tx.objectStore("data").delete(id);
    return txDone(tx);
  });
}
function ecgSetNote(id, note) {
  return ecgDb().then(function (db) {
    var tx = db.transaction("meta", "readwrite"), st = tx.objectStore("meta");
    return reqDone(st.get(id)).then(function (m) { if (m) { m.note = note; st.put(m); } return txDone(tx); });
  });
}
// La prima versione teneva gli ECG del mattino in localStorage, solo 7 giorni: li sposto qui, una volta.
function ecgMigrate(db) {
  var raw = null;
  try { raw = localStorage.getItem("recupero-ecg"); } catch (e) {}
  if (!raw) return Promise.resolve();
  var all = {};
  try { all = JSON.parse(raw) || {}; } catch (e) {}
  var tx = db.transaction(["meta", "data"], "readwrite");
  Object.keys(all).forEach(function (k) {
    var r = all[k];
    if (!r || !r.t || !r.rr) return;
    var p = ecgSplit(Object.assign({}, r, { id: r.t, kind: "mattino", day: k }));
    tx.objectStore("meta").put(p.meta); tx.objectStore("data").put(p.data);
  });
  return txDone(tx).then(function () { try { localStorage.removeItem("recupero-ecg"); } catch (e) {} });
}

// File da esportare: leggibile anche fuori dalla webapp (ECG in microvolt, intervalli RR in ms).
function ecgToFile(rec) {
  return { formato: "recupero-ecg", v: 1, id: rec.id, inizio: rec.t, tipo: rec.kind, giorno: rec.day, nota: rec.note || "", durata_s: rec.dur,
    fs_hz: rec.fs, unita: "microvolt", ecg: rec.s, rr_ms: rec.rr, battiti: rec.beats, scartati: rec.bad, ambiguo: !!rec.amb };
}
function ecgFromFile(o) {
  if (!o || o.formato !== "recupero-ecg" || !o.id || !Array.isArray(o.rr_ms)) return null;
  return { id: o.id, t: o.inizio || o.id, kind: o.tipo === "mattino" ? "mattino" : "libera", day: o.giorno || null, note: o.nota || "", dur: o.durata_s,
    fs: o.fs_hz || ECG_FS, s: Array.isArray(o.ecg) ? o.ecg : [], rr: o.rr_ms, beats: o.battiti || null, bad: o.scartati || null, amb: !!o.ambiguo };
}

/* ---------- In diretta, durante la misura ---------- */
// Come un monitor: un cursore scorre da sinistra a destra e riscrive il tracciato, 4 secondi per schermata.
// I pacchetti arrivano a gruppi ogni mezzo secondo circa: si disegna con 0,8 s di ritardo per farlo scorrere fluido.
function ecgLive(canvas, E, speed) {
  var ctx = canvas.getContext("2d"), raf = 0, play = null, t0 = performance.now(), last = t0, amp = 0, col = null, W = 0, H = 0;
  function fit() {
    var dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    if (w !== W || h !== H) { W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  }
  function say(msg) {
    var font = ecgCss("--font"), px = 14;
    ctx.font = px + "px " + font;
    var tw = ctx.measureText(msg).width;
    if (tw > W - 16) { px = Math.max(10, Math.floor(px * (W - 16) / tw)); ctx.font = px + "px " + font; }
    ctx.fillStyle = col.muted; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(msg, W / 2, H / 2);
  }
  function draw(now) {
    raf = requestAnimationFrame(draw);
    fit(); if (!W) return;
    if (!col) col = { ink: ecgCss("--ink"), muted: ecgCss("--muted"), line: ecgCss("--line") };
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.beginPath();
    for (var g = 1; g < 4; g++) { var gx = Math.round(g * W / 4) + 0.5; ctx.moveTo(gx, 4); ctx.lineTo(gx, H - 4); }
    ctx.stroke();
    var fs = ECG_FS, n = E.f.length, Wn = 4 * fs, lag = Math.round(0.8 * fs), dt = Math.min(200, now - last);
    last = now;
    if (!n) {
      say(E.err || (E.bad ? "L'ECG arriva in un formato che la webapp non legge" : now - t0 > 7000 ? "ECG non disponibile: l'HRV si misura lo stesso" : "In attesa dell'ECG…"));
      return;
    }
    play = play === null ? n - lag : play + dt * fs * speed / 1000;
    if (play > n - 1) play = n - 1;
    if (n - 1 - play > 2.5 * fs) play = n - lag;
    var end = Math.floor(play);
    if (end < 1) return;
    var start = Math.max(0, end - Wn + Math.round(0.12 * Wn)), mx = 0, i, v;
    for (i = start; i <= end; i++) { v = E.f[i]; if (v != null && Math.abs(v) > mx) mx = Math.abs(v); }
    mx = Math.max(mx, 300); // sotto 0,3 mV non ingrandisce: una linea piatta deve sembrare piatta
    amp = amp ? amp + (mx - amp) * 0.08 : mx;
    var mid = H * 0.55, k = H * 0.42 / amp, pen = false, x = 0, y = 0;
    ctx.strokeStyle = col.ink; ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.beginPath();
    for (i = start; i <= end; i++) {
      v = E.f[i];
      var ph = i % Wn;
      if (ph === 0) pen = false;
      if (v == null) { pen = false; continue; }
      x = ph / Wn * W; y = Math.max(2, Math.min(H - 2, mid - v * k));
      if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
    }
    ctx.stroke();
    ctx.fillStyle = col.ink; ctx.beginPath(); ctx.arc(x, y, 3, 0, 2 * Math.PI); ctx.fill();
  }
  raf = requestAnimationFrame(draw);
  return { stop: function () { cancelAnimationFrame(raf); } };
}

/* ---------- Il tracciato salvato ---------- */
function ecgCols() { return { ink: ecgCss("--ink"), muted: ecgCss("--muted"), line: ecgCss("--line"), red: ecgCss("--red"), font: ecgCss("--font") }; }
function ecgCanvas(canvas, W, H) {
  var dpr = window.devicePixelRatio || 1, ctx = canvas.getContext("2d");
  canvas.style.height = H + "px";
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  return ctx;
}
function ecgTime(sec) { sec = Math.floor(sec); return sec < 60 ? String(sec) : Math.floor(sec / 60) + ":" + pad(sec % 60); }

// Prepara una registrazione per il disegno: segnale filtrato e ampiezza di riferimento (il 99,5° percentile, ~ i picchi R).
function ecgPrep(rec) {
  var f = ecgHighpass(rec.s), abs = [], badK = {};
  for (var i = 0; i < f.length; i++) if (f[i] != null) abs.push(Math.abs(f[i]));
  abs.sort(function (a, b) { return a - b; });
  (rec.bad || []).forEach(function (b) { badK[b.k] = b; });
  return { rec: rec, f: f, N: f.length, fs: rec.fs, beats: rec.beats, bad: rec.bad || [], badK: badK, amp: Math.max(300, abs.length ? abs[Math.floor(abs.length * 0.995)] : 1000) };
}

// Una riga di tracciato: i campioni [a, b) con il campione a in x = x0, pw pixel per campione, dall'alto top.
// g: { h: altezza, lab: fascia in alto per le durate, tick: fascia in basso per le tacche }.
// Linea verticale a ogni secondo del tracciato; in rosso gli intervalli scartati, con la durata sopra; tacche = battiti della fascia.
function ecgRow(ctx, P, a, b, top, x0, x1, pw, g, col) {
  var fs = P.fs, f = P.f, beats = P.beats, spans = [];
  ctx.save(); ctx.beginPath(); ctx.rect(Math.max(0, x0), top, x1 - Math.max(0, x0), g.h); ctx.clip();
  ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.beginPath();
  for (var sec = Math.ceil(a / fs); sec * fs <= b; sec++) { var gx = Math.round(x0 + (sec * fs - a) * pw) + 0.5; ctx.moveTo(gx, top + 3); ctx.lineTo(gx, top + g.h - 3); }
  ctx.stroke();
  if (beats) P.bad.forEach(function (bd) {
    var s0 = beats[bd.k], e0 = beats[bd.k + 1];
    if (s0 == null || e0 == null || e0 <= a || s0 >= b) return;
    spans.push({ a: Math.max(s0, a), e: Math.min(e0, b), k: bd.k });
  });
  // due intervalli scartati di fila restano distinti: 1 px di stacco per parte
  spans.forEach(function (sp) {
    var xa = x0 + (sp.a - a) * pw + 1, xb = x0 + (sp.e - a) * pw - 1;
    ctx.globalAlpha = 0.16; ctx.fillStyle = col.red; ctx.fillRect(xa, top + 2, Math.max(1, xb - xa), g.h - 4); ctx.globalAlpha = 1;
  });
  var mid = top + g.lab + (g.h - g.lab - g.tick) * 0.55, k = (mid - top - g.lab) / P.amp;
  var trace = function (from, to, color, width) {
    var pen = false;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.beginPath();
    for (var j = Math.max(0, from); j < Math.min(P.N, to); j++) {
      var v = f[j];
      if (v == null) { pen = false; continue; }
      var x = x0 + (j - a) * pw, y = mid - v * k;
      if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
    }
    ctx.stroke();
  };
  trace(a, b + 1, col.ink, 1.2);
  spans.forEach(function (sp) { trace(sp.a, sp.e + 1, col.red, 1.7); });
  if (beats) {
    ctx.fillStyle = col.muted;
    for (var q = 0; q < beats.length; q++) { var p = beats[q]; if (p >= a && p < b) ctx.fillRect(x0 + (p - a) * pw - 0.75, top + g.h - g.tick + 1, 1.5, g.tick - 4); }
  }
  ctx.font = "700 11px " + col.font; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = col.ink;
  spans.forEach(function (sp) {
    var w = (sp.e - sp.a) * pw, rr = P.rec.rr[sp.k], t = rr + " ms";
    if (w < ctx.measureText(t).width + 6) t = String(rr);
    if (w >= ctx.measureText(t).width + 4) ctx.fillText(t, x0 + ((sp.a + sp.e) / 2 - a) * pw, top + 3);
  });
  ctx.restore();
}

// Cosa c'è al campione i: l'intervallo tra due battiti della fascia, valido o scartato.
function ecgHitAt(P, i) {
  var B = P.beats;
  if (!B) return null;
  for (var k = 0; k < B.length - 1; k++) if (i >= B[k] && i < B[k + 1]) return { k: k, rr: P.rec.rr[k], bad: P.badK[k] || null };
  return null;
}
function ecgHitText(h) {
  if (!h) return "";
  if (!h.bad) return "Intervallo di " + h.rr + " ms: valido.";
  if (h.bad.md == null) return "Intervallo di " + h.rr + " ms: fuori da 300–2000 ms, scartato.";
  var p = Math.round((h.rr - h.bad.md) / h.bad.md * 100);
  return "Intervallo di " + h.rr + " ms, i vicini intorno a " + h.bad.md + " ms (" + (p > 0 ? "+" : "") + p + "%): scartato.";
}

// Il minuto del mattino nella pagina Dati: una riga ogni 5 secondi. Restituisce la funzione che legge un tocco.
var ECG_ROW = { h: 76, lab: 15, tick: 10 };
function ecgStrip(canvas, rec) {
  var P = ecgPrep(rec), g = ECG_ROW, gut = 24, rowN = Math.round(5 * P.fs), rows = Math.max(1, Math.ceil(P.N / rowN));
  var W = canvas.clientWidth, ctx = ecgCanvas(canvas, W, rows * g.h), col = ecgCols(), pw = (W - gut) / rowN;
  for (var r = 0; r < rows; r++) {
    ecgRow(ctx, P, r * rowN, Math.min(P.N, (r + 1) * rowN), r * g.h, gut, W, pw, g, col);
    ctx.fillStyle = col.muted; ctx.font = "11px " + col.font; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(String(r * 5), 0, r * g.h + g.lab);
  }
  return function (x, y) {
    var r = Math.floor(y / g.h);
    if (r < 0 || r >= rows || x < gut) return null;
    return ecgHitAt(P, r * rowN + (x - gut) / pw);
  };
}

/* ---------- Fascia simulata (#demo) ---------- */
// Battiti con l'aritmia respiratoria, un battito perso dalla fascia (il 52°) e un'extrasistole (il 75°),
// tutti e due nel minuto registrato del mattino; dopo il 100° ogni tanto altri due, per le registrazioni lunghe.
// Manda gli stessi pacchetti della H10: battito con RR ed ECG.
function demoStrap(onHr, onEcg) {
  var fs = ECG_FS, t0 = performance.now(), base = 950 + Math.random() * 150;
  var beats = [], strap = [], idx = 0, tb = 400, sentHr = 0, sIdx = 0, bStart = 0, n = 0, pend = [], ts0 = 7e17;
  function g(d, mu, sd, a) { var z = (d - mu) / sd; return a * Math.exp(-0.5 * z * z); }
  function wave(d, pvc) {
    if (pvc) return g(d, 0, 0.035, 1100) + g(d, 0.07, 0.03, -650) + g(d, 0.32, 0.07, -380);
    return g(d, -0.17, 0.025, 130) + g(d, -0.035, 0.012, -120) + g(d, 0, 0.014, 1250) + g(d, 0.035, 0.013, -280) + g(d, 0.26, 0.045, 320);
  }
  function addBeat() {
    idx++;
    var rr = base + 45 * Math.sin(idx / 2.3) + (Math.random() - 0.5) * 30;
    var x = idx > 100 ? Math.random() : 1;
    if (idx === 75 || x < 0.012) { var e = tb + rr * 0.62; beats.push({ t: e, pvc: true }); strap.push(e); tb += rr * 2; beats.push({ t: tb }); strap.push(tb); return; }
    tb += rr; beats.push({ t: tb });
    if (idx !== 52 && !(x >= 0.012 && x < 0.024)) strap.push(tb);
  }
  function ecgAt(t) {
    while (bStart < beats.length && beats[bStart].t < t - 700) bStart++;
    var v = 80 * Math.sin(t / 1000 * 2 * Math.PI * 0.22) + (Math.random() - 0.5) * 30;
    for (var j = bStart; j < beats.length; j++) { var d = (t - beats[j].t) / 1000; if (d < -0.35) break; v += wave(d, beats[j].pvc); }
    return Math.round(v);
  }
  function frame(vals, ts) {
    var dv = new DataView(new ArrayBuffer(10 + vals.length * 3));
    dv.setUint32(1, ts % 4294967296, true); dv.setUint32(5, Math.floor(ts / 4294967296), true);
    vals.forEach(function (v, i) { var u = v < 0 ? v + 0x1000000 : v; dv.setUint8(10 + i * 3, u & 255); dv.setUint8(11 + i * 3, (u >> 8) & 255); dv.setUint8(12 + i * 3, (u >> 16) & 255); });
    return dv;
  }
  var timer = setInterval(function () {
    var now = (performance.now() - t0) * DEMO_SPEED;
    while (tb < now + 1500) addBeat();
    while ((n + 1) * 1000 / fs <= now) {
      pend.push(ecgAt(n * 1000 / fs)); n++;
      if (pend.length === 73) { onEcg(frame(pend, ts0 + (n - 1) * 1e9 / fs)); pend = []; }
    }
    while (sentHr + 1000 <= now) {
      sentHr += 1000;
      var rrs = [];
      while (sIdx < strap.length && strap[sIdx] <= sentHr) { if (sIdx > 0) rrs.push(strap[sIdx] - strap[sIdx - 1]); sIdx++; }
      var dv = new DataView(new ArrayBuffer(2 + rrs.length * 2));
      dv.setUint8(0, 16); dv.setUint8(1, Math.round(60000 / base));
      rrs.forEach(function (v, i) { dv.setUint16(2 + i * 2, Math.round(v * 1024 / 1000), true); });
      onHr(dv);
    }
  }, 40);
  return { stop: function () { clearInterval(timer); } };
}
