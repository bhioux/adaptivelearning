/**
 * Live session data hooks.
 */

import { useApiQuery, useApiMutation } from "./useApi";
import type { LiveSessionSummary, LiveAttendance, ChatMessage, ChatMessagesResponse, SneakPeekStatusResponse } from "@al/shared";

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

export function useChatMessages(sessionId: string) {
  return useApiQuery<ChatMessagesResponse>(
    ["live", sessionId, "messages"],
    `/api/v1/live/sessions/${sessionId}/messages`,
    { enabled: !!sessionId, refetchInterval: 5000 }
  );
}

export function useSendMessage(sessionId: string) {
  return useApiMutation<ChatMessage, { message: string }>(
    `/api/v1/live/sessions/${sessionId}/messages`,
    "POST"
  );
}

export function useSneakPeekStatus(sessionId: string) {
  return useApiQuery<SneakPeekStatusResponse>(
    ["sneakPeek", sessionId, "status"],
    `/api/v1/parents/sneak_peek/sessions/${sessionId}/status`,
    { enabled: !!sessionId }
  );
}
