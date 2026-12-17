# Scrivania

Un assistente per mettere ordine nei file, con una regola semplice: **non cambia niente senza la tua approvazione, e conserva una copia di ogni versione.**

> Versione 0.3.1-alpha, solo per provare. Non usarla su dati insostituibili senza un'altra copia.

## Le regole

1. **Nessuna modifica senza approvazione.** Aggiungere, modificare, spostare o eliminare un file crea una *proposta*. Succede qualcosa solo quando premi Approva su quella proposta esatta. Se la proposta viene alterata dopo che l'hai vista, l'approvazione non vale.
2. **Copia di ogni versione.** Prima di ogni modifica, spostamento, sovrascrittura o eliminazione, la versione attuale viene copiata e riletta per verificarla. Se la copia non riesce, l'operazione si ferma e il file resta com'è.
3. **Ritorno indietro.** Dalla scheda Versioni puoi ripristinare qualsiasi copia. Anche il ripristino è una proposta da approvare, e conserva ciò che sostituisce.
4. **Conservazione da 1 giorno a 1 anno.** Scegli per quanto tenere le copie (1 giorno, 1 settimana, 1 mese, 3 mesi, 6 mesi, 1 anno, oppure un numero di giorni da 1 a 365). Le copie scadute sono l'unica cosa che il programma elimina da solo, mai i tuoi file. Prima di accorciare il periodo vedi quante copie verrebbero tolte.
5. **Registro.** Ogni proposta, approvazione, copia ed esecuzione è registrata con data e ora.

## Come si prova

**Sul telefono o sul computer, dal browser:** apri l'indirizzo della versione online (vedi *Releases* o la sezione Pages del repository) e scegli "Installa app" / "Aggiungi a schermata Home".

**Sul computer, senza internet:** scarica `scrivania-0.3.1-alpha-web.zip` dalle *Releases*, estrai, doppio clic su `avvia.bat` (serve [Node.js](https://nodejs.org)). Da riga di comando: `npm start`.

Alla prima apertura scegli dove lavora:
- **Spazio dell'app**: archivio privato nel browser, funziona ovunque, senza rischi per i tuoi file.
- **Cartella del computer** (Chrome/Edge su PC): lavora su file veri. Usa una cartella di prova.

## App native (per provare sui dispositivi)

Stesso codice dell'app web, dentro un involucro nativo. Sono versioni di prova, non firmate.

- **Windows** (`scrivania-windows-0.3.1-alpha.zip`, circa 3 MB): estrai e avvia `scrivania.exe`. Usa WebView2 (già presente su Windows 10/11 aggiornati). Funziona su una cartella vera del computer e ha l'opzione **Sempre in primo piano** nel menu. Windows può mostrare un avviso SmartScreen perché l'app non è firmata: "Ulteriori informazioni → Esegui comunque".
- **Android** (`scrivania-android-prova.apk`): copialo sul telefono e aprilo; Android chiederà di consentire l'installazione da questa fonte. Lavora nello spazio privato dell'app (niente scelta di cartelle: il WebView non la supporta) e il pulsante "Scarica" apre il menu Condividi. L'APK è costruito da GitHub Actions (workflow *App Android*).

Come si costruiscono: `nativo/windows` (Tauri, `npm run build`) e `nativo/android` (Capacitor + Gradle); entrambi incorporano la cartella `www/` generata da `node tools/prepara-www.mjs`.

## Cosa fa la 0.3.1-alpha

- Trascini o scegli file: finiscono in `Inbox` come proposte da approvare.
- "Controlla Inbox" propone dove spostarli, con regole per estensione e il motivo mostrato. Per i file sconosciuti chiede a te tra alcune opzioni.
- Navigazione file, modifica dei file di testo, scarica, sposta, elimina: tutto via proposta.
- Mascotte pixel che si ferma da sola dopo 2 minuti senza interazioni.
- **Pulsante sempre visibile**: un'icona trascinabile ovunque oppure una barra sul bordo (scorri verso l'interno per aprire il menu, trascinala per spostarla o cambiare lato). La posizione si ricorda. Dentro il menu scegli tra icona e barra e puoi rimetterla al posto.

## Limiti noti

- Le app native sono involucri dell'app web: niente firma, niente aggiornamenti automatici. Il pulsante resta dentro la finestra dell'app: su Windows puoi tenere la finestra sempre in primo piano, ma non c'è ancora una bolla sopra altre app (su Android richiederebbe un permesso e codice nativo dedicato).
- Android: niente scelta di cartelle del telefono (il WebView non la offre), solo lo spazio privato dell'app; la condivisione verso Scrivania da altre app non è ancora collegata nella versione nativa.
- La modalità "cartella del computer" e la condivisione da altre app Android (`Condividi → Scrivania`) non sono state provate su dispositivi reali.
- Le copie stanno in una cartella nascosta `.scrivania` dentro l'archivio scelto: se la elimini a mano, le copie sono perse.
- La garanzia di approvazione è architetturale (un solo punto del codice può scrivere, verificato dai test), non un blocco del sistema operativo: un altro programma sul tuo computer può comunque toccare quei file.
- Sul telefono l'archivio è lo spazio privato del browser; se cancelli i dati del sito, si cancella anche quello.

## Sviluppo

```
npm test      # 25 test: approvazione, versioni, conservazione, percorsi, invarianti
npm start     # http://localhost:8040
npm run icone # rigenera le icone
```

JS puro, nessuna dipendenza, nessuna build. Vedi `CLAUDE.md` per le regole di progetto.
