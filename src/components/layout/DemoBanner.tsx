"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, FlaskConical, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apiMode, getApi } from "@/lib/api";
import { DEMO_ACCOUNTS, resetMockData } from "@/lib/api/mock-adapter";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";

/** Visible on every screen whenever the app runs on the local demo adapter. */
export function DemoBanner() {
  const { d } = useI18n();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  // Publish the banner height so full-screen layouts (the hero) can subtract it.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--banner", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--banner");
    };
  }, []);
  if (apiMode !== "mock") return null;
  const roles = (["customer", "employee", "admin"] as const).map((k) => ({ k, label: d.demo[k], ...DEMO_ACCOUNTS[k] }));
  return (
    <div ref={box} className="on-dark relative z-[55] border-b border-line bg-[#020a16] text-white">
      <div className="wrap flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-xs">
        <FlaskConical className="size-4 shrink-0 text-mint" aria-hidden="true" />
        <span className="flex-1 text-white/80">
          <span className="sm:hidden">{d.demo.short}</span>
          <span className="max-sm:hidden">{d.demo.banner}</span>
        </span>
        <button
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-semibold text-white transition-colors hover:bg-white/10"
          aria-expanded={open}
          aria-controls="demo-accounts"
          onClick={() => setOpen((o) => !o)}
        >
          {d.demo.accounts}
          <ChevronDown className={`size-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="demo-accounts"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: ease.out }}
            className="overflow-hidden"
          >
            <div className="wrap flex flex-wrap items-center gap-2 pb-3 text-xs">
              {roles.map((r) => (
                <Link
                  key={r.k}
                  href={`/login?as=${r.k}`}
                  onClick={() => setOpen(false)}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.07] px-3.5 ring-1 ring-inset ring-white/12 transition-colors hover:bg-white/15"
                >
                  <b className="font-semibold text-mint">{r.label}</b>
                  <span dir="ltr" className="text-white/75">
                    {r.email}
                  </span>
                </Link>
              ))}
              <span className="text-white/60" dir="ltr">
                {DEMO_ACCOUNTS.customer.password}
              </span>
              <span className="basis-full text-white/60 sm:basis-auto">{d.demo.tip}</span>
              <button
                className="ms-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3 font-semibold text-white/85 transition-colors hover:bg-white/10"
                onClick={async () => {
                  resetMockData();
                  await getApi().signOut(); // clears this tab's demo session and notifies the app
                  setOpen(false);
                  router.push("/");
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {d.demo.reset}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
