/**
 * Legge un numero scritto all'italiana: la virgola separa i decimali, il punto le migliaia.
 * Un solo punto vale come decimale solo quando non può indicare le migliaia ("12.5", "0.125").
 * Restituisce NaN se il testo non è un numero riconoscibile.
 */
export function parseItalianNumber(value: string): number {
  const text = value.replace(/\s/g, "");
  if (!/\d/.test(text) || !/^[\d.,]+$/.test(text)) return NaN;

  // 12.345 · 1.234.567 · 1.234,56
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(text)) return Number(text.replace(/\./g, "").replace(",", "."));
  // 1,234,567 · 1,234.56
  if (/^[1-9]\d{0,2}(,\d{3})+\.\d*$/.test(text) || /^[1-9]\d{0,2}(,\d{3}){2,}$/.test(text)) return Number(text.replace(/,/g, ""));
  // 1234 · 1234,56 · 12.5
  if (/^\d*[.,]?\d*$/.test(text)) return Number(text.replace(",", "."));
  return NaN;
}

function toCents(amount: number) {
  // La tolleranza evita che 1,005 (in binario 1,00499…) venga arrotondato per difetto.
  return Math.round(amount * 100 + 1e-7);
}

/**
 * Divide il totale al centesimo: la quota dell'App. 1 è arrotondata,
 * quella dell'App. 2 è la differenza, così la somma coincide sempre con il totale.
 */
export function splitAmount(total: number, amountOne: number): [number, number] {
  const one = toCents(amountOne);
  return [one / 100, (toCents(total) - one) / 100];
}
