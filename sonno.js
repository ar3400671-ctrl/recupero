/* Il grafico del sonno di Garmin Connect, letto da uno screenshot dentro il telefono: niente librerie, l'immagine non va da nessuna parte.
   Va bene la pagina Riposo, tema scuro, con la Cronologia sonno intera. Se sopra le fasi c'è la Body Battery, legge anche quella. */

// D sono i pixel RGBA dello screenshot, W×H la sua misura.
// Ritorna { n: colonne del grafico, seg: "L52P41…" (fase e colonne di fila), bb: 101 valori o null, full: frazione della notte in cui arriva a 100, mode }
// oppure { error }.
function readSleepShot(D, W, H) {
  function at(x, y) { return (y * W + x) * 4; }
  function hi(i) { return Math.max(D[i], D[i + 1], D[i + 2]); }
  function lo(i) { return Math.min(D[i], D[i + 1], D[i + 2]); }
  function colored(i) { return hi(i) >= 60 && hi(i) - lo(i) >= 25; }
  function gray(i) { return hi(i) - lo(i) <= 12 && hi(i) >= 25 && hi(i) <= 160; }
  function white(i) { return lo(i) >= 170; }
  function label(i) { return hi(i) - lo(i) <= 20 && lo(i) >= 110; }
  var x, y, cnt = [];
  // 1. La fascia in basso del grafico: righe colorate per quasi tutta la larghezza (ogni fase parte da lì).
  for (y = 0; y < H; y++) { var c = 0; for (x = 0; x < W; x++) if (colored(at(x, y))) c++; cnt.push(c); }
  var best = null, s0 = -1, last = -1, gap = 0;
  for (y = 0; y <= H; y++) {
    if (y < H && cnt[y] >= 0.45 * W) { if (s0 < 0) s0 = y; last = y; gap = 0; }
    else if (s0 >= 0 && (y === H || ++gap > 2)) { if (!best || last - s0 > best.b - best.t) best = { t: s0, b: last }; s0 = -1; gap = 0; }
  }
  if (!best || best.b - best.t < H * 0.015) return { error: "grafico" };
  var base = best.b, ym = base - Math.round((best.b - best.t) * 0.2);
  // 2. Inizio e fine della notte: la striscia colorata più lunga su quella riga (la linea bianca sopra si scavalca).
  var g = Math.max(3, Math.round(W * 0.015)), run = null, rs = -1, re = -1, miss = 0;
  for (x = 0; x <= W; x++) {
    if (x < W && colored(at(x, ym))) { if (rs < 0) rs = x; re = x; miss = 0; }
    else if (rs >= 0 && (x === W || ++miss > g)) { if (!run || re - rs > run.b - run.a) run = { a: rs, b: re }; rs = -1; miss = 0; }
  }
  if (!run || run.b - run.a < W * 0.4) return { error: "grafico" };
  var x0 = run.a, x1 = run.b, cw = x1 - x0 + 1;
  // 3. La riga grigia di «Sveglio», in cima: dà l'altezza dei quattro livelli.
  var top = -1;
  for (y = Math.max(0, Math.round(base - 0.75 * cw)); y <= base - 0.35 * cw; y++) {
    var gc = 0; for (x = x0; x <= x1; x++) if (gray(at(x, y)) || white(at(x, y))) gc++;
    if (gc >= 0.5 * cw) { top = y; break; }
  }
  if (top < 0) return { error: "livelli" };
  // 4. Ogni colonna: l'altezza della barra dice la fase (1 profondo, 2 leggero, 3 REM, 4 sveglio).
  var s = (base - top) / 4, gapMax = Math.max(3, Math.round(s * 0.12)), codes = [], bad = 0;
  for (x = x0; x <= x1; x++) {
    var tp = base, m = 0;
    for (y = base; y >= top - 2; y--) {
      var i = at(x, y);
      if (colored(i)) { tp = y; m = 0; }
      else if (hi(i) < 90 && ++m > gapMax) break;
    }
    var k = (base - tp + 1) / s, kr = Math.min(4, Math.max(1, Math.round(k)));
    if (Math.abs(k - kr) > 0.3) bad++;
    codes.push("PLRS".charAt(kr - 1));
  }
  if (bad > cw * 0.1) return { error: "livelli" };
  var seg = "", a = 0;
  while (a < codes.length) { var b = a; while (b < codes.length && codes[b] === codes[a]) b++; seg += codes[a] + (b - a); a = b; }
  // 5. Le scritte a destra: con la Body Battery ci sono 0 e 25 alla base e al primo livello; col movimento solo Alta e Bassa.
  function textAt(yc) {
    var n = 0, xa = Math.min(W - 1, x1 + Math.round(W * 0.03)), xb = Math.min(W - 1, x1 + Math.round(W * 0.1));
    for (var yy = Math.max(0, Math.round(yc - s * 0.15)); yy <= Math.min(H - 1, yc + s * 0.15); yy++) for (var xx = xa; xx <= xb; xx++) if (label(at(xx, yy))) n++;
    return n;
  }
  var hasBb = textAt(base) >= 15 && textAt(base - s) >= 15, bb = null, full = null;
  if (hasBb) {
    // La linea bianca: per ogni colonna il centro dei suoi pixel, sulla scala 0–100 dalla base alla riga di Sveglio.
    var col = [];
    for (x = x0; x <= x1; x++) {
      var sy = 0, n = 0;
      for (y = Math.round(top - s * 0.1); y <= base - 2; y++) if (white(at(x, y))) { sy += y; n++; }
      col.push(n ? Math.max(0, Math.min(100, (base - sy / n) / (4 * s) * 100)) : null);
    }
    // A 100 la linea diventa piatta: l'inizio del tratto piatto in cima, non il primo punto che ci si avvicina.
    var top100 = 0;
    col.forEach(function (v) { if (v != null && v > top100) top100 = v; });
    for (x = 0; x < cw && full == null && top100 >= 98.5; x++) {
      if (col[x] == null || col[x] < top100 - 0.3) continue;
      var ok = 0; for (var dx = 1; dx <= 5; dx++) if (col[x + dx] != null && col[x + dx] >= top100 - 0.3) ok++;
      if (ok >= 3) full = Math.round(x / (cw - 1) * 1000) / 1000;
    }
    bb = [];
    for (var f = 0; f <= 100; f++) {
      var cx = Math.round(f / 100 * (cw - 1)), v = [];
      for (dx = -2; dx <= 2; dx++) if (col[cx + dx] != null) v.push(col[cx + dx]);
      v.sort(function (p, q) { return p - q; });
      bb.push(v.length ? Math.round(v[v.length >> 1]) : null);
    }
    if (bb.filter(function (v) { return v != null; }).length < 70) { bb = null; full = null; }
    else for (f = 0; f <= 100; f++) if (bb[f] == null) {
      var p = f - 1, q = f + 1;
      while (p >= 0 && bb[p] == null) p--;
      while (q <= 100 && bb[q] == null) q++;
      bb[f] = p < 0 ? bb[q] : q > 100 ? bb[p] : Math.round(bb[p] + (bb[q] - bb[p]) * (f - p) / (q - p));
    }
  }
  return { n: cw, seg: seg, bb: bb, full: full, mode: hasBb ? "bb" : textAt(base - 2 * s) >= 15 ? "mov" : "plain" };
}

