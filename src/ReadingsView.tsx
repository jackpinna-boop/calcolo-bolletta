import React, { useState } from "react";
import { useData } from "./data";
import { parseItalianNumber } from "./calc";
import { ConfirmDelete, LoadError, Segmented, UtilityIcon, utilityOptions } from "./ui";
import { amount, formatDate, toField, today, UTILITY, withConsumption, type Reading, type Usage, type Utility } from "./model";

type Meter = "reading" | "general_reading";
const meters: Meter[] = ["reading", "general_reading"];
const noValues = { reading: "", general_reading: "" };

export function ReadingsView({ onUse, onNotice }: { onUse: (reading: Reading) => void; onNotice: (text: string) => void }) {
  const { readings, readingsError, saveReading, remove } = useData();
  const [utility, setUtility] = useState<Utility>("luce");
  const [values, setValues] = useState(noValues);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<Reading | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [filter, setFilter] = useState<Utility | "tutte">("tutte");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const info = UTILITY[utility];
  const parsed = { reading: parseItalianNumber(values.reading), general_reading: parseItalianNumber(values.general_reading) };
  const invalid = (key: Meter) => !!values[key].trim() && !Number.isFinite(parsed[key]);
  const canSave = meters.some((key) => values[key].trim()) && !meters.some(invalid) && !!date && !busy;
  const others = readings.filter((item) => item.utility === utility && item.id !== editing?.id);
  const visible = withConsumption(readings).filter((item) => filter === "tutte" || item.utility === filter);

  const clear = () => { setEditing(null); setValues(noValues); setNote(""); setDate(today()); setError(""); };
  const edit = (item: Reading) => {
    setEditing(item); setUtility(item.utility); setDate(item.reading_date); setNote(item.note); setError("");
    setValues({ reading: item.reading == null ? "" : toField(item.reading), general_reading: item.general_reading == null ? "" : toField(item.general_reading) });
    window.scrollTo({ top: 0 });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const value = (key: Meter) => values[key].trim() ? parsed[key] : null;
    setBusy(true);
    const general = value("general_reading");
    const result = await saveReading({ utility, ...(general !== null || editing?.general_reading != null ? { general_reading: general } : {}), reading: value("reading"), reading_date: date, note: note.trim() }, editing?.id);
    setBusy(false);
    if (result.error) return setError(result.error);
    onNotice(editing ? "Rilevazione aggiornata." : "Rilevazione salvata.");
    clear();
  };

  const meterField = (key: Meter, label: string) => {
    // Le letture sono in ordine di data decrescente.
    const known = others.filter((item) => item[key] != null);
    const before = known.find((item) => item.reading_date <= date);
    const after = [...known].reverse().find((item) => item.reading_date > date);
    const odd = before && parsed[key] < before[key]! ? before : after && parsed[key] > after[key]! ? after : null;
    return <div className="field"><label htmlFor={key}>{label}</label>
      <div className={"input-wrap" + (invalid(key) ? " invalid" : "")}><input id={key} inputMode="decimal" autoComplete="off" placeholder="0" value={values[key]} aria-invalid={invalid(key)}
        onChange={(e) => { if (/^[\d.,\s]*$/.test(e.target.value)) setValues({ ...values, [key]: e.target.value }); }} /><span>{key === "reading" ? info.meterUnit : info.unit}</span></div>
      {invalid(key) && <p className="error" role="alert">Inserisci un numero valido.</p>}
      {odd ? <p className="warning" role="status">Controlla il numero: il {formatDate(odd.reading_date)} il contatore segnava {amount(odd[key]!)}. Puoi salvare lo stesso, per esempio se è stato sostituito.</p>
        : before && <p className="hint">Rilevazione precedente: {amount(before[key]!)} il {formatDate(before.reading_date)}.</p>}
    </div>;
  };
  const describe = (usage: Usage | null, unit: string) => !usage ? "prima rilevazione" : usage.used < 0 ? "inferiore alla precedente"
    : `+${amount(usage.used)} ${unit}` + (usage.days > 0 ? ` in ${usage.days} ${usage.days === 1 ? "giorno" : "giorni"}, ${amount(Math.round(usage.used / usage.days * 100) / 100)} al giorno` : "");

  if (readingsError) return <div className="stack"><h1>Rilevazioni dei consumi</h1><LoadError message={readingsError} /></div>;
  return <div className="columns">
    <form className="card side-column reading-form" onSubmit={submit}>
      <h1>{editing ? "Modifica rilevazione" : "Nuova rilevazione"}</h1>
      <Segmented label="Tipo di contatore" options={utilityOptions} value={utility} onChange={setUtility} className={utility} />
      {meterField("reading", info.meter)}
      {meterField("general_reading", "Contatore generale")}
      <p className="hint">Puoi compilare anche un solo contatore.</p>
      <div className="field"><label htmlFor="reading-date">Data</label><input id="reading-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="field"><label htmlFor="reading-note">Nota (facoltativa)</label><input id="reading-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="stacked"><button className="primary" disabled={!canSave}>{busy ? "Salvataggio…" : editing ? "Aggiorna rilevazione" : "Salva rilevazione"}</button>
        {editing && <button type="button" onClick={clear}>Annulla modifica</button>}</div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>

    <section className="main-column stack" aria-label="Rilevazioni salvate">
      <div className="title-row"><h2>Rilevazioni salvate</h2>
        <Segmented label="Filtra le rilevazioni" value={filter} onChange={setFilter} options={[{ value: "tutte", label: "Tutte" }, { value: "luce", label: "Corrente" }, { value: "acqua", label: "Acqua" }]} /></div>
      {!visible.length ? <p className="card empty">{readings.length ? "Nessuna rilevazione per questo contatore." : "Nessuna rilevazione salvata. Annota le letture dei contatori: le potrai richiamare quando arriva la bolletta."}</p>
        : <ul className="card list">{visible.map((item) => {
          const unit = UTILITY[item.utility].unit;
          return <li key={item.id} className="reading">
            <UtilityIcon utility={item.utility} />
            <div className="name"><strong>{formatDate(item.reading_date)}</strong><small>{UTILITY[item.utility].name}{item.note && " · " + item.note}</small></div>
            <div className="value">
              {item.reading != null && <p className="key one">App. 1 <strong>{amount(item.reading)} {UTILITY[item.utility].meterUnit}</strong> <small>{describe(item.one, unit)}</small></p>}
              {item.general_reading != null && <p className="key general-meter">Generale <strong>{amount(item.general_reading)} {unit}</strong> <small>{describe(item.general, unit)}</small></p>}
              {item.two && <p className="key two">App. 2 <small>{describe(item.two, unit)}, per differenza</small></p>}
            </div>
            {deleting === item.id ? <ConfirmDelete question="Eliminare questa rilevazione? Non si può annullare." onCancel={() => setDeleting(null)}
              onDelete={async () => { const message = await remove("rilevazioni", item.id); if (!message) { if (editing?.id === item.id) clear(); onNotice("Rilevazione eliminata."); } return message; }} />
              : <div className="buttons">
                {item.reading != null && <button type="button" onClick={() => onUse(item)}>Usa nella bolletta</button>}
                <button type="button" className="plain" onClick={() => edit(item)}>Modifica</button>
                <button type="button" className="plain delete" onClick={() => setDeleting(item.id)}>Elimina</button>
              </div>}
          </li>;
        })}</ul>}
    </section>
  </div>;
}
