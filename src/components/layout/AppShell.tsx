"use client";

import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Bell, Home, MonitorSmartphone, Ticket, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { AppDataProvider, useAppData } from "@/lib/hooks/appData";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { ease } from "@/lib/motion";
import { Logo } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { LangSwitch } from "./LangSwitch";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  match: (p: string) => boolean;
}

/** Protected area: redirects to /login when there is no session. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [ready, user, path, router]);

  if (!ready || !user) {
    return (
      <div className="grid min-h-[70dvh] place-items-center text-teal-ink">
        <Spinner className="size-6" />
      </div>
    );
  }
  return (
    <AppDataProvider>
      <Shell>{children}</Shell>
    </AppDataProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { d } = useI18n();
  const path = usePathname();
  const { roles } = useAppData();

  const items: NavItem[] = [
    { href: "/app", label: d.nav.home, icon: Home, match: (p) => p === "/app" || p.startsWith("/app/institutions") || p.startsWith("/app/queues") },
    { href: "/app/tickets", label: d.nav.tickets, icon: Ticket, match: (p) => p.startsWith("/app/tickets") },
    ...(roles.isStaff
      ? [{ href: "/operator", label: d.nav.operator, icon: MonitorSmartphone, match: (p: string) => p.startsWith("/operator") }]
      : []),
    ...(roles.isAdmin ? [{ href: "/admin", label: d.nav.admin, icon: BarChart3, match: (p: string) => p.startsWith("/admin") }] : []),
    { href: "/app/account", label: d.nav.account, icon: UserRound, match: (p) => p.startsWith("/app/account") },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-[80] rounded-md bg-night px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        {d.common.skip}
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="wrap flex h-16 items-center gap-4">
          <Link href="/app" aria-label={d.brand.name} className="shrink-0 rounded-md">
            <Logo />
          </Link>
          <nav className="ms-4 hidden items-center gap-1 md:flex" aria-label={d.nav.primary}>
            {items.map((it) => {
              const on = it.match(path);
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  className={`relative inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors duration-300 ${
                    on ? "text-white" : "text-ink-2 hover:bg-sand hover:text-ink"
                  }`}
                >
                  {on && (
                    <motion.span
                      layoutId="app-nav-pill"
                      className="absolute inset-0 rounded-full bg-navy"
                      transition={{ type: "spring", stiffness: 460, damping: 38 }}
                    />
                  )}
                  <span className="relative">{it.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Inbox />
            <div className="max-sm:hidden">
              <LangSwitch />
            </div>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1 pb-28 md:pb-16">
        <motion.div
          key={path}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: ease.out }}
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile tab bar */}
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pt-1.5 backdrop-blur-md md:hidden"
        aria-label={d.nav.primary}
      >
        <ul className="mx-auto flex max-w-lg">
          {items.map((it) => {
            const on = it.match(path);
            const Icon = it.icon;
            return (
              <li key={it.href} className="flex-1">
                <Link
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  className={`relative flex h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold transition-colors ${
                    on ? "text-navy" : "text-muted"
                  }`}
                >
                  {on && (
                    <motion.span
                      layoutId="tab-pill"
                      className="absolute top-0.5 h-8 w-14 rounded-full bg-mint-soft"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  )}
                  <Icon className="relative size-5" strokeWidth={on ? 2.3 : 1.9} aria-hidden="true" />
                  <span className="relative">{it.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** The inbox: notifications from public.notifications, read live. */
function Inbox() {
  const { d, dateTime } = useI18n();
  const { notifications, unread, numberOf } = useAppData();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = notifications.data ?? [];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${d.nav.notifications}${unread.length ? ` (${unread.length})` : ""}`}
        className="relative grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-sand hover:text-ink"
      >
        <motion.span
          key={unread.length}
          animate={unread.length ? { rotate: [0, -16, 14, -8, 0] } : undefined}
          transition={{ duration: 0.6, ease: ease.out }}
          className="grid"
        >
          <Bell className="size-5" aria-hidden="true" />
        </motion.span>
        <AnimatePresence>
          {unread.length > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 24 }}
              className="tnum absolute end-1.5 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-teal-ink px-1 text-[0.625rem] font-bold text-white ring-2 ring-paper"
            >
              {unread.length > 9 ? "9+" : unread.length}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
            transition={{ duration: 0.24, ease: ease.out }}
            className="absolute end-0 top-13 z-50 w-[min(22rem,calc(100vw-2rem))] origin-top overflow-hidden rounded-lg bg-surface shadow-float ring-1 ring-line"
          >
            <p className="border-b border-line px-4 py-3 text-sm font-semibold">{d.nav.notifications}</p>
            {list.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">—</p>
            ) : (
              <ul className="max-h-[22rem] overflow-y-auto">
                {list.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={`/app/tickets/${n.ticket_id}`}
                      onClick={() => {
                        setOpen(false);
                        if (!n.is_read) void getApi().markNotificationRead(n.id).catch(() => undefined);
                      }}
                      className="flex gap-3 border-b border-line/70 px-4 py-3 text-sm transition-colors last:border-0 hover:bg-paper"
                    >
                      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.is_read ? "bg-line-strong" : "bg-teal-ink"}`} />
                      <span className="min-w-0">
                        <span className={`block ${n.is_read ? "text-muted" : "font-medium text-ink"}`}>
                          {d.notif[n.message_key](numberOf(n.ticket_id))}
                        </span>
                        <span className="tnum mt-0.5 block text-xs text-muted">{dateTime(n.created_at)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