var STAGES = [
  { c: "P", t: "Profondo", lvl: 1, v: "--st-deep" },
  { c: "L", t: "Leggero", lvl: 2, v: "--st-light" },
  { c: "R", t: "REM", lvl: 3, v: "--st-rem" },
  { c: "S", t: "Sveglio", lvl: 4, v: "--st-awake" }
];
function stageOf(c) { for (var i = 0; i < STAGES.length; i++) if (STAGES[i].c === c) return STAGES[i]; return STAGES[1]; }

// "L52P41" → [{ c: "L", a: 0, n: 52 }, { c: "P", a: 52, n: 41 }]
function hypSegs(seg) {
  var out = [], a = 0;
  String(seg || "").replace(/([PLRS])(\d+)/g, function (m, c, n) { out.push({ c: c, a: a, n: Number(n) }); a += Number(n); return m; });
  return out;
}

// Minuti dall'addormentamento alla sveglia; null se mancano gli orari o non hanno senso (meno di 1 ora o più di 16).
function nightDur(d) {
  if (d.sStart == null || d.sEnd == null) return null;
  var m = (d.sEnd - d.sStart + 1440) % 1440;
  return m >= 60 && m <= 960 ? m : null;
}

// Tutto quello che si ricava dal grafico. I minuti solo se ci sono gli orari; altrimenti le frazioni della notte.
function nightStats(d) {
  var h = d.hyp;
  if (!h || !h.n) return null;
  var segs = hypSegs(h.seg), dur = nightDur(d), k = dur ? dur / h.n : null, cols = { P: 0, L: 0, R: 0, S: 0 }, half = h.n / 2, pFirst = 0, rSecond = 0;
  segs.forEach(function (s) {
    cols[s.c] += s.n;
    if (s.c === "P") pFirst += Math.max(0, Math.min(s.a + s.n, half) - s.a);
    if (s.c === "R") rSecond += Math.max(0, s.a + s.n - Math.max(s.a, half));
  });
  var first = function (c) { for (var i = 0; i < segs.length; i++) if (segs[i].c === c) return segs[i].a; return null; };
  // I cicli: i periodi di REM di almeno 5 minuti; due tratti di REM a meno di 15 minuti sono lo stesso periodo.
  var per = h.n / (dur || 480), rem = [];
  segs.forEach(function (s) {
    if (s.c !== "R") return;
    var lastR = rem[rem.length - 1];
    if (lastR && s.a - lastR.end < 15 * per) { lastR.end = s.a + s.n; lastR.n += s.n; }
    else rem.push({ a: s.a, end: s.a + s.n, n: s.n });
  });
  rem = rem.filter(function (r) { return r.n >= 5 * per; });
  var st = {
    dur: dur, k: k, cols: cols, n: h.n,
    min: k ? { P: cols.P * k, L: cols.L * k, R: cols.R * k, S: cols.S * k } : null,
    wakes: segs.filter(function (s) { return s.c === "S"; }).length,
    cycles: rem.length,
    // Il primo REM è l'inizio del primo periodo che conta come ciclo: un minuto isolato di REM poco dopo l'addormentamento non lo è.
    firstP: first("P"), firstR: rem.length ? rem[0].a : null,
    pFirst: cols.P ? pFirst / cols.P : null, rSecond: cols.R ? rSecond / cols.R : null
  };
  if (h.bb) {
    var mx = 0, mxAt = 0;
    h.bb.forEach(function (v, i) { if (v > mx) { mx = v; mxAt = i / 100; } });
    st.bb = { start: h.bb[0], end: h.bb[100], full: h.full != null ? h.full : null, max: mx, maxAt: mxAt };
  }
  return st;
}
