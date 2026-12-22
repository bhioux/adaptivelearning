/**
 * Live session data hooks.
 */

import { useApiQuery } from "./useApi";
import type { LiveSessionSummary, LiveAttendance } from "@al/shared";

export function useLiveSession(sessionId: string) {
  return useApiQuery<LiveSessionSummary>(
    ["live", sessionId],
    `/api/v1/live/sessions/${sessionId}`
  );
}

export function useLiveAttendance(sessionId: string) {
  return useApiQuery<LiveAttendance[]>(
    ["live", sessionId, "attendance"],
    `/api/v1/live/sessions/${sessionId}/attendance`
  );
}
