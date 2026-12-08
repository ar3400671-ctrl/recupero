/* Recupero: codice comune alle tre pagine (Dati, Allenamento, Cibo).
   Le pagine stanno allo stesso indirizzo, quindi nello stesso browser condividono la memoria (localStorage):
   qui ci sono i dati, le date, il semaforo, il programma di allenamento e i pasti del piano. */

/* ---------- Costanti ---------- */
var KEY = "recupero-v1";
var DEMO = location.hash === "#demo";
var SETTLE_S = DEMO ? 4 : 45;
var RECORD_S = DEMO ? 8 : 60;
var DOW = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
var DOW_LONG = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
var PLAN = {
  1: "4x4 al mattino · sera Upper A + pliometria",
  2: "Sera Lower A",
  3: "Sera Upper B + pliometria",
  4: "Reformer 20–21",
  5: "Sera Lower B",
  6: "Circuito a metà mattina",
  0: "Riposo · backup della settimana"
};
var DEFAULT_SESSION = { 1: "Upper A", 2: "Lower A", 3: "Upper B", 4: "Reformer", 5: "Lower B", 6: "Circuito", 0: "Altro" };

/* ---------- Dati ---------- */
var state = load();
initFood();
initTrain();
function load() {
  try {
    var s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.days) { s.settings = s.settings || {}; return s; }
  } catch (e) {}
  return { v: 1, settings: {}, days: {} };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast("Non riesco a salvare: memoria del browser non disponibile"); }
}
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

/* ---------- Date ---------- */
function keyOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function parseKey(k) { var p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
function dmy(k) { var d = parseKey(k); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); }
function dm(k) { var d = parseKey(k); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
var todayKey = keyOf(new Date());
var cur = todayKey;

function day(k, create) {
  if (!state.days[k] && create) state.days[k] = {};
  return state.days[k] || {};
}

/* ---------- Numeri ---------- */
function num(v) {
  if (v === null || v === undefined) return null;
  var s = String(v).trim().replace(",", ".");
  if (s === "") return null;
  var n = Number(s);
  return isFinite(n) ? n : null;
}
function parseSleep(v) {
  var s = String(v || "").trim().toLowerCase().replace(",", ".");
  if (!s) return null;
  var m = s.match(/^(\d{1,2})\s*[:h]\s*(\d{1,2})?\s*m?$/);
  if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
  var n = Number(s);
  return isFinite(n) && n >= 0 && n <= 16 ? n : null;
}
function fmt(n, d) {
  if (n === null || n === undefined || !isFinite(n)) return "–";
  return n.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: d === undefined ? 1 : d });
}
function fmtSleep(h) { if (h == null) return "–"; var hh = Math.floor(h), mm = Math.round((h - hh) * 60); if (mm === 60) { hh++; mm = 0; } return hh + ":" + pad(mm); }
function mean(a) { if (!a.length) return null; var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
function sd(a) { if (a.length < 2) return null; var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); }
function median(a) { if (!a.length) return null; var b = a.slice().sort(function (x, y) { return x - y; }); var h = Math.floor(b.length / 2); return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; }
function valuesBetween(k, from, to, get) {
  var out = [];
  for (var i = from; i <= to; i++) { var v = get(day(addDays(k, i))); if (v !== null && v !== undefined && isFinite(v)) out.push(v); }
  return out;
}
var getLn = function (d) { return d.hrv ? d.hrv.ln : null; };
var getRhr = function (d) { return d.rhr != null ? d.rhr : null; };
var WELL = [
  { k: "en", t: "Energia", lo: "sfinito", hi: "pieno di energia" },
  { k: "sl", t: "Sonno", lo: "pessimo", hi: "ottimo" },
  { k: "mu", t: "Muscoli", lo: "molto indolenziti", hi: "nessun dolore" },
  { k: "mo", t: "Testa", lo: "stressato, giù", hi: "sereno" }
];
function wellSum(d) {
  var w = d.well; if (!w) return null;
  var s = 0; for (var i = 0; i < WELL.length; i++) { if (w[WELL[i].k] == null) return null; s += w[WELL[i].k]; }
  return s;
}
function dayLoad(d) { var s = 0; (d.sessions || []).forEach(function (x) { s += (x.min || 0) * (x.rpe || 0); }); return s; }
function dayContacts(d) { var s = 0; (d.sessions || []).forEach(function (x) { s += x.cont || 0; }); return s; }

/* ---------- Semaforo ---------- */
function band(k) {
  var base = valuesBetween(k, -60, -1, getLn);
  if (base.length < 14) return { ready: false, n: base.length };
  var m = mean(base), s = sd(base) || 0;
  return { ready: true, n: base.length, mean: m, sd: s, lo: m - 0.5 * s, hi: m + 0.5 * s };
}
function signals(k) {
  var d = day(k), out = [], b = band(k), has = false;
  var avg7v = valuesBetween(k, -6, 0, getLn), avg7 = avg7v.length >= 3 ? mean(avg7v) : null;
  if (d.hrv) {
    has = true;
    if (b.ready && d.hrv.ln < b.mean - b.sd) out.push({ id: "hrv", t: "HRV di oggi molto sotto la tua media" });
  }
  if (b.ready && avg7 !== null && avg7 < b.lo) out.push({ id: "avg7", t: "Media HRV dei 7 giorni sotto la tua fascia" });
  var rhrBase = valuesBetween(k, -7, -1, getRhr), rb = rhrBase.length >= 4 ? mean(rhrBase) : null;
  if (d.rhr != null) {
    has = true;
    if (rb !== null && d.rhr - rb >= 5) out.push({ id: "rhr", t: "FC a riposo " + fmt(d.rhr - rb, 0) + " battiti sopra la tua media" });
  }
  if (d.sleep != null) {
    has = true;
    if (d.sleep < 7) out.push({ id: "sleep", t: "Sonno sotto le 7 ore (" + fmtSleep(d.sleep) + ")" });
  }
  return { has: has, list: out, band: b, avg7: avg7, rhrBase: rb };
}
function color(k) {
  var s = signals(k);
  if (!s.has) return { c: "none", s: s };
  var ids = s.list.map(function (x) { return x.id; });
  var y = signals(addDays(k, -1));
  var red = (ids.indexOf("avg7") >= 0 && ids.indexOf("rhr") >= 0) || ids.length >= 3 || (ids.length >= 2 && y.has && y.list.length >= 2);
  return { c: red ? "red" : (ids.length ? "yellow" : "green"), s: s };
}
var LABEL = { green: "Verde", yellow: "Giallo", red: "Rosso", none: "Mancano i dati" };

