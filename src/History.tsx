import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase, usernameToEmail } from "./supabase";
import "./history.css";

export type Utility = "luce" | "acqua";

export type BillInput = {
  previous_reading: number;
  current_reading: number;
  total_consumption: number;
  total_amount: number;
  fixed_fee: number;
  power_fee: number;
};

export type Bill = BillInput & {
  id: string;
  utility: Utility;
  period_label: string;
  bill_date: string;
  method1_one: number;
  method1_two: number;
  method2_one: number;
  method2_two: number;
};

type Status = "off" | "loading" | "signed-out" | "signed-in";

type HistoryValue = {
  status: Status;
  bills: Bill[];
  loadError: string;
  opened: Bill | null;
  open: (bill: Bill) => void;
  close: () => void;
  reload: () => Promise<void>;
};

const HistoryContext = createContext<HistoryValue | null>(null);

export function useHistory() {
  const value = useContext(HistoryContext);
  if (!value) throw new Error("useHistory va usato dentro HistoryProvider");
  return value;
}

/** Scrive un numero del database come lo scriverebbe l'utente: virgola decimale, nessun punto. */
export function toField(value: number) {
  return String(value).replace(".", ",");
}

function describeError(error: { message: string; code?: string; status?: number }) {
  if (error.code === "invalid_credentials") return "Nome utente o password non corretti.";
  if (error.status === 429) return "Troppi tentativi: riprova tra qualche minuto.";
  if (/fetch|network|load failed/i.test(error.message))
    return "Lo storico non è raggiungibile. Controlla la connessione; se funziona, il progetto Supabase potrebbe essere in pausa.";
  return "Operazione non riuscita: " + error.message;
}

function euro(value: number) {
  return "€ " + new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatDate(isoDate: string) {
  return isoDate.split("-").reverse().join("/");
}

function today() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

export function HistoryProvider({ onOpen, children }: { onOpen: (utility: Utility) => void; children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loadError, setLoadError] = useState("");
  const [opened, setOpened] = useState<Bill | null>(null);
  const currentUser = useRef<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      currentUser.current = session?.user.id ?? null;
      setUserId(currentUser.current);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const reload = useCallback(async () => {
    if (!supabase) return;
    const requestedBy = currentUser.current;
    const { data, error } = await supabase.from("bollette").select("*")
      .order("bill_date", { ascending: false }).order("created_at", { ascending: false });
    // Nel frattempo l'utente può essere uscito: in quel caso la risposta non va mostrata.
    if (requestedBy !== currentUser.current) return;
    if (error) return setLoadError(describeError(error));
    setLoadError("");
    setBills(data as Bill[]);
  }, []);

  useEffect(() => {
    setBills([]);
    setOpened(null);
    setLoadError("");
    if (userId) void reload();
  }, [userId, reload]);

  const status: Status = !supabase ? "off" : !ready ? "loading" : userId ? "signed-in" : "signed-out";

  return <HistoryContext.Provider value={{
    status, bills, loadError, opened, reload,
    open: (bill) => { setOpened(bill); onOpen(bill.utility); },
    close: () => setOpened(null),
  }}>{children}</HistoryContext.Provider>;
}

export function PrivacyBadge() {
  const { status } = useHistory();
  return <div className="privacy"><i />{status === "signed-in" ? "Storico nel tuo account" : "I dati restano sul dispositivo"}</div>;
}

/** Salva nello storico la bolletta calcolata; `input` è null finché i dati non sono completi. */
export function SaveToHistory({ utility, input }: { utility: Utility; input: BillInput | null }) {
  const { status, opened, close, reload } = useHistory();
  const editing = opened?.utility === utility ? opened : null;
  const [period, setPeriod] = useState("");
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    if (!editing) return;
    setPeriod(editing.period_label);
    setDate(editing.bill_date);
    setMessage(null);
  }, [editing]);

  if (status !== "signed-in") return null;

  const canSave = !!input && !!period.trim() && !!date && !busy;

  const save = async (id?: string) => {
    if (!supabase || !input || !canSave) return;
    setBusy(true);
    setMessage(null);
    const row = { ...input, utility, period_label: period.trim(), bill_date: date };
    const query = id ? supabase.from("bollette").update(row).eq("id", id) : supabase.from("bollette").insert(row);
    const { data, error } = await query.select("id");
    setBusy(false);
    if (error) return setMessage({ text: describeError(error), error: true });
    if (!data.length) return setMessage({ text: "Questa bolletta non è più nello storico: salvala come nuova.", error: true });
    setMessage({ text: id ? "Bolletta aggiornata nello storico." : "Bolletta salvata nello storico.", error: false });
    // Il periodo vuoto evita di salvare due volte la stessa bolletta.
    setPeriod("");
    setDate(today());
    close();
    await reload();
  };

  return <section className="history-save">
    <strong>{editing ? "Stai modificando: " + editing.period_label : "Salva nello storico"}</strong>
    <div className="history-fields">
      <label>Periodo<input value={period} maxLength={80} placeholder="es. Gen–Feb 2027" onChange={(e) => setPeriod(e.target.value)} /></label>
      <label>Data bolletta<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
    </div>
    <div className="history-buttons">
      {editing && <button type="button" className="primary" disabled={!canSave} onClick={() => save(editing.id)}>Aggiorna</button>}
      <button type="button" className={editing ? "" : "primary"} disabled={!canSave} onClick={() => save()}>{editing ? "Salva come nuova" : "Salva nello storico"}</button>
      {editing && <button type="button" onClick={() => { setPeriod(""); setDate(today()); close(); }}>Annulla modifica</button>}
    </div>
    {!input && <p className="hint">Completa i dati della bolletta per poterla salvare.</p>}
    {message && <p className={message.error ? "error" : "saved"} role="status">{message.text}</p>}
  </section>;
}

