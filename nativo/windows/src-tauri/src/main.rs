// Nasconde la finestra nera del terminale nella versione finale su Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Tutta la logica sta nell'app web incorporata (cartella www/ del repo):
// qui c'è solo la finestra nativa. Nessun comando che tocchi i file dell'utente.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("errore nell'avvio di Scrivania");
}
