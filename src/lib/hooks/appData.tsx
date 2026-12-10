"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { AppNotification, Ticket } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { useToast } from "@/components/ui/Toast";
import { useMyTickets, useNotifications, useRoles, type TicketContext } from "./live";

type Roles = ReturnType<typeof useRoles>;
type Mine = ReturnType<typeof useMyTickets>;
type Notifs = ReturnType<typeof useNotifications>;

interface AppData {
  roles: Roles;
  mine: Mine;
  notifications: Notifs;
  unread: AppNotification[];
  /** Display number of a ticket the user owns, for notification text. */
  numberOf: (ticketId: string) => string;
}

const Ctx = createContext<AppData | null>(null);

/**
 * One set of subscriptions for the signed-in area: roles, own tickets and the
 * inbox. Also raises the "your turn" alert on any screen, from the real status
 * change only (waiting → called).
 */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { d } = useI18n();
  const toast = useToast();
  const roles = useRoles(user?.id);
  const mine = useMyTickets(user?.id);
  const notifications = useNotifications(user?.id);

  const tickets = mine.data?.tickets;
  const numberOf = useCallback(
    (id: string) => tickets?.find((t) => t.id === id)?.display_number ?? "",
    [tickets],
  );

  // Turn alert
  const prev = useRef<Map<string, Ticket["status"]>>(new Map());
  useEffect(() => {
    if (!tickets) return;
    const before = prev.current;
    const next = new Map(tickets.map((t) => [t.id, t.status] as const));
    if (before.size > 0) {
      for (const t of tickets) {
        if (before.get(t.id) === "waiting" && t.status === "called") {
          toast(d.ticket.turnToast(t.display_number), "turn");
          try {
            navigator.vibrate?.([180, 80, 180]);
          } catch {
            /* unsupported */
          }
          if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
            try {
              new Notification(d.ticket.notifyTitle, { body: d.ticket.notifyBody(t.display_number), tag: t.id });
            } catch {
              /* some browsers need a service worker */
            }
          }
        }
      }
    }
    prev.current = next;
  }, [tickets, toast, d]);

  const value = useMemo<AppData>(
    () => ({
      roles,
      mine,
      notifications,
      unread: (notifications.data ?? []).filter((n) => !n.is_read),
      numberOf,
    }),
    [roles, mine, notifications, numberOf],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppData() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppData outside AppDataProvider");
  return v;
}

export type { TicketContext };
