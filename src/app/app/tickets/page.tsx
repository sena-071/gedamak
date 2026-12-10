"use client";

import { motion } from "motion/react";
import { ArrowRight, Ticket as TicketIcon } from "lucide-react";
import Link from "next/link";
import type { Ticket } from "@/lib/api";
import { useAppData } from "@/lib/hooks/appData";
import { isActive } from "@/lib/hooks/live";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { nameOf } from "@/lib/i18n/names";
import { ease } from "@/lib/motion";
import { PageHead } from "@/components/app/PageHead";
import { ButtonLink } from "@/components/ui/Button";
import { Empty, ErrorNote, LiveIndicator, Skeleton, StatusBadge } from "@/components/ui/bits";

export default function HistoryPage() {
  const { d } = useI18n();
  const { mine } = useAppData();
  const tickets = mine.data?.tickets ?? [];
  const current = tickets.filter(isActive);
  const past = tickets.filter((t) => !isActive(t));

  return (
    <div className="wrap max-w-3xl">
      <PageHead title={d.history.title} lead={d.history.lead} aside={<LiveIndicator state={mine.channel} />} />
      {mine.error ? (
        <ErrorNote error={mine.error} onRetry={mine.reload} />
      ) : mine.loading && !mine.data ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[4.5rem]" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Empty icon={<TicketIcon className="size-5" />} title={d.history.empty}>
          <ButtonLink href="/app" className="mt-5">
            {d.nav.getTicket}
          </ButtonLink>
        </Empty>
      ) : (
        <div className="space-y-10">
          {current.length > 0 && <Group title={d.history.current} list={current} />}
          {past.length > 0 && <Group title={d.history.past} list={past} />}
        </div>
      )}
    </div>
  );
}

function Group({ title, list }: { title: string; list: Ticket[] }) {
  const { lang, dateTime } = useI18n();
  const { mine } = useAppData();
  const ctx = mine.data;
  return (
    <section>
      <h2 className="mb-3 text-lg">{title}</h2>
      <ul className="overflow-hidden rounded-lg bg-surface ring-1 ring-line">
        {list.map((t, i) => {
          const q = ctx?.queues[t.queue_id];
          const s = q ? ctx?.services[q.service_id] : undefined;
          const inst = q ? ctx?.institutions[q.institution_id] : undefined;
          const live = isActive(t);
          return (
            <motion.li
              key={t.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: ease.out, delay: Math.min(i, 10) * 0.03 }}
              className="border-b border-line last:border-0"
            >
              <Link href={`/app/tickets/${t.id}`} transitionTypes={["nav-forward"]} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-paper sm:px-5">
                <span
                  className={`numeral grid h-12 min-w-[4.75rem] place-items-center rounded-[12px] px-2 text-lg  ${
                    live ? "bg-navy text-mint" : "bg-sand text-ink-2"
                  }`}
                  dir="ltr"
                >
                  {t.display_number}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{nameOf(lang, s) || q?.name}</span>
                  <span className="tnum block truncate text-sm text-muted">
                    {nameOf(lang, inst)}
                    {inst ? " · " : ""}
                    {dateTime(t.created_at)}
                  </span>
                </span>
                <StatusBadge status={t.status} className="max-sm:hidden" />
                <ArrowRight
                  className="flip-rtl size-4 shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-ink rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
