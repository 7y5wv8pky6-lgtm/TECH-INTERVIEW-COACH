/**
 * Lightweight i18n: Hebrew (RTL) and English (LTR).
 * - The UI language is a per-device preference (localStorage), independent of the interview language
 *   saved in the profile (which decides the language of AI questions and feedback).
 * - Sets <html lang dir> so layout mirrors correctly, and tells the API client which language to request.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { message, UI_LANGUAGES, type UiLang } from "../../../shared/messages";
import { setApiLanguage } from "../lib/api";
import { STRINGS, type StringKey } from "./strings";

const STORAGE_KEY = "tic:lang";

function initialLang(): UiLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (UI_LANGUAGES as readonly string[]).includes(saved)) return saved as UiLang;
  } catch {
    /* storage unavailable */
  }
  return "he";
}

type Vars = Record<string, string | number>;

interface I18n {
  lang: UiLang;
  dir: "rtl" | "ltr";
  locale: string;
  setLang: (l: UiLang) => void;
  /** UI string, or a shared validation/API message key (v.* / e.*). */
  t: (key: StringKey | string, vars?: Vars) => string;
}

const Ctx = createContext<I18n | null>(null);

const interpolate = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : s);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<UiLang>(initialLang);
  setApiLanguage(lang); // synchronous, so the very first request already carries the right language

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "he" ? "rtl" : "ltr";
    document.title = lang === "he" ? "Tech Interview Coach – מאמן ראיונות" : "Tech Interview Coach";
  }, [lang]);

  const setLang = useCallback((l: UiLang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Vars) => {
      const table = STRINGS[lang] as Record<string, string>;
      return interpolate(key in table ? table[key]! : message(lang, key), vars);
    },
    [lang],
  );

  const value = useMemo<I18n>(
    () => ({ lang, dir: lang === "he" ? "rtl" : "ltr", locale: lang === "he" ? "he-IL" : "en-US", setLang, t }),
    [lang, setLang, t],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
