/**
 * Data model — mirrors API_CONTRACT.md v2 and docs/api-types.ts on
 * origin/codex-backend. Do not add columns, tables or RPCs the contract does
 * not define.
 */

export type UUID = string;
export type QueueStatus = "open" | "paused" | "closed";
export type TicketStatus = "waiting" | "called" | "serving" | "completed" | "skipped" | "cancelled";
export type InstitutionCategory =
  | "government"
  | "healthcare"
  | "banking"
  | "education"
  | "customer_service"
  | "other";

export const ACTIVE_STATUSES: readonly TicketStatus[] = ["waiting", "called", "serving"];
export const isActiveStatus = (s: TicketStatus) => ACTIVE_STATUSES.includes(s);

/** public.institutions */
export interface Institution {
  id: UUID;
  name_ar: string;
  name_fr: string;
  description_ar: string | null;
  description_fr: string | null;
  category: InstitutionCategory;
  address: string | null;
  active: boolean;
  opening_hours: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

/** public.services */
export interface Service {
  id: UUID;
  institution_id: UUID;
  name_ar: string;
  name_fr: string;
  description_ar: string | null;
  description_fr: string | null;
  ticket_prefix: string;
  default_service_duration_minutes: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** public.staff_assignments */
export interface StaffAssignment {
  id: UUID;
  user_id: UUID;
  institution_id: UUID;
  /** null = the employee covers every service of the institution. */
  service_id: UUID | null;
  staff_role: "employee" | "admin";
  active: boolean;
  created_at: string;
}

/** public.queues — one per service per Africa/Nouakchott day. */
export interface Queue {
  id: UUID;
  institution_id: UUID;
  service_id: UUID;
  name: string;
  queue_date: string;
  status: QueueStatus;
  is_open: boolean;
  last_ticket_number: number;
  created_at: string;
  updated_at: string;
}

/** public.queue_public_state */
export interface QueueState {
  queue_id: UUID;
  current_display_number: string | null;
  waiting_count: number;
  queue_status: QueueStatus;
  revision: number;
  updated_at: string;
}

/** public.tickets */
export interface Ticket {
  id: UUID;
  queue_id: UUID;
  user_id: UUID;
  number: number;
  display_number: string;
  status: TicketStatus;
  assigned_employee_id: UUID | null;
  created_at: string;
  updated_at: string;
  called_at: string | null;
  service_started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
}

/** rpc ticket_position */
export interface Position {
  ticket: Ticket;
  waiting_ahead: number;
  current_display_number: string | null;
  queue_status: QueueStatus;
  /** Approximate; null for terminal tickets and for waiting tickets in paused/closed queues. */
  estimated_minutes: number | null;
  updated_at: string;
}

/** rpc queue_stats */
export interface QueueStats {
  total: number;
  waiting: number;
  called: number;
  serving: number;
  completed: number;
  skipped: number;
  cancelled: number;
  average_wait_minutes: number | null;
  average_service_minutes: number | null;
}

/** rpc institution_stats */
export interface InstitutionStats extends QueueStats {
  by_service: Record<UUID, QueueStats>;
  by_hour: Record<string, number>;
}

export type NotificationKey =
  | "ticket_created"
  | "turn_approaching"
  | "ticket_called"
  | "ticket_skipped"
  | "ticket_cancelled"
  | "ticket_completed";

/** public.notifications */
export interface AppNotification {
  id: UUID;
  user_id: UUID;
  ticket_id: UUID;
  message_key: NotificationKey;
  is_read: boolean;
  created_at: string;
}

export interface AuthUser {
  id: UUID;
  email: string | null;
}

/** Realtime channel health, shown as the live indicator. */
export type ChannelState = "connecting" | "live" | "offline";

export interface SignUpResult {
  /** True when email confirmation is enabled and no session exists yet. */
  needsConfirmation: boolean;
}

export type Unsubscribe = () => void;

/** A Realtime watch: `onChange` fires on any matching row change; `onState` reports channel health. */
export interface Watch {
  onChange: () => void;
  onState: (s: ChannelState) => void;
}

export type WatchTarget =
  | { table: "queue_public_state"; queueId: UUID }
  | { table: "queues"; serviceId?: UUID; institutionId?: UUID }
  | { table: "tickets"; userId: UUID }
  | { table: "tickets"; queueId: UUID }
  | { table: "notifications"; userId: UUID };

/**
 * One interface, two implementations: the Supabase adapter (real) and the
 * mock adapter (local demo). The mode is fixed at build time; a failed real
 * request never falls back to mock data.
 */
export interface GedamakApi {
  readonly mode: "supabase" | "mock";

  getUser(): Promise<AuthUser | null>;
  onAuthChange(cb: (user: AuthUser | null) => void): Unsubscribe;
  signUp(email: string, password: string, fullName?: string): Promise<SignUpResult>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  updatePassword(password: string): Promise<void>;

  /** GET institutions?active=eq.true */
  listInstitutions(): Promise<Institution[]>;
  /** GET services?institution_id=eq.I (active catalog, or the caller's assigned services). */
  listServices(filter?: { institutionId?: UUID; ids?: UUID[] }): Promise<Service[]>;
  /** GET staff_assignments?user_id=eq.U&active=eq.true */
  myAssignments(userId: UUID): Promise<StaffAssignment[]>;

  /** rpc daily_queue — today's queue for a service (created on first call). */
  dailyQueue(serviceId: UUID): Promise<Queue>;
  /** GET queues by ids. */
  getQueues(ids: UUID[]): Promise<Queue[]>;
  /** GET queues?queue_date=eq.D filtered by service or institution (no creation). */
  listTodayQueues(filter: { serviceIds?: UUID[]; institutionId?: UUID }): Promise<Queue[]>;
  /** GET queue_public_state by queue ids. */
  getQueueStates(queueIds: UUID[]): Promise<QueueState[]>;

  /** GET tickets?user_id=eq.U order by created_at desc. */
  listMyTickets(userId: UUID): Promise<Ticket[]>;
  /** GET tickets?id=eq.T */
  getTicket(ticketId: UUID): Promise<Ticket | null>;
  /** GET tickets?queue_id=eq.Q (assigned staff). */
  listQueueTickets(queueId: UUID): Promise<Ticket[]>;

  joinQueue(queueId: UUID): Promise<Ticket>;
  ticketPosition(ticketId: UUID): Promise<Position>;
  cancelTicket(ticketId: UUID): Promise<Ticket>;
  callNext(queueId: UUID): Promise<Ticket | null>;
  startService(ticketId: UUID): Promise<Ticket>;
  completeTicket(ticketId: UUID): Promise<Ticket>;
  skipTicket(ticketId: UUID): Promise<Ticket>;
  setQueueStatus(queueId: UUID, status: QueueStatus): Promise<Queue>;
  queueStats(queueId: UUID): Promise<QueueStats>;
  institutionStats(institutionId: UUID): Promise<InstitutionStats>;

  listNotifications(userId: UUID): Promise<AppNotification[]>;
  markNotificationRead(id: UUID): Promise<void>;

  /** Realtime postgres_changes (INSERT/UPDATE). Re-read on "live" — the contract's SUBSCRIBED rule. */
  watch(target: WatchTarget, w: Watch): Unsubscribe;
}
