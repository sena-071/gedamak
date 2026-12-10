/**
 * DEMO MODE ONLY — local, in-browser stand-in for the Supabase backend.
 *
 * It follows the rules of API_CONTRACT.md v2 (same tables, RPC semantics and
 * PT4xx codes) so the UI behaves the same once the real backend is used. The
 * catalog mirrors the fictional seed of supabase/seed.sql. Data lives in this
 * browser's localStorage and is synced between tabs with BroadcastChannel, so
 * a customer tab and an employee tab can demonstrate realtime side by side.
 *
 * Nothing here runs when Supabase is configured.
 */
import { ApiError } from "./errors";
import type {
  AppNotification,
  AuthUser,
  GedamakApi,
  Institution,
  InstitutionStats,
  NotificationKey,
  Position,
  Queue,
  QueueState,
  QueueStats,
  QueueStatus,
  Service,
  StaffAssignment,
  Ticket,
  WatchTarget,
} from "./types";

const DB_KEY = "gedamak.mock.db.v2";
const SESSION_KEY = "gedamak.mock.session"; // sessionStorage: one identity per tab
const CHANNEL = "gedamak-mock-v2";

export const DEMO_ACCOUNTS = {
  customer: { email: "client@gedamak.demo", password: "demo1234" },
  employee: { email: "agent@gedamak.demo", password: "demo1234" },
  admin: { email: "admin@gedamak.demo", password: "demo1234" },
} as const;

interface MockUser {
  id: string;
  email: string;
  password: string;
}
interface MockDb {
  seededOn: string;
  users: MockUser[];
  institutions: Institution[];
  services: Service[];
  assignments: StaffAssignment[];
  queues: Queue[];
  tickets: Ticket[];
  notifications: AppNotification[];
}

type Table = "queues" | "queue_public_state" | "tickets" | "notifications";
interface Change {
  table: Table;
  queueId?: string;
  serviceId?: string;
  institutionId?: string;
  userId?: string;
}

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const minutesBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
const ACTIVE = ["waiting", "called", "serving"];

const CATALOG: [Institution["category"], string, string, [string, string, string][]][] = [
  ["government", "Maison citoyenne Démo", "دار المواطن التجريبية", [
    ["A", "Identité", "الهوية"],
    ["B", "Documents administratifs", "الوثائق الإدارية"],
    ["C", "Assistance", "مساعدة المواطنين"],
  ]],
  ["healthcare", "Centre de santé Démo", "المركز الصحي التجريبي", [
    ["A", "Consultations", "الاستشارات"],
    ["B", "Accueil", "الاستقبال"],
    ["C", "Rendez-vous", "المواعيد"],
  ]],
  ["banking", "Agence bancaire Démo", "الوكالة المصرفية التجريبية", [
    ["A", "Accueil clientèle", "خدمة العملاء"],
    ["B", "Ouverture de compte", "فتح الحساب"],
    ["C", "Opérations", "العمليات المصرفية"],
  ]],
  ["education", "Université Démo", "الجامعة التجريبية", [
    ["A", "Inscriptions", "التسجيل"],
    ["B", "Documents", "الوثائق"],
    ["C", "Assistance étudiante", "مساعدة الطلاب"],
  ]],
];

function newQueue(s: Service): Queue {
  const t = now();
  return {
    id: uuid(),
    institution_id: s.institution_id,
    service_id: s.id,
    name: s.name_fr,
    queue_date: today(),
    status: "open",
    is_open: true,
    last_ticket_number: 0,
    created_at: t,
    updated_at: t,
  };
}

