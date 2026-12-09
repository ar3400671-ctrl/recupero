/* La notte con la Polar H10. La fascia salva da sola, nella sua memoria, gli intervalli tra un battito e l'altro
   (RR, in millisecondi): la webapp la avvia la sera e la scarica la mattina, il telefono nel frattempo può stare spento.
   Il canale è il PS-FTP di Polar (servizio 0xFEEE): comandi, numeri e formati vengono dal kit di Polar
   (github.com/polarofficial/polar-ble-sdk, licenza Polar), il codice è scritto qui.
   Un messaggio va diviso in pacchetti da 20 byte; ogni pacchetto ha un byte di testa: bit 0 = primo (0) o seguito (1),
   bit 1–2 = stato (1 ultimo, 3 ne seguono, 0 errore o risposta vuota), bit 4–7 = numero di sequenza da 0 a 15. */

var PFTP_SVC = "0000feee-0000-1000-8000-00805f9b34fb";
var PFTP_MTU = "fb005c51-02e7-f387-1cad-8acd2d8df0c8";
var PFTP_GET = 0, PFTP_REMOVE = 3;
var PFTP_Q_START = 14, PFTP_Q_STOP = 15, PFTP_Q_STATUS = 16;
var PFTP_ERR = { 101: "comando non valido", 102: "parametro non valido", 103: "file non trovato", 105: "c'è già", 106: "operazione non permessa",
  108: "tempo scaduto", 201: "la fascia non lo prevede", 202: "fascia occupata", 205: "memoria piena", 206: "manca un passaggio", 209: "batteria scarica", 210: "serve l'abbinamento" };

