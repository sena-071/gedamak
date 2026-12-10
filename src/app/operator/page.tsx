"use client";

import { motion } from "motion/react";
import { ArrowRight, MonitorSmartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { getApi, toApiError, type ApiError, type Service } from "@/lib/api";
import { useAppData } from "@/lib/hooks/appData";
import { useStaffDesk } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { PageHead } from "@/components/app/PageHead";
import { Button } from "@/components/ui/Button";
import { CategoryMark, Empty, ErrorNote, LiveIndicator, QueueStatusPill, Skeleton } from "@/components/ui/bits";

export default function OperatorHome() {
  const { d, lang, num } = useI18n();
  const router = useRouter();
  const { roles } = useAppData();
  const desk = useStaffDesk(roles.assignments);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const byService = useMemo(() => {
    const states = new Map((desk.data?.states ?? []).map((s) => [s.queue_id, s]));
    return new Map((desk.data?.queues ?? []).map((q) => [q.service_id, { queue: q, state: states.get(q.id) }]));
  }, [desk.data]);

  const groups = useMemo(() => {
    const m = new Map<string, Service[]>();
    for (const s of desk.data?.services ?? []) m.set(s.institution_id, [...(m.get(s.institution_id) ?? []), s]);
    return [...m.entries()];
  }, [desk.data]);

  async function open(s: Service) {
    setBusy(s.id);
    setError(null);
    try {
      const q = await getApi().dailyQueue(s.id);
      router.push(`/operator/${q.id}`, { transitionTypes: ["nav-forward"] });
    } catch (e) {
      setError(toApiError(e));
      setBusy(null);
    }
  }

  const loading = roles.loading || (roles.isStaff && desk.loading);

  return (
    <div className="wrap max-w-4xl">
      <PageHead title={d.operator.title} lead={d.operator.lead} aside={roles.isStaff ? <LiveIndicator state={desk.channel} /> : undefined} />
      {error && (
        <div className="mb-6">
          <ErrorNote error={error} />
        </div>
      )}
      {roles.error ? (
        <ErrorNote error={roles.error} onRetry={roles.reload} />
      ) : desk.error ? (
        <ErrorNote error={desk.error} onRetry={desk.reload} />
      ) : loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : !roles.isStaff || groups.length === 0 ? (
        <Empty icon={<MonitorSmartphone className="size-5" />} title={d.operator.noAssignment} />
      ) : (
        <div className="space-y-10">
          {groups.map(([instId, services]) => {
            const inst = desk.data?.institutions[instId];
            return (
              <section key={instId}>
                <div className="mb-4 flex items-center gap-3">
                  {inst && <CategoryMark category={inst.category} size="sm" />}
                  <h2 className="text-lg">{nameOf(lang, inst)}</h2>
                </div>
                <ul className="grid gap-3 md:grid-cols-2">
                  {services.map((s, i) => {
                    const row = byService.get(s.id);
                    const status = row?.state?.queue_status ?? row?.queue.status;
                    return (
                      <motion.li
                        key={s.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: ease.out, delay: i * 0.05 }}
                        className="flex flex-col gap-4 rounded-lg bg-surface p-5 ring-1 ring-line"
                      >
                        <div className="flex items-start gap-4">
                          <span className="numeral grid size-12 shrink-0 place-items-center rounded-[12px] bg-navy text-xl  text-mint" aria-hidden="true">
                            {s.ticket_prefix}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-lg font-semibold">{nameOf(lang, s)}</p>
                            <div className="mt-1 flex items-center gap-3 text-sm text-muted">
                              {status ? <QueueStatusPill status={status} /> : <span>{d.institution.notStarted}</span>}
                            </div>
                          </div>
                          <div className="text-end">
                            <p className="numeral text-2xl ">{num(row?.state?.waiting_count ?? 0)}</p>
                            <p className="text-xs text-muted">{d.institution.waitingLabel}</p>
                          </div>
                        </div>
                        <Button
                          variant={row ? "primary" : "secondary"}
                          onClick={() => open(s)}
                          loading={busy === s.id}
                          disabled={!!busy}
                          trailing={<ArrowRight className="size-4" aria-hidden="true" />}
                        >
                          {busy === s.id ? d.operator.opening : d.operator.open}
                        </Button>
                      </motion.li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
