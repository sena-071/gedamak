"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getApi,
  toApiError,
  type ApiError,
  type AppNotification,
  type ChannelState,
  type Institution,
  type InstitutionStats,
  type Position,
  type Queue,
  type QueueState,
  type QueueStats,
  type Service,
  type StaffAssignment,
  type Ticket,
  type WatchTarget,
} from "@/lib/api";

type Targets<T> = WatchTarget[] | ((data: T | null) => WatchTarget[]);

/**
 * The contract's Realtime pattern (API_CONTRACT.md v2, "Frontend flow and
 * Realtime"): subscribe, re-read after SUBSCRIBED and every reconnect, re-read
 * after a relevant row change or app resume, and discard superseded responses
 * so a slow reply can never roll the screen back.
 */
/**
 * Last good value of public reads that are the same for every visitor (the
 * catalog). A page mounted by client navigation shows it at once while its own
 * fresh read runs, so the destination renders in the navigation's commit and
 * shared elements can travel. User data is never kept here.
 */
const publicMemo = new Map<string, unknown>();

function useLive<T>(key: string | null, load: () => Promise<T>, targets: Targets<T> = [], remember = false) {
  const [data, setData] = useState<T | null>(() => (remember && key ? ((publicMemo.get(key) as T | undefined) ?? null) : null));
  const [loadedKey, setLoadedKey] = useState<string | null>(() => (remember && key && publicMemo.has(key) ? key : null));
  const [error, setError] = useState<ApiError | null>(null);
  const [channel, setChannel] = useState<ChannelState>("connecting");
  const loadRef = useRef(load);
  const gen = useRef(0);
  useEffect(() => {
    loadRef.current = load;
  });
  const list = typeof targets === "function" ? targets(key && loadedKey === key ? data : null) : targets;
  const targetsKey = key ? JSON.stringify(list) : "[]";

  const reload = useCallback(async () => {
    if (!key) return;
    const request = ++gen.current;
    try {
      const value = await loadRef.current();
      if (request !== gen.current) return;
      setData(value);
      setError(null);
      if (remember) publicMemo.set(key, value);
    } catch (e) {
      if (request !== gen.current) return;
      setError(toApiError(e));
    } finally {
      if (request === gen.current) setLoadedKey(key);
    }
  }, [key, remember]);

  // First read, and a fresh read whenever the key changes.
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const g = gen;
    queueMicrotask(() => alive && void reload());
    return () => {
      alive = false;
      ++g.current; // supersede any read still in flight for the old key
    };
  }, [key, reload]);

  // Subscriptions, reconnect and resume.
  useEffect(() => {
    if (!key) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!alive) return;
      clearTimeout(timer);
      timer = setTimeout(() => alive && void reload(), 60); // coalesce bursts of row events
    };
    const watched = JSON.parse(targetsKey) as WatchTarget[];
    const states = new Map<number, ChannelState>();
    const offs = watched.map((target, i) =>
      getApi().watch(target, {
        onChange: refresh,
        onState: (s) => {
          const was = states.get(i);
          states.set(i, s);
          const all = [...states.values()];
          if (alive) setChannel(all.includes("offline") ? "offline" : all.every((x) => x === "live") ? "live" : "connecting");
          if (s === "live" && was !== "live") refresh(); // SUBSCRIBED, first time and after every reconnect
        },
      }),
    );
    if (watched.length === 0) queueMicrotask(() => alive && setChannel("live"));
    const onVisible = () => document.visibilityState === "visible" && refresh();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      offs.forEach((off) => off());
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, targetsKey, reload]);

  return {
    data: key ? data : null,
    loading: !!key && loadedKey !== key,
    error: key ? error : null,
    channel,
    reload,
  };
}

/* ───────────────────────── Catalog ───────────────────────── */

export interface Catalog {
  institutions: Institution[];
  services: Service[];
}

export function useCatalog() {
  return useLive<Catalog>("catalog", async () => {
    const api = getApi();
    const [institutions, services] = await Promise.all([api.listInstitutions(), api.listServices()]);
    return { institutions, services };
  }, [], true);
}

