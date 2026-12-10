"use client";

import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  icon?: ReactNode;
}

export function Field({ label, error, hint, icon, type = "text", className = "", ...rest }: Props) {
  const id = useId();
  const { d } = useI18n();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-ink-2">
        {label}
      </label>
      <motion.div
        className="relative"
        dir={rest.dir}
        animate={error ? { x: [0, -4, 4, -2, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.36, ease: ease.out }}
      >
        {icon && <span className="pointer-events-none absolute inset-y-0 start-0 grid w-11 place-items-center text-muted">{icon}</span>}
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={
            "h-13 w-full rounded-md bg-surface px-4 text-base text-ink ring-1 ring-inset ring-line-strong " +
            "shadow-[0_1px_2px_rgb(10_26_43/0.05)] outline-none transition-[box-shadow,background-color] duration-200 " +
            "placeholder:text-muted/70 hover:ring-ink/30 focus:ring-2 focus:ring-teal-ink " +
            "focus:shadow-[0_0_0_4px_rgb(14_185_169/0.14)] aria-[invalid]:ring-danger " +
            (icon ? "ps-11 " : "") +
            (isPassword ? "pe-12" : "")
          }
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-e-md text-muted transition-colors hover:text-ink"
            aria-label={shown ? d.auth.hide : d.auth.show}
            aria-pressed={shown}
          >
            {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        )}
      </motion.div>
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p
            key="err"
            id={`${id}-err`}
            className="mt-1.5 text-sm font-medium text-danger"
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: ease.out }}
          >
            {error}
          </motion.p>
        ) : hint ? (
          <motion.div key="hint" id={`${id}-hint`} className="mt-1.5 text-sm text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {hint}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
