"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { LangSwitch } from "./LangSwitch";

/**
 * Landing navigation. Light-on-dark over the midnight hero, frosted paper once
 * the page scrolls past it. The active section is tracked with an
 * IntersectionObserver and marked by a sliding indicator.
 */
export function SiteHeader() {
  const { d } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [overHero, setOverHero] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const links = [
    { id: "how", label: d.nav.how },
    { id: "sectors", label: d.nav.sectors },
    { id: "showcase", label: d.nav.showcase },
  ];

  useEffect(() => {
    const onScroll = () => {
      const hero = document.getElementById("hero");
      setOverHero(hero ? hero.getBoundingClientRect().bottom > 64 : false);
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    const els = ["how", "sectors", "showcase"].map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // The open menu is modal: focus moves in, Tab stays inside, Escape closes, focus returns to the button.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const btn = menuBtn.current;
    const id = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("button")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "Tab" || !panel.current) return;
      const f = [...panel.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")];
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      btn?.focus({ preventScroll: true });
    };
  }, [open]);

  const dark = overHero;
  const cta = user ? "/app" : "/register";
  const shown = overHero ? null : active;

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[80] rounded-md bg-night px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {d.common.skip}
      </a>
      <header
        className={`sticky top-0 z-50 transition-[background-color,box-shadow,color] duration-500 ease-[var(--ease-out)] ${
          dark
            ? `on-dark text-white ${scrolled ? "bg-night/70 backdrop-blur-xl backdrop-saturate-150" : "bg-night"}`
            : "bg-night/70 text-ink backdrop-blur-xl backdrop-saturate-150"
        }`}
      >
        {/* a hairline of light under the bar once the page moves */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(90deg,transparent,rgb(0_223_219/0.45)_30%,rgb(22_139_255/0.45)_70%,transparent)] transition-opacity duration-500 ${scrolled ? "opacity-100" : "opacity-0"}`}
        />
        <nav className="wrap flex h-16 items-center gap-6" aria-label={d.nav.primary}>
          <Link href="/" aria-label={d.brand.name} className="shrink-0 rounded-md">
            <Logo tone={dark ? "dark" : "light"} />
          </Link>
          <ul className="ms-2 hidden items-center lg:flex">
            {links.map((l) => (
              <li key={l.id}>
                <a
                  href={`#${l.id}`}
                  className={`relative inline-flex h-10 items-center px-3.5 text-sm font-medium transition-colors ${
                    dark ? "text-white/70 hover:text-white" : "text-ink-2 hover:text-ink"
                  } ${shown === l.id ? "!text-ink" : ""}`}
                  aria-current={shown === l.id ? "true" : undefined}
                >
                  {l.label}
                  {shown === l.id && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-x-3.5 -bottom-px h-0.5 rounded-full bg-teal-ink"
                      transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    />
                  )}
                </a>
              </li>
            ))}
          </ul>
          <div className="ms-auto hidden items-center gap-2 md:flex">
            <LangSwitch tone={dark ? "dark" : "light"} />
            {!user && (
              <Link
                href="/login"
                className={`inline-flex h-11 items-center rounded-md px-3.5 text-sm font-semibold transition-colors ${
                  dark ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-ink-2 hover:bg-sand hover:text-ink"
                }`}
              >
                {d.nav.login}
              </Link>
            )}
            <ButtonLink href={cta} variant={dark ? "glow" : "primary"}>
              {user ? d.nav.tickets : d.nav.getTicket}
            </ButtonLink>
          </div>
          <button
            ref={menuBtn}
            className={`ms-auto grid size-11 place-items-center rounded-md md:hidden ${dark ? "text-white" : "text-ink"}`}
            aria-label={d.nav.menu}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-6" aria-hidden="true" />
          </button>
        </nav>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={d.nav.menu}
            className="on-dark fixed inset-0 z-[65] flex flex-col bg-night text-white md:hidden"
            initial={{ opacity: 0, clipPath: "inset(0 0 100% 0)" }}
            animate={{ opacity: 1, clipPath: "inset(0 0 0% 0)" }}
            exit={{ opacity: 0, clipPath: "inset(0 0 100% 0)", transition: { duration: 0.3, ease: ease.inOut } }}
            transition={{ duration: 0.5, ease: ease.out }}
          >
            <div aria-hidden="true" className="dot-field absolute inset-0 -z-10" />
            <div className="wrap flex h-16 items-center justify-between">
              <Logo tone="dark" />
              <button className="grid size-11 place-items-center rounded-md" aria-label={d.nav.closeMenu} onClick={() => setOpen(false)}>
                <X className="size-6" aria-hidden="true" />
              </button>
            </div>
            <motion.ul
              className="wrap mt-8 flex flex-col"
              initial="h"
              animate="s"
              variants={{ s: { transition: { staggerChildren: 0.06, delayChildren: 0.15 } } }}
            >
              {[
                ...links.map((l) => ({ href: `#${l.id}`, label: l.label })),
                ...(user ? [] : [{ href: "/login", label: d.nav.login }]),
              ].map((l) => (
                <motion.li key={l.href} variants={{ h: { opacity: 0, y: 18 }, s: { opacity: 1, y: 0 } }} transition={{ duration: 0.45, ease: ease.out }}>
                  <a
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex h-16 items-center justify-between border-b border-white/10 font-display text-2xl font-semibold"
                  >
                    {l.label}
                    <ArrowRight className="flip-rtl size-5 text-mint" aria-hidden="true" />
                  </a>
                </motion.li>
              ))}
            </motion.ul>
            <div className="wrap safe-bottom mt-auto flex flex-col gap-4 pb-6">
              <LangSwitch tone="dark" />
              <ButtonLink href={cta} variant="glow" size="lg" className="w-full">
                {user ? d.nav.tickets : d.nav.getTicket}
              </ButtonLink>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