function advice(k, c) {
  var dow = parseKey(k).getDay();
  var redDays = 0;
  for (var i = 0; i <= 3; i++) if (color(addDays(k, -i)).c === "red") redDays++;
  if (c === "none") return "Scrivi HRV, FC a riposo e sonno.";
  if (c === "green") return dow === 1 ? "Come da programma: 4x4 completo, 4 ripetute all'85–95%." : "Come da programma.";
  if (c === "yellow") {
    if (dow === 1) return "4x4 con 3 ripetute, oppure 4 restando sull'85–90%.";
    if (dow === 4) return "Se devi recuperare il 4x4 del lunedì: 3 ripetute.";
    return "Allenamento come da programma, senza forzare. Stasera a letto presto.";
  }
  var txt;
  if (dow === 1) txt = "Niente 4x4 oggi: 30–40 minuti facili, oppure riposo. Il 4x4 va a giovedì mattina.";
  else if (dow === 4) txt = "Se il 4x4 del lunedì era rimandato, questa settimana saltalo.";
  else txt = "Seduta più leggera: 2 serie invece di 3, pliometria dimezzata.";
  if (redDays >= 3) txt += " Rosso per più giorni: settimana di scarico (2 serie invece di 3, niente 4x4, pliometria dimezzata).";
  return txt;
}

function plyo(k) {
  var d = day(k), y = day(addDays(k, -1)), out = [];
  if (d.tend != null) {
    if (d.tend >= 3) out.push({ lvl: "bad", t: "Tendini a " + d.tend + ": riduci la pliometria" });
    else if (y.tend != null && d.tend > y.tend && d.tend >= 2) out.push({ lvl: "warn", t: "Tendini in salita: attenzione alla pliometria" });
  }
  if (!out.length && d.tend != null) out.push({ lvl: "ok", t: "Pliometria piena" });
  return out;
}


var $ = function (id) { return document.getElementById(id); };

function lastKeys(k, n) { var out = []; for (var i = n - 1; i >= 0; i--) out.push(addDays(k, -i)); return out; }

function weekStats(k) {
  var keys = lastKeys(k, 7), load = 0, cont = 0, prevLoad = 0, counts = { green: 0, yellow: 0, red: 0 };
  keys.forEach(function (kk) { var d = day(kk); load += dayLoad(d); cont += dayContacts(d); var c = color(kk).c; if (counts[c] !== undefined) counts[c]++; });
  lastKeys(addDays(k, -7), 7).forEach(function (kk) { prevLoad += dayLoad(day(kk)); });
  var hrv = keys.map(function (kk) { return getLn(day(kk)); }).filter(function (v) { return v != null; });
  var rhr = keys.map(function (kk) { return getRhr(day(kk)); }).filter(function (v) { return v != null; });
  var sl = keys.map(function (kk) { return day(kk).sleep; }).filter(function (v) { return v != null; });
  var bb = keys.map(function (kk) { return day(kk).bb; }).filter(function (v) { return v != null; });
  var wl = keys.map(function (kk) { return wellSum(day(kk)); }).filter(function (v) { return v != null; });
  var st = keys.map(function (kk) { return day(kk).steps; }).filter(function (v) { return v != null; });
  return { keys: keys, load: load, prevLoad: prevLoad, cont: cont, counts: counts,
    hrv: hrv.length ? Math.exp(mean(hrv)) : null, rhr: mean(rhr), sleep: mean(sl), bb: mean(bb), well: mean(wl), steps: mean(st) };
}

function foodLine(keys, pre) {
  var f = foodStats(keys);
  if (!f.n) return "";
  return pre + f.n + (f.n === 1 ? " giorno segnato" : " giorni segnati") + ": media " + mLong(f.avg) + "; pasti mangiati " + f.st.fatto + ", previsti " + f.st.prev + ", saltati " + f.st.no + ".";
}

/* ---------- Allenamento ---------- */
// Gli esercizi, con le varianti per attrezzo, sono in esercizi.js (EXG, EXV). Tutto a un lato tranne squat e panca.
// Ogni superserie (un push e un pull) sta su un asse solo: nei giorni upper orizzontale o verticale,
// nei lower spinta di gamba (ginocchio) e tirata d'anca. Le alternative proposte restano nello stesso gruppo (cat).
var TSLOT = [{ k: "warm", t: "Riscald.", s: "pesato" }, { k: "push1", t: "Push-1", s: "3×12", kg: 1 }, { k: "pull1", t: "Pull-1", s: "3×12", kg: 1 },
  { k: "push2", t: "Push-2", s: "3×12", kg: 1 }, { k: "pull2", t: "Pull-2", s: "3×12", kg: 1 }, { k: "abs", t: "Abs", s: "3×12", kg: 1 },
  { k: "spec", t: "Specific" }, { k: "mob", t: "Mobilità", s: "a terra" }];
// Per ogni seduta: il gruppo di ogni riga di TSLOT e la variante consigliata.
// Upper A apre con la coppia orizzontale, Upper B con la verticale; la seconda coppia è sull'altro asse,
// così spinta e tirata di ogni asse tornano due volte a settimana.
var GYM = {
  UA: { t: "Upper A", sub: "orizzontale, poi verticale", up: 1, sess: "Upper A",
    cat: ["uwarm", "hpush", "hpull", "vpush", "vpull", "abs", "uspec", "umob"],
    def: ["uw1", "pinc_man", "rem_1b", "landmine_1b", "lat_1b", "wood_alto", "us1", "um1"] },
  UB: { t: "Upper B", sub: "verticale, poi orizzontale", up: 1, sess: "Upper B",
    cat: ["uwarm", "vpush", "vpull", "hpush", "hpull", "abs", "uspec", "umob"],
    def: ["uw2", "lento_1b", "traz", "panca_man", "remc_1b", "rot_decl", "shrug_man", "um2"] },
  LA: { t: "Lower A", sub: "squat", up: 0, sess: "Lower A",
    cat: ["lwarm", "gin", "anca", "gin", "anca", "abs", "lspec", "lmob"],
    def: ["lw1", "squat_bil", "thrust_mac1", "legext", "legcurl_1g", "flat45", "ls1", "lm1"] },
  LB: { t: "Lower B", sub: "stacco", up: 0, sess: "Lower B",
    cat: ["lwarm", "gin", "anca", "gin", "anca", "abs", "lspec", "lmob"],
    def: ["lw1", "bulgaro", "sgt_1g", "legext_1g", "kick_mac", "rot_landmine", "ls2", "lm2"] }
};
// Nei lower la seconda coppia è alle macchine, un muscolo per volta: stanca meno dei multiarticolari.
// La pliometria viene subito dopo il riscaldamento, a gambe fresche: SLOT_LOW è l'ordine in cui si mostra.
var SLOT_LOW = ["warm", "spec", "push1", "pull1", "push2", "pull2", "abs", "mob"];
var AXIS = { hpush: "↔", hpull: "↔", vpush: "↕", vpull: "↕" };
var TWEEK = { 1: { am: "4x4", pm: "UA" }, 2: { pm: "LA" }, 3: { pm: "UB" }, 4: { pm: "REF" }, 5: { pm: "LB" }, 6: { am: "CIRC" }, 0: {} };
var TTAG = { UA: "UP A", UB: "UP B", LA: "LOW A", LB: "LOW B", REF: "REF" };

