import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { DataProvider, useData } from "./data";
import { BillEditor } from "./BillEditor";
import { HistoryView } from "./HistoryView";
import { ReadingsView } from "./ReadingsView";
import { LoginForm } from "./ui";
import { emptyForm, formFromBill, toField, type Bill, type BillForm, type Reading, type Utility } from "./model";

type View = "bolletta" | "storico" | "rilevazioni";
const views: { id: View; label: string }[] = [
  { id: "bolletta", label: "Bolletta" }, { id: "storico", label: "Storico" }, { id: "rilevazioni", label: "Rilevazioni" },
];

const DRAFT_KEY = { luce: "calcolo-bolletta-values", acqua: "calcolo-bolletta-water-values" } as const;

function loadDraft(utility: Utility): BillForm {
  const form = emptyForm();
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY[utility]) ?? "{}");
    // Le versioni precedenti chiamavano il consumo totalKwh (luce) e totalM3 (acqua).
    saved.consumption ??= saved.totalKwh ?? saved.totalM3;
    for (const key of Object.keys(form) as (keyof BillForm)[]) if (typeof saved[key] === "string") form[key] = saved[key];
  } catch {}
  return form;
}

const isBlank = (form: BillForm) =>
  !(form.period + form.previous + form.current + form.totalAmount + form.consumption + form.fixedFee + form.powerFee).trim();

function App() {
  const { status, bills, signOut } = useData();
  const [view, setView] = useState<View>("bolletta");
  const [utility, setUtility] = useState<Utility>("luce");
  const [drafts, setDrafts] = useState(() => ({ luce: loadDraft("luce"), acqua: loadDraft("acqua") }));
  const [editing, setEditing] = useState<{ bill: Bill; form: BillForm } | null>(null);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [resets, setResets] = useState(0);
  const [notice, setNotice] = useState("");
  const timer = useRef(0);

  useEffect(() => {
    for (const key of ["luce", "acqua"] as const) {
      try {
        if (isBlank(drafts[key])) localStorage.removeItem(DRAFT_KEY[key]);
        else localStorage.setItem(DRAFT_KEY[key], JSON.stringify(drafts[key]));
      } catch {}
    }
  }, [drafts]);

  // In un modulo vuoto la lettura precedente riparte da quella attuale dell'ultima bolletta salvata.
  const prefill = (current: BillForm, key: Utility) => {
    const last = bills.find((bill) => bill.utility === key);
    return last && isBlank(current) ? { ...current, previous: toField(last.current_reading) } : current;
  };
  useEffect(() => {
    setDrafts((old) => ({ luce: prefill(old.luce, "luce"), acqua: prefill(old.acqua, "acqua") }));
  }, [bills, resets]);

  useEffect(() => { if (status === "signed-out") { setEditing(null); setOpenedId(null); } }, [status]);

  const go = (next: View) => { setView(next); setNotice(""); window.scrollTo({ top: 0 }); };
  const say = (text: string) => { setNotice(text); clearTimeout(timer.current); timer.current = window.setTimeout(() => setNotice(""), 5000); };
  const reset = (key: Utility) => {
    setDrafts((old) => ({ ...old, [key]: emptyForm() }));
    setResets((count) => count + 1);
  };

  const useReading = (reading: Reading) => {
    if (reading.reading == null) return;
    const current = toField(reading.reading);
    setEditing(null);
    setUtility(reading.utility);
    setDrafts((old) => ({ ...old, [reading.utility]: { ...old[reading.utility], current } }));
    go("bolletta");
    say("Rilevazione riportata come lettura attuale.");
  };

  const activeUtility = editing?.bill.utility ?? utility;
  return <>
    <header><div className="bar">
      <strong>Calcolo Bolletta</strong>
      <nav aria-label="Sezioni">{views.map((item) => <button key={item.id} type="button" aria-current={view === item.id ? "page" : undefined} onClick={() => go(item.id)}>{item.label}</button>)}</nav>
      {status === "signed-in" && <button type="button" className="sign-out" onClick={signOut}>Esci</button>}
    </div></header>
    <main>
      <div role="status">{notice && <p className="toast">{notice}</p>}</div>
      {view === "bolletta" ? <BillEditor key={editing?.bill.id ?? "new"} utility={activeUtility} form={editing?.form ?? drafts[utility]} editing={editing?.bill ?? null}
        onUtility={(next) => { setEditing(null); setUtility(next); }}
        onChange={(change) => editing ? setEditing({ ...editing, form: { ...editing.form, ...change } })
          : setDrafts((old) => ({ ...old, [utility]: { ...old[utility], ...change } }))}
        onReset={() => reset(utility)}
        onCancel={() => { setEditing(null); go("storico"); }}
        onSaved={(id, updated) => {
          if (editing) setEditing(null); else reset(utility);
          setOpenedId(matchMedia("(max-width: 760px)").matches ? null : id);
          go("storico");
          say(updated ? "Bolletta aggiornata." : "Bolletta salvata nello storico.");
        }}
        onLogin={() => go("storico")} />
        : status !== "signed-in" ? <LoginForm />
        : view === "storico" ? <HistoryView openedId={openedId} onOpen={setOpenedId} onNew={() => { setEditing(null); go("bolletta"); }}
          onEdit={(bill) => { setEditing({ bill, form: formFromBill(bill) }); go("bolletta"); }}
          onDeleted={() => say("Bolletta eliminata.")} />
        : <ReadingsView onUse={useReading} onNotice={say} />}
    </main>
  </>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><DataProvider><App /></DataProvider></React.StrictMode>);
