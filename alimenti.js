/* Recupero: il database degli alimenti per la pagina Cibo.
   Valori medi per 100 g di parte edibile (per le bevande 100 ml), dalle tabelle CREA e USDA, arrotondati:
   proteine, grassi, carboidrati netti (senza le fibre, come nelle etichette europee), grassi saturi.
   Per ogni alimento due giudizi rispetto ai tuoi obiettivi:
   - insulina (Pax): 0 Pax, libero nel piano; 1 con misura, nel piano ma poco e al momento giusto; 2 fuori Pax, amidi e zuccheri;
   - proteine (crescita muscolare): quante ne dà e di che qualità (complete: carne, pesce, uova, latticini, soia).
   I criteri sono quelli di principi_e_direzione.md e piano_operativo.md (strada A, sempre Pax). */

// Gruppi: valori di partenza per gli alimenti del gruppo. por: porzione tipica in g. cat: reparto della spesa.
var GROUPS = [
  { t: "Carne", ins: 0, pq: 1, por: 150, cat: 0 },
  { t: "Salumi", ins: 0, pq: 1, por: 50, cat: 0, fetta: 15, note: "Lavorato: ogni tanto (nitriti; la carne lavorata è cancerogena per la IARC)." },
  { t: "Pesce", ins: 0, pq: 1, por: 150, cat: 1 },
  { t: "Uova", ins: 0, pq: 1, por: 50, cat: 2 },
  { t: "Latte e yogurt", ins: 1, pq: 1, por: 125, cat: 2, note: "Le proteine del siero alzano l'insulina più dei loro zuccheri: nel piano solo 100 g di yogurt." },
  { t: "Formaggi", ins: 0, pq: 1, por: 40, cat: 2, fetta: 25 },
  { t: "Verdure", ins: 0, pq: 0, por: 150, cat: 3 },
  { t: "Verdure dolci", ins: 1, pq: 0, por: 200, cat: 3, note: "Sono i carboidrati del piano: nel pasto dopo l'allenamento." },
  { t: "Frutta", ins: 2, pq: 0, por: 150, cat: 3, note: "Zuccheri: fuori dalla strada A. Se capita, a fine pasto, mai da sola." },
  { t: "Frutta secca e semi", ins: 0, pq: 0, por: 30, cat: 4, man: 30 },
  { t: "Grassi e condimenti", ins: 0, pq: 0, por: 10, cat: 4 },
  { t: "Amidi", ins: 2, pq: 0, por: 80, cat: 4, fetta: 30, note: "Amido: alza glicemia e insulina. Fuori dalla strada A." },
  { t: "Legumi", ins: 2, pq: 0, por: 150, cat: 3, note: "Tra gli amidi i più lenti, con fibre e un po' di proteine: sono la strada B, non la A." },
  { t: "Piatti pronti", ins: 2, pq: 0, por: 300, cat: 0 },
  { t: "Dolci e snack", ins: 2, pq: 0, por: 50, cat: 4, note: "Zuccheri e farine: fuori Pax." },
  { t: "Bevande", ins: 0, pq: 0, por: 200, cat: 4, bic: 150 }
];

