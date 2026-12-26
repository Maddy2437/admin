export function required(raw: unknown, label: string, max: number): string {
  const value = String(raw ?? "").trim();
  if (!value || value.length > max)
    throw Error(label + " must contain 1–" + max + " characters.");
  return value;
}
export function slug(raw: unknown, max = 160): string {
  const value = required(raw, "URL slug", max).toLowerCase();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value))
    throw Error(
      "Use lowercase letters, numbers and single hyphens for the URL slug.",
    );
  return value;
}
export function paise(raw: unknown): number {
  const value = String(raw ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value))
    throw Error("Enter an INR price with up to two decimal places.");
  const [whole, frac = ""] = value.split(".");
  const result = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  if (result <= 0n || result > BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Price is outside the supported range.");
  return Number(result);
}
export function pricePair(list: unknown, sale: unknown) {
  const price_paise = paise(list);
  const sale_price_paise =
    String(sale ?? "").trim() === "" ? null : paise(sale);
  if (sale_price_paise !== null && sale_price_paise > price_paise)
    throw Error("Sale price cannot exceed the regular price.");
  return { price_paise, sale_price_paise };
}
export function integer(raw: unknown, min: number, max: number, label: string) {
  const v = String(raw ?? "").trim();
  if (!/^-?\d+$/.test(v)) throw Error(label + " must be a whole number.");
  const number = Number(v);
  if (!Number.isSafeInteger(number) || number < min || number > max)
    throw Error(label + " is outside the allowed range.");
  return number;
}
export function adjustment(raw: unknown, reason: unknown, available: number) {
  const delta = integer(raw, -2147483647, 2147483647, "Stock change");
  if (!delta || delta < -available)
    throw Error(
      "Stock change must be nonzero and cannot consume reserved stock.",
    );
  return { delta, note: required(reason, "Reason", 500) };
}
export function rupees(value: number | string) {
  const p = BigInt(value);
  return (
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(p / 100n) +
    "." +
    (p % 100n).toString().padStart(2, "0")
  );
}

export function priceInput(value: number) {
  const p = BigInt(value);
  return (p / 100n).toString() + "." + (p % 100n).toString().padStart(2, "0");
}
