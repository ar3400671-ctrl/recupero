/* Esercizi: il database delle sostituzioni della pagina Allenamento.
   Ogni gruppo è un movimento con un nome solo; le varianti cambiano l'attrezzo o il macchinario
   (Squat e pressa: bilanciere, pressa 45°, pressa 30°, hack squat...). I kg si contano per variante.
   cat: il posto della scheda in cui il gruppo può stare. Le alternative proposte sono solo della stessa cat:
   così PUSH-1 e PULL-1 restano sullo stesso asse (orizzontale o verticale) anche quando cambi esercizio.
   Variante: [id, nome, come si legge il carico (EXU), 1 se a un lato, nomi della versione di prima].
   Una variante senza unità non ha la casella dei kg. */

var EXCAT = {
  uwarm: "riscaldamento", hpush: "spinta orizzontale", hpull: "tirata orizzontale", vpush: "spinta verticale", vpull: "tirata verticale",
  abs: "addominali", uspec: "scapole e trapezio", umob: "mobilità a terra, con pesi",
  lwarm: "riscaldamento", gin: "spinta di gamba", anca: "tirata d'anca", lspec: "pliometria", lmob: "mobilità a terra, con pesi"
};
var EXU = {
  man: "per manubrio", bil: "bilanciere compreso", tot: "in tutto", pacco: "del pacco", dischi: "di dischi, oltre la macchina",
  zav: "di zavorra", ass: "di aiuto", kg: ""
};

// Come si fanno riscaldamento e mobilità: compare toccando il nome dell'esercizio.
var HOW = {
  gatto: "Gatto-cammello: a quattro zampe, inarchi la schiena verso il basso e poi la arrotondi verso l'alto, piano, tutta.",
  birddog: "Bird dog: a quattro zampe, allunghi il braccio e la gamba opposti fino alla linea della schiena, 2″ fermo, e torni. Il bacino non ruota.",
  deadbug: "Dead bug: sdraiato, braccia in alto e ginocchia piegate ad angolo retto sopra le anche. Allunghi il braccio e la gamba opposti verso terra tenendo la schiena bassa appoggiata, e torni.",
  ponte: "Ponte: sdraiato, ginocchia piegate e piedi a terra, sollevi il bacino stringendo i glutei, 2″ in alto.",
  ponte1: "Ponte a 1 gamba: come il ponte, con una gamba tesa in aria; 8 per lato.",
  iper: "Iperestensioni a 45°: alla panca per i lombari, senza peso o con un disco leggero al petto. Scendi piegandoti dalle anche e risali fino alla linea del corpo, senza inarcare.",
  tenute: "Sul tappetino. Ogni posizione 2 volte da 45″ per lato, respirando lento: deve tirare, non fare male. Il peso è leggero e serve ad andare un po' più in là.",
  pullover: "Pullover a terra: sdraiato a pancia in su, ginocchia piegate, un manubrio tenuto con due mani sopra il petto. Lo porti dietro la testa verso il pavimento con le braccia quasi tese e resti lì, la schiena bassa appoggiata. Dorsali e petto.",
  rotest: "Rotazione esterna da sdraiato: a pancia in su, braccio aperto di lato, gomito a terra all'altezza della spalla e piegato ad angolo retto, manubrio leggero in mano. Lasci che il peso porti la mano indietro verso il pavimento, senza forzare. Poi l'altro braccio. Spalla.",
  libro: "Libro aperto: sdraiato su un fianco, ginocchia piegate ad angolo retto e appoggiate a terra, braccia tese davanti. Il braccio di sopra, con un manubrio leggero, si apre come la pagina di un libro verso l'altro lato finché la spalla scende verso terra; le ginocchia restano giù. Poi l'altro lato. Schiena alta e petto.",
  pancake: "Pancake: seduto a gambe larghe e tese, punte in su, un disco tra le mani davanti a te. Ti pieghi in avanti dalle anche a schiena lunga e lasci che il disco ti porti giù. Adduttori e femorali.",
  affgin: "Affondo in ginocchio: un ginocchio sul tappetino, l'altro piede avanti, un kettlebell stretto al petto. Stringi il gluteo della gamba dietro e spingi il bacino avanti finché senti tirare davanti all'anca. Poi l'altro lato. Flessori dell'anca.",
  nn: "90/90: seduto a terra, la gamba davanti piegata ad angolo retto e appoggiata di lato, quella dietro piegata ad angolo retto all'indietro. Con un disco tra le mani ti pieghi sopra la gamba davanti, a schiena lunga. Poi cambi lato. Glutei e rotazione dell'anca.",
  cav: "Caviglia: in ginocchio su un ginocchio, un manubrio appoggiato sul ginocchio davanti. Porti il ginocchio avanti oltre le punte tenendo il tallone a terra. Poi l'altro lato. Polpaccio e caviglia: serve allo squat."
};

