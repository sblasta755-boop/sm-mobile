/** A whole number from 1 up to `max`, or null. The web app has the same rule. */
export function wholeQty(value: string, max: number): number | null {
  const qty = Number(value.trim());
  return Number.isInteger(qty) && qty >= 1 && qty <= max ? qty : null;
}