/* ---------- Protobuf: solo quel poco che serve ---------- */
function pbVarint(out, v) { while (v > 127) { out.push((v % 128) | 128); v = Math.floor(v / 128); } out.push(v); }
function pbInt(out, num, v) { pbVarint(out, num * 8); pbVarint(out, v); }
function pbBytes(out, num, bytes) { pbVarint(out, num * 8 + 2); pbVarint(out, bytes.length); for (var i = 0; i < bytes.length; i++) out.push(bytes[i]); }
function pbStr(out, num, s) { pbBytes(out, num, Array.prototype.slice.call(new TextEncoder().encode(s))); }
// Un messaggio letto: { numero del campo: [valori] }, i numeri come numeri, il resto come Uint8Array.
function pbRead(b) {
  var o = {}, i = 0;
  var varint = function () { var v = 0, m = 1, x; do { if (i >= b.length) throw new Error("dati della fascia troncati"); x = b[i++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; };
  while (i < b.length) {
    var key = varint(), num = Math.floor(key / 8), t = key % 8, v;
    if (t === 0) v = varint();
    else if (t === 2) { var n = varint(); v = b.subarray(i, i + n); i += n; }
    else if (t === 5) { v = b[i] + b[i + 1] * 256 + b[i + 2] * 65536 + b[i + 3] * 16777216; i += 4; }
    else if (t === 1) { v = null; i += 8; }
    else throw new Error("dati della fascia non leggibili");
    (o[num] || (o[num] = [])).push(v);
  }
  return o;
}
// Un campo di numeri ripetuti: "packed" (tutti in un blocco) oppure uno per uno.
function pbUints(vals) {
  var out = [];
  (vals || []).forEach(function (v) {
    if (typeof v === "number") { out.push(v); return; }
    for (var i = 0; i < v.length;) { var n = 0, m = 1, x; do { x = v[i++]; n += (x & 127) * m; m *= 128; } while (x & 128 && i < v.length); out.push(n); }
  });
  return out;
}
function pbText(u8) { return u8 ? new TextDecoder().decode(u8) : ""; }

/* ---------- Pacchetti ---------- */
function pftpFrames(msg) {
  var out = [], seq = 0, i = 0, first = true;
  do {
    var more = msg.length - i > 19, n = more ? 19 : msg.length - i, p = new Uint8Array(n + 1);
    p[0] = (first ? 0 : 1) | (more ? 6 : 2) | (seq << 4);
    for (var k = 0; k < n; k++) p[k + 1] = msg[i + k];
    out.push(p); i += n; seq = (seq + 1) & 15; first = false;
  } while (i < msg.length);
  return out;
}
function pftpError(code) { var e = new Error("la fascia risponde: " + (PFTP_ERR[code] || "errore " + code)); e.code = code; return e; }

// Il canale aperto su una caratteristica (vera o simulata). exchange manda un messaggio intero e restituisce la risposta intera.
async function pftpOpen(ch) {
  var q = [], wait = null;
  var on = function (e) {
    var v = e.target.value, u = new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    if (wait) { var w = wait; wait = null; w(u); } else q.push(u);
  };
  ch.addEventListener("characteristicvaluechanged", on);
  await ch.startNotifications();
  var next = function (ms) {
    return new Promise(function (res, rej) {
      if (q.length) { res(q.shift()); return; }
      var t = setTimeout(function () { wait = null; rej(new Error("la fascia non risponde")); }, ms);
      wait = function (u) { clearTimeout(t); res(u); };
    });
  };
  var write = function (p) { return ch.writeValueWithResponse ? ch.writeValueWithResponse(p) : ch.writeValue(p); };
  var chain = Promise.resolve();
  var exchange = function (msg, onBytes) {
    var run = async function () {
      q.length = 0;
      var fr = pftpFrames(msg);
      for (var i = 0; i < fr.length; i++) await write(fr[i]);
      var parts = [], got = 0, seq = 0, first = true;
      for (;;) {
        var p = await next(20000), nx = p[0] & 1, st = (p[0] >> 1) & 3, sq = (p[0] >> 4) & 15;
        if (sq !== seq || nx !== (first ? 0 : 1)) {
          // Pacchetto perso: si interrompe la risposta (tre byte a zero), come fa il kit di Polar.
          try { await write(new Uint8Array([0, 0, 0])); } catch (e) {}
          throw new Error("un pacchetto si è perso, riprova");
        }
        seq = (seq + 1) & 15; first = false;
        if (st === 0) { var code = (p[1] || 0) | ((p[2] || 0) << 8); if (code) throw pftpError(code); break; }
        if (st !== 1 && st !== 3) throw new Error("risposta della fascia non valida");
        parts.push(p.subarray(1)); got += p.length - 1;
        if (onBytes) onBytes(got);
        if (st === 1) break;
      }
      var out = new Uint8Array(got), o = 0;
      parts.forEach(function (x) { out.set(x, o); o += x.length; });
      return out;
    };
    var r = chain.then(run, run);
    chain = r.catch(function () {});
    return r;
  };
  return { exchange: exchange, off: function () { ch.removeEventListener("characteristicvaluechanged", on); } };
}

// Richiesta su un file (GET, REMOVE): due byte con la lunghezza della testa, poi la testa. Domanda: due byte con il numero (bit alto acceso), poi i parametri.
function pftpRequest(c, cmd, path, onBytes) { var h = []; pbInt(h, 1, cmd); pbStr(h, 2, path); return c.exchange([h.length & 255, (h.length >> 8) & 127].concat(h), onBytes); }
function pftpQuery(c, id, params) { return c.exchange([id & 255, ((id >> 8) & 127) | 128].concat(params || [])); }

/* ---------- La registrazione nella H10 ---------- */
async function h10Status(c) {
  var r = await pftpQuery(c, PFTP_Q_STATUS);
  if (!r.length) return { on: false, id: "" };
  var o = pbRead(r);
  return { on: !!(o[1] && o[1][0]), id: o[2] ? pbText(o[2][0]) : "" };
}
// Intervalli RR (tipo 16), uno per battito; l'intervallo di 1 s il kit lo manda sempre, per gli RR non conta.
async function h10Start(c, id) {
  var p = [], dur = [];
  pbInt(p, 1, 16); pbInt(dur, 3, 1); pbBytes(p, 2, dur); pbStr(p, 3, id);
  await pftpQuery(c, PFTP_Q_START, p);
}
function h10Stop(c) { return pftpQuery(c, PFTP_Q_STOP); }
// Le registrazioni nella fascia (ne tiene una): le cartelle dalla radice, fino ai file SAMPLES.BPB.
async function h10List(c, path) {
  path = path || "/";
  var raw;
  try { raw = await pftpRequest(c, PFTP_GET, path); } catch (e) { if (e.code === 103) return []; throw e; }
  var d = pbRead(raw), out = [];
  for (var i = 0; i < (d[1] || []).length; i++) {
    var en = pbRead(d[1][i]), name = pbText(en[1] && en[1][0]), size = en[2] ? en[2][0] : 0;
    if (/\/$/.test(name)) out = out.concat(await h10List(c, path + name));
    else if (name === "SAMPLES.BPB") out.push({ path: path + name, size: size });
  }
  return out;
}
async function h10Fetch(c, path, onBytes) {
  var o = pbRead(await pftpRequest(c, PFTP_GET, path, onBytes));
  var rr = o[28] ? pbUints(pbRead(o[28][0])[1]) : [];
  return { rr: rr, hr: pbUints(o[2]) };
}
function h10Remove(c, path) { return pftpRequest(c, PFTP_REMOVE, path); }

// Collegamento: la stessa scelta della fascia della misura del mattino, con il permesso anche per la memoria.
async function h10Connect() {
  if (DEMO) return h10DemoConnect();
  var device = await navigator.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }], optionalServices: [PFTP_SVC, PMD_SVC] });
  var server = await device.gatt.connect();
  var close = function () { try { device.gatt.disconnect(); } catch (e) {} };
  try {
    var svc = await server.getPrimaryService(PFTP_SVC), ch = await svc.getCharacteristic(PFTP_MTU), c = await pftpOpen(ch);
    c.close = function () { c.off(); close(); };
    return c;
  } catch (e) { close(); throw e; }
}