var EXG = [
  /* ---- Upper: spinta orizzontale ---- */
  { id: "pinc", n: "Panca inclinata", cat: "hpush", v: [
    ["pinc_man", "manubri", "man"], ["pinc_bil", "bilanciere", "bil"], ["pinc_1b", "1 manubrio", "man", 1, "Panca inclinata 1 braccio"],
    ["pinc_mp", "multipower", "bil"], ["pinc_mac", "macchina", "pacco"]] },
  { id: "panca", n: "Panca piana", cat: "hpush", v: [
    ["panca_man", "manubri", "man"], ["panca_bil", "bilanciere", "bil", 0, "Panca piana"], ["panca_1b", "1 manubrio", "man", 1, "Panca piana 1 braccio"],
    ["panca_mp", "multipower", "bil"], ["chest_press", "chest press", "pacco"]] },
  { id: "cpress", n: "Spinta al cavo", cat: "hpush", v: [
    ["cpress_1b", "1 braccio, in piedi", "pacco", 1, "Chest press al cavo 1 braccio"], ["cpress_2", "2 braccia, in affondo", "pacco"]] },
  { id: "piegam", n: "Piegamenti", cat: "hpush", v: [
    ["pieg_zav", "zavorrati", "zav"], ["pieg_rialzo", "piedi rialzati", "zav"], ["pieg_anelli", "agli anelli o al TRX", "zav"]] },
  { id: "croci", n: "Croci", cat: "hpush", v: [
    ["croci_cavo1", "cavo, 1 braccio", "pacco", 1, "Croci al cavo 1 braccio"], ["croci_man", "manubri su panca", "man"], ["croci_mac", "pectoral machine", "pacco"]] },

  /* ---- Upper: tirata orizzontale ---- */
  { id: "rem", n: "Rematore", cat: "hpull", v: [
    ["rem_1b", "1 manubrio su panca", "man", 1, "Rematore 1 braccio su panca"], ["rem_bil", "bilanciere", "bil"],
    ["rem_meadows", "Meadows, landmine", "dischi", 1, "Rematore Meadows"], ["rem_tbar", "T-bar", "dischi"],
    ["rem_inc", "manubri, petto sulla panca inclinata", "man"], ["rem_mac1", "macchina, 1 braccio", "pacco", 1]] },
  { id: "remc", n: "Rematore al cavo", cat: "hpull", v: [
    ["remc_1b", "basso, 1 braccio", "pacco", 1, "Rematore al cavo basso 1 braccio"], ["remc_tors", "1 braccio, con torsione", "pacco", 1, "Rematore al cavo 1 braccio, con torsione"],
    ["remc_pulley", "pulley, presa stretta", "pacco"]] },
  { id: "reminv", n: "Rematore inverso", cat: "hpull", v: [
    ["reminv_trx", "TRX o anelli", "zav"], ["reminv_sbarra", "sbarra al multipower", "zav"]] },
  { id: "post", n: "Deltoide posteriore", cat: "hpull", v: [
    ["facepull_1b", "face pull, 1 braccio", "pacco", 1, "Face pull 1 braccio"], ["post_cavo1", "alzate al cavo, 1 braccio", "pacco", 1, "Alzate posteriori al cavo 1 braccio"],
    ["post_mac", "reverse fly machine", "pacco"], ["post_man", "manubri a busto flesso", "man"]] },

  /* ---- Upper: spinta verticale ---- */
  { id: "lento", n: "Lento avanti (shoulder press)", cat: "vpush", v: [
    ["lento_1b", "1 manubrio, in piedi", "man", 1, "Lento avanti 1 braccio, in piedi"], ["lento_1bg", "1 manubrio, in ginocchio", "man", 1, "Lento avanti 1 braccio, in ginocchio"],
    ["lento_man", "manubri", "man"], ["lento_bil", "bilanciere", "bil"], ["lento_mp", "multipower", "bil"], ["lento_mac", "shoulder press machine", "pacco"]] },
  { id: "landmine", n: "Landmine press", cat: "vpush", v: [
    ["landmine_1b", "1 braccio, in piedi", "dischi", 1, "Landmine press 1 braccio"], ["landmine_1bg", "1 braccio, in ginocchio", "dischi", 1]] },
  { id: "alzlat", n: "Alzate laterali", cat: "vpush", v: [
    ["alzlat_cavo1", "cavo, 1 braccio", "pacco", 1, "Alzate laterali al cavo 1 braccio"], ["alzlat_man", "manubri", "man"], ["alzlat_mac", "macchina", "pacco"]] },

  /* ---- Upper: tirata verticale ---- */
  { id: "traz", n: "Trazioni e lat machine", cat: "vpull", v: [
    ["traz", "trazioni alla sbarra", "zav"], ["traz_neutra", "trazioni, presa neutra", "zav"], ["chinup", "trazioni, presa supina", "zav"],
    ["traz_ass", "trazioni assistite, macchina", "ass"], ["lat_1b", "lat machine, 1 braccio", "pacco", 1, "Lat machine 1 braccio"],
    ["lat", "lat machine, presa larga", "pacco"], ["lat_neutra", "lat machine, presa stretta", "pacco"],
    ["lat_cavo1", "cavo alto, 1 braccio in ginocchio", "pacco", 1], ["lat_dischi", "pulldown a dischi", "dischi"]] },
  { id: "pullover", n: "Pullover", cat: "vpull", v: [
    ["pullover_cavo1", "cavo, 1 braccio", "pacco", 1, "Pullover al cavo 1 braccio"], ["pullover_corda", "cavo, corda, braccia tese", "pacco"],
    ["pullover_man", "manubrio su panca", "man"], ["pullover_mac", "macchina", "pacco"]] },

  /* ---- Addominali: pesanti su laterali e rotazioni ---- */
  { id: "flat", n: "Flessioni laterali", cat: "abs", v: [
    ["flat45", "su supporto a 45°", "kg", 0, "Flessioni laterali a 45°, disco"], ["flat_cavo", "al cavo basso", "pacco", 1], ["flat_man", "manubrio, in piedi", "kg", 1]] },
  { id: "wood", n: "Woodchop al cavo", cat: "abs", v: [
    ["wood_alto", "dall'alto", "pacco", 1, "Woodchop al cavo, dall'alto"], ["wood_basso", "dal basso", "pacco", 1, "Woodchop al cavo, dal basso"],
    ["wood_orizz", "orizzontale", "pacco", 1]] },
  { id: "rot", n: "Rotazioni", cat: "abs", v: [
    ["rot_decl", "panca declinata, schiena staccata", "kg"], ["rot_landmine", "landmine", "dischi", 0, "Rotazione con landmine"],
    ["rot_twist", "russian twist con disco", "kg", 0, "Russian twist con disco"]] },
  { id: "antirot", n: "Anti-rotazione e plank", cat: "abs", v: [
    ["pallof", "Pallof press in ginocchio", "pacco", 1, "Pallof press in ginocchio"], ["sideplank_cavo", "side plank con rematore al cavo", "pacco", 1, "Side plank con rematore al cavo"],
    ["copenhagen", "Copenhagen plank", "zav", 1, "Copenhagen plank"]] },
  { id: "flexanca", n: "Ginocchia al petto", cat: "abs", v: [
    ["ktc", "supporto verticale, manubrio tra i piedi", "kg"], ["ktc_sbarra", "appeso alla sbarra", "kg"], ["crunch_cavo", "crunch al cavo, in ginocchio", "pacco"]] },

  /* ---- Lower: spinta di gamba (ginocchio) ---- */
  { id: "squat", n: "Squat e pressa", cat: "gin", v: [
    ["squat_bil", "back squat, bilanciere", "bil", 0, "Squat"], ["pressa45", "pressa 45°", "dischi"], ["pressa30", "pressa 30°", "dischi"],
    ["pressa_orizz", "pressa orizzontale, a pacco", "pacco"], ["hack", "hack squat", "dischi"], ["squat_mp", "multipower", "bil"],
    ["front", "front squat", "bil"], ["goblet", "goblet squat", "kg"], ["pressa45_1g", "pressa 45°, 1 gamba", "dischi", 1, "Leg press 1 gamba"]] },
  { id: "affondi", n: "Affondi e split squat", cat: "gin", v: [
    ["aff_ind", "affondo indietro", "tot", 1], ["aff_rialzo", "indietro da rialzo", "man", 1, "Affondo indietro da rialzo"],
    ["bulgaro", "split squat bulgaro", "man", 1, "Split squat bulgaro"], ["aff_mp", "split squat al multipower", "bil", 1],
    ["stepup", "step-up su box alto", "man", 1, "Step-up su box alto"], ["pistol", "pistol squat su box, con peso", "kg", 1, "Pistol squat su box, con peso"]] },
  { id: "legext", n: "Leg extension", cat: "gin", v: [
    ["legext_1g", "1 gamba", "pacco", 1, "Leg extension 1 gamba"], ["legext", "2 gambe", "pacco"]] },

  /* ---- Lower: tirata d'anca ---- */
  { id: "sgt", n: "Stacco gambe tese (rumeno)", cat: "anca", v: [
    ["sgt_1g", "1 gamba, manubri", "tot", 1, "Stacco rumeno 1 gamba"], ["sgt_1g_bil", "1 gamba, bilanciere o landmine", "bil", 1, "Stacco 1 gamba, bilanciere o landmine"],
    ["sgt_man", "manubri", "man"], ["sgt_bil", "bilanciere", "bil"]] },
  { id: "thrust", n: "Hip thrust e ponte", cat: "anca", v: [
    ["thrust_mac1", "macchina, 1 gamba", "dischi", 1, "Hip thrust 1 gamba"], ["thrust_bil1", "bilanciere, 1 gamba", "bil", 1],
    ["thrust_mac", "macchina, 2 gambe", "dischi"], ["thrust_bil", "bilanciere", "bil"], ["ponte1", "ponte 1 gamba, piede su panca", "kg", 1, "Ponte 1 gamba, piede su panca"]] },
  { id: "legcurl", n: "Leg curl", cat: "anca", v: [
    ["legcurl_1g", "sdraiato, 1 gamba", "pacco", 1, "Leg curl 1 gamba"], ["legcurl_sed1", "seduto, 1 gamba", "pacco", 1],
    ["legcurl_sed", "seduto, 2 gambe", "pacco"], ["nordic", "nordic curl", "zav"]] },
  { id: "kick", n: "Slancio dietro (glute kickback)", cat: "anca", v: [
    ["kick_mac", "leg pushback, macchina", "dischi", 1], ["kick_cavo", "cavo, 1 gamba", "pacco", 1]] },
  { id: "iper", n: "Iperestensioni", cat: "anca", v: [
    ["iper_1g", "1 gamba", "kg", 1, "Iperestensioni 1 gamba"], ["iper", "2 gambe, con disco", "kg"], ["revhyper", "reverse hyper", "dischi"]] },
  { id: "swing", n: "Kettlebell swing", cat: "anca", v: [
    ["swing_1b", "1 braccio", "kg", 1, "Kettlebell swing 1 braccio"], ["swing", "2 mani", "kg"]] },

  /* ---- Riscaldamento, scapole, pliometria, mobilità: una variante per gruppo ---- */
  { id: "uw1", n: "Bici 5′ · serratus punch sdraiato + Y su panca inclinata 2×12", cat: "uwarm", v: [["uw1", "", null, 0, "Bici 5′ · serratus punch sdraiato + Y su panca inclinata 2×12"]] },
  { id: "uw2", n: "Bici 5′ · push-up plus + scrollate 1 braccio 2×12", cat: "uwarm", v: [["uw2", "", null, 0, "Bici 5′ · push-up plus + scrollate 1 braccio 2×12"]] },
  { id: "uw3", n: "Bici 5′ · wall slide con elastico + Y al cavo basso 2×12", cat: "uwarm", v: [["uw3", "", null, 0, "Bici 5′ · wall slide con elastico + Y al cavo basso 2×12"]] },
  { id: "lw1", n: "Bici 5′ · gatto-cammello ×8, bird dog ×6 per lato, ponte ×10, iperestensioni 45° ×10", cat: "lwarm",
    how: [HOW.gatto, HOW.birddog, HOW.ponte, HOW.iper],
    v: [["lw1", "", null, 0, "Bici 5′ · tuffi con peso da rialzo, oltre le punte, avanti e laterali 2×10"]] },
  { id: "lw2", n: "Bici 5′ · gatto-cammello ×8, dead bug ×6 per lato, ponte 1 gamba ×8, iperestensioni 45° ×10", cat: "lwarm",
    how: [HOW.gatto, HOW.deadbug, HOW.ponte1, HOW.iper],
    v: [["lw2", "", null, 0, "Bici 5′ · Jefferson curl da rialzo + flessioni laterali al cavo 2×10"]] },
  { id: "us1", n: "Push-up plus a cedimento + tenuta in Y 2×30″", cat: "uspec", v: [["us1", "", null, 0, "Push-up plus a cedimento + tenuta in Y 2×30″"]] },
  { id: "us2", n: "Scapular pull-up a cedimento + sospensione attiva 2×30″", cat: "uspec", v: [["us2", "", null, 0, "Scapular pull-up a cedimento + sospensione attiva 2×30″"]] },
  { id: "us3", n: "Serratus punch al cavo a cedimento + scrollata tenuta 3″", cat: "uspec", v: [["us3", "", null, 0, "Serratus punch al cavo a cedimento + scrollata tenuta 3″"]] },
  { id: "shrug", n: "Scrollate a cedimento + tenuta 3″", cat: "uspec", v: [
    ["shrug_man", "manubri", "man"], ["shrug_bil", "bilanciere", "bil"], ["shrug_mp", "multipower", "bil"], ["shrug_mac", "macchina", "dischi"]] },
  { id: "ls1", n: "Salti sul box 1 gamba + skater, 3×6", cat: "lspec", v: [["ls1", "", null, 0, "Salti sul box 1 gamba + skater, 3×6"]] },
  { id: "ls2", n: "Drop jump basso + salti laterali 1 gamba, 3×6", cat: "lspec", v: [["ls2", "", null, 0, "Drop jump basso + salti laterali 1 gamba, 3×6"]] },
  { id: "ls3", n: "Salti in lungo 1 gamba + hop and stick, 3×6", cat: "lspec", v: [["ls3", "", null, 0, "Salti in lungo 1 gamba + hop and stick, 3×6"]] },
  /* Mobilità: posizioni sul tappetino, con un peso che aiuta ad andare più in là. Il nome di prima resta per i vecchi backup. */
  { id: "um1", n: "Pullover a terra + rotazione esterna da sdraiato", cat: "umob", how: [HOW.tenute, HOW.pullover, HOW.rotest],
    v: [["um1", "", null, 0, "Pullover con manubrio, tenuta 3×30″ + rotazione esterna a 90°"]] },
  { id: "um2", n: "Libro aperto + pullover a terra", cat: "umob", how: [HOW.tenute, HOW.libro, HOW.pullover],
    v: [["um2", "", null, 0, "Sospensione alla sbarra 3×30″ + croci, tenuta in basso"]] },
  { id: "um3", n: "Rotazione esterna da sdraiato + libro aperto", cat: "umob", how: [HOW.tenute, HOW.rotest, HOW.libro],
    v: [["um3", "", null, 0, "Rotazione esterna a 90° + pettorale con peso, tenuta"]] },
  { id: "lm1", n: "Pancake con disco + affondo in ginocchio", cat: "lmob", how: [HOW.tenute, HOW.pancake, HOW.affgin],
    v: [["lm1", "", null, 0, "Cossack squat con kettlebell + affondo profondo, tenuta 30″"]] },
  { id: "lm2", n: "90/90 con disco + caviglia in ginocchio", cat: "lmob", how: [HOW.tenute, HOW.nn, HOW.cav],
    v: [["lm2", "", null, 0, "Pancake con disco + polpacci 1 gamba sul gradino"]] },
  { id: "lm3", n: "Affondo in ginocchio + 90/90 con disco", cat: "lmob", how: [HOW.tenute, HOW.affgin, HOW.nn],
    v: [["lm3", "", null, 0, "Goblet squat profondo, tenuta + Jefferson curl lento"]] }
];

