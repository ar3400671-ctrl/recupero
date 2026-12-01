# Recupero

Webapp personale per il controllo del recupero al mattino: HRV misurata con una fascia cardio Bluetooth (rMSSD su 1 minuto), FC a riposo, sonno, Body Battery, tendini, salto verticale e carico delle sedute. Mostra un semaforo verde, giallo o rosso e l'andamento delle ultime settimane.

In alto cinque schede: Dati, Allenamento, Cibo, Grafici, Altro. Dati è una sola schermata: il semaforo e una casella per ogni dato del mattino. Allenamento mostra la settimana in alto e, per ogni giorno, la mattina (routine, 4x4, circuito) e la seduta della sera (Upper A e B, Lower A e B, reformer il giovedì), con lo schema riscaldamento, push-1, pull-1, push-2, pull-2, abs, specific, mobilità. Gli esercizi si cambiano toccandone il nome; accanto si scrivono i kg, con il carico dell'ultima volta in grigio.

La scheda Cibo propone ogni settimana un menu a rotazione, mostra la sera i pasti del giorno dopo con cosa preparare, calcola la lista della spesa e conta proteine, grassi e carboidrati dei pasti segnati. Gli alimenti fuori dal piano si aggiungono a mano o leggendo il testo dell'etichetta.

- Un solo file, `index.html`, senza dipendenze esterne.
- I dati restano nel browser del telefono (localStorage). Il backup si invia via mail come file `.md`.
- Su iPhone il Web Bluetooth funziona in Bluefy, non in Safari.
- Aggiungendo `#demo` all'indirizzo si prova con una fascia simulata e tempi accorciati.

Non è un dispositivo medico.