/** Public counts for today's queues of one institution (reads only; creates nothing). */
export function useInstitutionToday(institutionId: string | null) {
  return useLive<{ queues: Queue[]; states: QueueState[] }>(
    institutionId ? `inst-today-${institutionId}` : null,
    async () => {
      const api = getApi();
      const queues = await api.listTodayQueues({ institutionId: institutionId! });
      const states = await api.getQueueStates(queues.map((q) => q.id));
      return { queues, states };
    },
    (d) => [
      ...(institutionId ? [{ table: "queues" as const, institutionId }] : []),
      ...(d?.queues ?? []).map((q) => ({ table: "queue_public_state" as const, queueId: q.id })),
    ],
  );
}

/** Today's queue for a service (rpc daily_queue) with its live public state. */
export function useServiceQueue(serviceId: string | null) {
  return useLive<{ queue: Queue; state: QueueState | null }>(
    serviceId ? `svc-${serviceId}` : null,
    async () => {
      const api = getApi();
      const q = await api.dailyQueue(serviceId!);
      const [state] = await api.getQueueStates([q.id]);
      return { queue: q, state: state ?? null };
    },
    (d) =>
      d
        ? [
            { table: "queue_public_state", queueId: d.queue.id },
            { table: "queues", serviceId: d.queue.service_id },
          ]
        : [],
  );
}

/* ───────────────────────── Roles ───────────────────────── */

export function useRoles(userId: string | null | undefined) {
  const r = useLive<StaffAssignment[]>(userId ? `roles-${userId}` : null, () => getApi().myAssignments(userId!));
  const list = r.data ?? [];
  return {
    ...r,
    assignments: list,
    isStaff: list.length > 0,
    isAdmin: list.some((a) => a.staff_role === "admin"),
    adminInstitutions: [...new Set(list.filter((a) => a.staff_role === "admin").map((a) => a.institution_id))],
  };
}

/* ───────────────────────── Customer ───────────────────────── */

export interface TicketContext {
  tickets: Ticket[];
  queues: Record<string, Queue>;
  services: Record<string, Service>;
  institutions: Record<string, Institution>;
}

/** The caller's own tickets (newest first), with their queue, service and institution. */
export function useMyTickets(userId: string | null | undefined) {
  return useLive<TicketContext>(
    userId ? `mine-${userId}` : null,
    async () => {
      const api = getApi();
      const tickets = await api.listMyTickets(userId!);
      const queues = await api.getQueues([...new Set(tickets.map((t) => t.queue_id))]);
      const [services, institutions] = await Promise.all([
        queues.length ? api.listServices({ ids: [...new Set(queues.map((q) => q.service_id))] }) : Promise.resolve([]),
        api.listInstitutions(),
      ]);
      return {
        tickets,
        queues: Object.fromEntries(queues.map((q) => [q.id, q])),
        services: Object.fromEntries(services.map((s) => [s.id, s])),
        institutions: Object.fromEntries(institutions.map((i) => [i.id, i])),
      };
    },
    userId ? [{ table: "tickets", userId }] : [],
  );
}

/** rpc ticket_position, refreshed on queue state or own-ticket changes. */
export function usePosition(ticketId: string | null, queueId: string | null, userId: string | null | undefined) {
  const on = !!(ticketId && userId);
  return useLive<Position>(on ? `pos-${ticketId}` : null, () => getApi().ticketPosition(ticketId!), on
    ? [...(queueId ? [{ table: "queue_public_state" as const, queueId }] : []), { table: "tickets" as const, userId: userId! }]
    : []);
}

export function useNotifications(userId: string | null | undefined) {
  return useLive<AppNotification[]>(
    userId ? `notif-${userId}` : null,
    () => getApi().listNotifications(userId!),
    userId ? [{ table: "notifications", userId }] : [],
  );
}

/* ───────────────────────── Staff ───────────────────────── */

