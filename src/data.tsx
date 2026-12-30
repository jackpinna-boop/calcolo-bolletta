import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { destroySession, markLogin, sessionTimeLeft, supabase, usernameToEmail } from "./supabase";
import type { Bill, BillInput, Reading, Utility } from "./model";

type Status = "off" | "loading" | "signed-out" | "signed-in";
export type BillRow = BillInput & { utility: Utility; period_label: string; bill_date: string };
export type ReadingRow = Omit<Reading, "id" | "general_reading"> & Partial<Pick<Reading, "general_reading">>;
/** Esito di una scrittura: messaggio d'errore, oppure id della riga scritta. */
type Result = { error: string; id?: string };

type DataValue = {
  status: Status;
  /** Vero dopo un'uscita automatica per tempo scaduto, fino al nuovo accesso. */
  sessionExpired: boolean;
  bills: Bill[];
  readings: Reading[];
  billsError: string;
  readingsError: string;
  reload: () => Promise<void>;
  signIn: (username: string, password: string) => Promise<string>;
  signOut: () => void;
  saveBill: (row: BillRow, id?: string) => Promise<Result>;
  saveReading: (row: ReadingRow, id?: string) => Promise<Result>;
  remove: (table: Table, id: string) => Promise<string>;
};
type Table = "bollette" | "rilevazioni";

const DataContext = createContext<DataValue | null>(null);

export function useData() {
  const value = useContext(DataContext);
  if (!value) throw new Error("useData va usato dentro DataProvider");
  return value;
}

function describeError(error: { message: string; code?: string; status?: number }) {
  if (error.code === "invalid_credentials") return "Nome utente o password non corretti.";
  if (["PGRST204", "PGRST205", "42P01"].includes(error.code ?? ""))
    return "La tabella su Supabase manca o va aggiornata: esegui lo script supabase/rilevazioni.sql nel SQL Editor, poi riprova.";
  if (error.status === 429) return "Troppi tentativi: riprova tra qualche minuto.";
  if (/fetch|network|load failed/i.test(error.message))
    return "I dati non sono raggiungibili. Controlla la connessione; se funziona, il progetto Supabase potrebbe essere in pausa.";
  return "Operazione non riuscita: " + error.message;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [billsError, setBillsError] = useState("");
  const [readingsError, setReadingsError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const currentUser = useRef<string | null>(null);

  const endSession = useCallback((expired: boolean) => {
    currentUser.current = null;
    setUserId(null);
    setSessionExpired(expired);
    void destroySession().catch(() => {});
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setReady(true);
      if (session && !sessionTimeLeft()) {
        // Fuori dalla callback: qui dentro il client Supabase è bloccato in attesa.
        setTimeout(() => { if (!sessionTimeLeft()) endSession(true); }, 0);
        return;
      }
      currentUser.current = session?.user.id ?? null;
      setUserId(currentUser.current);
      if (session) setSessionExpired(false);
    });
    return () => data.subscription.unsubscribe();
  }, [endSession]);

  useEffect(() => {
    if (!userId) return;
    let timer = 0;
    const check = () => {
      clearTimeout(timer);
      const left = sessionTimeLeft();
      if (left) timer = window.setTimeout(check, left);
      else endSession(true);
    };
    // Solo al ritorno: l'evento arriva anche alla chiusura, quando la revoca verrebbe interrotta.
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    check();
    // Con il computer in sospensione il timer si ferma: si ricontrolla quando la pagina torna visibile.
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, [userId, endSession]);

  const reload = useCallback(async () => {
    if (!supabase) return;
    const requestedBy = currentUser.current;
    const [billsResult, readingsResult] = await Promise.all([
      supabase.from("bollette").select("*").order("bill_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("rilevazioni").select("*").order("reading_date", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    // Nel frattempo l'utente può essere uscito: in quel caso la risposta non va mostrata.
    if (requestedBy !== currentUser.current) return;
    setBillsError(billsResult.error ? describeError(billsResult.error) : "");
    if (!billsResult.error) setBills(billsResult.data as Bill[]);
    setReadingsError(readingsResult.error ? describeError(readingsResult.error) : "");
    if (!readingsResult.error) setReadings(readingsResult.data as Reading[]);
  }, []);

  useEffect(() => {
    setBills([]);
    setReadings([]);
    setBillsError("");
    setReadingsError("");
    if (userId) void reload();
  }, [userId, reload]);

  const write = async (table: Table, row: BillRow | ReadingRow, id?: string): Promise<Result> => {
    if (!supabase) return { error: "Archivio non configurato." };
    if (!sessionTimeLeft()) { endSession(true); return { error: "Sessione scaduta: accedi di nuovo." }; }
    // Il client non conosce i tipi delle tabelle: li garantiscono saveBill e saveReading.
    const values: any = row;
    const query = id ? supabase.from(table).update(values).eq("id", id) : supabase.from(table).insert(values);
    const { data, error } = await query.select("id");
    if (error) return { error: describeError(error) };
    if (!data.length) return { error: "Questa voce non è più in archivio: salvala come nuova." };
    await reload();
    return { error: "", id: data[0].id as string };
  };

  const value: DataValue = {
    status: !supabase ? "off" : !ready ? "loading" : userId ? "signed-in" : "signed-out",
    sessionExpired, bills, readings, billsError, readingsError, reload,
    signIn: async (username, password) => {
      if (!supabase) return "Archivio non configurato.";
      markLogin(); // Prima della richiesta: l'evento di accesso arriva prima della risposta.
      const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
      return error ? describeError(error) : "";
    },
    signOut: () => endSession(false),
    saveBill: (row, id) => write("bollette", row, id),
    saveReading: (row, id) => write("rilevazioni", row, id),
    remove: async (table, id) => {
      if (!supabase) return "Archivio non configurato.";
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) return describeError(error);
      await reload();
      return "";
    },
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
