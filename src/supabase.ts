import { createClient } from "@supabase/supabase-js";

// URL e chiave "publishable" sono pubblici per progettazione: i dati sono protetti
// dall'accesso con password e dalle regole in supabase/schema.sql.
// Qui non vanno mai messe la password, la chiave "secret" o la "service_role".
const url = import.meta.env.VITE_SUPABASE_URL || "https://tuucqwclxdlaomukxlvj.supabase.co";
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_pH0xSreorpbhyzR7PqfSGQ_mjGP_rx2";

export const supabase = publishableKey ? createClient(url, publishableKey) : null;

// La sessione dura al massimo un'ora dall'accesso, anche se l'app resta in uso o il browser viene riaperto.
const SESSION_MS = 60 * 60 * 1000;
const LOGIN_AT_KEY = "calcolo-bolletta-login-at";

export function markLogin() {
  localStorage.setItem(LOGIN_AT_KEY, String(Date.now()));
}

/** Millisecondi rimasti alla sessione; 0 se è scaduta o se non si sa quando è iniziata. */
export function sessionTimeLeft() {
  const elapsed = Date.now() - Number(localStorage.getItem(LOGIN_AT_KEY) ?? NaN);
  return elapsed >= 0 && elapsed < SESSION_MS ? SESSION_MS - elapsed : 0;
}

/** Cancella la sessione dal browser, anche senza connessione, e la revoca su Supabase. */
export async function destroySession() {
  localStorage.removeItem(LOGIN_AT_KEY);
  await supabase?.auth.signOut({ scope: "local" });
}

// Supabase accetta solo email o telefono: il nome utente viene completato con questo dominio.
// Gli utenti si creano dalla dashboard con l'indirizzo nomeutente@dominio.
const LOGIN_DOMAIN = "jackpinna-boop.github.io";

export function usernameToEmail(username: string) {
  const name = username.trim().toLowerCase();
  return name.includes("@") ? name : `${name}@${LOGIN_DOMAIN}`;
}