// [chiave, gruppo, nome, proteine, grassi, carboidrati netti, saturi, altre voci]
// a: altri nomi per la ricerca. pz: grammi di un pezzo. al: grammi di alcol. pri: scelto per primo a parità di nome.
// Le chiavi già usate dai pasti del piano (pollo_cotto, uovo, olio…) tengono i loro valori: qui prendono solo gruppo e giudizi.
var DB = [
  // Carne
  ["pollo_cotto", 0, "Pollo cotto", 26, 9, 0, 2.5, { a: "pollo arrosto lesso", pri: 1 }],
  ["pollo_petto", 0, "Pollo, petto crudo", 23, 1.5, 0, 0.4, { a: "pollo petto" }],
  ["pollo_petto_cotto", 0, "Pollo, petto cotto", 31, 3.6, 0, 1, { a: "pollo petto ai ferri piastra", pri: 1 }],
  ["pollo_sovracoscia", 0, "Sovracosce di pollo", 19.5, 5, 0, 1.4, { a: "pollo coscia cosce" }],
  ["tacchino", 0, "Tacchino, fesa cruda", 24, 1.2, 0, 0.4, { a: "tacchino fesa" }],
  ["manzo_cotto", 0, "Manzo cotto (brasato, bollito, arrosto)", 28, 11, 0, 4.4, { a: "manzo carne brasato bollito arrosto spezzatino roast beef", pri: 1 }],
  ["manzo_crudo", 0, "Manzo da brasato (spezzatino, spalla)", 20.5, 6, 0, 2.4, { a: "manzo spezzatino spalla" }],
  ["manzo_magro", 0, "Manzo magro crudo (fesa, girello)", 21.5, 3, 0, 1.2, { a: "manzo fesa girello tartare carpaccio" }],
  ["bistecca", 0, "Bistecca o costata di manzo", 19.5, 12, 0, 5, { a: "bistecca costata fiorentina tagliata entrecote" }],
  ["macinato", 0, "Macinato di manzo", 20, 10, 0, 4, { a: "macinato carne trita" }],
  ["hamburger", 0, "Hamburger di manzo cotto (solo carne)", 25.7, 17.4, 0, 6.8, { a: "hamburger burger svizzera", pz: 150 }],
  ["vitello", 0, "Vitello crudo", 20.7, 2.7, 0, 1, { a: "vitello fettina scaloppina" }],
  ["maiale_spalla", 0, "Spalla di maiale", 18, 10, 0, 3.6, { a: "maiale spalla" }],
  ["maiale_lonza", 0, "Maiale, lonza cruda", 21.5, 5, 0, 1.8, { a: "maiale lonza braciola arista filetto" }],
  ["agnello", 0, "Agnello crudo", 19, 10, 0, 4.5, { a: "agnello abbacchio costolette" }],
  ["coniglio", 0, "Coniglio crudo", 21, 5, 0, 1.6, { a: "coniglio" }],
  ["fegato", 0, "Fegato di vitello", 19.9, 4.9, 2.9, 1.6, { a: "fegato", note: "Molta vitamina A e ferro: una volta ogni 2 settimane." }],
  // Salumi
  ["crudo", 1, "Prosciutto crudo", 26, 18, 0, 6.5, { a: "prosciutto crudo parma san daniele" }],
  ["prosciutto_cotto", 1, "Prosciutto cotto", 19.8, 14.7, 0.9, 5.2, { a: "prosciutto cotto" }],
  ["bresaola", 1, "Bresaola", 32, 2.6, 0.5, 1, { a: "bresaola", note: "Magra e pratica fuori casa; resta un salume." }],
  ["speck", 1, "Speck", 28.3, 20.9, 0.5, 7.7, { a: "speck" }],
  ["salame", 1, "Salame", 26, 33, 1, 12, { a: "salame salamino" }],
  ["mortadella", 1, "Mortadella", 14.7, 28, 1.5, 10, { a: "mortadella" }],
  ["salsiccia", 1, "Salsiccia di maiale", 15, 26, 1, 9.5, { a: "salsiccia luganega", por: 120 }],
  ["wurstel", 1, "Würstel", 13, 24, 2.5, 9, { a: "wurstel wurstel", pz: 50 }],
  // Pesce
  ["merluzzo", 2, "Merluzzo o nasello", 17, 0.3, 0, 0.1, { a: "merluzzo nasello platessa sogliola pesce bianco halibut" }],
  ["orata", 2, "Orata o branzino", 19.5, 7.5, 0, 2, { a: "orata branzino spigola" }],
  ["salmone", 2, "Salmone crudo", 20.4, 13.4, 0, 3, { a: "salmone", pri: 1, note: "Omega-3." }],
  ["salmone_cotto", 2, "Salmone cotto", 22, 12, 0, 2.7, { a: "salmone", note: "Omega-3." }],
  ["salmone_aff", 2, "Salmone affumicato", 25, 4.5, 0, 1, { a: "salmone affumicato", por: 80, note: "Omega-3; molto sale." }],
  ["sgombro", 2, "Sgombro fresco", 18.7, 13.9, 0, 3.3, { a: "sgombro", note: "Omega-3." }],
  ["sgombro_olio", 2, "Sgombro all'olio, sgocciolato", 22, 14, 0, 3, { a: "sgombro scatoletta olio", pz: 90, note: "Omega-3." }],
  ["tonno_olio", 2, "Tonno all'olio, sgocciolato", 25.2, 8.1, 0, 1.5, { a: "tonno scatoletta olio", pz: 80, pri: 1 }],
  ["tonno_nat", 2, "Tonno al naturale, sgocciolato", 25.5, 1, 0, 0.3, { a: "tonno naturale scatoletta", pz: 80 }],
  ["tonno_fresco", 2, "Tonno fresco", 23, 5, 0, 1.3, { a: "tonno fresco trancio" }],
  ["alici", 2, "Alici o acciughe fresche", 20.3, 4.8, 0, 1.3, { a: "alici acciughe", note: "Omega-3." }],
  ["acciughe_olio", 2, "Acciughe sott'olio", 29, 9.7, 0, 2.2, { a: "acciughe alici olio filetti", por: 20, note: "Omega-3; molto sale." }],
  ["sardine", 2, "Sardine", 20.8, 4.5, 0, 1.4, { a: "sardine sarde", note: "Omega-3." }],
  ["trota", 2, "Trota", 20.5, 6, 0, 1.5, { a: "trota salmonata", note: "Omega-3." }],
  ["spada", 2, "Pesce spada", 19.5, 4, 0, 1, { a: "spada pesce" }],
  ["gamberi", 2, "Gamberi", 18, 1, 0, 0.2, { a: "gamberi gamberetti mazzancolle scampi" }],
  ["calamari", 2, "Calamari o seppie", 15.6, 1.4, 3, 0.4, { a: "calamari seppie totani" }],
  ["polpo", 2, "Polpo", 15, 1, 2, 0.2, { a: "polpo polipo moscardini" }],
  ["cozze", 2, "Cozze (mollusco sgusciato)", 11.7, 2.7, 3.4, 0.6, { a: "cozze" }],
  ["vongole", 2, "Vongole (mollusco sgusciato)", 10.2, 2.5, 2.2, 0.3, { a: "vongole" }],
  ["baccala", 2, "Baccalà ammollato", 21.5, 0.7, 0, 0.1, { a: "baccala stoccafisso" }],
  ["surimi", 2, "Surimi", 8, 0.5, 14, 0.1, { a: "surimi bastoncini granchio", ins: 1, por: 80, note: "Con amido e zucchero aggiunti." }],
  // Uova
  ["uovo", 3, "Uova", 12.4, 8.7, 0.5, 3.2, { a: "uovo uova sode strapazzate frittata in camicia", pz: 50, note: "La miglior qualità proteica (libro, p. 235)." }],
  ["albume", 3, "Albume", 10.9, 0.2, 0.7, 0, { a: "albume albumi chiara", pz: 33 }],
  // Latte e yogurt
  ["yogurt", 4, "Yogurt greco 5%", 9, 5, 3.8, 3.3, { a: "yogurt greco", pz: 150, pri: 1 }],
  ["yogurt_greco0", 4, "Yogurt greco 0%", 10.3, 0.4, 3.6, 0.1, { a: "yogurt greco magro", pz: 150 }],
  ["yogurt_intero", 4, "Yogurt bianco intero", 3.8, 3.9, 4.3, 2.5, { a: "yogurt bianco", pz: 125 }],
  ["kefir", 4, "Kefir", 3.4, 3.5, 4.5, 2.2, { a: "kefir", note: "Fermentato; ha le proteine del siero come il latte." }],
  ["latte", 4, "Latte intero", 3.3, 3.6, 4.9, 2.3, { a: "latte intero", note: "Lattosio e siero: alza l'insulina. Mai tra i pasti." }],
  ["latte_ps", 4, "Latte parzialmente scremato", 3.5, 1.6, 5, 1, { a: "latte scremato parzialmente", note: "Lattosio e siero: alza l'insulina. Mai tra i pasti." }],
  ["ricotta", 4, "Ricotta", 8.8, 10.9, 3.5, 7, { a: "ricotta", por: 100, note: "È fatta di siero: nel piano niente ricotta." }],
  ["fiocchi", 4, "Fiocchi di latte", 11.5, 4.3, 3.4, 2.7, { a: "fiocchi latte cottage", pz: 150, note: "Nel piano niente fiocchi di latte: siero e lattosio." }],
  ["whey", 4, "Proteine del siero in polvere", 78, 6, 7, 3.5, { a: "proteine polvere whey siero shake", por: 30, note: "Il siero alza molto l'insulina: con il cibo del piano non servono." }],
  // Formaggi
  ["parmigiano", 5, "Parmigiano o grana", 33.5, 28.1, 0, 18, { a: "parmigiano grana padano reggiano", por: 30 }],
  ["pecorino", 5, "Pecorino", 26, 32, 0, 20, { a: "pecorino romano sardo" }],
  ["feta", 5, "Feta", 15, 21, 1.5, 15, { a: "feta" }],
  ["mozzarella", 5, "Mozzarella", 18.7, 19.5, 0.7, 12.5, { a: "mozzarella fiordilatte", pz: 125 }],
  ["bufala", 5, "Mozzarella di bufala", 16.7, 24.4, 0.4, 16, { a: "mozzarella bufala", pz: 125 }],
  ["burrata", 5, "Burrata", 13, 20, 1, 13, { a: "burrata stracciatella", pz: 125 }],
  ["crescenza", 5, "Crescenza o stracchino", 16, 22, 0.5, 14, { a: "crescenza stracchino" }],
  ["gorgonzola", 5, "Gorgonzola", 19.1, 27.1, 0, 17, { a: "gorgonzola erborinato" }],
  ["emmental", 5, "Emmental", 28.5, 30, 0, 19, { a: "emmental groviera gruyere" }],
  ["fontina", 5, "Fontina, asiago, montasio", 24.5, 27, 0.8, 17, { a: "fontina asiago montasio toma" }],
  ["provolone", 5, "Provolone o scamorza", 25.5, 27, 1.5, 17, { a: "provolone scamorza caciocavallo" }],
  ["caprino", 5, "Caprino fresco", 13, 21, 1, 14, { a: "caprino capra" }],
  ["mascarpone", 5, "Mascarpone", 7.6, 47, 0.3, 30, { a: "mascarpone", pq: 0 }],
  // Verdure
  ["foglia", 6, "Insalata e foglie", 2, 0.3, 2, 0, { a: "insalata lattuga radicchio rucola valeriana songino scarola indivia iceberg misticanza cicorino", por: 60, man: 50 }],
  ["spinaci", 6, "Spinaci", 3.4, 0.7, 2.9, 0.1, { a: "spinaci" }],
  ["verdure", 6, "Verdure verdi e crucifere", 2, 0.3, 4, 0, { a: "verdure contorno verdi grigliate miste cotte", pri: 1 }],
  ["fermentabili", 6, "Verdure fermentabili (carciofi, porri, cipolle, asparagi, topinambur, cicoria, funghi)", 2.3, 0.2, 5, 0, { a: "fermentabili" }],
  ["broccoli", 6, "Broccoli", 3, 0.4, 3, 0.1, { a: "broccoli broccolo" }],
  ["cavolfiore", 6, "Cavolfiore", 3.2, 0.2, 2.7, 0, { a: "cavolfiore cavolo romanesco" }],
  ["verza", 6, "Cavolo cappuccio o verza", 1.8, 0.1, 3.3, 0, { a: "verza cavolo cappuccio" }],
  ["cavolo_nero", 6, "Cavolo nero o kale", 3, 0.5, 4, 0.1, { a: "cavolo nero kale" }],
  ["cavoletti", 6, "Cavoletti di Bruxelles", 3.4, 0.3, 5.1, 0.1, { a: "cavoletti bruxelles" }],
  ["cime_rapa", 6, "Cime di rapa", 2.9, 0.3, 2, 0, { a: "cime rapa friarielli" }],
  ["bietole", 6, "Bietole o coste", 1.6, 0.2, 2.5, 0, { a: "bietole bieta coste erbette" }],
  ["cicoria", 6, "Cicoria", 1.4, 0.2, 1.7, 0, { a: "cicoria catalogna puntarelle" }],
  ["asparagi", 6, "Asparagi", 2.5, 0.2, 2.2, 0, { a: "asparagi" }],
  ["carciofi", 6, "Carciofi", 2.7, 0.2, 2.5, 0, { a: "carciofi carciofo" }],
  ["funghi", 6, "Funghi", 3.1, 0.3, 2.3, 0, { a: "funghi champignon porcini" }],
  ["porri", 6, "Porri", 1.8, 0.2, 6, 0, { a: "porri porro" }],
  ["cipolla", 6, "Cipolla", 1.1, 0.1, 7.6, 0, { a: "cipolla cipolle cipollotti scalogno", por: 50, note: "Fermentabile: ne basta poca." }],
  ["topinambur", 6, "Topinambur", 2, 0, 12, 0, { a: "topinambur", note: "Molta inulina, una fibra fermentabile: nutre i batteri del colon." }],
  ["zucchine", 6, "Zucchine", 1.3, 0.1, 1.4, 0, { a: "zucchine zucchina" }],
  ["finocchi", 6, "Finocchi", 1.2, 0, 1, 0, { a: "finocchi finocchio" }],
  ["pomodori", 6, "Pomodori", 1, 0.2, 2.8, 0, { a: "pomodori pomodoro pomodorini datterini ciliegini" }],
  ["passata", 6, "Passata o sugo di pomodoro", 1.3, 0.2, 4, 0, { a: "passata sugo pomodoro salsa pelati", por: 100 }],
  ["peperoni", 6, "Peperoni", 0.9, 0.3, 4.2, 0, { a: "peperoni peperone" }],
  ["melanzane", 6, "Melanzane", 1.1, 0.1, 2.6, 0, { a: "melanzane melanzana" }],
  ["cetrioli", 6, "Cetrioli", 0.7, 0.1, 1.8, 0, { a: "cetrioli cetriolo" }],
  ["fagiolini", 6, "Fagiolini", 2.1, 0.1, 2.4, 0, { a: "fagiolini cornetti" }],
  ["sedano", 6, "Sedano", 0.7, 0.2, 1.4, 0, { a: "sedano" }],
  ["ravanelli", 6, "Ravanelli", 0.7, 0.1, 1.8, 0, { a: "ravanelli" }],
  ["crauti", 6, "Crauti", 1.1, 0, 3, 0, { a: "crauti cavolo fermentato kimchi", por: 60 }],
  ["olive", 6, "Olive", 1, 15, 1, 2, { a: "olive oliva", por: 30 }],
  ["avocado", 6, "Avocado", 2, 14.7, 1.8, 2.1, { a: "avocado", pz: 150 }],
  ["edamame", 6, "Edamame", 11.9, 5.2, 3.9, 0.6, { a: "edamame soia fagioli", pq: 1, por: 100 }],
  ["tofu", 6, "Tofu", 12, 7, 1.5, 1, { a: "tofu soia", pq: 1, por: 125 }],
  ["piselli", 6, "Piselli", 5.4, 0.4, 9, 0.1, { a: "piselli", ins: 1, por: 100, note: "Legume fresco: un po' di amido." }],
  // Verdure dolci
  ["verdure_dolci", 7, "Verdure dolci (zucca, carote, barbabietola, sedano rapa)", 1.3, 0.2, 7.5, 0, { a: "verdure dolci", pri: 1 }],
  ["carote", 7, "Carote", 1.1, 0.2, 7.6, 0, { a: "carote carota", por: 100 }],
  ["zucca", 7, "Zucca", 1.1, 0.1, 5, 0, { a: "zucca" }],
  ["barbabietola", 7, "Barbabietola cotta", 1.7, 0.2, 8, 0, { a: "barbabietola barbabietole rapa rossa" }],
  ["sedano_rapa", 7, "Sedano rapa", 1.5, 0.3, 6.5, 0.1, { a: "sedano rapa" }],
  // Frutta
  ["bosco", 8, "Frutti di bosco", 0.9, 0.3, 6.5, 0, { a: "frutti bosco", ins: 1, por: 80, note: "Gli unici frutti del piano: dopo il 4x4, nella quota di carboidrati." }],
  ["fragole", 8, "Fragole", 0.7, 0.3, 5.7, 0, { a: "fragole", ins: 1, note: "Poco zucchero, come i frutti di bosco." }],
  ["lamponi", 8, "Lamponi o more", 1.2, 0.7, 5.4, 0, { a: "lamponi more", ins: 1, por: 80, note: "Poco zucchero, come i frutti di bosco." }],
  ["mirtilli", 8, "Mirtilli", 0.7, 0.3, 12, 0, { a: "mirtilli", ins: 1, por: 80, note: "I più dolci tra i frutti di bosco." }],
  ["limone", 8, "Limone", 1.1, 0.3, 6.5, 0, { a: "limone succo", ins: 0, por: 20, note: "Come condimento va bene." }],
  ["mela", 8, "Mela", 0.3, 0.2, 11.5, 0, { a: "mela mele", pz: 150 }],
  ["pera", 8, "Pera", 0.4, 0.1, 12, 0, { a: "pera pere", pz: 160 }],
  ["banana", 8, "Banana", 1.1, 0.3, 20, 0.1, { a: "banana banane", pz: 120, note: "Tra i frutti la più ricca di zuccheri e amido." }],
  ["arancia", 8, "Arancia", 0.9, 0.1, 9.4, 0, { a: "arancia arance", pz: 150 }],
  ["mandarino", 8, "Mandarino o clementina", 0.8, 0.3, 11.5, 0, { a: "mandarino mandarini clementine clementina", pz: 70 }],
  ["kiwi", 8, "Kiwi", 1.1, 0.5, 11.7, 0, { a: "kiwi", pz: 75 }],
  ["uva", 8, "Uva", 0.7, 0.2, 17, 0, { a: "uva" }],
  ["pesca", 8, "Pesca o nettarina", 0.9, 0.3, 8, 0, { a: "pesca pesche nettarina", pz: 150 }],
  ["albicocca", 8, "Albicocca", 1.4, 0.4, 9.1, 0, { a: "albicocca albicocche", pz: 40 }],
  ["ananas", 8, "Ananas", 0.5, 0.1, 11.7, 0, { a: "ananas" }],
  ["anguria", 8, "Anguria", 0.6, 0.2, 7.2, 0, { a: "anguria cocomero", por: 300 }],
  ["melone", 8, "Melone", 0.8, 0.2, 7.3, 0, { a: "melone" }],
  ["fichi", 8, "Fichi", 0.8, 0.3, 16.3, 0, { a: "fichi fico", pz: 50 }],
  ["cachi", 8, "Cachi", 0.6, 0.2, 15.5, 0, { a: "cachi caco kaki", pz: 200 }],
  ["datteri", 8, "Datteri secchi", 2.5, 0.4, 67, 0, { a: "datteri dattero", pz: 10 }],
  ["uvetta", 8, "Uvetta", 3.1, 0.5, 76, 0, { a: "uvetta uva passa", por: 20 }],
  // Frutta secca e semi
  ["noci", 9, "Noci", 14.3, 68.1, 5.1, 6.1, { a: "noci noce", note: "Omega-3 vegetali." }],
  ["mandorle", 9, "Mandorle", 22, 55.3, 4.6, 4, { a: "mandorle mandorla" }],
  ["fsecca", 9, "Frutta secca mista", 17, 61, 5, 5.5, { a: "frutta secca mista", pri: 1 }],
  ["nocciole", 9, "Nocciole", 13.8, 64.1, 6.1, 4.7, { a: "nocciole nocciola" }],
  ["arachidi", 9, "Arachidi", 25.8, 49.2, 7.6, 6.8, { a: "arachidi noccioline" }],
  ["burro_arachidi", 9, "Burro di arachidi (100%)", 25, 50, 10, 9, { a: "burro arachidi crema", por: 20 }],
  ["anacardi", 9, "Anacardi", 18.2, 43.9, 27, 7.8, { a: "anacardi", ins: 1, note: "I più ricchi di carboidrati tra la frutta secca." }],
  ["pistacchi", 9, "Pistacchi", 20.2, 45.3, 16.6, 5.9, { a: "pistacchi pistacchio", ins: 1, note: "Più carboidrati di noci e mandorle." }],
  ["macadamia", 9, "Noci macadamia o pecan", 8, 74, 5, 11, { a: "macadamia pecan" }],
  ["lino", 9, "Semi di lino", 18.3, 42.2, 1.6, 3.7, { a: "semi lino", por: 10 }],
  ["zucca_semi", 9, "Semi di zucca", 30, 49, 5, 8.7, { a: "semi zucca", por: 20 }],
  ["chia", 9, "Semi di chia", 16.5, 30.7, 7.7, 3.3, { a: "semi chia", por: 15 }],
  ["girasole", 9, "Semi di girasole", 21, 51, 11, 4.5, { a: "semi girasole", por: 20 }],
  ["sesamo", 9, "Semi di sesamo o tahina", 17.5, 52, 11.8, 7.2, { a: "semi sesamo tahina tahini", por: 15 }],
  // Grassi e condimenti
  ["olio", 10, "Olio EVO", 0, 100, 0, 14.5, { a: "olio extravergine oliva evo", pri: 1, note: "Il grasso principale del piano." }],
  ["olio_semi", 10, "Olio di semi", 0, 100, 0, 11, { a: "olio semi girasole mais arachide", note: "Meglio l'EVO; da evitare nelle fritture." }],
  ["olio_cocco", 10, "Olio di cocco", 0, 100, 0, 87, { a: "olio cocco", note: "Saturo all'85–90%: alza l'LDL più degli altri oli. Non serve." }],
  ["burro", 10, "Burro", 0.9, 81, 0.1, 51, { a: "burro", note: "Ogni tanto: molti grassi saturi." }],
  ["panna", 10, "Panna", 2.3, 35, 3, 22, { a: "panna cucina fresca", por: 30 }],
  ["maionese", 10, "Maionese", 1, 75, 1, 11, { a: "maionese", por: 15, note: "Quella industriale è fatta con oli di semi." }],
  ["pesto", 10, "Pesto", 5, 45, 4, 7, { a: "pesto genovese basilico", por: 30 }],
  ["aceto", 10, "Aceto di vino", 0, 0, 0.6, 0, { a: "aceto vino mele" }],
  ["balsamico", 10, "Aceto balsamico", 0.5, 0, 17, 0, { a: "aceto balsamico glassa", ins: 1, note: "Ha zuccheri: poco." }],
  ["soia_salsa", 10, "Salsa di soia", 8, 0.6, 5, 0.1, { a: "salsa soia" }],
  ["ketchup", 10, "Ketchup", 1.2, 0.1, 25, 0, { a: "ketchup", ins: 2, por: 15, note: "Zucchero." }],
  ["zucchero", 10, "Zucchero", 0, 0, 100, 0, { a: "zucchero bustina", ins: 2, por: 5, note: "Zucchero." }],
  ["miele", 10, "Miele o marmellata", 0.3, 0, 75, 0, { a: "miele marmellata confettura", ins: 2, por: 20, note: "Zucchero." }],
  ["brodo", 10, "Brodo di carne o pollo", 1, 0.5, 0.5, 0.2, { a: "brodo", por: 250 }],
  // Amidi
  ["pane", 11, "Pane bianco", 8.5, 1, 55, 0.2, { a: "pane bianco panino rosetta michetta baguette", pz: 60 }],
  ["pane_int", 11, "Pane integrale o di segale", 9, 2, 45, 0.4, { a: "pane integrale segale nero" }],
  ["grissini", 11, "Grissini, crackers, taralli", 11, 11, 66, 2.5, { a: "grissini crackers cracker taralli gallette", por: 30 }],
  ["fette_bisc", 11, "Fette biscottate", 11, 6, 70, 1.5, { a: "fette biscottate", pz: 10 }],
  ["pasta_cotta", 11, "Pasta cotta", 5, 0.7, 29, 0.1, { a: "pasta spaghetti penne fusilli rigatoni maccheroni tagliatelle", por: 200, pri: 1 }],
  ["pasta_cruda", 11, "Pasta secca (peso crudo)", 12, 1.5, 71, 0.3, { a: "pasta cruda secca" }],
  ["pasta_int", 11, "Pasta integrale cotta", 5.5, 1, 26, 0.2, { a: "pasta integrale", por: 200 }],
  ["riso_cotto", 11, "Riso cotto", 2.7, 0.3, 28, 0.1, { a: "riso bianco basmati", por: 150, pri: 1, note: "Strada B: meglio integrale o basmati, raffreddato, dopo verdure e proteine." }],
  ["riso_int", 11, "Riso integrale cotto", 2.7, 0.9, 21, 0.2, { a: "riso integrale", por: 150 }],
  ["farro", 11, "Farro, orzo o quinoa cotti", 5, 1.2, 21, 0.2, { a: "farro orzo quinoa cereali", por: 150 }],
  ["couscous", 11, "Couscous cotto", 3.8, 0.2, 22, 0, { a: "couscous cous", por: 150 }],
  ["polenta", 11, "Polenta", 2, 0.5, 15, 0.1, { a: "polenta", por: 200 }],
  ["gnocchi", 11, "Gnocchi di patate", 4, 0.5, 31, 0.1, { a: "gnocchi", por: 200 }],
  ["patate", 11, "Patate lesse o al forno", 2, 0.1, 16, 0, { a: "patate patata purè lesse forno", por: 200, note: "Strada B: lesse e raffreddate salgono un po' meno." }],
  ["patate_fritte", 11, "Patatine fritte", 3.4, 15, 35, 2.5, { a: "patatine fritte patate", por: 150, note: "Amido e fritto (oltre 140 °C)." }],
  ["patate_dolci", 11, "Patate dolci", 1.6, 0.1, 17, 0, { a: "patate dolci americane batata", por: 200 }],
  ["mais", 11, "Mais dolce", 3.3, 1.4, 16.5, 0.2, { a: "mais granturco", por: 80 }],
  ["avena", 11, "Fiocchi d'avena", 13, 7, 58, 1.2, { a: "avena fiocchi porridge", por: 40 }],
  ["cereali", 11, "Cereali per la colazione", 7, 2, 80, 0.5, { a: "cereali cornflakes muesli granola", por: 40 }],
  ["piadina", 11, "Piadina", 8, 12, 50, 4, { a: "piadina", pz: 120 }],
  ["focaccia", 11, "Focaccia", 7, 10, 45, 1.5, { a: "focaccia schiacciata", por: 100 }],
  // Legumi
  ["lenticchie", 12, "Lenticchie cotte", 9, 0.4, 12, 0.1, { a: "lenticchie" }],
  ["ceci", 12, "Ceci cotti", 8.9, 2.6, 19.8, 0.3, { a: "ceci" }],
  ["fagioli", 12, "Fagioli cotti", 8.5, 0.5, 16, 0.1, { a: "fagioli borlotti cannellini" }],
  ["hummus", 12, "Hummus", 7.9, 9.6, 8.3, 1.4, { a: "hummus", ins: 1, por: 50 }],
  // Piatti pronti
  ["pizza", 13, "Pizza margherita", 10, 8.5, 31, 3.5, { a: "pizza margherita", pz: 330 }],
  ["pasta_pom", 13, "Pasta al pomodoro", 5, 3.5, 26, 0.6, { a: "pasta pomodoro sugo spaghetti" }],
  ["pasta_ragu", 13, "Pasta al ragù", 7, 5, 24, 1.8, { a: "pasta ragu bolognese" }],
  ["carbonara", 13, "Pasta alla carbonara", 9.5, 11, 24, 4.5, { a: "carbonara amatriciana gricia" }],
  ["lasagne", 13, "Lasagne", 8.5, 8, 15, 4, { a: "lasagne lasagna" }],
  ["risotto", 13, "Risotto", 4, 5, 24, 2.5, { a: "risotto" }],
  ["minestrone", 13, "Minestrone", 2.5, 1.5, 6, 0.3, { a: "minestrone verdure zuppa", ins: 1, note: "Spesso con patate, legumi o pasta." }],
  ["zuppa_legumi", 13, "Zuppa di legumi", 5, 2, 12, 0.4, { a: "zuppa legumi pasta fagioli" }],
  ["cotoletta", 13, "Cotoletta impanata", 22, 16, 12, 5, { a: "cotoletta milanese impanata schnitzel", ins: 1, pq: 1, por: 150, note: "Pane grattugiato e fritto." }],
  ["polpette", 13, "Polpette al sugo", 14, 12, 7, 4.5, { a: "polpette", ins: 1, pq: 1, por: 200, note: "Spesso con pane nell'impasto." }],
  ["parmigiana", 13, "Parmigiana di melanzane", 7, 13, 6, 5, { a: "parmigiana melanzane", ins: 1, pq: 1, por: 250, note: "Melanzane spesso fritte." }],
  ["frittura", 13, "Frittura di pesce", 15, 12, 10, 2, { a: "frittura fritto misto calamari fritti", ins: 1, pq: 1, por: 200, note: "Infarinata e fritta (oltre 140 °C)." }],
  ["sushi", 13, "Sushi (nigiri, uramaki)", 6, 1.5, 28, 0.3, { a: "sushi nigiri uramaki maki hosomaki", pz: 30 }],
  ["poke", 13, "Poke con riso", 9, 5, 18, 1, { a: "poke bowl", por: 400 }],
  ["panino", 13, "Panino imbottito o hamburger completo", 13, 11, 26, 4.5, { a: "panino imbottito toast tramezzino hamburger completo burger", pz: 200 }],
  // Dolci e snack
  ["cioccolato85", 14, "Cioccolato fondente 85%", 11, 46, 17, 28, { a: "cioccolato fondente 85 90", ins: 1, por: 10, note: "Un quadratino a fine pasto." }],
  ["cioccolato70", 14, "Cioccolato fondente 70%", 7.8, 42.6, 35, 24.5, { a: "cioccolato fondente 70", por: 20 }],
  ["cioccolato_latte", 14, "Cioccolato al latte o crema spalmabile", 7, 30, 56, 15, { a: "cioccolato latte nutella crema spalmabile", por: 20 }],
  ["biscotti", 14, "Biscotti", 6.5, 17, 68, 8, { a: "biscotti frollini", pz: 10 }],
  ["cornetto", 14, "Cornetto o brioche", 7.5, 21, 43, 12, { a: "cornetto brioche croissant", pz: 60 }],
  ["torta", 14, "Torta o crostata", 5, 15, 50, 6, { a: "torta crostata ciambella dolce", fetta: 80 }],
  ["gelato", 14, "Gelato", 3.8, 11, 23, 7, { a: "gelato", por: 100 }],
  ["tiramisu", 14, "Tiramisù", 6, 22, 28, 13, { a: "tiramisu", por: 120 }],
  ["patatine", 14, "Patatine in busta", 6.5, 34, 48, 3.5, { a: "patatine busta chips", por: 30, note: "Amido, fritte, grassi raffinati." }],
  ["barretta", 14, "Barretta proteica", 30, 15, 20, 7, { a: "barretta proteica", ins: 1, pq: 1, pz: 50, note: "Spesso con zuccheri e polioli: meglio il cibo vero." }],
  // Bevande (per 100 ml)
  ["caffe", 15, "Caffè o tè", 0.1, 0.2, 0, 0.1, { a: "caffe espresso te tisana americano", pz: 30, note: "Senza latte né zucchero: va bene anche tra i pasti." }],
  ["cappuccino", 15, "Cappuccino o caffellatte", 2.5, 2.7, 3.7, 1.7, { a: "cappuccino caffellatte latte macchiato", ins: 1, pz: 150, note: "Il latte alza l'insulina: mai tra i pasti." }],
  ["vino", 15, "Vino", 0.1, 0, 1, 0, { a: "vino rosso bianco calice", al: 9.5, ins: 1, bic: 125, pz: 125, note: "Poco zucchero, ma l'alcol rallenta la sintesi proteica e peggiora il sonno." }],
  ["prosecco", 15, "Prosecco o spumante", 0.1, 0, 1.5, 0, { a: "prosecco spumante champagne bollicine", al: 9, ins: 1, bic: 125, pz: 125, note: "L'alcol rallenta la sintesi proteica e peggiora il sonno." }],
  ["birra", 15, "Birra", 0.5, 0, 3.6, 0, { a: "birra bionda media piccola", al: 3.9, ins: 2, pz: 330, bic: 200, note: "Maltosio: alza la glicemia. In più l'alcol." }],
  ["superalcolici", 15, "Superalcolici", 0, 0, 0, 0, { a: "superalcolici whisky gin vodka rum grappa amaro", al: 33, ins: 1, pz: 40, note: "Niente zucchero, ma l'alcol rallenta la sintesi proteica e il recupero." }],
  ["spritz", 15, "Spritz o cocktail", 0.1, 0, 8, 0, { a: "spritz aperol cocktail negroni", al: 7, ins: 2, pz: 200, note: "Zuccheri e alcol." }],
  ["succo", 15, "Succo di frutta o spremuta", 0.7, 0.2, 10.2, 0, { a: "succo frutta spremuta arancia", ins: 2, note: "Lo zucchero della frutta senza le fibre." }],
  ["bibita", 15, "Bibita zuccherata", 0, 0, 10.6, 0, { a: "bibita cola aranciata the freddo zuccherata", ins: 2, pz: 330, note: "Zucchero." }],
  ["bibita_zero", 15, "Bibita senza zucchero", 0, 0, 0, 0, { a: "bibita zero light senza zucchero", pz: 330 }],
  ["latte_soia", 15, "Bevanda di soia senza zucchero", 3.3, 1.8, 0.5, 0.3, { a: "latte soia bevanda vegetale", pq: 1 }]
];

