"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Logo } from "@/components/brand/Logo";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { LangSwitch } from "./LangSwitch";

/**
 * Sign-in screens: the form on warm paper, the brand stage on midnight with an
 * illustrative ticket that counts down once (it is labelled as an example).
 */
export function AuthLayout({ title, lead, children, footer }: { title: string; lead: string; children: ReactNode; footer?: ReactNode }) {
  const { d } = useI18n();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col">
        <div className="flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" aria-label={d.brand.name} className="rounded-md">
            <Logo />
          </Link>
          <LangSwitch />
        </div>
        <main id="main" className="flex flex-1 items-center px-5 sm:px-8 lg:px-12">
          <motion.div
            className="mx-auto w-full max-w-[25rem] py-12"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: ease.out }}
          >
            <h1 className="text-[2.25rem] leading-tight">{title}</h1>
            <p className="mt-3 text-muted">{lead}</p>
            <div className="mt-9">{children}</div>
            {footer && <div className="mt-9 border-t border-line pt-6 text-sm text-muted">{footer}</div>}
          </motion.div>
        </main>
      </div>
      <Stage />
    </div>
  );
}

function Stage() {
  const { d } = useI18n();
  const reduce = useReducedMotion();
  const [ahead, setAhead] = useState(4);
  // Counts down once, then rests: no loop to pause.
  useEffect(() => {
    if (reduce) return;
    if (ahead <= 2) return;
    const t = setTimeout(() => setAhead((a) => a - 1), 1600);
    return () => clearTimeout(t);
  }, [ahead, reduce]);

  return (
    <aside className="on-dark relative isolate hidden overflow-hidden bg-night text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16" aria-hidden="true">
      <div className="dot-field absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_70%_40%,rgb(14_185_169/0.2),transparent)]" />
      <svg viewBox="0 0 400 400" className="absolute -end-48 -top-40 -z-10 size-[40rem]">
        <motion.circle
          cx="200" cy="200" r="170" fill="none" stroke="rgb(94 227 211 / 0.1)" strokeWidth="26" strokeLinecap="round"
          transform="rotate(-90 200 200)"
          initial={{ pathLength: 0 }} animate={{ pathLength: 0.72 }} transition={{ duration: 2, ease: ease.out, delay: 0.2 }}
        />
      </svg>
      <span className="self-start rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/65 ring-1 ring-inset ring-white/10">{d.landing.boardDemo}</span>
      <motion.div
        className="mx-auto w-full max-w-[23rem]"
        initial={{ opacity: 0, y: 40, rotate: reduce ? 0 : -2 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ duration: 1, ease: ease.out, delay: 0.15 }}
      >
        <WalletTicket
          size="md"
          number="A-042"
          institution={d.landing.demoInstitution}
          service={d.landing.demoService}
          status="waiting"
          ahead={ahead}
          eta={ahead * 3}
          current={`A-0${42 - ahead - 1}`}
          issuedAt="09:41"
          live="live"
          ground="var(--color-night)"
        />
      </motion.div>
      <div>
        <p className="font-display max-w-[18ch] text-[2rem] font-semibold leading-tight">{d.auth.stageTitle}</p>
        <p className="mt-3 max-w-sm text-white/65">{d.auth.stageLead}</p>
      </div>
    </aside>
  );
}
