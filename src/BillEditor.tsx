import React, { useEffect, useRef, useState } from "react";
import { useData } from "./data";
import { downloadBillPdf } from "./billPdf";
import { SplitSummary, Segmented, utilityOptions } from "./ui";
import { amount, calculate, checkForm, euro, formatDate, round3, toField, UTILITY, type Bill, type BillForm, type NumberField, type Utility } from "./model";

export function BillEditor({ utility, form, editing, onUtility, onChange, onReset, onCancel, onSaved, onLogin }: {
  utility: Utility; form: BillForm; editing: Bill | null;
  onUtility: (utility: Utility) => void; onChange: (change: Partial<BillForm>) => void;
  onReset: () => void; onCancel: () => void; onSaved: (id: string, updated: boolean) => void; onLogin: () => void;
}) {
  const { status, bills, readings, saveBill } = useData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const info = UTILITY[utility];
  const { errors, input, difference } = checkForm(form, utility);
  const signedIn = status === "signed-in";
  const canSave = !!input && !!form.period.trim() && !!form.date && !busy;
  const source = bills.find((bill) => bill.utility === utility && bill.id !== editing?.id && toField(bill.current_reading) === form.previous.trim());
  const saved = readings.filter((reading) => reading.utility === utility && reading.reading != null);
  // Consumo del contatore generale tra le due rilevazioni riportate nei campi.
  const generalAt = (value: string) => saved.find((reading) => reading.general_reading != null && toField(reading.reading!) === value.trim())?.general_reading;
  const from = generalAt(form.previous), to = generalAt(form.current);
  const general = from != null && to != null && to > from ? round3(to - from) : null;

  const save = async (id?: string) => {
    if (!input || !canSave) return;
    setBusy(true);
    setError("");
    const result = await saveBill({ ...input, utility, period_label: form.period.trim(), bill_date: form.date }, id);
    setBusy(false);
    if (result.error) setError(result.error);
    else onSaved(result.id!, !!id);
  };

  const field = (id: NumberField, label: string, suffix: string, note?: React.ReactNode) => <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className={"input-wrap" + (errors[id] ? " invalid" : "")}>
      <input id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={form[id]} aria-invalid={!!errors[id]}
        aria-describedby={errors[id] ? id + "-error" : undefined}
        onChange={(e) => { if (/^[\d.,\s]*$/.test(e.target.value)) onChange({ [id]: e.target.value }); }} />
      <span>{suffix}</span>
    </div>
    {errors[id] && <p className="error" id={id + "-error"} role="alert">{errors[id]}</p>}
    {note}
  </div>;

  const recall = (id: "previous" | "current", label: string) => saved.length > 0 &&
    <select className="recall" aria-label={label} value="" onChange={(e) => {
      const reading = saved.find((item) => item.id === e.target.value);
      if (reading) onChange({ [id]: toField(reading.reading!) });
    }}>
      <option value="">Richiama una rilevazione</option>
      {saved.map((reading) => <option key={reading.id} value={reading.id}>{formatDate(reading.reading_date)}: {amount(reading.reading!)}{reading.note ? " · " + reading.note : ""}</option>)}
    </select>;

  const c = input && calculate(input);
  const result = useRef<HTMLElement>(null);
  const [resultVisible, setResultVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setResultVisible(entry.isIntersecting), { rootMargin: "0px 0px -80px" });
    observer.observe(result.current!);
    return () => observer.disconnect();
  }, []);
  const gap = c ? Math.round((c.m2[0] - c.m1[0]) * 100) / 100 : 0;

  return <div className="columns">
    <form className="card main-column" onSubmit={(e) => e.preventDefault()}>
      <div className="title-row"><h1>{editing ? "Modifica bolletta" : "Nuova bolletta"}</h1>
        <Segmented label="Tipo di bolletta" options={utilityOptions} value={utility} onChange={onUtility} className={utility} /></div>
      {editing && <div className="editing"><span>Stai modificando {editing.period_label}.</span><button type="button" className="plain" onClick={onCancel}>Annulla modifica</button></div>}
      <fieldset><legend>Dalla bolletta</legend><div className="fields">
        <div className="field"><label htmlFor="period">Periodo</label><input id="period" maxLength={80} placeholder="es. Gen–Feb 2027" value={form.period} onChange={(e) => onChange({ period: e.target.value })} /></div>
        <div className="field"><label htmlFor="date">Data bolletta</label><input id="date" type="date" value={form.date} onChange={(e) => onChange({ date: e.target.value })} /></div>
        {field("totalAmount", "Importo totale", "€")}
        {field("consumption", "Consumo totale", info.unit, general !== null && <p className="hint general">Dal contatore generale: {amount(general)} {info.unit}
          {form.consumption.trim() !== toField(general) && <button type="button" className="plain link" onClick={() => onChange({ consumption: toField(general) })}>Usa questo valore</button>}</p>)}
      </div></fieldset>
      <fieldset><legend>{info.meter}</legend><div className="fields">
        {field("previous", "Lettura precedente", info.meterUnit, <>{source && <p className="hint">Come nella bolletta {source.period_label}.</p>}{recall("previous", "Richiama una rilevazione come lettura precedente")}</>)}
        {field("current", "Lettura attuale", info.meterUnit, <>{difference !== null && <p className="hint">Consumo App. 1: {amount(difference)} {info.unit}</p>}{recall("current", "Richiama una rilevazione come lettura attuale")}</>)}
      </div></fieldset>
      <fieldset><legend>Quote da dividere a metà <span className="optional">(facoltative)</span></legend><div className="fields">
        {field("fixedFee", "Quota fissa", "€")}
        {utility === "luce" && field("powerFee", "Quota potenza", "€")}
      </div><p className="hint fees-hint">Se una quota non è indicata in bolletta, lascia il campo vuoto: resta nella parte divisa in base ai consumi.</p></fieldset>
      <div className="form-foot"><p className="hint">{editing ? "" : "La bozza resta su questo dispositivo."}</p>{!editing && <button type="button" className="plain" onClick={onReset}>Svuota i campi</button>}</div>
    </form>

    <section ref={result} className="card side-column result" aria-label="Ripartizione">
      <h2>Quanto paga ciascuno</h2>
      {input && c ? <>
        <SplitSummary utility={utility} input={input} />
        {c.fixed > 0 && <p className="compare">{gap === 0 ? "I due metodi danno lo stesso risultato."
          : `Con le quote a metà, App. 1 paga ${euro(Math.abs(gap))} in ${gap > 0 ? "più" : "meno"} e App. 2 ${euro(Math.abs(gap))} in ${gap > 0 ? "meno" : "più"}.`}</p>}
        <details><summary>Come si calcola</summary>
          <p>Proporzionale: {euro(input.total_amount)} × {amount(c.one)} ÷ {amount(input.total_consumption)} = {euro(c.m1[0])} per App. 1.</p>
          {c.fixed > 0 && <p>Quote a metà: {euro(c.fixed)} ÷ 2 + {euro(c.variable)} × {amount(c.one)} ÷ {amount(input.total_consumption)} = {euro(c.m2[0])} per App. 1. App. 2 paga la differenza.</p>}
        </details>
      </> : <p className="missing">{Object.keys(errors).length ? "Correggi i campi segnalati per vedere la ripartizione." : "Completa i dati della bolletta: la ripartizione appare qui da sola."}</p>}
      <div className="stacked">
        {signedIn ? <button type="button" className="primary" disabled={!canSave} onClick={() => void save(editing?.id)}>
          {busy ? "Salvataggio…" : input && !form.period.trim() ? "Scrivi il periodo per salvare" : editing ? "Aggiorna bolletta" : "Salva nello storico"}</button>
          : status === "signed-out" && <button type="button" className="primary" onClick={onLogin}>Accedi per salvare</button>}
        {editing && <button type="button" disabled={!canSave} onClick={() => void save()}>Salva come nuova</button>}
        {input && <button type="button" onClick={() => downloadBillPdf(utility, input, form.period, form.date)}>Scarica PDF</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    {/* Solo su telefono: anticipa il risultato mentre si compila il modulo. */}
    {c && !resultVisible && <button type="button" className="result-bar" onClick={() => result.current?.scrollIntoView()}>
      <span className="key one">App. 1 <b>{euro(c.m1[0])}</b></span><span className="key two">App. 2 <b>{euro(c.m1[1])}</b></span><span className="more">Dettagli</span>
    </button>}
  </div>;
}