/* ---------- Costruzione ---------- */
(function () {
  DB.forEach(function (r) {
    var G = GROUPS[r[1]], o = r[7] || {}, F = FOOD[r[0]];
    if (!F) F = FOOD[r[0]] = { n: r[2], v: [r[3], r[4], r[5], r[6]], cat: G.cat };
    F.gr = r[1];
    ["ins", "pq", "por", "fetta", "man", "bic"].forEach(function (p) { if (F[p] == null) F[p] = o[p] != null ? o[p] : G[p]; });
    ["a", "pz", "al", "pri"].forEach(function (p) { if (o[p] != null) F[p] = o[p]; });
    F.note = o.note || G.note || "";
  });
})();

/* ---------- Giudizi ---------- */
var INS_T = ["Pax", "Con misura", "Fuori Pax"], INS_C = ["green", "yellow", "red"], INS_TAG = ["ok", "warn", "bad"];
var PROT_T = ["poche proteine", "proteine discrete", "buone proteine", "ottime proteine"];
// Proteine complete (carne, pesce, uova, latticini, soia): ottime da 12 g per 100 g. Vegetali: buone da 15 g.
function protLevel(p, pq) { return pq ? (p >= 12 ? 3 : p >= 5 ? 2 : 0) : (p >= 15 ? 2 : p >= 7 ? 1 : 0); }
// Per gli alimenti scritti da te: il giudizio sull'insulina viene dai carboidrati dell'etichetta.
function insFromCarbs(c) { return c <= 5 ? 0 : c <= 15 ? 1 : 2; }

