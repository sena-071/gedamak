"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { Logo } from "@/components/brand/Logo";
import { LangSwitch } from "./LangSwitch";

export function Footer() {
  const { d } = useI18n();
  const col = "link-draw inline-flex h-9 items-center text-sm text-white/70 transition-colors hover:text-white";
  return (
    <footer className="on-dark border-t border-white/10 bg-night-2 text-white">
      <div className="wrap grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-5">
          <Logo tone="dark" />
          <p className="mt-5 max-w-sm text-sm text-white/65">{d.landing.footerNote}</p>
          <p className="mt-2 max-w-sm text-sm text-white/45">{d.landing.footerData}</p>
          <div className="mt-7">
            <LangSwitch tone="dark" />
          </div>
        </div>
        <nav className="md:col-span-3 md:col-start-7" aria-label={d.landing.footerProduct}>
          <p className="mb-3 text-sm font-semibold text-white">{d.landing.footerProduct}</p>
          <ul className="flex flex-col">
            <li><Link className={col} href="/#how">{d.nav.how}</Link></li>
            <li><Link className={col} href="/#sectors">{d.nav.sectors}</Link></li>
            <li><Link className={col} href="/#showcase">{d.nav.showcase}</Link></li>
          </ul>
        </nav>
        <nav className="md:col-span-3" aria-label={d.landing.footerAccount}>
          <p className="mb-3 text-sm font-semibold text-white">{d.landing.footerAccount}</p>
          <ul className="flex flex-col">
            <li><Link className={col} href="/login">{d.nav.login}</Link></li>
            <li><Link className={col} href="/register">{d.nav.register}</Link></li>
            <li><Link className={col} href="/operator">{d.nav.operator}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="wrap flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-white/50">
        <span>© {new Date().getFullYear()} GEDAMAK · قدّامك</span>
        <span>{d.brand.slogan}</span>
      </div>
    </footer>
  );
}
