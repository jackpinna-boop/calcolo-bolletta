import React, { useState } from "react";
import { useData } from "./data";
import { calculate, euro, method2Title, percent, amount, UTILITY, type BillInput, type Utility } from "./model";

export function UtilityIcon({ utility }: { utility: Utility }) {
  return <svg className={"icon " + utility} aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <path d={utility === "luce" ? "M13 2 4 14h7l-1 8 9-12h-7z" : "M12 3s7 7.2 7 12a7 7 0 0 1-14 0c0-4.8 7-12 7-12z"} />
  </svg>;
}

export function Segmented<T extends string>({ label, options, value, onChange, className = "" }: {
  label: string; options: { value: T; label: React.ReactNode }[]; value: T; onChange: (value: T) => void; className?: string;
}) {
  return <div role="group" aria-label={label} className={"segmented " + className}>
    {options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}

export const utilityOptions: { value: Utility; label: React.ReactNode }[] = [
  { value: "luce", label: <><UtilityIcon utility="luce" />Corrente</> },
  { value: "acqua", label: <><UtilityIcon utility="acqua" />Acqua</> },
];

/** Consumi e quote dei due appartamenti con entrambi i metodi. */
export function SplitSummary({ utility, input }: { utility: Utility; input: BillInput }) {
  const c = calculate(input);
  const unit = UTILITY[utility].unit;
  const method = (title: string, note: string, [one, two]: [number, number]) => <div className="method">
    <h3>{title}</h3><p>{note}</p>
    <div className="method-amounts">
      <div><span className="key one">App. 1</span><strong>{euro(one)}</strong></div>
      <div><span className="key two">App. 2</span><strong>{euro(two)}</strong></div>
    </div>
  </div>;
  return <>
    <div className="split">
      <div className="split-bar" aria-hidden="true"><i style={{ width: c.share * 100 + "%" }} /><i /></div>
      <p><span>App. 1: {amount(c.one)} {unit} ({percent(c.share)})</span><span>App. 2: {amount(c.two)} {unit} ({percent(1 - c.share)})</span></p>
    </div>
    {method("Proporzionale ai consumi", "Tutta la bolletta segue i consumi.", c.m1)}
    {c.fixed > 0 ? method(method2Title(input), "Il resto segue i consumi.", c.m2)
      : <p className="no-fees">Senza quote da dividere a metà vale solo la ripartizione proporzionale.</p>}
  </>;
}

export function ConfirmDelete({ question, onDelete, onCancel }: { question: string; onDelete: () => Promise<string>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="confirm">
    <p>{question}</p>
    <div className="buttons">
      <button type="button" className="danger" disabled={busy} onClick={async () => {
        setBusy(true);
        const message = await onDelete();
        // Se è andata bene la riga è sparita insieme a questo riquadro.
        if (message) { setBusy(false); setError(message); }
      }}>Elimina</button>
      <button type="button" onClick={onCancel}>Annulla</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}

export function LoadError({ message }: { message: string }) {
  const { reload } = useData();
  return <div className="card notice" role="alert"><p>{message}</p><button type="button" onClick={() => void reload()}>Riprova</button></div>;
}

export function LoginForm() {
  const { status, sessionExpired, signIn } = useData();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (status !== "signed-out") return <p className="loading" role="status">{status === "off" ? "Archivio non configurato." : "Caricamento…"}</p>;
  return <form className="card login" onSubmit={async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const message = await signIn(username, password);
    setBusy(false);
    setError(message);
  }}>
    <div><h1>Accedi all'archivio</h1><p>Ritrovi bollette e rilevazioni su ogni dispositivo. Il calcolo funziona anche senza accesso.</p></div>
    {sessionExpired && !error && <p role="status">La sessione è scaduta dopo un'ora: accedi di nuovo.</p>}
    <label>Nome utente<input required autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} /></label>
    <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    <button className="primary" disabled={busy}>{busy ? "Accesso…" : "Accedi"}</button>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}