function seed(): MockDb {
  const t0 = Date.now();
  const iso = (minAgo: number) => new Date(t0 - minAgo * 60_000).toISOString();
  const customer: MockUser = { id: uuid(), ...DEMO_ACCOUNTS.customer };
  const employee: MockUser = { id: uuid(), ...DEMO_ACCOUNTS.employee };
  const admin: MockUser = { id: uuid(), ...DEMO_ACCOUNTS.admin };
  const visitors: MockUser[] = Array.from({ length: 8 }, (_, i) => ({
    id: uuid(),
    email: `visiteur${i + 1}@gedamak.demo`,
    password: uuid(),
  }));

  const institutions: Institution[] = [];
  const services: Service[] = [];
  for (const [category, fr, ar, svc] of CATALOG) {
    const inst: Institution = {
      id: uuid(),
      name_fr: fr,
      name_ar: ar,
      description_fr: null,
      description_ar: null,
      category,
      address: null,
      active: true,
      opening_hours: null,
      created_at: iso(10_000),
      updated_at: iso(10_000),
    };
    institutions.push(inst);
    for (const [prefix, sfr, sar] of svc) {
      services.push({
        id: uuid(),
        institution_id: inst.id,
        name_fr: sfr,
        name_ar: sar,
        description_fr: null,
        description_ar: null,
        ticket_prefix: prefix,
        default_service_duration_minutes: 5,
        active: true,
        created_at: iso(10_000),
        updated_at: iso(10_000),
      });
    }
  }

  const [gov, health] = institutions;
  const assignments: StaffAssignment[] = [
    { id: uuid(), user_id: employee.id, institution_id: gov.id, service_id: null, staff_role: "employee", active: true, created_at: iso(9000) },
    { id: uuid(), user_id: employee.id, institution_id: health.id, service_id: null, staff_role: "employee", active: true, created_at: iso(9000) },
    { id: uuid(), user_id: admin.id, institution_id: gov.id, service_id: null, staff_role: "admin", active: true, created_at: iso(9000) },
  ];

  const queues: Queue[] = [];
  const tickets: Ticket[] = [];
  const add = (q: Queue, s: Service, user: MockUser, status: Ticket["status"], minAgo: number, served = 4) => {
    q.last_ticket_number += 1;
    const created = iso(minAgo);
    const called = status === "waiting" ? null : iso(minAgo - 9);
    const started = status === "serving" || status === "completed" ? iso(minAgo - 10) : null;
    const done = status === "completed" ? iso(minAgo - 10 - served) : null;
    tickets.push({
      id: uuid(),
      queue_id: q.id,
      user_id: user.id,
      number: q.last_ticket_number,
      display_number: `${s.ticket_prefix}-${String(q.last_ticket_number).padStart(3, "0")}`,
      status,
      assigned_employee_id: called ? employee.id : null,
      created_at: created,
      updated_at: done ?? started ?? called ?? created,
      called_at: called,
      service_started_at: started,
      completed_at: done,
      cancelled_at: null,
    });
  };
  // Today's queues already in motion, so every screen has something real to show.
  const sIdentity = services[0];
  const qIdentity = newQueue(sIdentity);
  qIdentity.created_at = iso(180);
  queues.push(qIdentity);
  add(qIdentity, sIdentity, visitors[0], "completed", 150, 6);
  add(qIdentity, sIdentity, visitors[1], "completed", 128, 4);
  add(qIdentity, sIdentity, visitors[2], "completed", 96, 5);
  add(qIdentity, sIdentity, visitors[3], "serving", 64);
  add(qIdentity, sIdentity, visitors[4], "waiting", 41);
  add(qIdentity, sIdentity, visitors[5], "waiting", 26);
  add(qIdentity, sIdentity, visitors[6], "waiting", 12);

  const sDocs = services[1];
  const qDocs = newQueue(sDocs);
  qDocs.created_at = iso(150);
  queues.push(qDocs);
  add(qDocs, sDocs, visitors[7], "completed", 120, 7);
  add(qDocs, sDocs, visitors[0], "waiting", 33);

  const sConsult = services[3];
  const qConsult = newQueue(sConsult);
  qConsult.created_at = iso(200);
  queues.push(qConsult);
  add(qConsult, sConsult, visitors[2], "completed", 170, 9);
  add(qConsult, sConsult, visitors[5], "waiting", 30);

  return {
    seededOn: today(),
    users: [customer, employee, admin, ...visitors],
    institutions,
    services,
    assignments,
    queues,
    tickets,
    notifications: [],
  };
}

