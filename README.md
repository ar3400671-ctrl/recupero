# Recupero

Tre pagine personali, separate ma collegate, allo stesso indirizzo:

- **Dati** (`index.html`): il semaforo del mattino e una casella per ogni dato (HRV misurata con una fascia cardio Bluetooth, rMSSD su 1 minuto; FC a riposo, sonno, Body Battery, tendini, come stai, salto). Sotto, l'andamento delle ultime settimane, il backup e le impostazioni. Con la Polar H10, durante la misura si vede l'ECG in diretta e dopo il tracciato del minuto registrato, con i battiti contati dalla fascia e in rosso gli intervalli scartati (`ecg.js`).
- **Allenamento** (`allenamento.html`): la settimana in alto e, per ogni giorno, la mattina (routine, 4x4, circuito) e la seduta della sera (Upper A e B, Lower A e B, reformer il giovedì), con lo schema riscaldamento, push-1, pull-1, push-2, pull-2, abs, specific, mobilità. Gli esercizi si cambiano toccandone il nome; accanto si scrivono i kg, con il carico dell'ultima volta in grigio. Il cronometro Inizia/Fine scrive i minuti della seduta.
- **Cibo** (`cibo.html`): il menu a rotazione della settimana, i pasti del giorno dopo con cosa preparare, la lista della spesa e le macro dei pasti segnati. Un pasto diverso dal piano si segna alimento per alimento, con i grammi, scrivendo o dettando ("200 g di pollo, 2 uova, una fetta di pane"). Il database `alimenti.js` (circa 220 alimenti, valori per 100 g da tabelle CREA e USDA) dà per ognuno un giudizio sull'insulina (Pax, con misura, fuori Pax) e sulle proteine. Gli alimenti che mancano si aggiungono a mano o leggendo il testo dell'etichetta.

Il codice comune (memoria, date, semaforo, programma di allenamento, pasti del piano) è in `core.js`, gli stili in `app.css`. Quando cambiano, si alza il numero `?v=` nei collegamenti delle pagine, per la cache di GitHub Pages. Nessuna dipendenza esterna.

- I dati restano nel browser del telefono (localStorage), condivisi dalle tre pagine se le apri nello stesso browser. Una pagina che torna in primo piano rilegge la memoria, così due pagine aperte non si sovrascrivono.
- Il backup si invia via mail come file `.md` e contiene i dati di tutte e tre. Il tracciato ECG no: resta nel telefono, gli ultimi 7 giorni, sotto una chiave sua (`recupero-ecg`).
- L'ECG arriva dal servizio Bluetooth PMD di Polar (130 Hz, microvolt), protocollo dal documento `online_measurement.pdf` di polar-ble-sdk. L'rMSSD resta calcolato sugli intervalli RR della fascia.
- Su iPhone il Web Bluetooth funziona in Bluefy, non in Safari: le tre pagine vanno aperte in Bluefy.
- Aggiungendo `#demo` all'indirizzo si prova con una fascia simulata e tempi accorciati.

Non è un dispositivo medico.