// state.train: pick = la variante consigliata scelta da te per una riga ("UA.push1": id), extra = esercizi scritti a mano per gruppo.
// Nel giorno: ex = la sostituzione di quel giorno ("UA.push1": id), kg = i chili per variante.
function initTrain() {
  var t = state.train = state.train || {}; t.pick = t.pick || {}; t.extra = t.extra || {};
  // esercizi.js è caricato da Allenamento e Dati: le altre pagine lasciano i dati come sono.
  // In cima al file GYM non è ancora pronto: la migrazione parte dalla chiamata dopo le definizioni qui sotto.
  if (t.v !== 2 && typeof EXV !== "undefined" && GYM) migrateTrain(t);
}
// Prima versione: esercizi per nome, gruppi upush/upull/lpush/lpull. Ora: id delle varianti di esercizi.js.
function migrateTrain(t) {
  var OLDCAT = { upush: "hpush", upull: "hpull", lpush: "gin", lpull: "anca" }, own = {};
  Object.keys(t.extra).forEach(function (c) {
    var nc = OLDCAT[c] || c;
    (t.extra[c] || []).forEach(function (n) { if (EXOLD[n]) return; own[n] = 1; var L = t.extra[nc] = t.extra[nc] || []; if (L.indexOf(n) < 0) L.push(n); });
    if (nc !== c) delete t.extra[c];
  });
  Object.keys(t.pick).forEach(function (key) {
    var p = key.split("."), G = GYM[p[0]], i = TSLOT.map(function (s) { return s.k; }).indexOf(p[1]), n = t.pick[key], id = EXOLD[n] || n;
    if (!G || i < 0) { delete t.pick[key]; return; }
    var cat = G.cat[i];
    if (EXV[id] && EXV[id].g.cat === cat) t.pick[key] = id;
    else if (own[n]) { var L = t.extra[cat] = t.extra[cat] || []; if (L.indexOf(n) < 0) L.push(n); }
    else delete t.pick[key];
  });
  Object.keys(state.days).forEach(function (k) {
    var g = state.days[k].kg; if (!g) return;
    Object.keys(g).forEach(function (n) { var id = EXOLD[n]; if (id && g[id] == null) { g[id] = g[n]; delete g[n]; } });
  });
  t.v = 2;
}
function exOk(id, cat) { return EXV[id] ? EXV[id].g.cat === cat : (state.train.extra[cat] || []).indexOf(id) >= 0; }
// La consigliata: la tua scelta fissa se c'è, altrimenti quella del programma.
function recOf(gid, i) { var p = state.train.pick[gid + "." + TSLOT[i].k]; return p && exOk(p, GYM[gid].cat[i]) ? p : GYM[gid].def[i]; }
// Quella del giorno: la sostituzione del giorno se c'è, altrimenti la consigliata.
function exOf(gid, i, k) { var o = (day(k).ex || {})[gid + "." + TSLOT[i].k]; return o && exOk(o, GYM[gid].cat[i]) ? o : recOf(gid, i); }
// L'ultimo carico di ogni variante prima del giorno k: dai giorni della webapp e dal registro di ottobre.
// Le serie fatte di un esercizio: quelle segnate in Allenamento, altrimenti le 3 della scheda. 0 = saltato.
var SETS_PLAN = 3;
function setsDone(d, id) { return d.sets && d.sets[id] != null ? d.sets[id] : SETS_PLAN; }
function lastLoads(k) {
  var rows = EXLOG.filter(function (r) { return r[0] < k; }).map(function (r) { return { k: r[0], id: r[1], kg: r[2], r: r[3] }; });
  Object.keys(state.days).forEach(function (d) {
    var g = state.days[d].kg; if (d >= k || !g) return;
    Object.keys(g).forEach(function (id) { var n = setsDone(state.days[d], id); if (n) rows.push({ k: d, id: id, kg: g[id], r: n + "×12" }); });
  });
  rows.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
  var out = {}; rows.forEach(function (r) { out[r.id] = r; });
  return out;
}
// Il 4x4 di riserva: il giovedì, se il lunedì era rosso e il 4x4 non risulta fatto.
function reserve4x4(k) {
  var mon = addDays(k, -3);
  if (mon > todayKey) return false;
  var did = (day(mon).sessions || []).some(function (s) { return s.type === "4x4"; });
  return !did && color(mon).c === "red";
}
function dayTrain(k) {
  var dow = parseKey(k).getDay(), W = TWEEK[dow], am = W.am || null, tags = [];
  if (dow === 4 && reserve4x4(k)) am = "4x4R";
  if (am === "4x4" || am === "4x4R") tags.push("4x4");
  if (am === "CIRC") tags.push("CIRC");
  if (W.pm) tags.push(TTAG[W.pm]);
  if (!tags.length) tags.push("riposo");
  return { am: am, pm: W.pm || null, tags: tags };
}
initTrain();