/* ---------- Prova (#demo): una fascia finta che risponde con lo stesso protocollo ---------- */
// La memoria finta resta nel browser, così si può avviare, ricaricare la pagina e scaricare. La notte simulata dura
// sempre 7 h 30′: frequenza che scende nelle prime ore, cicli di 90 minuti (più variabilità nel profondo, meno nel REM),
// qualche battito perso e 6 minuti senza contatto a metà notte.
var H10_DEMO_KEY = "recupero-demo-h10";
function h10DemoMem() { try { return JSON.parse(localStorage.getItem(H10_DEMO_KEY)) || {}; } catch (e) { return {}; } }
function h10DemoSave(m) { localStorage.setItem(H10_DEMO_KEY, JSON.stringify(m)); }
function h10DemoRR(hours) {
  var seed = 11, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  var nrm = function () { var s = 0; for (var i = 0; i < 6; i++) s += rnd(); return s - 3; };
  var rr = [], t = 0, T = hours * 3600, gap = false;
  while (t < T) {
    var h = t / 3600, cyc = (h % 1.5) / 1.5;
    var deep = h < 4.5 ? Math.max(0, 1 - Math.abs(cyc - 0.3) / 0.22) : 0, rem = h > 1.2 ? Math.max(0, 1 - Math.abs(cyc - 0.85) / 0.13) : 0;
    var hr = 57 - 7 * Math.min(1, h / 3) + 4 * rem - 2 * deep + (h < 0.25 ? 8 : 0) + (h > 7.2 ? 6 : 0);
    var amp = 42 + 45 * deep - 22 * rem, x = 60000 / hr + amp * Math.sin(2 * Math.PI * t / 4.3) + nrm() * (6 + 18 * rem);
    if (rnd() < 0.0015) x *= 2;
    rr.push(Math.round(x)); t += x / 1000;
    if (!gap && h > 3) { t += 360; gap = true; }
  }
  return rr;
}
function h10DemoReply(msg) {
  var m = h10DemoMem(), out = [];
  if (msg[1] & 128) {
    var id = msg[0] | ((msg[1] & 127) << 8);
    if (id === PFTP_Q_STATUS) { pbInt(out, 1, m.on ? 1 : 0); if (m.id) pbStr(out, 2, m.id); return out; }
    if (id === PFTP_Q_START) {
      if (m.on) return { err: 106 };
      var o = pbRead(new Uint8Array(msg.slice(2)));
      if (o[1][0] !== 16) return { err: 102 };
      h10DemoSave({ on: true, id: pbText(o[3][0]), file: false });
      return [];
    }
    if (id === PFTP_Q_STOP) { if (m.on) h10DemoSave({ on: false, id: m.id, file: true }); return []; }
    return { err: 101 };
  }
  var hl = msg[0] | (msg[1] << 8), op = pbRead(new Uint8Array(msg.slice(2, 2 + hl))), cmd = op[1][0], path = pbText(op[2][0]);
  if (cmd === PFTP_REMOVE) { if (!m.file || path !== "/" + m.id + "/SAMPLES.BPB") return { err: 103 }; h10DemoSave({}); return []; }
  if (path === "/") { if (m.file || m.on) { var e = []; pbStr(e, 1, m.id + "/"); pbInt(e, 2, 0); pbBytes(out, 1, e); } return out; }
  if (path === "/" + m.id + "/") { var f = []; pbStr(f, 1, "SAMPLES.BPB"); pbInt(f, 2, 61000); pbBytes(out, 1, f); return out; }
  if (path === "/" + m.id + "/SAMPLES.BPB" && m.file) {
    var dur = [], rrs = [], packed = [];
    h10DemoRR(7.5).forEach(function (v) { pbVarint(packed, v); });
    pbInt(dur, 3, 1); pbBytes(out, 1, dur); pbBytes(rrs, 1, packed); pbBytes(out, 28, rrs);
    return out;
  }
  return { err: 103 };
}
// Una caratteristica finta: riceve i pacchetti, quando il messaggio è completo risponde a pacchetti da 180 byte.
function h10DemoChar() {
  var fns = [], buf = [];
  var emit = function (u) { var v = new DataView(u.buffer); fns.forEach(function (f) { f({ target: { value: v } }); }); };
  return {
    addEventListener: function (n, f) { fns.push(f); },
    removeEventListener: function (n, f) { fns = fns.filter(function (g) { return g !== f; }); },
    startNotifications: function () { return Promise.resolve(); },
    writeValue: function (p) {
      for (var i = 1; i < p.length; i++) buf.push(p[i]);
      if ((p[0] >> 1 & 3) !== 1) return Promise.resolve();
      var msg = buf; buf = [];
      var r = h10DemoReply(msg);
      setTimeout(function () {
        if (r.err) { emit(new Uint8Array([0, r.err & 255, r.err >> 8])); return; }
        if (!r.length) { emit(new Uint8Array([0, 0, 0])); return; }
        var seq = 0;
        for (var j = 0; j < r.length; j += 179) {
          var n = Math.min(179, r.length - j), more = r.length - j > 179, pk = new Uint8Array(n + 1);
          pk[0] = (j ? 1 : 0) | (more ? 6 : 2) | (seq << 4); seq = (seq + 1) & 15;
          pk.set(r.slice(j, j + n), 1);
          emit(pk);
        }
      }, 120);
      return Promise.resolve();
    }
  };
}
async function h10DemoConnect() { var c = await pftpOpen(h10DemoChar()); c.close = c.off; return c; }

