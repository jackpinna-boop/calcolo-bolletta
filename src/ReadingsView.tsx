import React, { useState } from "react";
import { useData } from "./data";
import { parseItalianNumber } from "./calc";
import { ConfirmDelete, LoadError, Segmented, UtilityIcon, utilityOptions } from "./ui";
import { amount, formatDate, toField, today, UTILITY, withConsumption, type Reading, type Utility } from "./model";

export function ReadingsView({ onUse, onNotice }: { onUse: (reading: Reading) => void; onNotice: (text: string) => void }) {
  const { readings, readingsError, saveReading, remove } = useData();
  const [utility, setUtility] = useState<Utility>("luce");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<Reading | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [filter, setFilter] = useState<Utility | "tutte">("tutte");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const info = UTILITY[utility];
  const reading = parseItalianNumber(value);
  const invalid = !!value.trim() && !Number.isFinite(reading);
  const others = readings.filter((item) => item.utility === utility && item.id !== editing?.id);
  // Le letture sono in ordine di data decrescente.
  const before = others.find((item) => item.reading_date <= date);
  const after = [...others].reverse().find((item) => item.reading_date > date);
  const outOfOrder = before && reading < before.reading ? before : after && reading > after.reading ? after : null;
  const visible = withConsumption(readings).filter((item) => filter === "tutte" || item.utility === filter);

  const clear = () => { setEditing(null); setValue(""); setNote(""); setDate(today()); setError(""); };
  const edit = (item: Reading) => {
    setEditing(item); setUtility(item.utility); setValue(toField(item.reading)); setDate(item.reading_date); setNote(item.note); setError("");
    window.scrollTo({ top: 0 });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(reading) || !date || busy) return;
    setBusy(true);
    const result = await saveReading({ utility, reading, reading_date: date, note: note.trim() }, editing?.id);
    setBusy(false);
    if (result.error) return setError(result.error);
    onNotice(editing ? "Rilevazione aggiornata." : "Rilevazione salvata.");
    clear();
  };

  if (readingsError) return <div className="stack"><h1>Rilevazioni dei consumi</h1><LoadError message={readingsError} /></div>;
  return <div className="columns">
    <form className="card side-column reading-form" onSubmit={submit}>
      <h1>{editing ? "Modifica rilevazione" : "Nuova rilevazione"}</h1>
      <Segmented label="Contatore" options={utilityOptions} value={utility} onChange={setUtility} className={utility} />
      <div className="field"><label htmlFor="reading">Lettura del contatore di App. 1</label>
        <div className={"input-wrap" + (invalid ? " invalid" : "")}><input id="reading" required inputMode="decimal" autoComplete="off" placeholder="0" value={value} aria-invalid={invalid}
          onChange={(e) => { if (/^[\d.,\s]*$/.test(e.target.value)) setValue(e.target.value); }} /><span>{info.meterUnit}</span></div>
        {invalid && <p className="error" role="alert">Inserisci un numero valido.</p>}
        {outOfOrder ? <p className="warning" role="status">Controlla il numero: il {formatDate(outOfOrder.reading_date)} il contatore segnava {amount(outOfOrder.reading)}. Puoi salvare lo stesso, per esempio se è stato sostituito.</p>
          : before && <p className="hint">Rilevazione precedente: {amount(before.reading)} il {formatDate(before.reading_date)}.</p>}
      </div>
      <div className="field"><label htmlFor="reading-date">Data</label><input id="reading-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="field"><label htmlFor="reading-note">Nota (facoltativa)</label><input id="reading-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="stacked"><button className="primary" disabled={!Number.isFinite(reading) || !date || busy}>{busy ? "Salvataggio…" : editing ? "Aggiorna rilevazione" : "Salva rilevazione"}</button>
        {editing && <button type="button" onClick={clear}>Annulla modifica</button>}</div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>

    <section className="main-column stack" aria-label="Rilevazioni salvate">
      <div className="title-row"><h2>Rilevazioni salvate</h2>
        <Segmented label="Filtra le rilevazioni" value={filter} onChange={setFilter} options={[{ value: "tutte", label: "Tutte" }, { value: "luce", label: "Corrente" }, { value: "acqua", label: "Acqua" }]} /></div>
      {!visible.length ? <p className="card empty">{readings.length ? "Nessuna rilevazione per questo contatore." : "Nessuna rilevazione salvata. Annota la lettura del contatore: la potrai richiamare quando arriva la bolletta."}</p>
        : <ul className="card list">{visible.map((item) => {
          const unit = UTILITY[item.utility].unit;
          return <li key={item.id} className="reading">
            <UtilityIcon utility={item.utility} />
            <div className="name"><strong>{formatDate(item.reading_date)}</strong><small>{UTILITY[item.utility].name}{item.note && " · " + item.note}</small></div>
            <div className="value"><strong>{amount(item.reading)} {UTILITY[item.utility].meterUnit}</strong>
              <small>{item.used === null ? "Prima rilevazione" : item.used < 0 ? "Inferiore alla precedente"
                : `+${amount(item.used)} ${unit}` + (item.days > 0 ? ` in ${item.days} ${item.days === 1 ? "giorno" : "giorni"}, ${amount(Math.round(item.used / item.days * 100) / 100)} al giorno` : "")}</small></div>
            {deleting === item.id ? <ConfirmDelete question="Eliminare questa rilevazione? Non si può annullare." onCancel={() => setDeleting(null)}
              onDelete={async () => { const message = await remove("rilevazioni", item.id); if (!message) { if (editing?.id === item.id) clear(); onNotice("Rilevazione eliminata."); } return message; }} />
              : <div className="buttons">
                <button type="button" onClick={() => onUse(item)}>Usa nella bolletta</button>
                <button type="button" className="plain" onClick={() => edit(item)}>Modifica</button>
                <button type="button" className="plain delete" onClick={() => setDeleting(item.id)}>Elimina</button>
              </div>}
          </li>;
        })}</ul>}
    </section>
  </div>;
}
