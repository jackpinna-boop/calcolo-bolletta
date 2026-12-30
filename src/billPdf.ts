import { downloadSummaryPdf } from "./pdf";
import { calculate, formatDate, method2Title, type BillInput, type Utility } from "./model";

const fmt = (value: number, digits = 2) =>
  new Intl.NumberFormat("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

const fee = (value: number) => value ? "EUR " + fmt(value) : "non presente";

export function downloadBillPdf(utility: Utility, bill: BillInput, period: string, date: string) {
  const c = calculate(bill);
  const luce = utility === "luce";
  const unit = luce ? "kWh" : "m3";
  const meter = luce ? "Lettura contascatti" : "Lettura";
  downloadSummaryPdf(luce ? "Riepilogo bolletta elettrica" : "Riepilogo bolletta idrica", "riepilogo-bolletta-" + utility, [
    { heading: "Dati della bolletta", lines: [
      ...(period.trim() ? ["Periodo: " + period.trim()] : []),
      ...(date ? ["Data bolletta: " + formatDate(date)] : []),
      `${meter} precedente Appartamento 1: ${fmt(bill.previous_reading, 3)}`,
      `${meter} attuale Appartamento 1: ${fmt(bill.current_reading, 3)}`,
      `Consumo Appartamento 1: ${fmt(c.one, 3)} ${unit}`,
      `Consumo Appartamento 2: ${fmt(c.two, 3)} ${unit}`,
      `Consumo totale fatturato: ${fmt(bill.total_consumption, 3)} ${unit}`,
      "Importo totale bolletta: EUR " + fmt(bill.total_amount),
      "Quota fissa: " + fee(bill.fixed_fee),
      ...(luce ? ["Quota potenza: " + fee(bill.power_fee)] : []),
      "Parte a consumo: EUR " + fmt(c.variable),
    ] },
    { heading: "Metodo 1 - Ripartizione proporzionale", lines: [
      `Appartamento 1: EUR ${fmt(c.m1[0])} (${fmt(c.share * 100)}%)`,
      `Appartamento 2: EUR ${fmt(c.m1[1])} (${fmt((1 - c.share) * 100)}%)`,
      "Verifica somma: EUR " + fmt(c.m1[0] + c.m1[1]),
    ] },
    ...(c.fixed > 0 ? [{ heading: "Metodo 2 - " + method2Title(bill), lines: [
      ...(bill.fixed_fee ? ["Quota fissa per appartamento: EUR " + fmt(bill.fixed_fee / 2)] : []),
      ...(bill.power_fee ? ["Quota potenza per appartamento: EUR " + fmt(bill.power_fee / 2)] : []),
      "Appartamento 1: EUR " + fmt(c.m2[0]),
      "Appartamento 2: EUR " + fmt(c.m2[1]),
      "Verifica somma: EUR " + fmt(c.m2[0] + c.m2[1]),
    ] },
    { heading: "Confronto tra i metodi", lines: [
      "Differenza Appartamento 1 (Metodo 2 meno Metodo 1): EUR " + fmt(c.m2[0] - c.m1[0]),
      "Differenza Appartamento 2 (Metodo 2 meno Metodo 1): EUR " + fmt(c.m2[1] - c.m1[1]),
    ] }] : []),
    ...(luce ? [{ heading: "Prezzo medio", lines: [`Prezzo medio indicativo: EUR ${fmt(bill.total_amount / bill.total_consumption)} per kWh`] }] : []),
  ]);
}