/* Dal registro-allenamenti.md (ottobre 2026): l'ultimo carico dove nella webapp non ce n'è ancora uno.
   [data, variante, kg, serie×ripetizioni] */
var EXLOG = [
  ["2026-10-12", "pressa45", 80, "3×12"], ["2026-10-12", "kick_mac", 60, "3×12"],
  ["2026-10-16", "aff_ind", 40, "3×12"], ["2026-10-16", "sgt_1g", 30, "3×12"],
  ["2026-10-20", "traz", 0, "4×8"], ["2026-10-20", "lento_man", 16, "3×12"],
  ["2026-10-21", "squat_bil", 90, "3×12"], ["2026-10-21", "sgt_1g", 30, "3×12"], ["2026-10-21", "shrug_man", 16, "3×12"],
  ["2026-10-22", "rem_bil", 50, "3×12"], ["2026-10-22", "panca_man", 24, "3×12"],
  ["2026-10-24", "thrust_mac1", 5, "3×12"], ["2026-10-24", "legext_1g", 35, "3×12"], ["2026-10-24", "flat45", 16, "3×12"],
  ["2026-10-26", "traz", 0, "4×8"], ["2026-10-26", "pinc_bil", 50, "3×12"], ["2026-10-26", "ktc", 10, "3×12"],
  ["2026-10-27", "aff_ind", 55, "3×12"], ["2026-10-27", "sgt_man", 16, "3×12"], ["2026-10-27", "rot_decl", 10, "3×20"]
];

// Indici: EXV per id di variante, EXOLD dai nomi della versione di prima.
var EXV = {}, EXOLD = {};
EXG.forEach(function (g) {
  g.v = g.v.map(function (a) {
    var v = { id: a[0], n: a[1], u: a[2] || null, uni: !!a[3], g: g };
    EXV[v.id] = v;
    [].concat(a[4] || []).forEach(function (o) { EXOLD[o] = v.id; });
    return v;
  });
});
// Nome intero: gruppo · variante. Un esercizio scritto a mano non è nel database: il suo id è il nome.
function exLabel(id) { var v = EXV[id]; return v ? v.g.n + (v.n ? " · " + v.n : "") : String(id); }
function exLoad(id, kg) {
  var v = EXV[id], u = v ? v.u : "kg";
  if (u === "zav" && kg === 0) return "corpo libero";
  return fmt(kg) + " kg" + (u && EXU[u] ? " " + EXU[u] : "");
}
