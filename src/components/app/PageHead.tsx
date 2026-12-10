"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { ease } from "@/lib/motion";

/** `shared` names the title for a view transition, so it can travel from the card that led here. */
export function PageHead({ title, lead, aside, back, shared }: { title: string; lead?: ReactNode; aside?: ReactNode; back?: ReactNode; shared?: string }) {
  return (
    <div className="pb-8 pt-8 sm:pt-12">
      {back && <div className="mb-5">{back}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <motion.h1
            className="text-[2rem] leading-tight sm:text-[2.5rem]"
            initial={shared ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: ease.out }}
          >
            {shared ? (
              <ViewTransition name={shared} share="morph" default="none">
                <span className="inline-block">{title}</span>
              </ViewTransition>
            ) : (
              title
            )}
          </motion.h1>
          {lead && <div className="mt-2 text-muted">{lead}</div>}
        </div>
        {aside}
      </div>
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      transitionTypes={["nav-back"]}
      className="group inline-flex h-10 items-center gap-2 rounded-full pe-4 ps-1 text-sm font-medium text-ink-2 transition-colors hover:text-ink"
    >
      <span className="grid size-8 place-items-center rounded-full bg-surface ring-1 ring-line transition-transform duration-300 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5">
        <svg viewBox="0 0 24 24" className="flip-rtl size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </span>
      {label}
    </Link>
  );
}