export function createMockApi(): GedamakApi {
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;
  const listeners = new Set<(c: Change) => void>();
  const authListeners = new Set<(u: AuthUser | null) => void>();

  const load = (): MockDb => {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      try {
        const db = JSON.parse(raw) as MockDb;
        if (db.seededOn === today()) return db; // a new demo day starts from a fresh catalog
      } catch {
        /* reseed */
      }
    }
    const db = seed();
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    return db;
  };
  const save = (db: MockDb) => localStorage.setItem(DB_KEY, JSON.stringify(db));

  const emit = (c: Change) => {
    listeners.forEach((l) => l(c));
    channel?.postMessage(c);
  };
  channel?.addEventListener("message", (e: MessageEvent<Change>) => listeners.forEach((l) => l(e.data)));

  const sessionUserId = () => sessionStorage.getItem(SESSION_KEY);
  const currentUser = (db = load()): MockUser | null => {
    const id = sessionUserId();
    return id ? (db.users.find((u) => u.id === id) ?? null) : null;
  };
  const requireUser = (db: MockDb) => {
    const u = currentUser(db);
    if (!u) throw new ApiError("PT401", "Authentication required");
    return u;
  };
  const pub = (u: MockUser): AuthUser => ({ id: u.id, email: u.email });
  const notifyAuth = () => {
    const u = currentUser();
    authListeners.forEach((l) => l(u ? pub(u) : null));
  };

  const assignmentFor = (db: MockDb, userId: string, q: { institution_id: string; service_id: string }) =>
    db.assignments.find(
      (a) =>
        a.active &&
        a.user_id === userId &&
        a.institution_id === q.institution_id &&
        (a.service_id === null || a.service_id === q.service_id),
    );
  const isAdminOf = (db: MockDb, userId: string, institutionId: string) =>
    db.assignments.some(
      (a) => a.active && a.user_id === userId && a.institution_id === institutionId && a.staff_role === "admin",
    );
  const queueOf = (db: MockDb, id: string) => {
    const q = db.queues.find((x) => x.id === id);
    if (!q) throw new ApiError("PT404", "Queue not found");
    return q;
  };
  const requireStaff = (db: MockDb, userId: string, q: Queue) => {
    if (!assignmentFor(db, userId, q)) throw new ApiError("PT403", "Assignment required");
  };
  const canSeeTicket = (db: MockDb, userId: string | null, t: Ticket) => {
    if (!userId) return false;
    if (t.user_id === userId) return true;
    const q = db.queues.find((x) => x.id === t.queue_id);
    return !!q && !!assignmentFor(db, userId, q);
  };

  const stateOf = (db: MockDb, q: Queue): QueueState => {
    const qt = db.tickets.filter((t) => t.queue_id === q.id);
    const current = qt
      .filter((t) => t.status === "called" || t.status === "serving")
      .sort((a, b) => b.number - a.number)[0];
    const lastCalled = qt.filter((t) => t.called_at).sort((a, b) => b.number - a.number)[0];
    return {
      queue_id: q.id,
      current_display_number: (current ?? lastCalled)?.display_number ?? null,
      waiting_count: qt.filter((t) => t.status === "waiting").length,
      queue_status: q.status,
      revision: qt.length,
      updated_at: q.updated_at,
    };
  };

  const notify = (db: MockDb, t: Ticket, key: NotificationKey) => {
    if (db.notifications.some((n) => n.ticket_id === t.id && n.message_key === key)) return; // once per ticket
    db.notifications.unshift({ id: uuid(), user_id: t.user_id, ticket_id: t.id, message_key: key, is_read: false, created_at: now() });
  };
  /** turn_approaching goes to the first waiting ticket, once. */
  const notifyHead = (db: MockDb, queueId: string) => {
    const head = db.tickets
      .filter((t) => t.queue_id === queueId && t.status === "waiting")
      .sort((a, b) => a.number - b.number)[0];
    if (head) notify(db, head, "turn_approaching");
    return head;
  };

  const commit = (db: MockDb, q: Queue, userIds: string[]) => {
    q.updated_at = now();
    save(db);
    emit({ table: "queues", queueId: q.id, serviceId: q.service_id, institutionId: q.institution_id });
    emit({ table: "queue_public_state", queueId: q.id });
    emit({ table: "tickets", queueId: q.id });
    for (const userId of new Set(userIds)) {
      emit({ table: "tickets", userId });
      emit({ table: "notifications", userId });
    }
  };

  const statsOf = (list: Ticket[]): QueueStats => {
    const count = (s: Ticket["status"]) => list.filter((t) => t.status === s).length;
    const waits = list.filter((t) => t.called_at).map((t) => minutesBetween(t.created_at, t.called_at!));
    const services = list
      .filter((t) => t.service_started_at && t.completed_at)
      .map((t) => minutesBetween(t.service_started_at!, t.completed_at!));
    const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
    return {
      total: list.length,
      waiting: count("waiting"),
      called: count("called"),
      serving: count("serving"),
      completed: count("completed"),
      skipped: count("skipped"),
      cancelled: count("cancelled"),
      average_wait_minutes: mean(waits),
      average_service_minutes: mean(services),
    };
  };

  const transition = async (
    ticketId: string,
    from: Ticket["status"],
    to: Ticket["status"],
    stamp: (t: Ticket) => void,
    key?: NotificationKey,
  ) => {
    await wait();
    const db = load();
    const u = requireUser(db);
    const t = db.tickets.find((x) => x.id === ticketId);
    if (!t || !canSeeTicket(db, u.id, t)) throw new ApiError("PT404", "Ticket not found");
    const q = queueOf(db, t.queue_id);
    requireStaff(db, u.id, q);
    if (t.status === to) return t; // repeated transition returns its result
    if (t.status !== from) throw new ApiError("PT409", "Invalid ticket transition");
    t.status = to;
    t.updated_at = now();
    stamp(t);
    if (key) notify(db, t, key);
    if (to === "skipped") notifyHead(db, q.id);
    commit(db, q, [t.user_id]);
    return t;
  };

  return {
    mode: "mock",

    async getUser() {
      const u = currentUser();
      return u ? pub(u) : null;
    },

    onAuthChange(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },

    async signUp(email, password) {
      await wait();
      const db = load();
      const e = email.trim().toLowerCase();
      if (db.users.some((u) => u.email === e)) throw new ApiError("user_already_exists", "User already registered");
      if (password.length < 6) throw new ApiError("weak_password", "Password should be at least 6 characters");
      const u: MockUser = { id: uuid(), email: e, password };
      db.users.push(u); // every sign-up starts as a customer
      save(db);
      sessionStorage.setItem(SESSION_KEY, u.id);
      notifyAuth();
      return { needsConfirmation: false };
    },

    async signIn(email, password) {
      await wait();
      const db = load();
      const u = db.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
      if (!u) throw new ApiError("invalid_credentials", "Invalid login credentials");
      sessionStorage.setItem(SESSION_KEY, u.id);
      notifyAuth();
      return pub(u);
    },

    async signOut() {
      sessionStorage.removeItem(SESSION_KEY);
      notifyAuth();
    },

    async requestPasswordReset() {
      await wait();
    },

    async updatePassword(password) {
      await wait();
      const db = load();
      requireUser(db).password = password;
      save(db);
    },

    async listInstitutions() {
      await wait(140);
      return load().institutions.filter((i) => i.active);
    },

    async listServices(filter = {}) {
      await wait(120);
      return load().services.filter(
        (s) =>
          s.active &&
          (!filter.institutionId || s.institution_id === filter.institutionId) &&
          (!filter.ids || filter.ids.includes(s.id)),
      );
    },

    async myAssignments(userId) {
      await wait(80);
      return load().assignments.filter((a) => a.user_id === userId && a.active);
    },

    async dailyQueue(serviceId) {
      await wait(120);
      const db = load();
      requireUser(db);
      const s = db.services.find((x) => x.id === serviceId && x.active);
      if (!s) throw new ApiError("PT404", "Service unavailable");
      let q = db.queues.find((x) => x.service_id === serviceId && x.queue_date === today());
      if (!q) {
        q = newQueue(s);
        db.queues.push(q);
        commit(db, q, []);
      }
      return q;
    },

    async getQueues(ids) {
      await wait(80);
      return load().queues.filter((q) => ids.includes(q.id));
    },

    async listTodayQueues(filter) {
      await wait(100);
      return load().queues.filter(
        (q) =>
          q.queue_date === today() &&
          (!filter.serviceIds || filter.serviceIds.includes(q.service_id)) &&
          (!filter.institutionId || q.institution_id === filter.institutionId),
      );
    },

    async getQueueStates(queueIds) {
      await wait(80);
      const db = load();
      return db.queues.filter((q) => queueIds.includes(q.id)).map((q) => stateOf(db, q));
    },

    async listMyTickets(userId) {
      await wait(120);
      return load()
        .tickets.filter((t) => t.user_id === userId && t.user_id === sessionUserId())
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async getTicket(ticketId) {
      await wait(80);
      const db = load();
      const t = db.tickets.find((x) => x.id === ticketId);
      return t && canSeeTicket(db, sessionUserId(), t) ? t : null;
    },

    async listQueueTickets(queueId) {
      await wait(120);
      const db = load();
      const uid = sessionUserId();
      return db.tickets
        .filter((t) => t.queue_id === queueId && canSeeTicket(db, uid, t))
        .sort((a, b) => a.number - b.number);
    },

    async joinQueue(queueId) {
      await wait();
      const db = load();
      const u = requireUser(db);
      const q = queueOf(db, queueId);
      const active = db.tickets.find((t) => t.queue_id === queueId && t.user_id === u.id && ACTIVE.includes(t.status));
      if (active) return active; // rejoining returns the active ticket, even after closure
      if (q.status !== "open" || q.queue_date !== today()) throw new ApiError("PT409", "Intake unavailable");
      const s = db.services.find((x) => x.id === q.service_id)!;
      q.last_ticket_number += 1;
      const t: Ticket = {
        id: uuid(),
        queue_id: q.id,
        user_id: u.id,
        number: q.last_ticket_number,
        display_number: `${s.ticket_prefix}-${String(q.last_ticket_number).padStart(3, "0")}`,
        status: "waiting",
        assigned_employee_id: null,
        created_at: now(),
        updated_at: now(),
        called_at: null,
        service_started_at: null,
        completed_at: null,
        cancelled_at: null,
      };
      db.tickets.push(t);
      notify(db, t, "ticket_created");
      notifyHead(db, q.id);
      commit(db, q, [u.id]);
      return t;
    },

    async ticketPosition(ticketId) {
      await wait(90);
      const db = load();
      const u = requireUser(db);
      const t = db.tickets.find((x) => x.id === ticketId && x.user_id === u.id);
      if (!t) throw new ApiError("PT404", "Ticket not found");
      const q = queueOf(db, t.queue_id);
      const s = db.services.find((x) => x.id === q.service_id)!;
      const qt = db.tickets.filter((x) => x.queue_id === q.id);
      const ahead = qt.filter((x) => x.status === "waiting" && x.number < t.number).length;
      const occupied = qt.some((x) => x.status === "called" || x.status === "serving") ? 1 : 0;
      const recent = db.tickets
        .filter((x) => x.completed_at && x.service_started_at && db.queues.find((qq) => qq.id === x.queue_id)?.service_id === s.id)
        .map((x) => minutesBetween(x.service_started_at!, x.completed_at!))
        .filter((m) => m > 0)
        .slice(-20);
      const mean = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : s.default_service_duration_minutes;
      let eta: number | null;
      if (t.status === "called" || t.status === "serving") eta = 0;
      else if (t.status !== "waiting" || q.status !== "open") eta = null;
      else eta = (ahead + occupied) * Math.max(1, Math.ceil(mean));
      const st = stateOf(db, q);
      const p: Position = {
        ticket: t,
        waiting_ahead: t.status === "waiting" ? ahead : 0,
        current_display_number: st.current_display_number,
        queue_status: q.status,
        estimated_minutes: eta,
        updated_at: now(),
      };
      return p;
    },

    async cancelTicket(ticketId) {
      await wait();
      const db = load();
      const u = requireUser(db);
      const t = db.tickets.find((x) => x.id === ticketId && x.user_id === u.id);
      if (!t) throw new ApiError("PT404", "Ticket not found");
      if (t.status === "cancelled") return t;
      if (t.status !== "waiting") throw new ApiError("PT409", "Invalid ticket transition");
      t.status = "cancelled";
      t.cancelled_at = t.updated_at = now();
      notify(db, t, "ticket_cancelled");
      const q = queueOf(db, t.queue_id);
      notifyHead(db, q.id);
      commit(db, q, [u.id]);
      return t;
    },

    async callNext(queueId) {
      await wait();
      const db = load();
      const u = requireUser(db);
      const q = queueOf(db, queueId);
      requireStaff(db, u.id, q);
      const current = db.tickets.find((t) => t.queue_id === queueId && (t.status === "called" || t.status === "serving"));
      if (current) return current; // one active counter per queue
      if (q.status !== "open") throw new ApiError("PT409", "Queue paused or closed");
      const busy = db.tickets.some(
        (t) => t.assigned_employee_id === u.id && (t.status === "called" || t.status === "serving"),
      );
      if (busy) throw new ApiError("PT409", "employee_busy");
      const next = db.tickets
        .filter((t) => t.queue_id === queueId && t.status === "waiting")
        .sort((a, b) => a.number - b.number)[0];
      if (!next) return null;
      next.status = "called";
      next.called_at = next.updated_at = now();
      next.assigned_employee_id = u.id;
      notify(db, next, "ticket_called");
      const head = notifyHead(db, q.id);
      commit(db, q, [next.user_id, ...(head ? [head.user_id] : [])]);
      return next;
    },

    startService(ticketId) {
      return transition(ticketId, "called", "serving", (t) => (t.service_started_at = now()));
    },

    completeTicket(ticketId) {
      return transition(ticketId, "serving", "completed", (t) => (t.completed_at = now()), "ticket_completed");
    },

    skipTicket(ticketId) {
      return transition(ticketId, "called", "skipped", () => undefined, "ticket_skipped");
    },

    async setQueueStatus(queueId, status: QueueStatus) {
      await wait();
      const db = load();
      const u = requireUser(db);
      const q = queueOf(db, queueId);
      if (!isAdminOf(db, u.id, q.institution_id)) throw new ApiError("PT403", "Administrator required");
      q.status = status;
      q.is_open = status === "open";
      commit(db, q, db.tickets.filter((t) => t.queue_id === q.id && ACTIVE.includes(t.status)).map((t) => t.user_id));
      return q;
    },

    async queueStats(queueId) {
      await wait(100);
      const db = load();
      const u = requireUser(db);
      const q = queueOf(db, queueId);
      requireStaff(db, u.id, q);
      return statsOf(db.tickets.filter((t) => t.queue_id === queueId));
    },

    async institutionStats(institutionId) {
      await wait(140);
      const db = load();
      const u = requireUser(db);
      if (!isAdminOf(db, u.id, institutionId)) throw new ApiError("PT403", "Administrator required");
      const queues = db.queues.filter((q) => q.institution_id === institutionId && q.queue_date === today());
      const list = db.tickets.filter((t) => queues.some((q) => q.id === t.queue_id));
      const by_service: Record<string, QueueStats> = {};
      for (const q of queues) by_service[q.service_id] = statsOf(list.filter((t) => t.queue_id === q.id));
      const by_hour: Record<string, number> = {};
      for (const t of list) {
        const h = String(new Date(t.created_at).getUTCHours()); // Africa/Nouakchott = UTC
        by_hour[h] = (by_hour[h] ?? 0) + 1;
      }
      const s: InstitutionStats = { ...statsOf(list), by_service, by_hour };
      return s;
    },

    async listNotifications(userId) {
      await wait(80);
      return load().notifications.filter((n) => n.user_id === userId && userId === sessionUserId()).slice(0, 30);
    },

    async markNotificationRead(id) {
      const db = load();
      const n = db.notifications.find((x) => x.id === id && x.user_id === sessionUserId());
      if (!n) return;
      n.is_read = true;
      save(db);
      emit({ table: "notifications", userId: n.user_id });
    },

    watch(target: WatchTarget, { onChange, onState }) {
      onState("connecting");
      const matches = (c: Change) => {
        if (c.table !== target.table) return false;
        switch (target.table) {
          case "queue_public_state":
            return c.queueId === target.queueId;
          case "queues":
            return (
              (!target.serviceId || c.serviceId === target.serviceId) &&
              (!target.institutionId || c.institutionId === target.institutionId)
            );
          case "tickets":
            return "userId" in target ? c.userId === target.userId : c.queueId === target.queueId;
          case "notifications":
            return c.userId === target.userId;
        }
      };
      const l = (c: Change) => matches(c) && onChange();
      listeners.add(l);
      const t = setTimeout(() => onState("live"), 120);
      return () => {
        clearTimeout(t);
        listeners.delete(l);
      };
    },
  };
}

/** Demo-only: wipe local demo data and start again. */
export function resetMockData() {
  localStorage.removeItem(DB_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}