/* ---------- Cibo: alimenti di base ---------- */
// Per 100 g di parte edibile: proteine, grassi, carboidrati netti, grassi saturi (tabelle CREA e USDA, arrotondati).
// cat: reparto della spesa. pz: grammi di un pezzo. raw: per la spesa, alimento crudo e fattore cotto → crudo.
var FOOD = {
  crudo: { n: "Prosciutto crudo", v: [26.0, 18.0, 0, 6.5], cat: 0 },
  manzo_crudo: { n: "Manzo da brasato (spezzatino, spalla)", v: [20.5, 6.0, 0, 2.4], cat: 0, fresh: 1 },
  macinato: { n: "Macinato di manzo", v: [20.0, 10.0, 0, 4.0], cat: 0, fresh: 1 },
  maiale_spalla: { n: "Spalla di maiale", v: [18.0, 10.0, 0, 3.6], cat: 0, fresh: 1 },
  pollo_sovracoscia: { n: "Sovracosce di pollo", v: [19.5, 5.0, 0, 1.4], cat: 0, fresh: 1 },
  fegato: { n: "Fegato di vitello", v: [19.9, 4.9, 2.9, 1.6], cat: 0, fresh: 1 },
  manzo_cotto: { n: "Manzo cotto (brasato, bollito, arrosto)", v: [28.0, 11.0, 0, 4.4], cat: 0, raw: ["manzo_crudo", 1.4] },
  pollo_cotto: { n: "Pollo cotto", v: [26.0, 9.0, 0, 2.5], cat: 0, raw: ["pollo_sovracoscia", 1.35] },
  merluzzo: { n: "Merluzzo o nasello, anche surgelato", v: [17.0, 0.3, 0, 0.1], cat: 1, fresh: 1 },
  orata: { n: "Orata o branzino", v: [19.5, 7.5, 0, 2.0], cat: 1, fresh: 1, pz: 175, pzt: ["pesce da circa 350 g", "pesci da circa 350 g"] },
  salmone: { n: "Salmone", v: [20.4, 13.4, 0, 3.0], cat: 1, fresh: 1 },
  salmone_cotto: { n: "Salmone cotto", v: [22.0, 12.0, 0, 2.7], cat: 1, raw: ["salmone", 1.25] },
  sgombro_olio: { n: "Sgombro all'olio, sgocciolato", v: [22.0, 14.0, 0, 3.0], cat: 1, pz: 90, pzt: ["scatoletta", "scatolette"] },
  tonno_olio: { n: "Tonno all'olio, sgocciolato", v: [25.2, 8.1, 0, 1.5], cat: 1, pz: 80, pzt: ["scatoletta", "scatolette"] },
  gamberi: { n: "Gamberi, anche surgelati", v: [18.0, 1.0, 0, 0.2], cat: 1, fresh: 1 },
  cozze: { n: "Cozze", v: [11.7, 2.7, 3.4, 0.6], cat: 1, fresh: 1, shell: 4 },
  uovo: { n: "Uova", v: [12.4, 8.7, 0.5, 3.2], cat: 2, pz: 50 },
  yogurt: { n: "Yogurt greco 5%", v: [9.0, 5.0, 3.8, 3.3], cat: 2 },
  parmigiano: { n: "Parmigiano", v: [33.5, 28.1, 0, 18.0], cat: 2 },
  pecorino: { n: "Pecorino", v: [26.0, 32.0, 0, 20.0], cat: 2 },
  feta: { n: "Feta", v: [15.0, 21.0, 1.5, 15.0], cat: 2 },
  foglia: { n: "Insalata e foglie", sn: "Foglie per l'insalata", v: [2.0, 0.3, 2.0, 0], cat: 3, sea: "L" },
  spinaci: { n: "Spinaci", v: [3.4, 0.7, 2.9, 0.1], cat: 3 },
  verdure: { n: "Verdure verdi e crucifere", sn: "Crucifere e verdi da cuocere", v: [2.0, 0.3, 4.0, 0], cat: 3, sea: "V" },
  fermentabili: { n: "Verdure fermentabili (carciofi, porri, cipolle, asparagi, topinambur, cicoria, funghi)", sn: "Verdure fermentabili", v: [2.3, 0.2, 5.0, 0], cat: 3, sea: "F" },
  zucchine: { n: "Zucchine", v: [1.3, 0.1, 1.4, 0], cat: 3 },
  finocchi: { n: "Finocchi", v: [1.2, 0, 1.0, 0], cat: 3 },
  verdure_dolci: { n: "Verdure dolci (zucca, carote, barbabietola, sedano rapa)", sn: "Verdure dolci", v: [1.3, 0.2, 7.5, 0], cat: 3, sea: "D" },
  crauti: { n: "Crauti", v: [1.1, 0, 3.0, 0], cat: 3 },
  avocado: { n: "Avocado", v: [2.0, 14.7, 1.8, 2.1], cat: 3, pz: 150 },
  bosco: { n: "Frutti di bosco, anche surgelati", v: [0.9, 0.3, 6.5, 0], cat: 3 },
  noci: { n: "Noci", v: [14.3, 68.1, 5.1, 6.1], cat: 4 },
  mandorle: { n: "Mandorle", v: [22.0, 55.3, 4.6, 4.0], cat: 4 },
  fsecca: { n: "Frutta secca mista", v: [17.0, 61.0, 5.0, 5.5], cat: 4 },
  lino: { n: "Semi di lino", v: [18.3, 42.2, 1.6, 3.7], cat: 4 },
  zucca_semi: { n: "Semi di zucca", v: [30.0, 49.0, 5.0, 8.7], cat: 4 },
  olio: { n: "Olio EVO", v: [0, 100, 0, 14.5], cat: 4, ml: 1 }
};
var CATS = ["Carne", "Pesce", "Uova e latticini", "Verdure", "Frutta secca, semi, olio"];
var SLOTS = [{ k: "col", t: "Colazione", h: "8:00" }, { k: "pra", t: "Pranzo", h: "13:00" }, { k: "cen", t: "Cena", h: "19:45" }];

