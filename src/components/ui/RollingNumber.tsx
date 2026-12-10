"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ease } from "@/lib/motion";

/**
 * Ticket numbers such as "A-042" or "12": each digit sits in its own slot and
 * rolls to its new value; letters and separators stay still. Screen readers get
 * the whole value once.
 */
export function RollingNumber({ value, className = "" }: { value: string | number; className?: string }) {
  const text = String(value);
  const reduce = useReducedMotion();
  const chars = text.split("");
  return (
    <span className={`inline-flex items-baseline ${className}`} dir="ltr" aria-label={text} role="text">
      {chars.map((c, i) => {
        // Key by position from the right so a growing number rolls its units digit.
        const key = chars.length - i;
        if (!/\d/.test(c)) {
          return (
            <span key={`s${key}`} aria-hidden="true">
              {c}
            </span>
          );
        }
        return (
          <span key={`d${key}`} aria-hidden="true" className="relative inline-block overflow-hidden" style={{ width: "0.62em" }}>
            <span className="invisible">0</span>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={c}
                className="absolute inset-0 text-center"
                initial={reduce ? { opacity: 0 } : { y: "-100%", opacity: 0, filter: "blur(2px)" }}
                animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { y: "100%", opacity: 0, filter: "blur(2px)" }}
                transition={{ duration: 0.5, ease: ease.out, delay: (chars.length - i - 1) * 0.04 }}
              >
                {c}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}
