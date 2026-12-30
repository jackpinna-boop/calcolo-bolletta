import { parseItalianNumber, splitAmount } from "./calc";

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

/** Lettura del contatore dell'Appartamento 1 annotata in una certa data. */
export type Reading = {
  id: string;
  utility: Utility;
  reading_date: string;
  reading: number;
  note: string;
};

export type Method = "m1" | "m2";

export const UTILITY = {
  luce: { name: "Corrente", unit: "kWh", meterUnit: "scatti", meter: "Contascatti di App. 1", method2: "Quota fissa e potenza a metà" },
  acqua: { name: "Acqua", unit: "m³", meterUnit: "m³", meter: "Contatore di App. 1", method2: "Quota fissa a metà" },
} as const;

const money = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const quantity = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3, useGrouping: "always" });

export const euro = (value: number) => "€ " + money.format(value);
export const amount = (value: number) => quantity.format(value);
export const percent = (share: number) => quantity.format(Math.round(share * 1000) / 10) + "%";
export const formatDate = (isoDate: string) => isoDate.split("-").reverse().join("/");
/** Toglie gli errori binari delle sottrazioni: i dati hanno al massimo 3 decimali. */
export const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Scrive un numero come lo scriverebbe l'utente: virgola decimale, nessun punto. */
export const toField = (value: number) => String(value).replace(".", ",");

export function today() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

export function calculate(bill: BillInput) {
  const one = round3(bill.current_reading - bill.previous_reading);
  const share = one / bill.total_consumption;
  const fixed = bill.fixed_fee + bill.power_fee;
  const variable = bill.total_amount - fixed;
  return {
    one, two: round3(bill.total_consumption - one), share, fixed, variable,
    m1: splitAmount(bill.total_amount, bill.total_amount * share),
    m2: splitAmount(bill.total_amount, fixed / 2 + variable * share),
  };
}

export type BillForm = {
  period: string;
  date: string;
  previous: string;
  current: string;
  totalAmount: string;
  consumption: string;
  fixedFee: string;
  powerFee: string;
};
export type NumberField = Exclude<keyof BillForm, "period" | "date">;

export const emptyForm = (): BillForm => ({
  period: "", date: today(), previous: "", current: "", totalAmount: "", consumption: "", fixedFee: "", powerFee: "",
});

export const formFromBill = (bill: Bill): BillForm => ({
  period: bill.period_label, date: bill.bill_date,
  previous: toField(bill.previous_reading), current: toField(bill.current_reading),
  totalAmount: toField(bill.total_amount), consumption: toField(bill.total_consumption),
  fixedFee: toField(bill.fixed_fee), powerFee: toField(bill.power_fee),
});

/** Controlla il modulo; `input` è null finché mancano dati o ci sono errori. */
export function checkForm(form: BillForm, utility: Utility) {
  const fields: NumberField[] = ["totalAmount", "consumption", "previous", "current", "fixedFee"];
  if (utility === "luce") fields.push("powerFee");
  const n = {} as Record<NumberField, number>;
  for (const field of fields) n[field] = parseItalianNumber(form[field]);
  if (utility === "acqua") n.powerFee = 0;

  const errors: Partial<Record<NumberField, string>> = {};
  for (const field of fields) {
    if (!form[field].trim()) continue;
    const positive = field === "totalAmount" || field === "consumption";
    if (!Number.isFinite(n[field])) errors[field] = "Inserisci un numero valido.";
    else if (positive && n[field] <= 0) errors[field] = "Inserisci un valore maggiore di zero.";
  }
  if (n.current < n.previous) errors.current = "Deve essere uguale o maggiore della precedente.";
  else if (round3(n.current - n.previous) > n.consumption) errors.current = "Il consumo di App. 1 supera il totale della bolletta.";
  if (n.fixedFee + n.powerFee > n.totalAmount)
    errors[utility === "luce" ? "powerFee" : "fixedFee"] = "Le quote da dividere superano l'importo totale.";

  const complete = fields.every((field) => form[field].trim()) && !Object.keys(errors).length;
  const input: BillInput | null = complete ? {
    previous_reading: n.previous, current_reading: n.current, total_consumption: n.consumption,
    total_amount: n.totalAmount, fixed_fee: n.fixedFee, power_fee: n.powerFee,
  } : null;
  return { errors, input, difference: n.current >= n.previous && !errors.current ? round3(n.current - n.previous) : null };
}

/** Aggiunge a ogni rilevazione il consumo dalla precedente; dalla più recente alla più vecchia. */
export function withConsumption(readings: Reading[]) {
  const sorted = [...readings].sort((a, b) => a.reading_date.localeCompare(b.reading_date) || a.reading - b.reading);
  return sorted.map((reading, index) => {
    const before = sorted.slice(0, index).reverse().find((other) => other.utility === reading.utility);
    const days = before ? Math.round((Date.parse(reading.reading_date) - Date.parse(before.reading_date)) / 86400000) : 0;
    return { ...reading, before, days, used: before ? round3(reading.reading - before.reading) : null };
  }).reverse();
}
