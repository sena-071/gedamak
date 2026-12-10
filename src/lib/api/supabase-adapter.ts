import type { RealtimeChannel, User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { ApiError, toApiError } from "./errors";
import type {
  AppNotification,
  AuthUser,
  ChannelState,
  GedamakApi,
  Institution,
  InstitutionStats,
  Position,
  Queue,
  QueueState,
  QueueStats,
  Service,
  StaffAssignment,
  Ticket,
} from "./types";

/** Real integration against API_CONTRACT.md v2. */

const toUser = (u: User | null | undefined): AuthUser | null =>
  u ? { id: u.id, email: u.email ?? null } : null;

/** RPCs return a single object; accept a one-row array defensively. */
function one<T>(data: unknown): T | null {
  if (data == null) return null;
  if (Array.isArray(data)) return (data[0] as T | undefined) ?? null;
  return data as T;
}

function must<T>(data: unknown, fn: string): T {
  const v = one<T>(data);
  if (!v) throw new ApiError("unknown", `${fn} returned nothing`);
  return v;
}

function channelState(status: string): ChannelState {
  if (status === "SUBSCRIBED") return "live";
  if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") return "offline";
  return "connecting";
}

/** Africa/Nouakchott is UTC+0 all year, so the queue date is the UTC date. */
export const queueDateToday = () => new Date().toISOString().slice(0, 10);

let channelSeq = 0;

export function createSupabaseApi(): GedamakApi {
  const sb = getSupabase();

  async function rpc(fn: string, args: Record<string, string>): Promise<unknown> {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw toApiError(error);
    return data;
  }

  async function rows<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
    const { data, error } = await p;
    if (error) throw toApiError(error);
    return (data ?? []) as T[];
  }

  return {
    mode: "supabase",

    async getUser() {
      const { data } = await sb.auth.getSession();
      return toUser(data.session?.user);
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)));
      return () => data.subscription.unsubscribe();
    },

    async signUp(email, password, fullName) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/app`,
          ...(fullName ? { data: { full_name: fullName } } : {}),
        },
      });
      if (error) throw toApiError(error);
      // Supabase returns a user with no identities when the email already exists.
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        throw new ApiError("user_already_exists", "User already registered");
      }
      return { needsConfirmation: !data.session };
    },

    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw toApiError(error);
      const user = toUser(data.user);
      if (!user) throw new ApiError("PT401", "No session");
      return user;
    },

    async signOut() {
      // Contract: dispose of subscriptions on sign-out.
      await sb.removeAllChannels();
      const { error } = await sb.auth.signOut();
      if (error) throw toApiError(error);
    },

    async requestPasswordReset(email, redirectTo) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw toApiError(error);
    },

    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw toApiError(error);
    },

    listInstitutions() {
      return rows<Institution>(sb.from("institutions").select("*").eq("active", true).order("name_fr"));
    },

    listServices(filter = {}) {
      let q = sb.from("services").select("*").eq("active", true);
      if (filter.institutionId) q = q.eq("institution_id", filter.institutionId);
      if (filter.ids) q = q.in("id", filter.ids);
      return rows<Service>(q.order("ticket_prefix"));
    },

    myAssignments(userId) {
      return rows<StaffAssignment>(
        sb.from("staff_assignments").select("*").eq("user_id", userId).eq("active", true),
      );
    },

    async dailyQueue(serviceId) {
      return must<Queue>(await rpc("daily_queue", { p_service_id: serviceId }), "daily_queue");
    },

    getQueues(ids) {
      if (ids.length === 0) return Promise.resolve([]);
      return rows<Queue>(sb.from("queues").select("*").in("id", ids));
    },

    listTodayQueues(filter) {
      let q = sb.from("queues").select("*").eq("queue_date", queueDateToday());
      if (filter.serviceIds) q = q.in("service_id", filter.serviceIds);
      if (filter.institutionId) q = q.eq("institution_id", filter.institutionId);
      return rows<Queue>(q);
    },

    getQueueStates(queueIds) {
      if (queueIds.length === 0) return Promise.resolve([]);
      return rows<QueueState>(sb.from("queue_public_state").select("*").in("queue_id", queueIds));
    },

    listMyTickets(userId) {
      return rows<Ticket>(
        sb.from("tickets").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
      );
    },

    async getTicket(ticketId) {
      const list = await rows<Ticket>(sb.from("tickets").select("*").eq("id", ticketId).limit(1));
      return list[0] ?? null;
    },

    listQueueTickets(queueId) {
      return rows<Ticket>(sb.from("tickets").select("*").eq("queue_id", queueId).order("number"));
    },

    async joinQueue(queueId) {
      return must<Ticket>(await rpc("join_queue", { p_queue_id: queueId }), "join_queue");
    },

    async ticketPosition(ticketId) {
      return must<Position>(await rpc("ticket_position", { p_ticket_id: ticketId }), "ticket_position");
    },

    async cancelTicket(ticketId) {
      return must<Ticket>(await rpc("cancel_ticket", { p_ticket_id: ticketId }), "cancel_ticket");
    },

    async callNext(queueId) {
      return one<Ticket>(await rpc("call_next", { p_queue_id: queueId }));
    },

    async startService(ticketId) {
      return must<Ticket>(await rpc("start_service", { p_ticket_id: ticketId }), "start_service");
    },

    async completeTicket(ticketId) {
      return must<Ticket>(await rpc("complete_ticket", { p_ticket_id: ticketId }), "complete_ticket");
    },

    async skipTicket(ticketId) {
      return must<Ticket>(await rpc("skip_ticket", { p_ticket_id: ticketId }), "skip_ticket");
    },

    async setQueueStatus(queueId, status) {
      return must<Queue>(await rpc("set_queue_status", { p_queue_id: queueId, p_status: status }), "set_queue_status");
    },

    async queueStats(queueId) {
      return must<QueueStats>(await rpc("queue_stats", { p_queue_id: queueId }), "queue_stats");
    },

    async institutionStats(institutionId) {
      return must<InstitutionStats>(
        await rpc("institution_stats", { p_institution_id: institutionId }),
        "institution_stats",
      );
    },

    listNotifications(userId) {
      return rows<AppNotification>(
        sb.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(30),
      );
    },

    async markNotificationRead(id) {
      const { error } = await sb.from("notifications").update({ is_read: true }).eq("id", id);
      if (error) throw toApiError(error);
    },

    watch(target, { onChange, onState }) {
      let filter: string | undefined;
      switch (target.table) {
        case "queue_public_state":
          filter = `queue_id=eq.${target.queueId}`;
          break;
        case "queues":
          filter = target.serviceId
            ? `service_id=eq.${target.serviceId}`
            : target.institutionId
              ? `institution_id=eq.${target.institutionId}`
              : undefined;
          break;
        case "tickets":
          filter = "userId" in target ? `user_id=eq.${target.userId}` : `queue_id=eq.${target.queueId}`;
          break;
        case "notifications":
          filter = `user_id=eq.${target.userId}`;
          break;
      }
      const base = { schema: "public", table: target.table, ...(filter ? { filter } : {}) };
      let ch: RealtimeChannel = sb.channel(`gdk-${target.table}-${filter ?? "all"}-${++channelSeq}`);
      for (const event of ["INSERT", "UPDATE"] as const) {
        ch = ch.on("postgres_changes", { event, ...base }, () => onChange());
      }
      onState("connecting");
      ch.subscribe((status) => onState(channelState(status)));
      return () => {
        void sb.removeChannel(ch);
      };
    },
  };
}
