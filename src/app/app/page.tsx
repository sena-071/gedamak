"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Building2, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, ViewTransition } from "react";
import type { InstitutionCategory, Ticket } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useAppData } from "@/lib/hooks/appData";
import { isActive, useCatalog, usePosition, useTodayAll } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { PageHead } from "@/components/app/PageHead";
import { WalletTicket } from "@/components/ticket/DigitalTicket";
import { ButtonLink } from "@/components/ui/Button";
import { CategoryMark, Empty, ErrorNote, LiveIndicator, Skeleton } from "@/components/ui/bits";

export default function HomePage() {
  const { d, lang, num } = useI18n();
  const { user } = useAuth();
  const { mine } = useAppData();
  const catalog = useCatalog();
  const today = useTodayAll();
  const [cat, setCat] = useState<InstitutionCategory | "all">("all");
  const [q, setQ] = useState("");

  const active = (mine.data?.tickets ?? []).filter(isActive);
  const institutions = useMemo(() => catalog.data?.institutions ?? [], [catalog.data]);
  const services = catalog.data?.services ?? [];

  const waitingBy = useMemo(() => {
    const m = new Map<string, number>();
    const states = new Map((today.data?.states ?? []).map((s) => [s.queue_id, s]));
    for (const qu of today.data?.queues ?? []) {
      m.set(qu.institution_id, (m.get(qu.institution_id) ?? 0) + (states.get(qu.id)?.waiting_count ?? 0));
    }
    return m;
  }, [today.data]);

  const cats = useMemo(() => [...new Set(institutions.map((i) => i.category))], [institutions]);
  const needle = q.trim().toLowerCase();
  const shown = institutions.filter((i) => {
    if (cat !== "all" && i.category !== cat) return false;
    if (!needle) return true;
    const svc = services.filter((s) => s.institution_id === i.id);
    return [i.name_fr, i.name_ar, ...svc.flatMap((s) => [s.name_fr, s.name_ar])].some((x) => x?.toLowerCase().includes(needle));
  });

  const greetingName = user?.email?.split("@")[0];

  return (
    <div className="wrap">
      <PageHead
        title={`${d.home.hello}${greetingName ? `, ${greetingName}` : ""}`}
        lead={d.home.lead}
        aside={<LiveIndicator state={today.channel} />}
      />

      {/* Active tickets */}
      <AnimatePresence initial={false}>
        {active.length > 0 && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.45, ease: ease.out }}
            aria-labelledby="active-title"
            className="mb-12"
          >
            <h2 id="active-title" className="mb-4 text-xl">
              {active.length > 1 ? d.home.activeMany : d.home.active}
            </h2>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {active.map((t) => (
                <ActiveTicket key={t.id} ticket={t} />
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Institution browser */}
      <section aria-labelledby="find-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="find-title" className="text-xl">
            {d.home.findTitle}
          </h2>
          <label className="relative w-full sm:w-80">
            <span className="sr-only">{d.home.search}</span>
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={d.home.search}
              className="h-12 w-full rounded-full bg-surface pe-4 ps-10 text-sm ring-1 ring-inset ring-line-strong outline-none transition-shadow placeholder:text-muted/80 focus:ring-2 focus:ring-teal-ink"
            />
          </label>
        </div>

        {cats.length > 1 && (
          <div className="no-scrollbar -mx-1 mt-5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label={d.home.findTitle}>
            {(["all", ...cats] as const).map((c) => {
              const on = cat === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCat(c)}
                  className={`relative h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors duration-300 ${
                    on ? "text-white" : "bg-surface text-ink-2 ring-1 ring-inset ring-line hover:ring-ink/25"
                  }`}
                >
                  {on && (
                    <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-full bg-navy" transition={{ type: "spring", stiffness: 460, damping: 36 }} />
                  )}
                  <span className="relative">{c === "all" ? d.home.all : d.categories[c]}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-6">
          {catalog.error ? (
            <ErrorNote error={catalog.error} onRetry={catalog.reload} />
          ) : catalog.loading ? (
            <div className="grid gap-3 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[5.5rem]" />
              ))}
            </div>
          ) : institutions.length === 0 ? (
            <Empty icon={<Building2 className="size-5" />} title={d.home.noCatalog}>
              {d.home.noCatalogHint}
            </Empty>
          ) : shown.length === 0 ? (
            <Empty icon={<Search className="size-5" />} title={d.home.empty} />
          ) : (
            <motion.ul layout className="grid gap-3 md:grid-cols-2">
              <AnimatePresence initial={false} mode="popLayout">
                {shown.map((inst, i) => {
                  const svcCount = services.filter((s) => s.institution_id === inst.id).length;
                  const waiting = waitingBy.get(inst.id) ?? 0;
                  return (
                    <motion.li
                      key={inst.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.35, ease: ease.out, delay: Math.min(i, 8) * 0.035 }}
                    >
                      <Link
                        href={`/app/institutions/${inst.id}`}
                        transitionTypes={["nav-forward"]}
                        className="group flex items-center gap-4 rounded-lg bg-surface p-4 ring-1 ring-line transition-[box-shadow,transform] duration-300 ease-[var(--ease-out)] hover:-translate-y-0.5 hover:shadow-card hover:ring-ink/15 sm:p-5"
                      >
                        <ViewTransition name={`inst-mark-${inst.id}`} share="morph" default="none">
                          <CategoryMark category={inst.category} />
                        </ViewTransition>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-lg font-semibold">
                            <ViewTransition name={`inst-name-${inst.id}`} share="morph" default="none">
                              <span className="inline-block max-w-full truncate align-top">{nameOf(lang, inst)}</span>
                            </ViewTransition>
                          </p>
                          <p className="mt-0.5 truncate text-sm text-muted">
                            {d.categories[inst.category]} · {d.home.services(svcCount)}
                          </p>
                        </div>
                        <div className="shrink-0 text-end">
                          <p className={`numeral text-2xl  ${waiting ? "text-ink" : "text-line-strong"}`}>{num(waiting)}</p>
                          <p className="text-xs text-muted">{d.institution.waitingLabel}</p>
                        </div>
                        <ArrowRight className="flip-rtl size-[18px] shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ink rtl:group-hover:-translate-x-1" aria-hidden="true" />
                      </Link>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>
          )}
        </div>
      </section>
    </div>
  );
}

function ActiveTicket({ ticket }: { ticket: Ticket }) {
  const { d, lang, time } = useI18n();
  const { user } = useAuth();
  const { mine } = useAppData();
  const pos = usePosition(ticket.id, ticket.queue_id, user?.id);
  const ctx = mine.data;
  const queue = ctx?.queues[ticket.queue_id];
  const service = queue ? ctx?.services[queue.service_id] : undefined;
  const inst = queue ? ctx?.institutions[queue.institution_id] : undefined;
  const p = pos.data;
  return (
    <div>
      <Link href={`/app/tickets/${ticket.id}`} transitionTypes={["nav-forward"]} className="block rounded-xl transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-0.5" aria-label={`${d.home.openTicket} ${ticket.display_number}`}>
        <WalletTicket
          size="md"
          number={ticket.display_number}
          service={nameOf(lang, service) || queue?.name || ""}
          institution={nameOf(lang, inst)}
          status={p?.ticket.status ?? ticket.status}
          ahead={p?.waiting_ahead ?? null}
          eta={p?.estimated_minutes ?? null}
          current={p?.current_display_number ?? null}
          queueStatus={p?.queue_status ?? queue?.status}
          issuedAt={time(ticket.created_at)}
          live={pos.channel}
        />
      </Link>
      <ButtonLink href={`/app/tickets/${ticket.id}`} transitionTypes={["nav-forward"]} variant="ghost" size="sm" className="mt-3" trailing={<ArrowRight className="size-4" aria-hidden="true" />}>
        {d.home.openTicket}
      </ButtonLink>
    </div>
  );
}
