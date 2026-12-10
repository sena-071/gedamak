"use client";

import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Pause, Play, Power } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { getApi, toApiError, type ApiError, type QueueStats, type QueueStatus } from "@/lib/api";
import { useAppData } from "@/lib/hooks/appData";
import { useCatalog, useInstitutionStats } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { PageHead } from "@/components/app/PageHead";
import { Button } from "@/components/ui/Button";
import { Empty, ErrorNote, LiveIndicator, QueueStatusPill, Skeleton } from "@/components/ui/bits";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { useToast } from "@/components/ui/Toast";
import { ReceptionQr } from "@/components/admin/ReceptionQr";

/**
 * Institution dashboard. Every figure comes from rpc institution_stats and
 * today's queue rows; nothing is computed from sample data.
 */
export default function AdminPage() {
  const { d, lang } = useI18n();
  const { roles } = useAppData();
  const catalog = useCatalog();
  const [picked, setPicked] = useState<string | null>(null);
  const instId = picked && roles.adminInstitutions.includes(picked) ? picked : (roles.adminInstitutions[0] ?? null);
  const live = useInstitutionStats(instId);

  const insts = roles.adminInstitutions.map((id) => ({ id, name: nameOf(lang, catalog.data?.institutions.find((i) => i.id === id)) || "—" }));

  if (roles.loading) {
    return (
      <div className="wrap pt-10">
        <Skeleton className="h-10 w-64" />
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    );
  }
  if (!roles.isAdmin || !instId) {
    return (
      <div className="wrap max-w-3xl">
        <PageHead title={d.admin.title} />
        <Empty icon={<BarChart3 className="size-5" />} title={d.admin.noAccess} />
      </div>
    );
  }

  return (
    <div className="wrap">
      <PageHead
        title={d.admin.title}
        lead={d.admin.lead}
        aside={<LiveIndicator state={live.channel} />}
      />
      {insts.length > 1 && (
        <div className="no-scrollbar -mt-2 mb-8 flex gap-1.5 overflow-x-auto" role="group" aria-label={d.admin.institution}>
          {insts.map((i) => {
            const on = i.id === instId;
            return (
              <button
                key={i.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(i.id)}
                className={`relative h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${on ? "text-white" : "bg-surface text-ink-2 ring-1 ring-inset ring-line hover:ring-ink/25"}`}
              >
                {on && <motion.span layoutId="inst-pill" className="absolute inset-0 rounded-full bg-navy" transition={{ type: "spring", stiffness: 460, damping: 36 }} />}
                <span className="relative">{i.name}</span>
              </button>
            );
          })}
        </div>
      )}
      {live.error && !live.data ? (
        <ErrorNote error={live.error} onRetry={live.reload} />
      ) : !live.data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <Dashboard instId={instId} data={live.data} reload={live.reload} />
      )}
    </div>
  );
}

type Live = NonNullable<ReturnType<typeof useInstitutionStats>["data"]>;