/* ---------- Cibo: i pasti del piano ---------- */
// Ogni pasto comincia con una manciata di foglie. Ogni giorno ci sono verdure fermentabili (prebiotiche, p. 337).
// Le schiscette sono per il giovedì, giorno da 2 pasti: porzioni da circa 70 g di proteine.
// s: colazione, pranzo o cena. w: dove. it: cosa mangi; {L} foglie, {F} fermentabili e {D} verdure dolci di stagione,
// {FALL} tutte le fermentabili del periodo. ing: alimenti e grammi per le macro (terzo valore 1 = da casa anche al
// ristorante). prep: da fare la sera prima. brodo e brasato: si cucinano la domenica.
var ST = "per prima, una manciata di {L} (50 g) con limone o aceto";
var ST_BOX = "a parte, una manciata di {L} (50 g) da mangiare per prima";
function out(secondo) {
  return ["per prima l'insalata", secondo, "contorno cotto: {FALL}, se ci sono; altrimenti una crucifera",
    "4 cucchiai di olio in tutto, contando quello del piatto", "40 g di frutta secca da casa, a fine pasto"];
}
var MEALS = {
  C1: { s: "col", n: "Classica, dopo il 4x4",
    it: ["per prima, una manciata di {L} (60 g) con limone", "4 uova sode", "100 g di yogurt greco 5% con 1 cucchiaio di lino e 80 g di frutti di bosco", "40 g di noci", "1 avocado e 3 cucchiai di olio in tutto"],
    ing: [["foglia", 60], ["uovo", 200], ["yogurt", 100], ["lino", 10], ["bosco", 80], ["noci", 40], ["avocado", 150], ["olio", 30]],
    prep: "4 uova sode pronte; se i frutti di bosco sono surgelati, spostali in frigo." },
  C2: { s: "col", n: "Classica grande",
    it: ["per prima, una manciata di {L} (60 g) con limone", "5 uova sode", "100 g di yogurt greco 5% con 1 cucchiaio di lino macinato", "40 g di noci", "1 avocado e 3 cucchiai di olio in tutto"],
    ing: [["foglia", 60], ["uovo", 250], ["yogurt", 100], ["lino", 10], ["noci", 40], ["avocado", 150], ["olio", 30]],
    prep: "5 uova sode pronte." },
  C3: { s: "col", n: "Uova e crudo",
    it: ["per primi, 150 g di spinaci crudi in insalata, con limone", "3 uova strapazzate a fuoco basso", "50 g di prosciutto crudo", "1 avocado", "40 g di mandorle", "3 cucchiai di olio in tutto"],
    ing: [["spinaci", 150], ["uovo", 150], ["crudo", 50], ["avocado", 150], ["mandorle", 40], ["olio", 30]],
    prep: "Controlla che ci siano crudo e spinaci." },
  C4: { s: "col", n: "Avanzi", brasato: 1,
    it: [ST, "100 g di brasato della domenica (peso cotto)", "2 uova", "100 g di verdure cotte e 100 g di {F} stufati", "40 g di noci", "4 cucchiai di olio"],
    ing: [["foglia", 50], ["manzo_cotto", 100], ["uovo", 100], ["verdure", 100], ["fermentabili", 100], ["noci", 40], ["olio", 40]],
    prep: "100 g di brasato, le verdure cotte e i {F} stufati pronti in frigo." },
  C5: { s: "col", n: "Frittata",
    it: [ST, "frittata al forno basso: 4 uova, 150 g di {F}, 20 g di parmigiano", "1 avocado", "40 g di mandorle", "3 cucchiai di olio, uno nella frittata"],
    ing: [["foglia", 50], ["uovo", 200], ["fermentabili", 150], ["parmigiano", 20], ["avocado", 150], ["mandorle", 40], ["olio", 30]],
    prep: "Se al mattino hai poco tempo, cuoci la frittata stasera." },
  C6: { s: "col", n: "Pesce",
    it: ["per prima, una manciata di {L} (60 g) con limone", "1 scatoletta di sgombro all'olio (circa 90 g sgocciolato)", "2 uova", "1 avocado e 3 cucchiai di olio in tutto", "40 g di noci"],
    ing: [["foglia", 60], ["sgombro_olio", 90], ["uovo", 100], ["avocado", 150], ["noci", 40], ["olio", 30]],
    prep: "Una scatoletta di sgombro e 2 uova sode." },

  R1: { s: "pra", w: "Ristorante", out: 1, n: "Carne rossa",
    it: out("brasato, bollito, arrosto, spezzatino o polpette al sugo, circa 150 g cotto"),
    ing: [["manzo_cotto", 150], ["verdure", 300], ["olio", 40], ["fsecca", 40, 1]] },
  R2: { s: "pra", w: "Ristorante", out: 1, n: "Pesce grasso",
    it: out("salmone, sgombro o alici, al forno o al cartoccio, circa 160 g cotto"),
    ing: [["salmone_cotto", 160], ["verdure", 300], ["olio", 40], ["fsecca", 40, 1]] },
  R3: { s: "pra", w: "Ristorante", out: 1, n: "Carne bianca",
    it: out("pollo o tacchino in umido, circa 160 g cotto"),
    ing: [["pollo_cotto", 160], ["verdure", 300], ["olio", 40], ["fsecca", 40, 1]] },
  S1: { s: "pra", w: "Schiscetta", n: "Brasato", brasato: 1,
    it: [ST_BOX, "220 g di spezzatino (peso crudo) stufato con 200 g di {F} e 150 g di verza", "60 g di crauti", "40 g di pecorino", "4 cucchiai di olio", "40 g di frutta secca"],
    ing: [["foglia", 50], ["manzo_crudo", 220], ["fermentabili", 200], ["verdure", 150], ["crauti", 60], ["pecorino", 40], ["olio", 40], ["fsecca", 40]],
    prep: "Prepara la schiscetta con il brasato della domenica (dal freezer, se serve); le foglie in un contenitore a parte." },
  S2: { s: "pra", w: "Schiscetta", n: "Pollo", brodo: 1,
    it: [ST_BOX, "220 g di pollo cotto, sfilacciato", "150 g di {F} stufati e 150 g di verdure al vapore", "4 cucchiai di olio, limone", "40 g di frutta secca"],
    ing: [["foglia", 50], ["pollo_cotto", 220], ["fermentabili", 150], ["verdure", 150], ["olio", 40], ["fsecca", 40]],
    prep: "Prepara la schiscetta: il pollo del brodo sfilacciato, i {F} stufati, le verdure al vapore; le foglie a parte." },
  S3: { s: "pra", w: "Schiscetta", n: "Insalatona",
    it: ["si comincia dalle foglie: 200 g di {L}", "2 scatolette di tonno all'olio (160 g sgocciolato)", "2 uova sode", "50 g di feta", "100 g di verdure crude e 50 g di {F} a fettine sottili", "4 cucchiai di olio", "30 g di frutta secca"],
    ing: [["foglia", 200], ["tonno_olio", 160], ["uovo", 100], ["feta", 50], ["verdure", 100], ["fermentabili", 50], ["olio", 40], ["fsecca", 30]],
    prep: "Prepara l'insalatona: foglie lavate, 2 uova sode, tonno e feta. L'olio in un vasetto a parte." },
  S4: { s: "pra", w: "Schiscetta", n: "Polpette",
    it: [ST_BOX, "260 g di macinato (peso crudo) con 20 g di parmigiano, senza pane, in umido con 100 g di cipolla", "250 g di verza stufata", "3 cucchiai di olio", "40 g di frutta secca"],
    ing: [["foglia", 50], ["macinato", 260], ["parmigiano", 20], ["fermentabili", 100], ["verdure", 250], ["olio", 30], ["fsecca", 40]],
    prep: "Polpette nella passata con la cipolla (20 minuti) e verza stufata, poi la schiscetta; le foglie a parte." },
  H1: { s: "pra", w: "Casa", n: "Salmone e verdure dolci",
    it: ["per primi, 100 g di {L} con limone", "180 g di salmone (peso crudo) al cartoccio con 100 g di {F}", "200 g di {D} al vapore", "60 g di crauti, 30 g di feta, 20 g di semi di zucca", "4 cucchiai di olio"],
    ing: [["foglia", 100], ["salmone", 180], ["fermentabili", 100], ["verdure_dolci", 200], ["crauti", 60], ["feta", 30], ["zucca_semi", 20], ["olio", 40]] },
  H2: { s: "pra", w: "Casa", n: "Maiale in pressione",
    it: [ST, "250 g di spalla di maiale (peso crudo) in pentola a pressione con 150 g di {F}, 25–30 minuti", "200 g di verdure e 60 g di crauti", "30 g di parmigiano", "4 cucchiai di olio", "40 g di frutta secca"],
    ing: [["foglia", 50], ["maiale_spalla", 250], ["fermentabili", 150], ["verdure", 200], ["crauti", 60], ["parmigiano", 30], ["olio", 40], ["fsecca", 40]],
    prep: "Se la spalla di maiale è in freezer, spostala in frigo." },
  H3: { s: "pra", w: "Casa", n: "Fegato alla veneziana",
    it: ["per primi, 150 g di {L} con limone", "150 g di fegato di vitello su 150 g di cipolle stufate", "2 uova sode", "100 g di verdure cotte", "40 g di parmigiano", "5 cucchiai di olio in tutto", "40 g di frutta secca"],
    ing: [["foglia", 150], ["fegato", 150], ["fermentabili", 150], ["uovo", 100], ["verdure", 100], ["parmigiano", 40], ["olio", 50], ["fsecca", 40]],
    prep: "Se il fegato è in freezer, spostalo in frigo." },

  D1: { s: "cen", n: "Pesce e verdure dolci",
    it: [ST, "180 g di merluzzo o nasello al vapore", "200 g di {D} e 100 g di {F}, al vapore", "1 cucchiaio di olio, limone"],
    ing: [["foglia", 50], ["merluzzo", 180], ["verdure_dolci", 200], ["fermentabili", 100], ["olio", 10]],
    prep: "Se il pesce è surgelato, spostalo dal freezer al frigo." },
  D2: { s: "cen", n: "Brodo e pollo", brodo: 1,
    it: [ST, "1 tazza di brodo", "160 g di sovracoscia di pollo (peso crudo), sfilacciata", "300 g di {D} e 100 g di {F}, cotti nel brodo", "1 cucchiaio di olio"],
    ing: [["foglia", 50], ["pollo_sovracoscia", 160], ["verdure_dolci", 300], ["fermentabili", 100], ["olio", 10]],
    prep: "Controlla che ci siano il brodo e il pollo della domenica." },
  D3: { s: "cen", n: "Uova e verdure dolci",
    it: [ST, "3 uova in camicia", "30 g di parmigiano", "200 g di {D} al vapore e 100 g di {F} stufati", "1 cucchiaino di olio"],
    ing: [["foglia", 50], ["uovo", 150], ["parmigiano", 30], ["verdure_dolci", 200], ["fermentabili", 100], ["olio", 5]],
    prep: "Verdure dolci cotte pronte in frigo." },
  D4: { s: "cen", n: "Cartoccio",
    it: [ST, "1 orata o branzino da circa 350 g (circa 175 g di polpa)", "300 g di {D} e 100 g di {F} nello stesso cartoccio", "1 cucchiaio di olio"],
    ing: [["foglia", 50], ["orata", 175], ["verdure_dolci", 300], ["fermentabili", 100], ["olio", 10]],
    prep: "Il pesce fresco per il cartoccio: si compra giovedì." },
  D5: { s: "cen", n: "Gamberi",
    it: [ST, "180 g di gamberi al vapore", "200 g di {D} e 100 g di {F}, stufati", "1 cucchiaio di olio"],
    ing: [["foglia", 50], ["gamberi", 180], ["verdure_dolci", 200], ["fermentabili", 100], ["olio", 10]],
    prep: "Se i gamberi sono surgelati, spostali in frigo." },
  D6: { s: "cen", n: "Mare",
    it: [ST, "1 kg di cozze in umido con aglio (circa 250 g di mollusco)", "150 g di finocchi e 50 g di {F}, stufati", "1 cucchiaio di olio"],
    ing: [["foglia", 50], ["cozze", 250], ["finocchi", 150], ["fermentabili", 50], ["olio", 10]],
    prep: "Le cozze si comprano fresche: giovedì o sabato mattina." }
};

