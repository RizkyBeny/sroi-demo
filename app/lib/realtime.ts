import { EventEmitter } from "events";

export interface RealtimeEvent {
  type:
    | "SURVEY_UPDATED"
    | "SROI_RECALCULATED"
    | "OBJECT_UPDATED"
    | "ALERT_CREATED"
    | "REPORT_PUBLISHED";
  orgId: string;
  programId?: string;
  message: string;
  timestamp: string;
}

const globalForEmitter = globalThis as unknown as {
  sroiEmitter: EventEmitter | undefined;
};

export const sroiEmitter = globalForEmitter.sroiEmitter ?? new EventEmitter();
sroiEmitter.setMaxListeners(100);

if (process.env.NODE_ENV !== "production") {
  globalForEmitter.sroiEmitter = sroiEmitter;
}

export function emitRealtimeEvent(
  event: Omit<RealtimeEvent, "timestamp">
): void {
  sroiEmitter.emit("event", {
    ...event,
    timestamp: new Date().toISOString(),
  } satisfies RealtimeEvent);
}