// Tutto quello che serve di un alimento, di base ("b:chiave") o tuo ("u:id").
function foodInfo(key) {
  if (!key) return null;
  if (key.indexOf("u:") === 0) {
    var f = (state.food.foods || []).filter(function (x) { return x.id === key.slice(2); })[0];
    if (!f) return null;
    return { key: key, n: f.n, per: { p: f.p, g: f.g, c: f.c, k: f.k }, ins: insFromCarbs(f.c), prot: protLevel(f.p, 0), note: "Valutato dai valori dell'etichetta.",
      por: f.por || 100, pz: f.por || null, mine: 1 };
  }
  var F = FOOD[key.slice(2)];
  if (!F) return null;
  var v = F.v;
  return { key: key, n: F.n, per: { p: v[0], g: v[1], c: v[2], k: 4 * v[0] + 9 * v[1] + 4 * v[2] + 7 * (F.al || 0) }, s: v[3], ins: F.ins, prot: protLevel(v[0], F.pq), note: F.note,
    por: F.por, pz: F.pz || null, fetta: F.fetta, man: F.man, bic: F.bic, gr: F.gr, al: F.al || 0 };
}
function scaleM(per, q) { return { p: per.p * q / 100, g: per.g * q / 100, c: per.c * q / 100, k: per.k * q / 100 }; }

