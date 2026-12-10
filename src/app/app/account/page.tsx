"use client";

import { ArrowRight, KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useAppData } from "@/lib/hooks/appData";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { useCatalog } from "@/lib/hooks/live";
import { PageHead } from "@/components/app/PageHead";
import { LangSwitch } from "@/components/layout/LangSwitch";
import { Button } from "@/components/ui/Button";

export default function AccountPage() {
  const { d, lang } = useI18n();
  const { user } = useAuth();
  const { roles } = useAppData();
  const catalog = useCatalog();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await getApi().signOut();
    } finally {
      router.replace("/");
    }
  }

  const instName = (id: string) => nameOf(lang, catalog.data?.institutions.find((i) => i.id === id)) || "—";
  const initial = (user?.email ?? "?").slice(0, 1).toUpperCase();
  const row = "flex min-h-16 flex-wrap items-center justify-between gap-3 px-5 py-3";
  const link = "group inline-flex h-11 items-center gap-2 text-sm font-semibold text-teal-ink";

  return (
    <div className="wrap max-w-2xl">
      <PageHead title={d.account.title} />
      <div className="mb-6 flex items-center gap-4">
        <span className="font-display grid size-14 place-items-center rounded-full bg-navy text-2xl font-semibold text-mint" aria-hidden="true">
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold" dir="ltr">
            {user?.email}
          </p>
          <p className="text-sm text-muted">
            {roles.isAdmin ? d.account.roleAdmin : roles.isStaff ? d.account.roleEmployee : d.account.roleCustomer}
          </p>
        </div>
      </div>
      <dl className="divide-y divide-line overflow-hidden rounded-lg bg-surface ring-1 ring-line">
        <div className={row}>
          <dt className="text-sm text-muted">{d.account.language}</dt>
          <dd>
            <LangSwitch />
          </dd>
        </div>
        {roles.assignments.length > 0 && (
          <div className={row}>
            <dt className="text-sm text-muted">{d.account.role}</dt>
            <dd className="flex flex-col items-end gap-1 text-sm">
              {roles.assignments.map((a) => (
                <span key={a.id}>
                  {instName(a.institution_id)} · {a.staff_role === "admin" ? d.account.roleAdmin : d.account.roleEmployee}
                </span>
              ))}
            </dd>
          </div>
        )}
        {roles.isStaff && (
          <div className={row}>
            <dt className="text-sm text-muted">{d.nav.operator}</dt>
            <dd>
              <Link href="/operator" className={link}>
                {d.operator.open}
                <ArrowRight className="flip-rtl size-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
              </Link>
            </dd>
          </div>
        )}
        <div className={row}>
          <dt className="text-sm text-muted">{d.auth.password}</dt>
          <dd>
            <Link href="/reset-password" className={link}>
              <KeyRound className="size-4" aria-hidden="true" />
              {d.account.password}
            </Link>
          </dd>
        </div>
      </dl>
      <Button variant="danger" className="mt-8" onClick={signOut} loading={busy} icon={<LogOut className="flip-rtl size-4" aria-hidden="true" />}>
        {d.account.signOut}
      </Button>
    </div>
  );
}
