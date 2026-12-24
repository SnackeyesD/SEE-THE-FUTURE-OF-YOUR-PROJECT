/**
 * Langues de l'application (ADR 0028). Le texte français du code est la clé ;
 * `locales/<langue>/*.json` donne sa traduction. `npm run i18n:check` refuse une
 * traduction absente, en trop, ou dont les variables diffèrent.
 */
export const LANGUAGES = [
  { id: "en", label: "English", locale: "en-US", beta: true },
  { id: "es", label: "Español", locale: "es-ES", beta: true },
  { id: "fr", label: "Français", locale: "fr-FR", beta: false },
  { id: "de", label: "Deutsch", locale: "de-DE", beta: true },
  { id: "pt-BR", label: "Português (Brasil)", locale: "pt-BR", beta: true },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];
export type Catalog = Readonly<Record<string, string>>;
export type Variables = Readonly<Record<string, string | number | null | undefined>>;

const SOURCE: Language = "fr";
const FALLBACK: Language = "en";

const catalogs = new Map<Language, Record<string, string>>();
const listeners = new Set<() => void>();
let current: Language = SOURCE;

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.id === value);
}

/** Langue proposée au premier lancement : la première connue du système, sinon l'anglais. */
export function systemLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0];
    const match = LANGUAGES.find((language) => language.id.split("-")[0] === base);
    if (match) return match.id;
  }
  return FALLBACK;
}

export function registerCatalogs(entries: Partial<Record<Language, readonly Catalog[]>>): void {
  for (const language of LANGUAGES) {
    const parts = entries[language.id];
    if (parts) catalogs.set(language.id, Object.assign({}, catalogs.get(language.id), ...parts));
  }
}

export function getLanguage(): Language {
  return current;
}

export function setLanguage(language: Language): void {
  if (language === current) return;
  current = language;
  for (const listener of listeners) listener();
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Étiquette régionale pour `Intl` : celle du système si elle est de la même langue. */
export function getLocale(): string {
  const { locale } = LANGUAGES.find((language) => language.id === current) ?? LANGUAGES[0];
  if (current === "pt-BR") return locale;
  const preferred = typeof navigator === "undefined" ? [] : (navigator.languages ?? []);
  return preferred.find((tag) => tag.toLowerCase().startsWith(`${current}-`)) ?? locale;
}

/** Marque un texte à traduire plus tard, avec `t`, là où il est affiché. */
export function msg(text: string): string {
  return text;
}

export function t(text: string, variables?: Variables): string {
  const translated =
    current === SOURCE
      ? text
      : (catalogs.get(current)?.[text] ?? catalogs.get(FALLBACK)?.[text] ?? text);
  if (!variables) return translated;
  return translated.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in variables ? String(variables[name] ?? "") : whole,
  );
}

/** Choisit le singulier ou le pluriel selon les règles de la langue ; `{count}` est le nombre. */
export function plural(count: number, one: string, other: string, variables?: Variables): string {
  const form = new Intl.PluralRules(getLocale()).select(count);
  return t(form === "one" ? one : other, { count: formatCount(count), ...variables });
}

function formatCount(count: number): string {
  return new Intl.NumberFormat(getLocale()).format(count);
}

function separators(): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(getLocale(), { useGrouping: true }).formatToParts(12345.6);
  const find = (type: string, usual: string) =>
    parts.find((part) => part.type === type)?.value ?? usual;
  return { group: find("group", " "), decimal: find("decimal", ".") };
}

/**
 * Lit un nombre saisi dans la langue courante ; `NaN` s'il est vide ou ambigu.
 *
 * Le séparateur de milliers n'est admis que devant des groupes de trois chiffres :
 * « 0,05 » saisi en anglais est lu 0,05, jamais 5.
 */
export function parseNumber(raw: string): number {
  const text = raw.trim().replace(/[\s\u00a0\u202f]/g, "").replace(/[’']/g, "");
  if (!text) return Number.NaN;
  const { group, decimal } = separators();
  let normal = text;
  if (group === "," || group === ".") {
    const escaped = group === "." ? "\\." : ",";
    if (new RegExp(`^[-+]?[1-9]\\d{0,2}(${escaped}\\d{3})+(\\D\\d*)?$`).test(text)) {
      normal = text.split(group).join("");
    }
  }
  if (decimal === "," || !normal.includes(".")) normal = normal.replace(",", ".");
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(normal) ? Number(normal) : Number.NaN;
}

/** Écrit un nombre dans un champ de saisie : relu par `parseNumber`, il redonne la même valeur. */
export function inputNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  const text = String(value);
  return separators().decimal === "," ? text.replace(".", ",") : text;
}
