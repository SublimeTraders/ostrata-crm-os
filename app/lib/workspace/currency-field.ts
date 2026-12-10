/** ISO 4217 codes with display symbol — top currencies for CRM amount fields. */
export type CurrencyOption = {
  code: string;
  symbol: string;
  name: string;
};

export const CURRENCY_FIELD_TYPE = "currency" as const;

/** Used when org settings are missing or invalid (not the workspace default). */
export const FALLBACK_CURRENCY_CODE = "USD";

/** Default fractional digits for seeded and custom currency fields. */
export const DEFAULT_CURRENCY_DECIMALS = 2;

/** Maximum fractional digits admins may configure on a currency field. */
export const MAX_CURRENCY_DECIMALS = 6;

/** Fifty commonly used currencies (symbol + code + English name). */
export const CURRENCY_OPTIONS: readonly CurrencyOption[] = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "CNY", symbol: "¥", name: "Chinese Yuan" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  { code: "CHF", symbol: "Fr", name: "Swiss Franc" },
  { code: "HKD", symbol: "HK$", name: "Hong Kong Dollar" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "SEK", symbol: "kr", name: "Swedish Krona" },
  { code: "NOK", symbol: "kr", name: "Norwegian Krone" },
  { code: "DKK", symbol: "kr", name: "Danish Krone" },
  { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "KRW", symbol: "₩", name: "South Korean Won" },
  { code: "MXN", symbol: "MX$", name: "Mexican Peso" },
  { code: "BRL", symbol: "R$", name: "Brazilian Real" },
  { code: "ZAR", symbol: "R", name: "South African Rand" },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham" },
  { code: "SAR", symbol: "﷼", name: "Saudi Riyal" },
  { code: "ILS", symbol: "₪", name: "Israeli Shekel" },
  { code: "TRY", symbol: "₺", name: "Turkish Lira" },
  { code: "PLN", symbol: "zł", name: "Polish Zloty" },
  { code: "CZK", symbol: "Kč", name: "Czech Koruna" },
  { code: "HUF", symbol: "Ft", name: "Hungarian Forint" },
  { code: "RON", symbol: "lei", name: "Romanian Leu" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
  { code: "MYR", symbol: "RM", name: "Malaysian Ringgit" },
  { code: "IDR", symbol: "Rp", name: "Indonesian Rupiah" },
  { code: "PHP", symbol: "₱", name: "Philippine Peso" },
  { code: "VND", symbol: "₫", name: "Vietnamese Dong" },
  { code: "TWD", symbol: "NT$", name: "New Taiwan Dollar" },
  { code: "ARS", symbol: "AR$", name: "Argentine Peso" },
  { code: "CLP", symbol: "CL$", name: "Chilean Peso" },
  { code: "COP", symbol: "COL$", name: "Colombian Peso" },
  { code: "PEN", symbol: "S/", name: "Peruvian Sol" },
  { code: "EGP", symbol: "E£", name: "Egyptian Pound" },
  { code: "NGN", symbol: "₦", name: "Nigerian Naira" },
  { code: "KES", symbol: "KSh", name: "Kenyan Shilling" },
  { code: "PKR", symbol: "₨", name: "Pakistani Rupee" },
  { code: "BDT", symbol: "৳", name: "Bangladeshi Taka" },
  { code: "UAH", symbol: "₴", name: "Ukrainian Hryvnia" },
  { code: "RUB", symbol: "₽", name: "Russian Ruble" },
  { code: "QAR", symbol: "QR", name: "Qatari Riyal" },
  { code: "KWD", symbol: "KD", name: "Kuwaiti Dinar" },
  { code: "BHD", symbol: "BD", name: "Bahraini Dinar" },
  { code: "OMR", symbol: "OMR", name: "Omani Rial" },
  { code: "JOD", symbol: "JD", name: "Jordanian Dinar" },
  { code: "LKR", symbol: "Rs", name: "Sri Lankan Rupee" },
] as const;

const CURRENCY_CODE_SET = new Set(CURRENCY_OPTIONS.map((option) => option.code));

export function isCurrencyFieldType(type: string): boolean {
  return type === CURRENCY_FIELD_TYPE;
}

export function isValidCurrencyCode(code: string): boolean {
  return CURRENCY_CODE_SET.has(code.trim().toUpperCase());
}

export function normalizeCurrencyCode(
  code: string | undefined,
  fallback: string = FALLBACK_CURRENCY_CODE,
): string {
  const upper = (code ?? fallback).trim().toUpperCase();
  if (isValidCurrencyCode(upper)) {
    return upper;
  }
  const fallbackUpper = fallback.trim().toUpperCase();
  return isValidCurrencyCode(fallbackUpper) ? fallbackUpper : FALLBACK_CURRENCY_CODE;
}

export function currencyOptionLabel(option: CurrencyOption): string {
  return `${option.symbol} ${option.code} — ${option.name}`;
}

export function findCurrencyOption(code: string): CurrencyOption | undefined {
  const normalized = code.trim().toUpperCase();
  return CURRENCY_OPTIONS.find((option) => option.code === normalized);
}

export function parseCurrencyCodeFromRecord(record: Record<string, unknown>): string | undefined {
  const raw = record.currency_code;
  if (typeof raw !== "string" || !raw.trim()) {
    return undefined;
  }
  const normalized = raw.trim().toUpperCase();
  return isValidCurrencyCode(normalized) ? normalized : undefined;
}

export function normalizeCurrencyDecimals(
  decimals: number | undefined,
  fallback: number = DEFAULT_CURRENCY_DECIMALS,
): number {
  if (decimals === undefined || decimals === null || !Number.isFinite(decimals)) {
    return fallback;
  }
  const whole = Math.floor(decimals);
  if (whole < 0) {
    return 0;
  }
  if (whole > MAX_CURRENCY_DECIMALS) {
    return MAX_CURRENCY_DECIMALS;
  }
  return whole;
}

export function parseCurrencyDecimalsFromRecord(
  record: Record<string, unknown>,
): number | undefined {
  const raw = record.currency_decimals;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return normalizeCurrencyDecimals(raw);
  }
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed)) {
      return normalizeCurrencyDecimals(parsed);
    }
  }
  return undefined;
}

export type CurrencyDisplayOptions = {
  currencyCode?: string;
  currencyDecimals?: number;
  workspaceDefaultCurrency?: string;
};

export function resolveCurrencyCodeForField(options: CurrencyDisplayOptions): string {
  return normalizeCurrencyCode(
    options.currencyCode,
    options.workspaceDefaultCurrency ?? FALLBACK_CURRENCY_CODE,
  );
}

export function resolveCurrencyDecimalsForField(options: CurrencyDisplayOptions): number {
  return normalizeCurrencyDecimals(options.currencyDecimals);
}

/** Formats a stored amount for display (symbol + fixed fractional digits). */
export function formatCurrencyAmount(
  rawValue: string | number,
  options: CurrencyDisplayOptions = {},
): string {
  const trimmed = typeof rawValue === "string" ? rawValue.trim() : String(rawValue);
  if (!trimmed) {
    return "";
  }

  const parsed = Number(trimmed);
  const decimals = resolveCurrencyDecimalsForField(options);
  const code = resolveCurrencyCodeForField(options);
  const option = findCurrencyOption(code);
  const symbol = option?.symbol ?? "";

  if (!Number.isFinite(parsed)) {
    return symbol ? `${symbol}${trimmed}` : trimmed;
  }

  const formatted = parsed.toFixed(decimals);
  return symbol ? `${symbol}${formatted}` : formatted;
}
