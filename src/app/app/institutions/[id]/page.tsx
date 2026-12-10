"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Info, Layers } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState, ViewTransition } from "react";
import { getApi, toApiError, type ApiError, type Service, type Ticket } from "@/lib/api";
import { useAppData } from "@/lib/hooks/appData";
import { isActive, useCatalog, useInstitutionToday } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { BackLink, PageHead } from "@/components/app/PageHead";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CategoryMark, Empty, ErrorNote, LiveIndicator, QueueStatusPill, Skeleton } from "@/components/ui/bits";
import { useToast } from "@/components/ui/Toast";

export default function InstitutionPage() {
  const { id } = useParams<{ id: string }>();
  const { d, lang, num } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const { mine } = useAppData();
  const catalog = useCatalog();
  const today = useInstitutionToday(id);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [printed, setPrinted] = useState<{ ticket: Ticket; service: Service } | null>(null);

  const inst = catalog.data?.institutions.find((i) => i.id === id);
  const services = (catalog.data?.services ?? []).filter((s) => s.institution_id === id);

  const byService = useMemo(() => {
    const states = new Map((today.data?.states ?? []).map((s) => [s.queue_id, s]));
    return new Map((today.data?.queues ?? []).map((q) => [q.service_id, { queue: q, state: states.get(q.id) ?? null }]));
  }, [today.data]);

  const activeByQueue = useMemo(
    () => new Map((mine.data?.tickets ?? []).filter(isActive).map((t) => [t.queue_id, t])),
    [mine.data],
  );

  async function take(s: Service) {
    if (busy) return;
    setBusy(s.id);
    setError(null);
    try {
      const api = getApi();
      const queue = await api.dailyQueue(s.id);
      const ticket = await api.joinQueue(queue.id);
      setPrinted({ ticket, service: s });
      toast(d.institution.created(ticket.display_number));
      void mine.reload();
      // Only reached once the backend has returned the ticket: the reveal plays, then its page rises into place.
      setTimeout(() => router.push(`/app/tickets/${ticket.id}`, { transitionTypes: ["ticket-issue"] }), 2400);
    } catch (e) {
      setError(toApiError(e));
      void today.reload();
      setBusy(null);
    }
  }

  return (
    <div className="wrap">
      <PageHead
        back={<BackLink href="/app" label={d.common.back} />}
        title={inst ? nameOf(lang, inst) : catalog.loading ? "…" : d.errors.notFound}
        shared={inst ? `inst-name-${inst.id}` : undefined}
        lead={
          inst ? (
            <span className="inline-flex items-center gap-2">
              {d.categories[inst.category]}
              {inst.address ? ` · ${inst.address}` : ""}
            </span>
          ) : undefined
        }
        aside={
          inst ? (
            <ViewTransition name={`inst-mark-${inst.id}`} share="morph" default="none">
              <CategoryMark category={inst.category} />
            </ViewTransition>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorNote error={error} />
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl">{d.institution.services}</h2>
        <LiveIndicator state={today.channel} />
      </div>
      <p className="mt-1 text-sm text-muted">{d.institution.lead}</p>

      <div className="mt-6">
        {catalog.error ? (
          <ErrorNote error={catalog.error} onRetry={catalog.reload} />
        ) : catalog.loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : services.length === 0 ? (
          <Empty icon={<Layers className="size-5" />} title={d.institution.noServices} />
        ) : (
          <ul className="space-y-3">
            {services.map((s, i) => {
              const row = byService.get(s.id);
              const st = row?.state;
              const status = st?.queue_status ?? row?.queue.status ?? "open";
              const mineHere = row ? activeByQueue.get(row.queue.id) : undefined;
              return (
                <motion.li
                  key={s.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: ease.out, delay: i * 0.05 }}
                  className="grid gap-5 rounded-lg bg-surface p-5 ring-1 ring-line sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6"
                >
                  <span className="numeral grid size-14 place-items-center rounded-[14px] bg-navy text-2xl  text-mint" aria-hidden="true">
                    {s.ticket_prefix}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold">{nameOf(lang, s)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                      {row ? <QueueStatusPill status={status} /> : <span>{d.institution.notStarted}</span>}
                      {lang === "ar" ? s.description_ar : s.description_fr}
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-6 sm:text-end">
                    <div>
                      <dt className="text-xs text-muted">{d.institution.waitingLabel}</dt>
                      <dd className="numeral mt-1 text-2xl ">{num(st?.waiting_count ?? 0)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{d.institution.current}</dt>
                      <dd className="numeral mt-1 text-2xl  text-teal-ink" dir="ltr">
                        {st?.current_display_number ?? d.institution.none}
                      </dd>
                    </div>
                  </dl>
                  <div className="sm:w-48">
                    {mineHere ? (
                      <ButtonLink href={`/app/tickets/${mineHere.id}`} variant="secondary" className="w-full" trailing={<ArrowRight className="size-4" aria-hidden="true" />}>
                        {mineHere.display_number}
                      </ButtonLink>
                    ) : (
                      <Button
                        className="w-full"
                        onClick={() => take(s)}
                        loading={busy === s.id}
                        disabled={!!busy || status !== "open"}
                      >
                        {busy === s.id ? d.institution.taking : d.institution.take}
                      </Button>
                    )}
                  </div>
                  {status !== "open" && (
                    <p className="flex items-center gap-2 text-sm text-warning sm:col-span-4">
                      <Info className="size-4 shrink-0" aria-hidden="true" />
                      {status === "paused" ? d.institution.paused : d.institution.closed}
                    </p>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        {d.institution.issuedBy}
      </p>

      <AnimatePresence>{printed && <PrintOverlay ticket={printed.ticket} service={printed.service} institution={nameOf(lang, inst)} />}</AnimatePresence>
    </div>
  );
}

/** Ticket generation: the new ticket prints out of a dispenser slot. */
function PrintOverlay({ ticket, service, institution }: { ticket: Ticket; service: Service; institution: string }) {
  const { d, lang, time } = useI18n();
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="fixed inset-0 z-[60] grid place-items-center bg-night/75 p-6 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="status"
      aria-live="assertive"
    >
      <div aria-hidden="true" className="glow-breathe pointer-events-none absolute left-1/2 top-1/2 size-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(0_223_219/0.16),transparent)]" />
      <div className="relative w-full max-w-sm">
        {/* the slot the pass comes out of */}
        <div className="relative z-10 mx-2 h-4 rounded-full bg-[#020a16] shadow-[inset_0_3px_6px_rgb(0_0_0/0.6),0_0_24px_-6px_rgb(0_223_219/0.6)] ring-1 ring-white/10" aria-hidden="true" />
        <div className="-mt-2 overflow-hidden px-4 pb-10">
          <motion.div
            initial={reduce ? { opacity: 0 } : { y: "-102%" }}
            animate={reduce ? { opacity: 1 } : { y: "0%" }}
            transition={{ duration: 1.15, ease: ease.out, delay: 0.1 }}
          >
            {/* then it settles, hinged at the slot, like a pass dropping into the hand */}
            <motion.div
              style={{ transformPerspective: 900, transformOrigin: "50% 0%" }}
              initial={reduce ? false : { rotateX: 20, scale: 0.97 }}
              animate={{ rotateX: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 150, damping: 13, delay: 0.95 }}
            >
              <WalletTicket
                size="md"
                reveal
                number={ticket.display_number}
                service={nameOf(lang, service)}
                institution={institution}
                status={ticket.status}
                issuedAt={time(ticket.created_at)}
                ground="transparent"
              />
            </motion.div>
          </motion.div>
        </div>
        <motion.p
          className="-mt-4 flex items-center justify-center gap-2.5 text-sm text-ink"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: ease.out, delay: reduce ? 0.2 : 1.55 }}
        >
          <span className="grid size-6 place-items-center rounded-full bg-teal/15 ring-1 ring-teal/40">
            <svg viewBox="0 0 24 24" className="size-3.5 text-teal" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <motion.path
                d="M5 12.5l4.5 4.5L19 7.5"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, ease: ease.out, delay: 1.7 }}
              />
            </svg>
          </span>
          {d.landing.issuedNote(ticket.display_number)}
        </motion.p>
      </div>
    </motion.div>
  );
}
