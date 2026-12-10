export type UUID = string;
export type Timestamp = string;
export type QueueStatus = 'open'|'paused'|'closed';
export type TicketStatus = 'waiting'|'called'|'serving'|'completed'|'skipped'|'cancelled';
export interface Queue {
 id: UUID; institution_id: UUID; service_id: UUID; name: string; queue_date: string;
 status: QueueStatus; is_open: boolean; last_ticket_number: number; created_at: Timestamp; updated_at: Timestamp;
}
export interface Ticket {
 id: UUID; queue_id: UUID; user_id: UUID; number: number; display_number: string; status: TicketStatus;
 assigned_employee_id: UUID|null; created_at: Timestamp; updated_at: Timestamp;
 called_at: Timestamp|null; service_started_at: Timestamp|null; completed_at: Timestamp|null; cancelled_at: Timestamp|null;
}
export interface QueueState {
 queue_id: UUID; current_display_number: string|null; waiting_count: number; queue_status: QueueStatus; revision: number; updated_at: Timestamp;
}
export interface Position {
 ticket: Ticket; waiting_ahead: number; current_display_number: string|null; queue_status: QueueStatus;
 estimated_minutes: number|null; updated_at: Timestamp;
}
export interface QueueStats {
 total: number; waiting: number; called: number; serving: number; completed: number; skipped: number; cancelled: number;
 average_wait_minutes: number|null; average_service_minutes: number|null;
}
export interface InstitutionStats extends QueueStats {
 by_service: Record<UUID,QueueStats>; by_hour: Record<string,number>;
}
