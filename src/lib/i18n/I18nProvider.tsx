"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import ar from "./ar";
import en from "./en";
import fr, { type Dict } from "./fr";

export type Lang = "fr" | "ar" | "en";
export const LANGS: readonly Lang[] = ["ar", "fr", "en"];
const isLang = (v: unknown): v is Lang => v === "fr" || v === "ar" || v === "en";
export const LANG_KEY = "gedamak.lang";
const dicts: Record<Lang, Dict> = { fr, ar, en };

interface I18n {
  lang: Lang;
  dir: "ltr" | "rtl";
  d: Dict;
  setLang: (l: Lang) => void;
  /** Ticket numbers and counts always use Western digits for legibility at the counter. */
  num: (n: number) => string;
  time: (iso: string) => string;
  dateTime: (iso: string) => string;
}

const Ctx = createContext<I18n | null>(null);

/*
 * Language store. The head script sets <html lang> before paint; the server
 * snapshot is "fr" so hydration matches, then React switches to the saved
 * language without a mismatch.
 */
const langListeners = new Set<() => void>();
let currentLang: Lang | null = null;
const readLang = (): Lang => {
  if (currentLang === null) {
    const l = document.documentElement.lang;
    currentLang = isLang(l) ? l : "fr";
  }
  return currentLang;
};
const subscribeLang = (cb: () => void) => {
  langListeners.add(cb);
  return () => langListeners.delete(cb);
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "fr" as Lang);

  const setLang = useCallback((l: Lang) => {
    if (l === currentLang) return;
    const apply = () => {
      currentLang = l;
      // Direction changes in the same frame as the text, so the snapshot is already mirrored.
      document.documentElement.lang = l;
      document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
      flushSync(() => langListeners.forEach((fn) => fn()));
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const root = document.documentElement;
      root.classList.add("lang-swap");
      doc
        .startViewTransition(apply)
        .finished.catch(() => {})
        .finally(() => root.classList.remove("lang-swap"));
    } else {
      apply();
    }
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* private mode */
    }
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.lang = lang;
    el.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = dicts[lang].meta.title;
  }, [lang]);

  const value = useMemo<I18n>(() => {
    // English uses en-GB: 24-hour clock and day-month order, as at the counter.
    const locale = lang === "ar" ? "ar-MR-u-nu-latn" : lang === "en" ? "en-GB" : "fr-FR";
    const nf = new Intl.NumberFormat(locale);
    const tf = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
    const dtf = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return {
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      d: dicts[lang],
      setLang,
      num: (n) => nf.format(n),
      time: (iso) => tf.format(new Date(iso)),
      dateTime: (iso) => dtf.format(new Date(iso)),
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}

/** Runs before paint so Arabic visitors never see an LTR flash. */
export const langBootScript = `try{var l=localStorage.getItem("${LANG_KEY}");if(l!=="ar"&&l!=="fr"&&l!=="en"){var n=(navigator.language||"").slice(0,2);l=n==="ar"||n==="en"?n:"fr"}var h=document.documentElement;h.lang=l;h.dir=l==="ar"?"rtl":"ltr"}catch(e){}`;