/* ---------- Cibo: verdure di stagione ---------- */
// Italia centro-nord. Per ogni periodo: L foglie, V crucifere e verdi da cuocere, F fermentabili, D dolci, A altre.
var SEASONS = [
  { t: "dicembre–febbraio", m: [12, 1, 2],
    L: ["radicchio", "cicoria", "scarola", "valeriana", "indivia"],
    V: ["cavolo nero", "verza", "broccoli", "cavolfiore", "cavoletti di Bruxelles", "cime di rapa", "spinaci", "bietole"],
    F: ["carciofi", "porri", "topinambur", "cicoria", "cipolle", "funghi"],
    D: ["zucca", "carote", "barbabietola", "sedano rapa"], A: ["finocchi", "sedano", "cardi"] },
  { t: "marzo", m: [3],
    L: ["radicchio", "valeriana", "cicoria", "lattuga", "rucola"],
    V: ["broccoli", "cavolfiore", "cime di rapa", "verza", "spinaci", "bietole"],
    F: ["carciofi", "porri", "asparagi", "cipollotti", "cicoria", "funghi"],
    D: ["carote", "barbabietola", "sedano rapa"], A: ["finocchi", "ravanelli"] },
  { t: "aprile–maggio", m: [4, 5],
    L: ["lattuga", "rucola", "valeriana", "cicorino"],
    V: ["spinaci", "bietole", "cavolo cappuccio", "fagiolini (da maggio)"],
    F: ["asparagi", "carciofi", "cipollotti", "aglio fresco", "funghi"],
    D: ["carote", "barbabietola"], A: ["ravanelli", "zucchine (da maggio)", "cetrioli"] },
  { t: "giugno–agosto", m: [6, 7, 8],
    L: ["lattuga", "rucola", "indivia"],
    V: ["fagiolini", "bietole", "cavolo cappuccio"],
    F: ["cipolle", "porri", "funghi", "aglio", "carciofi surgelati"],
    D: ["carote", "barbabietola"], A: ["zucchine", "peperoni", "melanzane", "cetrioli", "sedano"] },
  { t: "settembre", m: [9],
    L: ["rucola", "lattuga", "radicchio", "indivia"],
    V: ["broccoli", "cavolfiore", "cavolo cappuccio", "fagiolini", "bietole", "spinaci"],
    F: ["porri", "funghi", "cipolle", "cicoria"],
    D: ["zucca", "carote", "barbabietola"], A: ["peperoni", "melanzane", "finocchi", "sedano"] },
  { t: "ottobre–novembre", m: [10, 11],
    L: ["radicchio", "cicoria", "scarola", "valeriana", "rucola"],
    V: ["broccoli", "cavolfiore", "cavolo nero", "verza", "cavoletti di Bruxelles", "cime di rapa", "spinaci", "bietole"],
    F: ["porri", "topinambur", "carciofi (da novembre)", "funghi", "cicoria", "cipolle"],
    D: ["zucca", "carote", "barbabietola", "sedano rapa"], A: ["finocchi", "sedano", "cardi"] }
];
var SEA_GROUPS = [["L", "Foglie per l'insalata"], ["V", "Crucifere e verdi da cuocere"], ["F", "Fermentabili (prebiotiche)"], ["D", "Verdure dolci"], ["A", "Altre"]];
function seasonOf(k) { var mo = parseKey(k).getMonth() + 1; for (var i = 0; i < SEASONS.length; i++) if (SEASONS[i].m.indexOf(mo) >= 0) return SEASONS[i]; return SEASONS[0]; }
function fillSeason(t, k) {
  var S = seasonOf(k);
  return t.replace(/\{L\}/g, S.L[0] + " o " + S.L[1]).replace(/\{F\}/g, S.F[0] + " o " + S.F[1])
    .replace(/\{D\}/g, S.D[0] + " e " + S.D[1]).replace(/\{FALL\}/g, S.F.filter(function (x) { return !/surgelat/.test(x); }).join(", "));
}

