"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { useI18n, type Lang } from "@/lib/i18n/I18nProvider";

const opts: { id: Lang; label: string; name: string }[] = [
  { id: "ar", label: "ع", name: "العربية" },
  { id: "fr", label: "FR", name: "Français" },
];

/** Two-way language switch; the pill slides between scripts. */
export function LangSwitch({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { lang, setLang, d } = useI18n();
  const uid = useId();
  return (
    <div
      role="radiogroup"
      aria-label={d.nav.language}
      className={`relative inline-flex h-11 items-center rounded-full p-1 ring-1 ring-inset ${
        tone === "dark" ? "bg-white/[0.06] ring-white/15" : "bg-sand ring-line"
      }`}
      dir="ltr"
    >
      {opts.map((o) => {
        const on = lang === o.id;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            aria-label={o.name}
            lang={o.id}
            onClick={() => setLang(o.id)}
            className={`relative z-10 h-9 min-w-11 rounded-full px-3 text-sm font-semibold transition-colors duration-300 ${
              on ? "text-night" : tone === "dark" ? "text-white/70 hover:text-white" : "text-muted hover:text-ink"
            } ${o.id === "ar" ? "font-display text-base" : ""}`}
          >
            {on && (
              <motion.span
                layoutId={`lang-pill-${uid}`}
                className={`absolute inset-0 -z-10 rounded-full ${tone === "dark" ? "bg-white" : "bg-surface shadow-[0_1px_3px_rgb(10_26_43/0.15)]"}`}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