function Dashboard({ instId, data, reload }: { instId: string; data: Live; reload: () => Promise<void> }) {
  const { d, lang, num } = useI18n();
  const catalog = useCatalog();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const s = data.stats;
  const mins = (v: number | null) => (v == null ? "—" : d.common.minutes(Math.round(v)));

  const kpis = [
    { label: d.admin.total, value: num(s.total) },
    { label: d.admin.waiting, value: num(s.waiting) },
    { label: d.admin.completed, value: num(s.completed) },
    { label: d.admin.avgWait, value: mins(s.average_wait_minutes) },
    { label: d.admin.avgService, value: mins(s.average_service_minutes) },
  ];

  const states = new Map(data.states.map((x) => [x.queue_id, x]));
  const services = (catalog.data?.services ?? []).filter((x) => x.institution_id === instId);
  const rows = services.map((svc) => {
    const q = data.queues.find((x) => x.service_id === svc.id);
    return { svc, queue: q, state: q ? states.get(q.id) : undefined, stats: s.by_service[svc.id] as QueueStats | undefined };
  });
  const maxServed = Math.max(1, ...rows.map((r) => r.stats?.completed ?? 0));

  async function setStatus(queueId: string, status: QueueStatus) {
    setBusy(queueId + status);
    setError(null);
    try {
      await getApi().setQueueStatus(queueId, status);
      toast(d.operator.statusChanged(d.queueStatus[status]));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(null);
      void reload();
    }
  }

  return (
    <div className="space-y-6">
      {error && <ErrorNote error={error} />}

      {/* KPI row */}
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl bg-surface ring-1 ring-line md:grid-cols-5">
        {kpis.map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: ease.out, delay: i * 0.05 }}
            className={`border-line p-5 sm:p-6 ${i > 0 ? "md:border-s" : ""} ${i % 2 === 1 ? "max-md:border-s" : ""} ${i >= 2 ? "max-md:border-t" : ""} ${i === 4 ? "max-md:col-span-2" : ""}`}
          >
            <dt className="text-sm text-muted">{k.label}</dt>
            <dd className="numeral mt-2 text-[2rem]  leading-none sm:text-[2.5rem]">
              <RollingNumber value={k.value} />
            </dd>
          </motion.div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl bg-surface p-6 ring-1 ring-line lg:col-span-8" aria-labelledby="hourly-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hourly-title" className="text-lg">
              {d.admin.hourly}
            </h2>
            <span className="text-xs text-muted">{d.admin.hourlyNote}</span>
          </div>
          <HourlyBars byHour={s.by_hour} />
        </section>

        <section className="rounded-xl bg-surface p-6 ring-1 ring-line lg:col-span-4" aria-labelledby="funnel-title">
          <h2 id="funnel-title" className="text-lg">
            {d.admin.funnel}
          </h2>
          <Breakdown s={s} />
        </section>
      </div>

      {/* Per service */}
      <section className="overflow-hidden rounded-xl bg-surface ring-1 ring-line" aria-labelledby="services-title">
        <h2 id="services-title" className="px-6 pt-6 text-lg">
          {d.admin.perService}
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-y border-line text-start text-xs text-muted">
                <th scope="col" className="px-6 py-3 text-start font-medium">{d.admin.colService}</th>
                <th scope="col" className="px-3 py-3 text-start font-medium">{d.admin.colStatus}</th>
                <th scope="col" className="px-3 py-3 text-end font-medium">{d.admin.colWaiting}</th>
                <th scope="col" className="px-3 py-3 text-start font-medium">{d.admin.colServed}</th>
                <th scope="col" className="px-3 py-3 text-end font-medium">{d.admin.colAvgWait}</th>
                <th scope="col" className="px-3 py-3 text-end font-medium">{d.admin.colAvgService}</th>
                <th scope="col" className="px-6 py-3"><span className="sr-only">{d.admin.colStatus}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-muted">{d.admin.none}</td>
                </tr>
              )}
              {rows.map(({ svc, queue, state, stats }) => {
                const status = state?.queue_status ?? queue?.status;
                const served = stats?.completed ?? 0;
                return (
                  <tr key={svc.id} className="border-b border-line last:border-0 transition-colors hover:bg-paper/70">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="numeral grid size-9 shrink-0 place-items-center rounded-[10px] bg-navy text-base  text-mint" aria-hidden="true">
                          {svc.ticket_prefix}
                        </span>
                        {queue ? (
                          <Link href={`/operator/${queue.id}`} transitionTypes={["nav-forward"]} className="link-draw font-medium">
                            {nameOf(lang, svc)}
                          </Link>
                        ) : (
                          <span className="font-medium">{nameOf(lang, svc)}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3.5">{status ? <QueueStatusPill status={status} /> : <span className="text-muted">{d.admin.noQueue}</span>}</td>
                    <td className="numeral px-3 py-3.5 text-end text-base ">{num(state?.waiting_count ?? stats?.waiting ?? 0)}</td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="numeral w-8 text-end text-base ">{num(served)}</span>
                        <span className="h-2 w-28 overflow-hidden rounded-full bg-sand" aria-hidden="true">
                          <motion.span
                            className="block h-full rounded-full bg-teal-ink"
                            initial={false}
                            animate={{ width: `${(served / maxServed) * 100}%` }}
                            transition={{ duration: 0.6, ease: ease.out }}
                          />
                        </span>
                      </div>
                    </td>
                    <td className="tnum px-3 py-3.5 text-end">{mins(stats?.average_wait_minutes ?? null)}</td>
                    <td className="tnum px-3 py-3.5 text-end">{mins(stats?.average_service_minutes ?? null)}</td>
                    <td className="px-6 py-3.5">
                      {queue && (
                        <div className="flex justify-end gap-1">
                          {status !== "open" ? (
                            <Button size="sm" variant="ghost" onClick={() => setStatus(queue.id, "open")} loading={busy === queue.id + "open"} disabled={!!busy} icon={<Play className="size-4" aria-hidden="true" />}>
                              {d.operator.resume}
                            </Button>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setStatus(queue.id, "paused")} loading={busy === queue.id + "paused"} disabled={!!busy} icon={<Pause className="size-4" aria-hidden="true" />}>
                              {d.operator.pause}
                            </Button>
                          )}
                          {status !== "closed" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setStatus(queue.id, "closed")}
                              loading={busy === queue.id + "closed"}
                              disabled={!!busy}
                              aria-label={d.operator.close}
                              title={d.operator.close}
                              icon={<Power className="size-4" aria-hidden="true" />}
                            />
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ReceptionQr instId={instId} name={nameOf(lang, catalog.data?.institutions.find((i) => i.id === instId)) || "GEDAMAK"} />
    </div>
  );
}

/** Tickets issued per local hour: one series, one hue, a tooltip per bar. */
function HourlyBars({ byHour }: { byHour: Record<string, number> }) {
  const { d, num } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const points = useMemo(() => {
    const m = new Map(Object.entries(byHour).map(([k, v]) => [parseInt(k, 10), v]));
    const hours = [...m.keys()].filter((h) => !Number.isNaN(h));
    const lo = Math.min(8, ...hours);
    const hi = Math.max(17, ...hours);
    return Array.from({ length: hi - lo + 1 }, (_, i) => ({ h: lo + i, v: m.get(lo + i) ?? 0 }));
  }, [byHour]);
  const max = Math.max(...points.map((p) => p.v));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const grid = [top, top / 2, 0];
  const hh = (h: number) => `${String(h).padStart(2, "0")}h`;

  if (max === 0) return <p className="mt-10 rounded-lg bg-paper px-4 py-10 text-center text-sm text-muted">{d.admin.none}</p>;

  return (
    <figure className="mt-6">
      <div className="relative h-56" dir="ltr">
        {/* recessive grid */}
        {grid.map((g) => (
          <div key={g} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(g / top) * 100}%` }} aria-hidden="true">
            <span className="tnum w-6 text-end text-[0.6875rem] text-muted">{num(g)}</span>
            <span className={`h-px flex-1 ${g === 0 ? "bg-line-strong" : "bg-line"}`} />
          </div>
        ))}
        <div className="absolute inset-y-0 end-0 start-8 flex items-end gap-[2px]">
          {points.map((p, i) => (
            <button
              key={p.h}
              type="button"
              className="group relative flex h-full flex-1 items-end outline-none"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${hh(p.h)} : ${num(p.v)}`}
            >
              <motion.span
                className={`block w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-navy" : "bg-teal-ink"} group-focus-visible:ring-2 group-focus-visible:ring-teal-ink group-focus-visible:ring-offset-2`}
                initial={{ height: 0 }}
                animate={{ height: `${(p.v / top) * 100}%` }}
                transition={{ duration: 0.7, ease: ease.out, delay: i * 0.025 }}
                style={{ minHeight: p.v ? 2 : 0 }}
              />
              <AnimatePresence>
                {hover === i && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="pointer-events-none absolute start-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-night px-2.5 py-1.5 text-xs text-white shadow-float"
                    style={{ bottom: `calc(${(p.v / top) * 100}% + 8px)` }}
                  >
                    <span className="tnum text-white/65">{hh(p.h)}</span> <b className="numeral ms-1 ">{num(p.v)}</b>
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          ))}
        </div>
      </div>
      <div className="ms-8 mt-2 flex gap-[2px]" dir="ltr" aria-hidden="true">
        {points.map((p) => (
          <span key={p.h} className="tnum flex-1 text-center text-[0.6875rem] text-muted">
            {p.h % 2 === 0 ? hh(p.h) : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{d.admin.hourly}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.h}>
              <th scope="row">{hh(p.h)}</th>
              <td>{p.v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Where today's tickets stand: labelled bars in one hue, plus the share served. */
function Breakdown({ s }: { s: QueueStats }) {
  const { d, num } = useI18n();
  const rows = [
    { label: d.admin.completed, v: s.completed },
    { label: d.admin.inService, v: s.called + s.serving },
    { label: d.admin.waiting, v: s.waiting },
    { label: d.admin.skipped, v: s.skipped },
    { label: d.admin.cancelled, v: s.cancelled },
  ];
  const max = Math.max(1, ...rows.map((r) => r.v));
  const finished = s.completed + s.skipped + s.cancelled;
  const rate = finished ? Math.round((s.completed / finished) * 100) : null;
  return (
    <div className="mt-5">
      <p className="flex items-baseline gap-2">
        <span className="numeral text-[2.5rem]  leading-none">{rate == null ? "—" : <RollingNumber value={`${rate}%`} />}</span>
        <span className="text-sm text-muted">{d.admin.completion}</span>
      </p>
      <ul className="mt-6 space-y-3.5">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-2">{r.label}</span>
              <span className="numeral ">{num(r.v)}</span>
            </div>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-sand" aria-hidden="true">
              <motion.span
                className="block h-full rounded-full bg-teal-ink"
                initial={{ width: 0 }}
                animate={{ width: `${(r.v / max) * 100}%` }}
                transition={{ duration: 0.7, ease: ease.out }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