/* ---------- Ricerca ---------- */
function normTxt(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’`]/g, " ")
    .replace(/(\d),(\d)/g, "$1.$2").replace(/[^a-z0-9.\/\s]/g, " ").replace(/\s+/g, " ").trim();
}
// Singolare e plurale: pollo e polli, uovo e uova, mela e mele hanno la stessa radice.
function stemT(t) { return t.length > 4 ? t.replace(/[aeiou]$/, "") : t; }
var STOP = {};
"o di del della dello dei degli delle d con al alla allo ai alle agli il lo la i gli le l in e ed per a da su sul sulla un uno una un po poco circa tipo come cotto cotta cotti cotte crudo cruda".split(" ").forEach(function (w) { STOP[w] = 1; });
// "cotto" e "crudo" restano: servono a scegliere tra la versione cruda e quella cotta.
var KEEP = { cotto: 1, cotta: 1, cotti: 1, cotte: 1, crudo: 1, cruda: 1, crudi: 1, crude: 1 };
function toks(s, keep) { return normTxt(s).split(" ").filter(function (t) { return t && (!STOP[t] || (keep && KEEP[t])) && !/^\d/.test(t); }).map(stemT); }
var foodIndex = null;
function buildIndex() {
  foodIndex = [];
  Object.keys(FOOD).forEach(function (k) {
    var F = FOOD[k];
    foodIndex.push({ key: "b:" + k, main: toks(F.n.split(/[(,]/)[0], 1), all: toks(F.n + " " + (F.a || ""), 1), pri: F.pri || 0, len: F.n.length });
  });
  (state.food.foods || []).forEach(function (f) { foodIndex.push({ key: "u:" + f.id, main: toks(f.n, 1), all: toks(f.n, 1), pri: 1, len: f.n.length }); });
}
// Gli alimenti che somigliano di più al testo, dal migliore.
function findFoods(text, max) {
  if (!foodIndex) buildIndex();
  var q = toks(text, 1);
  if (!q.length) return [];
  var out = [];
  foodIndex.forEach(function (e) {
    var s = 0, hit = 0;
    q.forEach(function (t) {
      if (e.main.indexOf(t) >= 0) { s += 3; hit++; }
      else if (e.all.indexOf(t) >= 0) { s += 2; hit++; }
      else if (t.length >= 3 && e.all.some(function (x) { return x.indexOf(t) === 0 || (x.length >= 4 && t.indexOf(x) === 0); })) { s += 1; hit++; }
    });
    if (!hit) return;
    s -= (q.length - hit) * 2;
    if (e.main[0] === q[0]) s += 0.5;
    out.push({ key: e.key, s: s, pri: e.pri, len: e.len });
  });
  out.sort(function (a, b) { return b.s - a.s || b.pri - a.pri || a.len - b.len; });
  return out.slice(0, max || 8).map(function (x) { return x.key; });
}

/* ---------- Quantità scritte a parole ---------- */
var NUMW = { un: 1, uno: 1, una: 1, mezzo: 0.5, mezza: 0.5, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
  dodici: 12, quindici: 15, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, cento: 100, centocinquanta: 150,
  duecento: 200, duecentocinquanta: 250, trecento: 300, quattrocento: 400, cinquecento: 500 };
// Unità: grammi fissi, oppure presi dall'alimento (una fetta di pane, un bicchiere di vino).
var UNITS = [
  [/^(g|gr|grammi|grammo|grm)$/, 1], [/^(kg|chili|chilo|kili)$/, 1000], [/^(hg|etto|etti)$/, 100], [/^ml$/, 1], [/^cl$/, 10], [/^(l|litro|litri)$/, 1000],
  [/^cucchia(io|i)$/, 10], [/^cucchiain[oi]$/, 4], [/^fett[ae]$/, function (F) { return F.fetta || 25; }], [/^tazzin[ae]$/, 30], [/^tazz[ae]$/, 200],
  [/^(bicchier[ei]|calic[ei])$/, function (F) { return F.bic || 150; }], [/^(bottigli[ae]|lattin[ae])$/, 330], [/^(scatolett[ae]|scatol[ae])$/, function (F) { return F.pz || 80; }],
  [/^vasett[oi]$/, 125], [/^(porzion[ei]|piatt[oi])$/, function (F) { return F.por || 100; }], [/^manciat[ae]$/, function (F) { return F.man || 30; }],
  [/^(pezz[oi]|fettin[ae])$/, function (F) { return F.pz || F.por || 100; }]
];
function unitOf(t) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i][0].test(t)) return UNITS[i][1]; return null; }

// Un pezzo di testo come "200 g di pollo", "2 uova", "un bicchiere di vino", "pane 50".
function parseChunk(txt) {
  var raw = normTxt(txt).split(" "), n = null, unit = null, words = [];
  raw.forEach(function (t) {
    if (!t) return;
    var m = t.match(/^(\d+(?:\.\d+)?)(g|gr|kg|ml|hg|cl)?$/);
    if (m && n === null) { n = Number(m[1]); if (m[2]) unit = unitOf(m[2]); return; }
    if (/^\d+\/\d+$/.test(t) && n === null) { var f = t.split("/"); n = Number(f[0]) / Number(f[1]); return; }
    if (NUMW[t] != null && n === null) { n = NUMW[t]; return; }
    var u = unitOf(t);
    if (u && unit === null) { unit = u; return; }
    words.push(t);
  });
  return { n: n, unit: unit, q: words.join(" ") };
}
// I grammi, dato l'alimento riconosciuto. Senza numero né unità: la porzione tipica (est: stimata).
function gramsFor(p, F) {
  if (p.unit !== null) { var size = typeof p.unit === "function" ? p.unit(F) : p.unit; return { g: (p.n == null ? 1 : p.n) * size }; }
  if (p.n !== null) {
    if (F.pz && p.n < 20) return { g: p.n * F.pz };
    if (p.n >= 10) return { g: p.n };
    return { g: p.n * (F.por || 100), est: 1 };
  }
  return { g: F.pz || F.por || 100, est: 1 };
}
// Tutto il testo: si divide in pezzi su virgole, "e", "più", a capo. Per ogni pezzo l'alimento migliore e i grammi.
function parseMeal(text) {
  var parts = String(text || "").replace(/(\d),(\d)/g, "$1.$2").split(/[,;\n+]|\s+(?:e|ed|più|piu|poi|con)\s+/i).map(function (s) { return s.trim(); }).filter(Boolean);
  return parts.map(function (t) {
    var p = parseChunk(t), keys = p.q ? findFoods(p.q, 6) : [];
    if (!keys.length) return { t: t, ok: false };
    var F = foodInfo(keys[0]), g = gramsFor(p, F);
    return { t: t, ok: true, key: keys[0], alt: keys, q: Math.round(g.g), est: g.est || 0 };
  });
}
