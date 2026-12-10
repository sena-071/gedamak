"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { Logo } from "@/components/brand/Logo";
import { LangSwitch } from "./LangSwitch";

/*
 * The sign-off: a dark horizon lit from behind, the brand's three lines in both
 * scripts, the plain links, and the name set across the full width as the
 * ground the page ends on. No contact details or social accounts: none exist yet.
 */
export function Footer() {
  const { d, dir } = useI18n();
  const col = "link-draw inline-flex h-10 items-center text-sm text-white/65 transition-colors hover:text-white";
  return (
    <footer className="on-dark relative isolate overflow-hidden bg-night text-white">
      {/* Horizon: the curve of a darker world with light rising behind it */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] overflow-hidden">
        <div className="glow-breathe absolute left-1/2 top-0 h-56 w-[70rem] max-w-[140%] -translate-x-1/2 bg-[radial-gradient(50%_70%_at_50%_100%,rgb(0_200_255/0.28),rgb(22_139_255/0.08)_55%,transparent_75%)]" />
        <div
          className="absolute left-1/2 top-40 size-[200rem] -translate-x-1/2 rounded-full bg-[#020817]"
          style={{
            boxShadow:
              "0 -1px 0 rgb(150 240 255 / 0.8), 0 -10px 40px -8px rgb(0 223 219 / 0.5), 0 -60px 140px -30px rgb(22 139 255 / 0.45)",
          }}
        />
      </div>
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 top-40 -z-20 bg-[#020817]" />

      <div className="wrap pt-60 sm:pt-64">
        <div className="mx-auto max-w-4xl text-center">
          <p lang="fr" dir="ltr" className="font-display text-[clamp(2rem,5.4vw,4.25rem)] leading-[1.05] tracking-[-0.03em]" style={{ fontFamily: "var(--font-geist), var(--font-ar), sans-serif" }}>
            Votre temps compte.
          </p>
          <p lang="fr" dir="ltr" className="mt-1 font-display text-[clamp(2rem,5.4vw,4.25rem)] leading-[1.05] tracking-[-0.03em] text-white/45" style={{ fontFamily: "var(--font-geist), var(--font-ar), sans-serif" }}>
            Une nouvelle façon d’attendre.
          </p>
          <p lang="ar" dir="rtl" className="mt-6 text-[clamp(1.5rem,3.4vw,2.6rem)] leading-snug text-mint" style={{ fontFamily: "var(--font-alexandria), sans-serif", fontWeight: 500 }}>
            وقتك يستحق الأفضل.
          </p>
        </div>

        <div className="mt-24 grid gap-10 border-t border-white/10 pt-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo tone="dark" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/60">{d.landing.footerNote}</p>
            <div className="mt-7">
              <LangSwitch tone="dark" />
            </div>
          </div>
          <nav className="md:col-span-3 md:col-start-7" aria-label={d.landing.footerProduct}>
            <p className="mb-2 text-sm font-semibold text-white">{d.landing.footerProduct}</p>
            <ul className="flex flex-col">
              <li><Link className={col} href="/#how">{d.nav.how}</Link></li>
              <li><Link className={col} href="/#sectors">{d.nav.sectors}</Link></li>
              <li><Link className={col} href="/#showcase">{d.nav.showcase}</Link></li>
            </ul>
          </nav>
          <nav className="md:col-span-3" aria-label={d.landing.footerAccount}>
            <p className="mb-2 text-sm font-semibold text-white">{d.landing.footerAccount}</p>
            <ul className="flex flex-col">
              <li><Link className={col} href="/login">{d.nav.login}</Link></li>
              <li><Link className={col} href="/register">{d.nav.register}</Link></li>
              <li><Link className={col} href="/operator">{d.nav.operator}</Link></li>
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-2 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between" style={{ textAlign: dir === "rtl" ? "right" : "left" }}>
          <span>
            <span dir="ltr">© {new Date().getFullYear()} GEDAMAK</span> <span lang="ar" className="ms-1.5">قدّامك</span>
          </span>
          <span>{d.landing.footerData}</span>
        </div>
      </div>

      {/* The name as the ground: the full measure of the column, dissolving into the floor */}
      <div className="wrap mt-10" aria-hidden="true" dir="ltr">
        <svg viewBox="0 0 1000 152" className="block w-full">
          <defs>
            <linearGradient id="ft-geda" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f1f7ff" stopOpacity="0.5" />
              <stop offset="1" stopColor="#f1f7ff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ft-mak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#00dfdb" stopOpacity="0.75" />
              <stop offset="1" stopColor="#00c8ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <text
            x="0"
            y="152"
            textLength="1000"
            lengthAdjust="spacing"
            fontSize="206"
            fontWeight="700"
            letterSpacing="-6"
            style={{ fontFamily: "var(--font-geist), sans-serif" }}
          >
            <tspan fill="url(#ft-geda)">GEDA</tspan>
            <tspan fill="url(#ft-mak)">MAK</tspan>
          </text>
        </svg>
      </div>
    </footer>
  );
}
