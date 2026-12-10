"use client";

import { AtSign, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { apiMode, getApi, toApiError, type ApiError } from "@/lib/api";
import { DEMO_ACCOUNTS } from "@/lib/api/mock-adapter";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { isEmail, safeNext } from "@/lib/validate";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/bits";

const link = "link-draw font-semibold text-teal-ink";

function LoginForm() {
  const { d } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  // Demo mode only: /login?as=employee pre-fills that demo account.
  const as = params.get("as") as keyof typeof DEMO_ACCOUNTS | null;
  const demo = apiMode === "mock" && as && as in DEMO_ACCOUNTS ? DEMO_ACCOUNTS[as] : null;
  const [email, setEmail] = useState(demo?.email ?? "");
  const [password, setPassword] = useState(demo?.password ?? "");
  const [errs, setErrs] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const v = {
      email: isEmail(email) ? undefined : d.auth.v.email,
      password: password ? undefined : d.auth.v.required,
    };
    setErrs(v);
    if (v.email || v.password) return;
    setBusy(true);
    setError(null);
    try {
      await getApi().signIn(email.trim(), password);
      const fallback = as === "employee" ? "/operator" : as === "admin" ? "/admin" : "/app";
      router.replace(safeNext(params.get("next"), fallback));
    } catch (err) {
      setError(toApiError(err));
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title={d.auth.loginTitle}
      lead={d.auth.loginLead}
      footer={
        <>
          {d.auth.noAccount}{" "}
          <Link href="/register" className={link}>
            {d.auth.createOne}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {error && <ErrorNote error={error} />}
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
        <Field
          label={d.auth.password}
          type="password"
          autoComplete="current-password"
          dir="ltr"
          icon={<LockKeyhole className="size-[18px]" aria-hidden="true" />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errs.password}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" className={`${link} inline-flex h-11 items-center text-sm`}>
            {d.auth.forgot}
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {d.auth.signIn}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
