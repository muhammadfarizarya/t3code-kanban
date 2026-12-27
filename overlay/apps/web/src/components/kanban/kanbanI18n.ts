import { useLocale } from "gt-react";

export type KanbanLang = "en" | "id";
export type KanbanLangPreference = "auto" | KanbanLang;

export function detectKanbanLang(
  locale?: string | null,
  preference?: KanbanLangPreference,
): KanbanLang {
  if (preference === "en" || preference === "id") return preference;
  const raw =
    locale ||
    (typeof document !== "undefined" ? document.documentElement.lang : "") ||
    (typeof navigator !== "undefined" ? navigator.language : "") ||
    "en";
  return raw.toLowerCase().startsWith("id") ? "id" : "en";
}

export function useKanbanLang(preference?: KanbanLangPreference): KanbanLang {
  const locale = useLocale();
  return detectKanbanLang(locale, preference);
}

/** Returns Indonesian text when lang is "id", otherwise English. */
export function tk(lang: KanbanLang, id: string, en: string): string {
  return lang === "id" ? id : en;
}
