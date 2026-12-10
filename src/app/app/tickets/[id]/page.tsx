"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bell, BellRing, Check, Info, Plus, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getApi, toApiError, type ApiError, type TicketStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useAppData } from "@/lib/hooks/appData";
import { usePosition } from "@/lib/hooks/live";
import { useNotificationPermission } from "@/lib/hooks/useTurnAlert";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { BackLink } from "@/components/app/PageHead";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Empty, ErrorNote, Skeleton } from "@/components/ui/bits";
import { useToast } from "@/components/ui/Toast";

export default function TicketPage() {
  const { id } = useParams<{ id: string }>();
  const { d, lang, time } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const { mine } = useAppData();
  const { perm, request } = useNotificationPermission();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const ctx = mine.data;
  const listed = ctx?.tickets.find((t) => t.id === id);
  const pos = usePosition(listed ? id : null, listed?.queue_id ?? null, user?.id);
  const ticket = pos.data?.ticket ?? listed;
  const queue = ticket ? ctx?.queues[ticket.queue_id] : undefined;
  const service = queue ? ctx?.services[queue.service_id] : undefined;
  const inst = queue ? ctx?.institutions[queue.institution_id] : undefined;
  const p = pos.data;
  const qStatus = p?.queue_status ?? queue?.status ?? "open";

  // A burst behind the ticket when it is called, from the real status change only.
  const [burst, setBurst] = useState(0);
  const prev = useRef<TicketStatus | null>(null);
  useEffect(() => {
    const s = ticket?.status ?? null;
    if (prev.current === "waiting" && s === "called") setBurst((b) => b + 1);
    prev.current = s;
  }, [ticket?.status]);

  async function cancel() {
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      await getApi().cancelTicket(ticket.id);
      toast(d.ticket.cancelled);
      setConfirm(false);
      void mine.reload();
      void pos.reload();
    } catch (e) {
      setError(toApiError(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  if (mine.loading && !ctx) {
    return (
      <div className="wrap grid gap-10 pt-10 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <Skeleton className="h-[34rem] rounded-xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }
  if (mine.error) {
    return (
      <div className="wrap pt-10">
        <ErrorNote error={mine.error} onRetry={mine.reload} />
      </div>
    );
  }
  if (!ticket) {
    return (
      <div className="wrap pt-10">
        <Empty icon={<Info className="size-5" />} title={d.ticket.notFound}>
          <ButtonLink href="/app" className="mt-4">
            {d.ticket.newTicket}
          </ButtonLink>
        </Empty>
      </div>
    );
  }

  const status = ticket.status;
  const ahead = p?.waiting_ahead ?? null;
  const text =
    status === "waiting"
      ? qStatus === "paused"
        ? d.ticket.pausedText
        : qStatus === "closed"
          ? d.ticket.closedText
          : ahead === 0
            ? d.ticket.nextText
            : d.ticket.waitingText
      : status === "called"
        ? d.ticket.calledText
        : status === "serving"
          ? d.ticket.servingText
          : status === "completed"
            ? d.ticket.completedText
            : status === "cancelled"
              ? d.ticket.cancelledText
              : d.ticket.skippedText;
  const terminal = status === "completed" || status === "cancelled" || status === "skipped";

  const activity = [
    { at: ticket.created_at, label: d.ticket.issued },
    { at: ticket.called_at, label: d.ticket.calledAt },
    { at: ticket.service_started_at, label: d.ticket.steps.serving },
    { at: ticket.completed_at, label: d.status.completed },
    { at: ticket.cancelled_at, label: status === "skipped" ? d.status.skipped : d.status.cancelled },
  ].filter((a): a is { at: string; label: string } => !!a.at);

  return (
    <div className="wrap">
      <div className="pt-6 sm:pt-8">
        <BackLink href="/app/tickets" label={d.nav.tickets} />
      </div>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
        <div className="relative isolate">
          <CallBurst k={burst} />
          <WalletTicket
            number={ticket.display_number}
            service={nameOf(lang, service) || queue?.name || ""}
            institution={nameOf(lang, inst)}
            status={status}
            ahead={ahead}
            eta={p?.estimated_minutes ?? null}
            current={p?.current_display_number ?? null}
            queueStatus={qStatus}
            issuedAt={time(ticket.created_at)}
            live={pos.channel}
          />
        </div>

        <div className="min-w-0">
          <h1 className="sr-only">
            {d.ticket.title} {ticket.display_number}
          </h1>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={text}
              className="font-display text-2xl font-semibold leading-snug text-ink sm:text-[1.75rem]"
              initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={{ duration: 0.35, ease: ease.out }}
              aria-live="polite"
            >
              {text}
            </motion.p>
          </AnimatePresence>

          {error && (
            <div className="mt-6">
              <ErrorNote error={error} />
            </div>
          )}

          {/* Actions */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {!terminal && perm !== "unsupported" && (
              <Button
                variant={perm === "granted" ? "secondary" : "primary"}
                onClick={() => void request()}
                disabled={perm === "granted" || perm === "denied"}
                icon={perm === "granted" ? <BellRing className="size-[18px]" aria-hidden="true" /> : <Bell className="size-[18px]" aria-hidden="true" />}
              >
                {perm === "granted" ? d.ticket.notifyOn : d.ticket.notify}
              </Button>
            )}
            {status === "waiting" && (
              <Button variant="ghost" onClick={() => setConfirm(true)} icon={<X className="size-[18px]" aria-hidden="true" />}>
                {d.ticket.cancel}
              </Button>
            )}
            {terminal && (
              <ButtonLink href={inst ? `/app/institutions/${inst.id}` : "/app"} icon={<Plus className="size-[18px]" aria-hidden="true" />}>
                {d.ticket.newTicket}
              </ButtonLink>
            )}
          </div>

          {/* Activity */}
          <section className="mt-12" aria-labelledby="activity-title">
            <h2 id="activity-title" className="text-lg">
              {d.ticket.activity}
            </h2>
            <ol className="relative mt-5 space-y-0">
              <span aria-hidden="true" className="absolute bottom-3 start-[0.6875rem] top-3 w-px bg-line-strong" />
              <AnimatePresence initial={false}>
                {activity.map((a, i) => {
                  const last = i === activity.length - 1;
                  return (
                    <motion.li
                      key={a.label}
                      layout
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, ease: ease.out }}
                      className="relative flex items-center gap-4 py-2.5"
                    >
                      <span
                        className={`relative grid size-[1.375rem] shrink-0 place-items-center rounded-full ring-4 ring-paper ${
                          last && !terminal ? "bg-teal-ink text-white" : "bg-navy text-mint"
                        }`}
                      >
                        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                      <span className="flex-1 font-medium">{a.label}</span>
                      <span className="tnum text-sm text-muted">{time(a.at)}</span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ol>
          </section>

          <p className="mt-10 flex items-start gap-2 text-sm text-muted">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {d.institution.issuedBy}
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        title={d.ticket.cancelTitle}
        body={d.ticket.cancelBody}
        confirmLabel={d.ticket.cancel}
        cancelLabel={d.common.keep}
        loading={busy}
        onConfirm={cancel}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

/** Three teal rings that open out from the ticket when it is called. */
function CallBurst({ k }: { k: number }) {
  const reduce = useReducedMotion();
  if (!k || reduce) return null;
  return (
    <div key={k} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 grid place-items-center">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute size-64 rounded-full border-2 border-teal"
          initial={{ scale: 0.6, opacity: 0.7 }}
          animate={{ scale: 2.4, opacity: 0 }}
          transition={{ duration: 1.6, ease: ease.out, delay: i * 0.25 }}
        />
      ))}
    </div>
  );
}
