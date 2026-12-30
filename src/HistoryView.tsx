import React, { useEffect, useState } from "react";
import { useData } from "./data";
import { downloadBillPdf } from "./billPdf";
import { ConfirmDelete, LoadError, Segmented, SplitSummary, UtilityIcon } from "./ui";
import { amount, calculate, euro, feeText, formatDate, UTILITY, type Bill, type Method, type Utility } from "./model";

type Measure = "consumi" | "importi";
const COMPACT = "(max-width: 760px)";

function useCompact() {
  const [compact, setCompact] = useState(() => matchMedia(COMPACT).matches);
  useEffect(() => {
    const query = matchMedia(COMPACT);
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return compact;
}

const shares = (bill: Bill, method: Method): [number, number] =>
  method === "m1" ? [bill.method1_one, bill.method1_two] : [bill.method2_one, bill.method2_two];

function Trend({ utility, bills, measure, method, selected, onOpen }: {
  utility: Utility; bills: Bill[]; measure: Measure; method: Method; selected?: string; onOpen: (bill: Bill) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const unit = UTILITY[utility].unit;
  const show = (value: number) => measure === "importi" ? euro(value) : amount(Math.round(value * 1000) / 1000) + " " + unit;
  const parts = (bill: Bill): [number, number] => {
    if (measure === "importi") return shares(bill, method);
    const c = calculate(bill);
    return [c.one, c.two];
  };
  const one = bills.reduce((sum, bill) => sum + parts(bill)[0], 0);
  const two = bills.reduce((sum, bill) => sum + parts(bill)[1], 0);
  const recent = bills.slice(0, 6).reverse();
  const max = Math.max(1, ...recent.map((bill) => parts(bill)[0] + parts(bill)[1]));
  const line = (bill: Bill) => `${bill.period_label}: App. 1 ${show(parts(bill)[0])}, App. 2 ${show(parts(bill)[1])}`;
  const hovered = recent.find((bill) => bill.id === hover);

  return <section className="card trend" aria-label={"Andamento " + UTILITY[utility].name.toLowerCase()}>
    <h3><UtilityIcon utility={utility} />{UTILITY[utility].name}</h3>
    {bills.length ? <>
      <dl className="figures">
        <div><dt>Totale</dt><dd>{show(one + two)}</dd></div>
        <div><dt className="key one">App. 1</dt><dd>{show(one)}</dd></div>
        <div><dt className="key two">App. 2</dt><dd>{show(two)}</dd></div>
      </dl>
      <div className="bars">{recent.map((bill) => {
        const [a, b] = parts(bill);
        return <button key={bill.id} type="button" className={bill.id === selected ? "selected" : ""} aria-label={line(bill)} onClick={() => onOpen(bill)}
          onMouseEnter={() => setHover(bill.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(bill.id)} onBlur={() => setHover(null)}>
          <span className="plot"><b>{amount(Math.round(a + b))}</b><i className="two" style={{ height: b / max * 125 }} /><i className="one" style={{ height: a / max * 125 }} /></span>
          <span className="tick">{bill.period_label}</span>
        </button>;
      })}</div>
      <p className="hint" aria-live="polite">{hovered ? line(hovered)
        : `${bills.length > 6 ? `Ultime 6 di ${bills.length} bollette` : bills.length === 1 ? "1 bolletta" : bills.length + " bollette"}, ${measure === "importi" ? "importi in euro" : "consumi in " + unit}`}</p>
    </> : <p className="hint">Nessuna bolletta in questo periodo.</p>}
  </section>;
}

function Detail({ bill, onBack, onEdit, onDeleted }: { bill: Bill; onBack?: () => void; onEdit: () => void; onDeleted: () => void }) {
  const { remove } = useData();
  const [confirming, setConfirming] = useState(false);
  const info = UTILITY[bill.utility];
  const rows = [["Lettura precedente", amount(bill.previous_reading)], ["Lettura attuale", amount(bill.current_reading)],
    ["Consumo totale", amount(bill.total_consumption) + " " + info.unit], ["Quota fissa", feeText(bill.fixed_fee)]];
  if (bill.utility === "luce") rows.push(["Quota potenza", feeText(bill.power_fee)]);

  return <section className="card side-column" aria-label="Dettaglio bolletta">
    {onBack && <button type="button" className="plain back" onClick={onBack}>‹ Torna allo storico</button>}
    <p className="kind"><UtilityIcon utility={bill.utility} />{info.name} · {formatDate(bill.bill_date)}</p>
    <h2>{bill.period_label}</h2>
    <p className="detail-total">Totale {euro(bill.total_amount)}</p>
    <SplitSummary utility={bill.utility} input={bill} />
    <dl className="rows">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {confirming ? <ConfirmDelete question="Eliminare questa bolletta dallo storico? Non si può annullare." onCancel={() => setConfirming(false)}
      onDelete={async () => { const error = await remove("bollette", bill.id); if (!error) onDeleted(); return error; }} />
      : <div className="buttons">
        <button type="button" onClick={onEdit}>Modifica</button>
        <button type="button" onClick={() => downloadBillPdf(bill.utility, bill, bill.period_label, bill.bill_date)}>PDF</button>
        <button type="button" className="plain delete" onClick={() => setConfirming(true)}>Elimina</button>
      </div>}
  </section>;
}

export function HistoryView({ openedId, onOpen, onNew, onEdit, onDeleted }: {
  openedId: string | null; onOpen: (id: string | null) => void; onNew: () => void; onEdit: (bill: Bill) => void; onDeleted: () => void;
}) {
  const { bills, billsError } = useData();
  const compact = useCompact();
  const [filter, setFilter] = useState<Utility | "tutte">("tutte");
  const [year, setYear] = useState("");
  const [method, setMethod] = useState<Method>("m1");
  const [measure, setMeasure] = useState<Measure>("consumi");

  const years = [...new Set(bills.map((bill) => bill.bill_date.slice(0, 4)))].sort().reverse();
  const activeYear = years.includes(year) ? year : "";
  const visible = bills.filter((bill) => (filter === "tutte" || bill.utility === filter) && (!activeYear || bill.bill_date.startsWith(activeYear)));
  const opened = visible.find((bill) => bill.id === openedId) ?? (compact ? undefined : visible[0]);
  const open = (bill: Bill) => { onOpen(bill.id); if (compact) window.scrollTo({ top: 0 }); };
  const detail = opened && <Detail key={opened.id} bill={opened} onBack={compact ? () => onOpen(null) : undefined} onEdit={() => onEdit(opened)} onDeleted={() => { onOpen(null); onDeleted(); }} />;

  if (compact && detail) return detail;
  return <div className="stack">
    <div className="title-row"><h1>Storico bollette</h1><button type="button" className="primary" onClick={onNew}>Nuova bolletta</button></div>
    {billsError ? <LoadError message={billsError} /> : !bills.length ? <p className="card empty">Nessuna bolletta salvata. Compila «Nuova bolletta» e scegli «Salva nello storico».</p> : <>
      <div className="filters">
        <Segmented label="Filtra per tipo" value={filter} onChange={setFilter} options={[{ value: "tutte", label: "Tutte" }, { value: "luce", label: "Corrente" }, { value: "acqua", label: "Acqua" }]} />
        <select aria-label="Anno" value={activeYear} onChange={(e) => setYear(e.target.value)}><option value="">Tutti gli anni</option>{years.map((item) => <option key={item}>{item}</option>)}</select>
        <Segmented label="Metodo di ripartizione" value={method} onChange={setMethod} options={[{ value: "m1", label: "Proporzionale" }, { value: "m2", label: "Quote a metà" }]} />
      </div>
      <div className="title-row"><h2>Andamento</h2><Segmented label="Dato del grafico" value={measure} onChange={setMeasure} options={[{ value: "consumi", label: "Consumi" }, { value: "importi", label: "Importi" }]} /></div>
      <div className="trends">{(["luce", "acqua"] as const).filter((utility) => filter === "tutte" || filter === utility).map((utility) =>
        <Trend key={utility} utility={utility} bills={visible.filter((bill) => bill.utility === utility)} measure={measure} method={method} selected={opened?.id} onOpen={open} />)}</div>
      {!visible.length ? <p className="card empty">Nessuna bolletta per questi filtri.</p> : compact ? <ul className="card list">{visible.map((bill) => {
        const c = calculate(bill), unit = UTILITY[bill.utility].unit, [a, b] = shares(bill, method);
        return <li key={bill.id}><button type="button" className="bill-card" onClick={() => open(bill)}>
          <UtilityIcon utility={bill.utility} /><span className="name"><strong>{bill.period_label}</strong><small>{UTILITY[bill.utility].name} · {formatDate(bill.bill_date)}</small></span><strong>{euro(bill.total_amount)}</strong><span aria-hidden="true">›</span>
          <span className="shares"><span className="key one">App. 1 <b>{amount(c.one)} {unit}</b> {euro(a)}</span><span className="key two">App. 2 <b>{amount(c.two)} {unit}</b> {euro(b)}</span></span>
        </button></li>;
      })}</ul> : <div className="columns">
        <div className="card main-column table-box"><table>
          <thead><tr><th scope="col">Periodo</th><th scope="col">App. 1</th><th scope="col">App. 2</th><th scope="col">Totale</th><th scope="col"><span className="sr-only">Azioni</span></th></tr></thead>
          <tbody>{visible.map((bill) => {
            const c = calculate(bill), unit = UTILITY[bill.utility].unit, [a, b] = shares(bill, method);
            const cell = (used: number, cost: number) => <td><strong>{amount(used)} {unit}</strong><small>{euro(cost)}</small></td>;
            return <tr key={bill.id} className={bill.id === opened?.id ? "selected" : ""}>
              <th scope="row"><div><UtilityIcon utility={bill.utility} /><span><strong>{bill.period_label}</strong><small>{UTILITY[bill.utility].name} · {formatDate(bill.bill_date)}</small></span></div></th>
              {cell(c.one, a)}{cell(c.two, b)}{cell(bill.total_consumption, bill.total_amount)}
              <td><button type="button" className="plain link" aria-label={`Apri ${UTILITY[bill.utility].name} ${bill.period_label}`} onClick={() => open(bill)}>Apri</button></td>
            </tr>;
          })}</tbody>
        </table></div>
        {detail}
      </div>}
    </>}
  </div>;
}
