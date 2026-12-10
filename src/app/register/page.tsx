"use client";

import { motion } from "motion/react";
import { AtSign, LockKeyhole, MailCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getApi, toApiError, type ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { MIN_PASSWORD, isEmail } from "@/lib/validate";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/bits";

const link = "link-draw font-semibold text-teal-ink";

/** 0 too short, 1 fair, 2 strong (length plus mixed character kinds). */
function strength(p: string) {
  if (p.length < MIN_PASSWORD) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  return p.length >= 12 || kinds >= 3 ? 2 : 1;
}

export default function RegisterPage() {
  const { d } = useI18n();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);
  const level = strength(password);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const v = {
      email: isEmail(email) ? undefined : d.auth.v.email,
      password: password.length >= MIN_PASSWORD ? undefined : d.auth.v.password,
    };
    setErrs(v);
    if (v.email || v.password) return;
    setBusy(true);
    setError(null);
    try {
      // Public sign-up creates a customer account only; no role is sent.
      const r = await getApi().signUp(email.trim(), password, name.trim() || undefined);
      if (r.needsConfirmation) {
        setConfirmSent(true);
        setBusy(false);
      } else {
        router.replace("/app");
      }
    } catch (err) {
      setError(toApiError(err));
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={d.auth.registerTitle}
      lead={d.auth.registerLead}
      footer={
        <>
          {d.auth.haveAccount}{" "}
          <Link href="/login" className={link}>
            {d.auth.signInLink}
          </Link>
          <p className="mt-2 text-xs">{d.auth.staffNote}</p>
        </>
      }
    >
      {confirmSent ? (
        <motion.div
          className="rounded-lg bg-mint-soft p-6 text-navy"
          role="status"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: ease.out }}
        >
          <MailCheck className="size-7 text-teal-ink" aria-hidden="true" />
          <p className="mt-3 font-semibold">{d.auth.confirmEmail}</p>
          <ButtonLink href="/login" className="mt-5">
            {d.auth.signInLink}
          </ButtonLink>
        </motion.div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          {error && <ErrorNote error={error} />}
          <Field
            label={d.auth.fullName}
            autoComplete="name"
            icon={<UserRound className="size-[18px]" aria-hidden="true" />}
            value={name}
            onChange={(e) => setName(e.target.value)}
            hint={d.auth.fullNameHint}
            maxLength={80}
          />
          <Field
            label={d.auth.email}
            type="email"
            autoComplete="email"
            inputMode="email"
            dir="ltr"
            icon={<AtSign className="size-[18px]" aria-hidden="true" />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errs.email}
          />
          <div>
            <Field
              label={d.auth.password}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              icon={<LockKeyhole className="size-[18px]" aria-hidden="true" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errs.password}
            />
            {!errs.password && (
              <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
                <span className="grid flex-1 grid-cols-3 gap-1" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1 overflow-hidden rounded-full bg-sand">
                      <motion.span
                        className={`block h-full rounded-full ${level === 2 ? "bg-teal-ink" : level === 1 ? "bg-navy-2" : "bg-line-strong"}`}
                        initial={false}
                        animate={{ width: password && i <= level ? "100%" : "0%" }}
                        transition={{ duration: 0.3, ease: ease.out }}
                      />
                    </span>
                  ))}
                </span>
                <span className="w-20 text-end text-xs text-muted">{password ? d.auth.strength[level] : d.auth.v.password}</span>
              </div>
            )}
          </div>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {d.auth.signUp}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
