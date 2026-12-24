import {
  getLanguage,
  isLanguage,
  registerCatalogs,
  setLanguage,
  subscribeLanguage,
  systemLanguage,
  type Language,
} from "@see/i18n";
import { CATALOGS } from "@see/i18n/catalogs";
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "seefuture.locale";

/** Avant le premier rendu : langue choisie, sinon celle du système, sinon l'anglais. */
export function initLanguage(): void {
  registerCatalogs(CATALOGS);
  const stored = window.localStorage.getItem(STORAGE_KEY);
  setLanguage(isLanguage(stored) ? stored : systemLanguage(navigator.languages ?? []));
  document.documentElement.lang = getLanguage();
}

export function chooseLanguage(language: Language): void {
  window.localStorage.setItem(STORAGE_KEY, language);
  document.documentElement.lang = language;
  setLanguage(language);
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage);
}