export interface Board {
  queue: Queue;
  tickets: Ticket[];
  state: QueueState | null;
  stats: QueueStats | null;
}

/** One queue's tickets, public state and stats, for assigned staff. */
export function useQueueBoard(queueId: string | null) {
  return useLive<Board>(
    queueId ? `board-${queueId}` : null,
    async () => {
      const api = getApi();
      const [queues, tickets, states] = await Promise.all([
        api.getQueues([queueId!]),
        api.listQueueTickets(queueId!),
        api.getQueueStates([queueId!]),
      ]);
      if (!queues[0]) throw toApiError({ code: "PT404", message: "Queue not found" });
      const stats = await api.queueStats(queueId!).catch(() => null);
      return { queue: queues[0], tickets, state: states[0] ?? null, stats };
    },
    queueId
      ? [
          { table: "tickets", queueId },
          { table: "queue_public_state", queueId },
        ]
      : [],
  );
}

export function useInstitutionStats(institutionId: string | null) {
  return useLive<{ stats: InstitutionStats; queues: Queue[]; states: QueueState[] }>(
    institutionId ? `istats-${institutionId}` : null,
    async () => {
      const api = getApi();
      const [stats, queues] = await Promise.all([
        api.institutionStats(institutionId!),
        api.listTodayQueues({ institutionId: institutionId! }),
      ]);
      const states = await api.getQueueStates(queues.map((q) => q.id));
      return { stats, queues, states };
    },
    (d) => [
      ...(institutionId ? [{ table: "queues" as const, institutionId }] : []),
      ...(d?.queues ?? []).map((q) => ({ table: "queue_public_state" as const, queueId: q.id })),
    ],
  );
}

export const isActive = (t: Ticket) => t.status === "waiting" || t.status === "called" || t.status === "serving";

/** Every queue of today with its public state (for catalog counts). Reads only. */
export function useTodayAll(enabled = true) {
  return useLive<{ queues: Queue[]; states: QueueState[] }>(
    enabled ? "today-all" : null,
    async () => {
      const api = getApi();
      const queues = await api.listTodayQueues({});
      const states = await api.getQueueStates(queues.map((q) => q.id));
      return { queues, states };
    },
    enabled ? [{ table: "queues" }] : [],
  );
}

export interface Desk {
  services: Service[];
  institutions: Record<string, Institution>;
  queues: Queue[];
  states: QueueState[];
}

/** The services a staff member is assigned to, with today's queues and their public state. */
export function useStaffDesk(assignments: StaffAssignment[]) {
  const key = assignments.length ? `desk-${assignments.map((a) => `${a.institution_id}:${a.service_id ?? "*"}`).sort().join(",")}` : null;
  return useLive<Desk>(
    key,
    async () => {
      const api = getApi();
      const wholeInst = [...new Set(assignments.filter((a) => !a.service_id).map((a) => a.institution_id))];
      const ids = [...new Set(assignments.filter((a) => a.service_id).map((a) => a.service_id!))];
      const lists = await Promise.all([
        ...wholeInst.map((institutionId) => api.listServices({ institutionId })),
        ids.length ? api.listServices({ ids }) : Promise.resolve([] as Service[]),
      ]);
      const services = [...new Map(lists.flat().map((s) => [s.id, s])).values()];
      const [institutions, queues] = await Promise.all([
        api.listInstitutions(),
        services.length ? api.listTodayQueues({ serviceIds: services.map((s) => s.id) }) : Promise.resolve([] as Queue[]),
      ]);
      const states = queues.length ? await api.getQueueStates(queues.map((q) => q.id)) : [];
      return { services, institutions: Object.fromEntries(institutions.map((i) => [i.id, i])), queues, states };
    },
    (d) => [
      ...[...new Set(assignments.map((a) => a.institution_id))].map((institutionId) => ({ table: "queues" as const, institutionId })),
      ...(d?.queues ?? []).map((q) => ({ table: "queue_public_state" as const, queueId: q.id })),
    ],
  );
}
