import { createClient } from "@supabase/supabase-js";

// URL e chiave "publishable" sono pubblici per progettazione: i dati sono protetti
// dall'accesso con password e dalle regole in supabase/schema.sql.
// Qui non vanno mai messe la password, la chiave "secret" o la "service_role".
const url = import.meta.env.VITE_SUPABASE_URL || "https://tuucqwclxdlaomukxlvj.supabase.co";
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_pH0xSreorpbhyzR7PqfSGQ_mjGP_rx2";

export const supabase = publishableKey ? createClient(url, publishableKey) : null;

// Supabase accetta solo email o telefono: il nome utente viene completato con questo dominio.
// Gli utenti si creano dalla dashboard con l'indirizzo nomeutente@dominio.
const LOGIN_DOMAIN = "jackpinna-boop.github.io";

export function usernameToEmail(username: string) {
  const name = username.trim().toLowerCase();
  return name.includes("@") ? name : `${name}@${LOGIN_DOMAIN}`;
}