var PLAN_SHORT = { 1: "4x4 e Upper A", 2: "Lower A", 3: "Upper B", 4: "Reformer", 5: "Lower B", 6: "Circuito", 0: "Riposo" };
var NO_DINNER = { 4: "Reformer a stomaco vuoto. Se dopo hai fame vera: una tazza di brodo.", 0: "Se la sera hai fame vera: una tazza di brodo caldo o una tisana." };

function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function zeroM() { return { p: 0, g: 0, c: 0, k: 0 }; }
function addM(a, b) { if (b) { a.p += b.p; a.g += b.g; a.c += b.c; a.k += b.k; } return a; }
function per100(v) { return { p: v[0], g: v[1], c: v[2], k: 4 * v[0] + 9 * v[1] + 4 * v[2] }; }
var macroCache = {};
function mealMacro(id) {
  if (!MEALS[id]) return null;
  if (!macroCache[id]) {
    var m = zeroM();
    MEALS[id].ing.forEach(function (x) { var f = per100(FOOD[x[0]].v), q = x[1] / 100; m.p += f.p * q; m.g += f.g * q; m.c += f.c * q; m.k += f.k * q; });
    macroCache[id] = m;
  }
  return macroCache[id];
}
function r1(x) { return Math.round(x * 10) / 10; }
function snap(m) { return { p: r1(m.p), g: r1(m.g), c: r1(m.c), k: Math.round(m.k) }; }
function mShort(m) { return "P " + fmt(m.p, 0) + " · G " + fmt(m.g, 0) + " · C " + fmt(m.c, 0); }
function mLong(m) { return mShort(m) + " · " + fmt(Math.round(m.k / 10) * 10, 0) + " kcal"; }
function target(k) { var dow = parseKey(k).getDay(); return dow === 4 || dow === 0 ? { p: 120, g: 200, c: 30 } : { p: 130, g: 200, c: 50 }; }
function mealLabel(id) { var M = MEALS[id]; return M ? M.n + (M.w ? " (" + M.w.toLowerCase() + ")" : "") : ""; }