/* ---------- Analisi della notte ---------- */
// Il sonno secondo Garmin (le caselle Addormentamento e Sveglia della pagina Dati, sul giorno del risveglio), in ms.
function h10SleepSpan(dayKey) {
  var d = day(dayKey);
  if (d.sStart == null || d.sEnd == null) return null;
  var base = parseKey(dayKey).getTime(), b = base + d.sEnd * 60000, a = base + d.sStart * 60000 - (d.sStart >= 720 ? 864e5 : 0);
  return b > a ? { a: a, b: b } : null;
}
// rMSSD, FC e scartati di un tratto (indici i..j esclusa j), con i battiti già filtrati (ok: null = scartato).
function h10Seg(rr, ok, i, j) {
  var s = 0, n = 0, v = 0, sv = 0, bad = 0;
  for (var k = i; k < j; k++) {
    if (ok[k] == null) { bad++; continue; }
    v++; sv += ok[k];
    if (k > i && ok[k - 1] != null) { var d = ok[k] - ok[k - 1]; s += d * d; n++; }
  }
  return { n: j - i, pairs: n, rmssd: n ? Math.sqrt(s / n) : null, hr: v ? 60000 / (sv / v) : null, bad: j > i ? bad / (j - i) : 0 };
}
// La notte: tratti di 5 minuti (HRV e FC), i minuti uno per uno nel sonno (quanto cambia una misura di 1 minuto),
// le medie delle prime 4 ore di sonno e di tutto il sonno. Il tempo è quello dei battiti: se la fascia perde il contatto,
// i minuti senza battiti non ci sono e gli orari dopo si spostano un po' (lost dice di quanto in tutto).
function h10Night(rec) {
  var rr = rec.rr || [], ok = filterRR(rr).ok, t = [], c = 0;
  for (var i = 0; i < rr.length; i++) { t.push(c / 1000); c += rr[i]; }
  // Più di 2 ore senza battiti non è un contatto perso: la fascia ha smesso di registrare prima (tolta o spenta).
  var rrS = c / 1000, wall = rec.dur && rec.dur > rrS ? rec.dur : rrS, t0 = new Date(rec.t).getTime(), ended = wall - rrS > 7200;
  if (ended) wall = rrS;
  var sp = rec.day ? h10SleepSpan(rec.day) : null, a = 0, b = rrS, garmin = false;
  if (sp) { var sa = (sp.a - t0) / 1000, sb = (sp.b - t0) / 1000; if (sb > 0 && sa < rrS) { a = Math.max(0, sa); b = Math.min(rrS, sb); garmin = true; } }
  var wins = function (len) {
    var out = [], k = 0;
    for (var w0 = 0; w0 < rrS; w0 += len) {
      var k0 = k; while (k < t.length && t[k] < w0 + len) k++;
      if (k - k0 < 10) continue;
      var g = h10Seg(rr, ok, k0, k);
      g.t = w0 + len / 2; g.ok = g.rmssd != null && g.bad <= 0.1 && g.pairs >= (len >= 300 ? 120 : 30);
      out.push(g);
    }
    return out;
  };
  var w5 = wins(300), w1 = wins(60), inS = function (w) { return w.ok && w.t >= a && w.t <= b; };
  var lnMean = function (L) { return L.length ? Math.exp(mean(L.map(function (w) { return Math.log(w.rmssd); }))) : null; };
  var sleep5 = w5.filter(inS), first4 = sleep5.filter(function (w) { return w.t < a + 4 * 3600; });
  // Quanto cambia una misura di 1 minuto: in ogni blocco di 10 minuti di sonno con almeno 8 minuti validi, la deviazione
  // standard del ln rMSSD dei suoi minuti; poi la mediana dei blocchi. Nei 10 minuti le fasi cambiano poco: resta soprattutto il rumore.
  var sl1 = w1.filter(inS), blocks = [], cur = [], blk = null;
  sl1.forEach(function (w) {
    var bi = Math.floor((w.t - a) / 600);
    if (bi !== blk) { if (cur.length >= 8) blocks.push(sd(cur)); cur = []; blk = bi; }
    cur.push(Math.log(w.rmssd));
  });
  if (cur.length >= 8) blocks.push(sd(cur));
  return {
    t0: t0, rrS: rrS, wall: wall, lost: Math.max(0, wall - rrS), ended: ended, a: a, b: b, garmin: garmin, w5: w5, w1: w1,
    hrv4: first4.length >= 12 ? lnMean(first4) : null, hrvAll: sleep5.length >= 12 ? lnMean(sleep5) : null,
    hrMin: sleep5.length ? Math.min.apply(null, sleep5.map(function (w) { return w.hr; })) : null,
    hrMean: sleep5.length ? mean(sleep5.map(function (w) { return w.hr; })) : null,
    ln1: sl1.map(function (w) { return Math.log(w.rmssd); }), noise: blocks.length >= 3 ? median(blocks) : null, blocks: blocks.length,
    bad: rr.length ? ok.filter(function (v) { return v == null; }).length / rr.length : 0
  };
}
// Il riassunto che resta nell'elenco: le medie della notte e, per il confronto nei mesi, la media dei 7 mattini di allora.
function h10NightRes(rec) {
  var n = h10Night(rec), m7 = rec.day ? valuesBetween(rec.day, -6, 0, getLn) : [];
  return { hrv4: n.hrv4, hrvAll: n.hrvAll, hrMin: n.hrMin, noise: n.noise, m7: m7.length >= 3 ? Math.exp(mean(m7)) : null };
}
