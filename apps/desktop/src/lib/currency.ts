import { getLocale } from "@see/i18n";
const EURO = "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK";
const BY_CURRENCY: Record<string, string> = {
  EUR: EURO,
  USD: "US EC SV PR PA",
  GBP: "GB",
  CHF: "CH LI",
  CAD: "CA",
  AUD: "AU",
  NZD: "NZ",
  BRL: "BR",
  MXN: "MX",
  ARS: "AR",
  CLP: "CL",
  COP: "CO",
  PEN: "PE",
  UYU: "UY",
  JPY: "JP",
  KRW: "KR",
  INR: "IN",
  IDR: "ID",
  SGD: "SG",
  AED: "AE",
  SAR: "SA",
  ILS: "IL",
  TRY: "TR",
  SEK: "SE",
  NOK: "NO",
  DKK: "DK",
  PLN: "PL",
  CZK: "CZ",
  HUF: "HU",
  RON: "RO",
  XOF: "BJ BF CI GW ML NE SN TG",
  XAF: "CM CF CG GA GQ TD",
  CDF: "CD",
  NGN: "NG",
  GHS: "GH",
  KES: "KE",
  ZAR: "ZA",
  MAD: "MA",
  TND: "TN",
  DZD: "DZ",
  EGP: "EG",
};
const BY_REGION = new Map(
  Object.entries(BY_CURRENCY).flatMap(([code, regions]) =>
    regions.split(" ").map((region) => [region, code] as const),
  ),
);

/** Devise de la région du système ; vide quand elle est inconnue, à choisir alors. */
export function systemCurrency(language: string = navigator.language): string {
  try {
    const region = new Intl.Locale(language).maximize().region;
    return (region && BY_REGION.get(region)) || "";
  } catch {
    return "";
  }
}

export interface CurrencyOption {
  code: string;
  label: string;
}

/** Devises connues du système, avec leur nom. */
export function currencyOptions(): CurrencyOption[] {
  const codes =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("currency")
      : Object.keys(BY_CURRENCY).sort();
  const names = new Intl.DisplayNames([getLocale()], { type: "currency" });
  return codes.map((code) => ({ code, label: `${code} — ${names.of(code) ?? code}` }));
}
