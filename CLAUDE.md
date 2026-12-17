# Scrivania

Web app (PWA) in JS puro, senza dipendenze né build. Test: `npm test` (Node 24). Avvio: `npm start` → http://localhost:8040.

## Regola che non si tocca
Il programma non crea, modifica, sposta o elimina file dell'utente senza approvazione esplicita, e prima di ogni cambiamento copia e verifica la versione attuale (rollback configurabile 1–365 giorni).

- Solo `src/core/cancello.js` scrive o elimina file fuori da `.scrivania/`, e solo in `approva()`.
- Gli altri moduli usano `ArchivioInterno` (scrive solo in `.scrivania/`).
- L'interfaccia (`src/ui/`) non importa mai `storage/`, tranne `apertura.js` che crea l'archivio.
- Ogni nuova operazione = un nuovo `tipo` in `proposte.js` + un `case` in `Cancello.#esegui`, con copia della versione prima di mutare e verifica dopo.
- L'unica eliminazione automatica ammessa è la potatura delle copie scadute (`Versioni.pota`).
- `test/invarianti.test.mjs` fa rispettare queste regole: se fallisce, non aggirarlo.

## Struttura
`src/core` (logica, nessun accesso al browser) · `src/storage` (archivio in memoria e su File System Access/OPFS) · `src/ui` (interfaccia e mascotte) · `sw.js` (offline + condivisione Android) · `tools/` (serve.mjs, icone.mjs).
Se aggiungi un file a `src/`, aggiungilo anche alla lista in `sw.js` (lo verifica un test).

## Documenti personali
`SPEC-*.md` e `AUTOAPPRENDIMENTO-*.md` sono in `.gitignore` (nomi di progetti e percorsi personali): non pubblicarli.
