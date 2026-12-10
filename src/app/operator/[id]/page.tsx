"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BellRing, Check, Pause, Play, Power, UserX } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getApi, toApiError, type ApiError, type QueueStatus, type Ticket } from "@/lib/api";
import { useAppData } from "@/lib/hooks/appData";
import { useCatalog, useQueueBoard } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { BackLink } from "@/components/app/PageHead";
import { Button } from "@/components/ui/Button";
import { ErrorNote, LiveIndicator, QueueStatusPill, Skeleton, StatusBadge } from "@/components/ui/bits";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { useToast } from "@/components/ui/Toast";

type Action = "call" | "start" | "complete" | "skip" | QueueStatus;

/** A clock that ticks every `ms`, for elapsed times. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const elapsed = (from: string | null, now: number) => {
  if (!from) return "";
  const s = Math.max(0, Math.floor((now - new Date(from).getTime()) / 1000));
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m}:${String(s % 60).padStart(2, "0")}`;
};

export default function ConsolePage() {
  const { id } = useParams<{ id: string }>();
  const { d, lang, num } = useI18n();
  const toast = useToast();
  const reduce = useReducedMotion();
  const { roles } = useAppData();
  const board = useQueueBoard(id);
  const catalog = useCatalog();
  const now = useNow(1000);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(0);

  const b = board.data;
  const queue = b?.queue;
  const qStatus: QueueStatus = b?.state?.queue_status ?? queue?.status ?? "open";
  const service = catalog.data?.services.find((s) => s.id === queue?.service_id);
  const inst = catalog.data?.institutions.find((i) => i.id === queue?.institution_id);
  const isAdmin = !!queue && roles.adminInstitutions.includes(queue.institution_id);

  // One active counter per queue (contract v2): the called or serving ticket.
  const current = useMemo(() => b?.tickets.find((t) => t.status === "called" || t.status === "serving") ?? null, [b]);
  const waiting = useMemo(
    () => (b?.tickets ?? []).filter((t) => t.status === "waiting").sort((x, y) => x.number - y.number),
    [b],
  );

  const reload = board.reload;
  const run = useCallback(
    async (action: Action, fn: () => Promise<unknown>, ok?: (r: unknown) => string | null) => {
      setBusy(action);
      setError(null);
      try {
        const r = await fn();
        const msg = ok?.(r);
        if (msg) toast(msg);
        if (action === "complete") setDone((n) => n + 1);
      } catch (e) {
        setError(toApiError(e));
      } finally {
        setBusy(null);
        void reload();
      }
    },
    [toast, reload],
  );

  const api = getApi();
  const canCall = !current && qStatus === "open" && waiting.length > 0;
  const call = () => {
    if (!busy && canCall)
      void run("call", () => api.callNext(id), (r) => (r ? d.operator.called((r as Ticket).display_number) : d.operator.noneWaiting));
  };
  const start = () => {
    if (!busy && current?.status === "called")
      void run("start", () => api.startService(current.id), () => d.operator.started(current.display_number));
  };
  const complete = () => {
    if (!busy && current?.status === "serving")
      void run("complete", () => api.completeTicket(current.id), () => d.operator.completed(current.display_number));
  };
  const skip = () => {
    if (!busy && current?.status === "called")
      void run("skip", () => api.skipTicket(current.id), () => d.operator.skippedT(current.display_number));
  };
  const setStatus = (s: QueueStatus) => {
    if (!busy) void run(s, () => api.setQueueStatus(id, s), () => d.operator.statusChanged(d.queueStatus[s]));
  };

  // Keyboard: N call · S start · T finish (ignored while typing or with modifiers)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "n") call();
      else if (k === "s") start();
      else if (k === "t") complete();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const busyNote = error?.message?.includes("employee_busy") ? d.operator.busy : null;

  if (board.loading && !b) {
    return (
      <div className="wrap grid gap-6 pt-10 lg:grid-cols-12">
        <Skeleton className="h-[26rem] rounded-xl lg:col-span-7" />
        <Skeleton className="h-[26rem] rounded-xl lg:col-span-5" />
      </div>
    );
  }
  if (board.error && !b) {
    return (
      <div className="wrap pt-8">
        <BackLink href="/operator" label={d.operator.title} />
        <div className="mt-6">
          <ErrorNote error={board.error} onRetry={board.reload} />
        </div>
      </div>
    );
  }

  const stats = b?.stats;
  const tiles = [
    { label: d.operator.waiting, value: num(b?.state?.waiting_count ?? waiting.length) },
    { label: d.operator.served, value: num(stats?.completed ?? 0) },
    { label: d.operator.skipped, value: num(stats?.skipped ?? 0) },
    { label: d.operator.avgWait, value: stats?.average_wait_minutes != null ? d.common.minutes(Math.round(stats.average_wait_minutes)) : "—" },
    { label: d.operator.avgService, value: stats?.average_service_minutes != null ? d.common.minutes(Math.round(stats.average_service_minutes)) : "—" },
  ];
  const kbd = "ms-1 rounded bg-night/15 px-1.5 text-xs font-semibold max-md:hidden";

  return (
    <div className="wrap">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 pt-6 sm:pt-8">
        <div className="min-w-0">
          <BackLink href="/operator" label={d.operator.title} />
          <h1 className="mt-4 text-[1.75rem] leading-tight sm:text-[2.25rem]">{nameOf(lang, service) || queue?.name}</h1>
          <p className="mt-1 text-muted">{nameOf(lang, inst)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <QueueStatusPill status={qStatus} />
          <LiveIndicator state={board.channel} />
        </div>
      </div>

      {(error || qStatus !== "open") && (
        <div className="mb-6 space-y-3">
          {error &&
            (busyNote ? (
              <p role="alert" className="rounded-lg bg-warning-soft px-4 py-3 text-sm font-medium text-warning">
                {busyNote}
              </p>
            ) : (
              <ErrorNote error={error} />
            ))}
          {qStatus !== "open" && (
            <p className="rounded-lg bg-warning-soft px-4 py-3 text-sm font-medium text-warning">
              {qStatus === "paused" ? d.operator.pausedNote : d.operator.closedNote}
            </p>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* The counter */}
        <section
          aria-labelledby="counter-title"
          className="on-dark relative isolate flex flex-col overflow-hidden rounded-xl bg-night p-6 text-white sm:p-8 lg:col-span-7"
        >
          <div aria-hidden="true" className="led-field absolute inset-0 -z-10 opacity-60" />
          <div className="flex items-center justify-between gap-3">
            <h2 id="counter-title" className="text-sm font-semibold text-white/70">
              {d.operator.current}
            </h2>
            {current && <StatusBadge status={current.status} staff />}
          </div>

          <div className="relative mt-6 min-h-[10rem] flex-1 sm:min-h-[12rem]" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {current ? (
                <motion.div
                  key={current.id}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -24, filter: "blur(6px)" }}
                  transition={{ duration: 0.45, ease: ease.out }}
                >
                  <p className="numeral text-[clamp(4.5rem,13vw,8.5rem)] font-bold leading-none text-white" dir="ltr">
                    {current.display_number}
                  </p>
                  <p className="tnum mt-4 text-white/65">
                    {current.status === "called" ? d.statusStaff.called : d.statusStaff.serving} {d.operator.since}{" "}
                    <span className="font-semibold text-mint">
                      {elapsed(current.status === "serving" ? current.service_started_at : current.called_at, now)}
                    </span>
                  </p>
                </motion.div>
              ) : (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                  <p className="numeral text-[clamp(4.5rem,13vw,8.5rem)] font-bold leading-none text-white/12" aria-hidden="true">
                    —
                  </p>
                  <p className="mt-4 font-display text-xl font-semibold">{d.operator.nobody}</p>
                  <p className="text-white/60">{waiting.length ? d.operator.nobodyHint : d.operator.noneWaiting}</p>
                </motion.div>
              )}
            </AnimatePresence>
            <DoneCheck k={done} />
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {!current && (
              <Button
                variant="glow"
                size="lg"
                className="sm:col-span-2"
                onClick={call}
                loading={busy === "call"}
                disabled={!canCall || !!busy}
                icon={<BellRing className="size-5" aria-hidden="true" />}
              >
                {d.operator.callNext}
                <kbd className={kbd}>N</kbd>
              </Button>
            )}
            {current?.status === "called" && (
              <>
                <Button variant="glow" size="lg" onClick={start} loading={busy === "start"} disabled={!!busy} icon={<Play className="size-5" aria-hidden="true" />}>
                  {d.operator.start}
                  <kbd className={kbd}>S</kbd>
                </Button>
                <Button variant="glass" size="lg" onClick={skip} loading={busy === "skip"} disabled={!!busy} icon={<UserX className="size-5" aria-hidden="true" />}>
                  {d.operator.skip}
                </Button>
              </>
            )}
            {current?.status === "serving" && (
              <Button
                variant="glow"
                size="lg"
                className="sm:col-span-2"
                onClick={complete}
                loading={busy === "complete"}
                disabled={!!busy}
                icon={<Check className="size-5" aria-hidden="true" />}
              >
                {d.operator.complete}
                <kbd className={kbd}>T</kbd>
              </Button>
            )}
          </div>
          <p className="mt-5 text-xs text-white/50 max-md:hidden">{d.operator.shortcuts}</p>
        </section>

        {/* The queue */}
        <section aria-labelledby="queue-title" className="flex flex-col rounded-xl bg-surface p-6 ring-1 ring-line lg:col-span-5">
          <dl className="grid grid-cols-3 gap-x-4 gap-y-5 border-b border-line pb-6">
            {tiles.map((t) => (
              <div key={t.label} className="min-w-0">
                <dt className="truncate text-xs text-muted">{t.label}</dt>
                <dd className="numeral mt-1 text-2xl font-semibold">
                  <RollingNumber value={t.value} />
                </dd>
              </div>
            ))}
          </dl>
          <h2 id="queue-title" className="mt-6 text-lg">
            {d.operator.list}
          </h2>
          {waiting.length === 0 ? (
            <p className="mt-4 flex-1 rounded-lg bg-paper px-4 py-8 text-center text-sm text-muted">{d.operator.listEmpty}</p>
          ) : (
            <ol className="mt-4 max-h-[22rem] space-y-1.5 overflow-y-auto pe-1">
              <AnimatePresence initial={false}>
                {waiting.map((t, i) => (
                  <motion.li
                    key={t.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: lang === "ar" ? 24 : -24 }}
                    transition={{ duration: 0.3, ease: ease.out }}
                    className={`flex items-center justify-between rounded-md px-3.5 py-2.5 ${i === 0 ? "bg-mint-soft" : "bg-paper"}`}
                  >
                    <span className="numeral text-lg font-semibold" dir="ltr">
                      {t.display_number}
                    </span>
                    <span className="tnum text-xs text-muted">
                      {d.operator.waited} {elapsed(t.created_at, now)}
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          )}

          {isAdmin && (
            <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
              {qStatus !== "open" && (
                <Button size="sm" variant="secondary" onClick={() => setStatus("open")} loading={busy === "open"} disabled={!!busy} icon={<Play className="size-4" aria-hidden="true" />}>
                  {d.operator.resume}
                </Button>
              )}
              {qStatus === "open" && (
                <Button size="sm" variant="secondary" onClick={() => setStatus("paused")} loading={busy === "paused"} disabled={!!busy} icon={<Pause className="size-4" aria-hidden="true" />}>
                  {d.operator.pause}
                </Button>
              )}
              {qStatus !== "closed" && (
                <Button size="sm" variant="ghost" onClick={() => setStatus("closed")} loading={busy === "closed"} disabled={!!busy} icon={<Power className="size-4" aria-hidden="true" />}>
                  {d.operator.close}
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** A teal check that draws itself after a ticket is finished. */
function DoneCheck({ k }: { k: number }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {k > 0 && (
        <motion.div
          key={k}
          aria-hidden="true"
          className="pointer-events-none absolute end-0 top-0 grid size-16 place-items-center rounded-full bg-teal text-night"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: [0.4, 1.08, 1, 1], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, times: [0, 0.25, 0.7, 1], ease: ease.out }}
        >
          <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.15 }} />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