/* ---------- Cibo: il menu della settimana ---------- */
// menu: le proposte della settimana chieste da te (req). prop: le proposte chieste per un giorno ({ have, seed }).
// home: la lista "In casa", se la salvi.
function initFood() { var f = state.food = state.food || {}; f.menu = f.menu || {}; f.foods = f.foods || []; f.shop = f.shop || {}; f.prop = f.prop || {}; }
function weekOf(k) { return addDays(k, -((parseKey(k).getDay() + 6) % 7)); }
function weekIndex(wk) { var p = wk.split("-").map(Number); return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(2026, 0, 5)) / 6048e5); }
function rngFrom(str) {
  var h = 2166136261;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () { h = (h + 0x6D2B79F5) | 0; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffled(a, rnd) { var b = a.slice(); for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = b[i]; b[i] = b[j]; b[j] = t; } return b; }
// Rimescola finché le regole sono rispettate; l'ordine di partenza le rispetta già.
function arrange(a, rnd, ok) { for (var i = 0; i < 300; i++) { var b = shuffled(a, rnd); if (ok(b)) return b; } return a.slice(); }

function generateWeek(wk, n) {
  var rnd = rngFrom(wk + "#" + n), wi = weekIndex(wk);
  // colazioni di martedì, mercoledì, venerdì, sabato: gli avanzi del brasato entro mercoledì
  var col = arrange(["C4", "C3", "C5", "C6"], rnd, function (b) { return b.indexOf("C4") <= 1; });
  // pranzi al ristorante di lunedì, martedì, mercoledì, venerdì: mai la stessa cosa due giorni di fila
  var ris = arrange(["R1", "R2", "R1", "R3"], rnd, function (b) { return b[0] !== b[1] && b[1] !== b[2]; });
  // cene di lunedì, martedì, mercoledì, venerdì: brodo e pollo entro mercoledì, il cartoccio solo venerdì
  var cen = arrange(["D1", "D2", "D3", "D4", "D5"], rnd, function (b) { return b[3] !== "D2" && b.indexOf("D4") >= 3; });
  var sch = ["S1", "S2", "S3", "S4"][(((wi + n) % 4) + 4) % 4];
  var dom = (((wi % 2) + 2) % 2) ? "H3" : "H2";
  return { n: n, d: [
    { col: "C1", pra: ris[0], cen: cen[0] },
    { col: col[0], pra: ris[1], cen: cen[1] },
    { col: col[1], pra: ris[2], cen: cen[2] },
    { col: "C2", pra: sch, cen: "" },
    { col: col[2], pra: ris[3], cen: cen[3] },
    { col: col[3], pra: "H1", cen: "D6" },
    { col: "C2", pra: dom, cen: "" }
  ] };
}
// Nessuna colazione o cena ripetuta nei giorni da 3 pasti, nessun pranzo uguale due giorni di fila.
function weekOk(d) {
  var seen = {}, i;
  for (i = 0; i < 6; i++) {
    if (i === 3) continue;
    if (i > 0 && d[i].col !== "C1" && seen["c" + d[i].col]) return false;
    if (d[i].cen && seen["d" + d[i].cen]) return false;
    seen["c" + d[i].col] = seen["d" + d[i].cen] = 1;
    if (i > 0 && i < 3 && d[i].pra === d[i - 1].pra) return false;
  }
  return true;
}
// Niente menu fisso: la proposta della settimana c'è solo se l'hai chiesta (req). I menu fatti da soli prima non contano.
function menuWeek(wk) { var m = state.food.menu[wk]; return m && m.req ? m : null; }
function requestWeek(wk, n) { var w = generateWeek(wk, n || 0); w.req = 1; state.food.menu[wk] = w; save(); return w; }
function menuDay(k) { var W = menuWeek(weekOf(k)); return W ? W.d[(parseKey(k).getDay() + 6) % 7] : null; }
function dayPlanMacro(k) { var x = menuDay(k), m = zeroM(); if (x) SLOTS.forEach(function (s) { addM(m, mealMacro(x[s.k])); }); return m; }

/* ---------- Cibo: cosa hai mangiato e cosa mangerai ---------- */
// Un pasto: st "fatto" (mangiato), "prev" (lo mangerai) o "no" (saltato), con gli alimenti e le macro (m).
// Prima c'erano "ok" (come da menu) e "alt" (diverso): contano come mangiati.
function mealSt(L) { return !L ? "" : L.st === "ok" || L.st === "alt" ? "fatto" : L.st; }
function dayFood(k) {
  var log = day(k).cibo || {}, eaten = zeroM(), plan = zeroM(), r = { fatto: 0, prev: 0, no: 0 };
  SLOTS.forEach(function (s) {
    var L = log[s.k], st = mealSt(L); if (!st) return;
    r[st]++;
    if (st === "fatto") addM(eaten, L.m); else if (st === "prev") addM(plan, L.m);
  });
  (log.x || []).forEach(function (x) { addM(eaten, x.m); });
  r.eaten = eaten; r.plan = plan; r.proj = addM(addM(zeroM(), eaten), plan);
  return r;
}
function foodStats(keys) {
  var n = 0, sum = zeroM(), st = { fatto: 0, prev: 0, no: 0 };
  keys.forEach(function (k) { if (!day(k).cibo) return; var f = dayFood(k); n++; addM(sum, f.proj); st.fatto += f.fatto; st.prev += f.prev; st.no += f.no; });
  return { n: n, avg: n ? { p: sum.p / n, g: sum.g / n, c: sum.c / n, k: sum.k / n } : null, st: st };
}
function slotText(k, s) {
  var L = (day(k).cibo || {})[s.k], st = mealSt(L);
  if (!st) return "";
  if (st === "no") return "saltato";
  if (L.items) return (st === "prev" ? "previsto: " : "") + L.items.map(function (x) { return x.n + " " + fmt(x.q, 0) + " g"; }).join(", ");
  return MEALS[L.id] ? MEALS[L.id].n : "mangiato";
}
function extrasText(k) { return ((day(k).cibo || {}).x || []).map(function (x) { return fmt(x.q, 0) + " g " + x.n; }).join(", "); }


function cleanDay(k) { var d = state.days[k]; if (d && !Object.keys(d).length) delete state.days[k]; }

/* ---------- Le tre pagine ---------- */
// Quando una pagina torna in primo piano rilegge la memoria: così non sovrascrive quello che un'altra pagina,
// aperta in un'altra scheda del browser, ha salvato nel frattempo. Ogni pagina mette in onRefresh il suo ridisegno.
var onRefresh = null;
function reloadState() {
  state = load(); initFood(); initTrain();
  var nk = keyOf(new Date());
  if (nk !== todayKey) { if (cur === todayKey) cur = nk; todayKey = nk; }
  if (onRefresh) onRefresh();
}
window.addEventListener("storage", function (e) { if (e.key === KEY) reloadState(); });
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") reloadState(); });
window.addEventListener("pageshow", function (e) { if (e.persisted) reloadState(); });
// La data in alto. Dati e Cibo si fermano a oggi; Allenamento può guardare avanti.
function renderDateNav(allowFuture) {
  var d = parseKey(cur);
  $("dateLabel").textContent = (cur === todayKey ? "Oggi" : DOW[d.getDay()]) + " " + dm(cur);
  $("nextDay").disabled = !allowFuture && cur >= todayKey;
}
// In prova (#demo) i collegamenti tra le pagine restano in prova.
function initNav() {
  if (!DEMO) return;
  Array.prototype.forEach.call(document.querySelectorAll("nav a"), function (a) { a.setAttribute("href", a.getAttribute("href") + "#demo"); });
}

// Copia negli appunti; se il browser non lo permette, passa da un riquadro di testo nascosto.
function copyText(t, ok) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(function () { toast(ok); }, function () { fallbackCopy(t, ok); });
  } else fallbackCopy(t, ok);
}
function fallbackCopy(t, ok) {
  var ta = document.createElement("textarea");
  ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); toast(ok); } catch (e) { toast("Copia non riuscita"); }
  document.body.removeChild(ta);
}

var toastTimer = null;
function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200); }
