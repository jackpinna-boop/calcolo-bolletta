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

/** Letture annotate in una certa data: contatore di App. 1, contatore generale o entrambi. */
export type Reading = {
  id: string;
  utility: Utility;
  reading_date: string;
  reading: number | null;
  general_reading: number | null;
  note: string;
};

/** Sotto questa larghezza lo storico mostra schede al posto della tabella e il dettaglio a tutta pagina. */
export const COMPACT = "(max-width: 900px)";

export type Method = "m1" | "m2";

export const UTILITY = {
  luce: { name: "Corrente", unit: "kWh", meterUnit: "scatti", meter: "Contascatti di App. 1" },
  acqua: { name: "Acqua", unit: "m³", meterUnit: "m³", meter: "Contatore di App. 1" },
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

/** Le quote mancanti valgono 0: il titolo nomina solo quelle davvero divise a metà. */
export const method2Title = (bill: BillInput) =>
  bill.fixed_fee && bill.power_fee ? "Quota fissa e potenza a metà" : bill.power_fee ? "Quota potenza a metà" : "Quota fissa a metà";
export const feeText = (fee: number) => fee ? euro(fee) : "Non presente";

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
  fixedFee: bill.fixed_fee ? toField(bill.fixed_fee) : "", powerFee: bill.power_fee ? toField(bill.power_fee) : "",
});

/** Controlla il modulo; `input` è null finché mancano dati o ci sono errori. */
export function checkForm(form: BillForm, utility: Utility) {
  const required: NumberField[] = ["totalAmount", "consumption", "previous", "current"];
  // Le quote sono facoltative: se mancano restano nella parte ripartita a consumo.
  const optional: NumberField[] = utility === "luce" ? ["fixedFee", "powerFee"] : ["fixedFee"];
  const fields = [...required, ...optional];
  const n = {} as Record<NumberField, number>;
  for (const field of fields) n[field] = optional.includes(field) && !form[field].trim() ? 0 : parseItalianNumber(form[field]);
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
    errors[utility === "luce" && n.powerFee > 0 ? "powerFee" : "fixedFee"] = "Le quote da dividere superano l'importo totale.";

  const complete = required.every((field) => form[field].trim()) && !Object.keys(errors).length;
  const input: BillInput | null = complete ? {
    previous_reading: n.previous, current_reading: n.current, total_consumption: n.consumption,
    total_amount: n.totalAmount, fixed_fee: n.fixedFee, power_fee: n.powerFee,
  } : null;
  return { errors, input, difference: n.current >= n.previous && !errors.current ? round3(n.current - n.previous) : null };
}

export type Usage = { used: number; days: number; since: string };

/** Consumi di ogni rilevazione dalla precedente dello stesso contatore; dalla più recente alla più vecchia. */
export function withConsumption(readings: Reading[]) {
  const sorted = [...readings].sort((a, b) => a.reading_date.localeCompare(b.reading_date)
    || ((a.reading ?? 0) - (b.reading ?? 0)) || ((a.general_reading ?? 0) - (b.general_reading ?? 0)));
  return sorted.map((item, index) => {
    const earlier = sorted.slice(0, index).reverse().filter((other) => other.utility === item.utility);
    const usage = (key: "reading" | "general_reading"): Usage | null => {
      const value = item[key];
      const before = earlier.find((other) => other[key] != null);
      if (value == null || !before) return null;
      return {
        used: round3(value - before[key]!), since: before.id,
        days: Math.round((Date.parse(item.reading_date) - Date.parse(before.reading_date)) / 86400000),
      };
    };
    const one = usage("reading");
    const general = usage("general_reading");
    // Consumo di App. 2: generale meno App. 1, se entrambi sono stati letti alle stesse due date.
    const start = general && earlier.find((other) => other.id === general.since);
    const used = general && item.reading != null && start?.reading != null
      ? round3(general.used - (item.reading - start.reading)) : -1;
    const two = general && used >= 0 && item.reading! >= start!.reading! ? { ...general, used } : null;
    return { ...item, one, general, two };
  }).reverse();
}