function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const result = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    setBusy(false);
    if (result.error) setError(describeError(result.error));
  };

  return <form className="history-login" onSubmit={submit}>
    <p>Accedi per salvare le bollette e ritrovarle su ogni dispositivo. Il calcolo funziona anche senza accesso.</p>
    <div className="history-fields">
      <label>Nome utente<input required autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    </div>
    <div className="history-buttons"><button className="primary" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button></div>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}

function BillRow({ bill }: { bill: Bill }) {
  const { open, opened, close, reload } = useHistory();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const consumption = Math.round((bill.current_reading - bill.previous_reading) * 1000) / 1000;
  const unit = bill.utility === "luce" ? "kWh" : "m³";

  const remove = async () => {
    if (!supabase) return;
    setBusy(true);
    const result = await supabase.from("bollette").delete().eq("id", bill.id);
    setBusy(false);
    if (result.error) return setError(describeError(result.error));
    if (opened?.id === bill.id) close();
    await reload();
  };

  return <li className="history-row">
    <div className="history-title">
      <strong>{bill.utility === "luce" ? "⚡" : "💧"} {bill.period_label}</strong>
      <span>{formatDate(bill.bill_date)} · {euro(bill.total_amount)} · {toField(bill.total_consumption)} {unit}, di cui App. 1 {toField(consumption)}</span>
    </div>
    <dl>
      <div><dt>Metodo 1</dt><dd>App. 1 {euro(bill.method1_one)}<br />App. 2 {euro(bill.method1_two)}</dd></div>
      <div><dt>Metodo 2</dt><dd>App. 1 {euro(bill.method2_one)}<br />App. 2 {euro(bill.method2_two)}</dd></div>
    </dl>
    <div className="history-buttons">
      {confirming ? <>
        <button type="button" className="danger" disabled={busy} onClick={remove}>Elimina davvero</button>
        <button type="button" onClick={() => setConfirming(false)}>Annulla</button>
      </> : <>
        <button type="button" onClick={() => { open(bill); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Apri</button>
        <button type="button" onClick={() => setConfirming(true)}>Elimina</button>
      </>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </li>;
}

export function HistoryPanel() {
  const { status, bills, loadError, reload } = useHistory();
  const [filter, setFilter] = useState<Utility | "tutte">("tutte");
  if (status === "off" || status === "loading") return null;
  const visible = bills.filter((bill) => filter === "tutte" || bill.utility === filter);

  return <section className="card history" aria-labelledby="history-heading">
    <div className="history-head">
      <h2 id="history-heading">Storico bollette</h2>
      {status === "signed-in" && <button type="button" onClick={() => supabase?.auth.signOut({ scope: "local" })}>Esci</button>}
    </div>
    {status === "signed-out" ? <LoginForm /> : <>
      <div className="history-filter" role="group" aria-label="Filtra lo storico">
        {(["tutte", "luce", "acqua"] as const).map((option) =>
          <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)}>{option[0].toUpperCase() + option.slice(1)}</button>)}
      </div>
      {loadError ? <p className="error" role="alert">{loadError} <button type="button" onClick={() => reload()}>Riprova</button></p>
        : visible.length ? <ul>{visible.map((bill) => <BillRow key={bill.id} bill={bill} />)}</ul>
        : <p className="hint">Nessuna bolletta salvata. Compila i dati qui sopra e scegli «Salva nello storico».</p>}
    </>}
  </section>;
}
