/**
 * LiveClassPage — Jitsi-embedded live class with attendance list and chat.
 */

import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { MainLayout } from "../../layouts/MainLayout";
import { Spinner, Button } from "../../components/ui";
import { useChatMessages, useSendMessage } from "../../hooks/useLiveData";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";
import { api, AppError } from "../../lib/api";

// Jitsi ExternalAPI type declaration — loaded via CDN script tag
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: {
        roomName: string;
        jwt?: string;
        parentNode: HTMLElement;
        width: string | number;
        height: string | number;
        configOverwrite?: Record<string, unknown>;
        interfaceConfigOverwrite?: Record<string, unknown>;
      }
    ) => { dispose: () => void; addListener: (event: string, handler: () => void) => void };
  }
}

interface JitsiTokenResponse {
  sessionId: string;
  roomId: string;
  provider: string;
  token: string;
  url: string | null;
  expiresAt: string;
}

export function LiveClassPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const jitsiApiRef = useRef<{ dispose: () => void; addListener: (event: string, handler: () => void) => void } | null>(null);

  const [chatInput, setChatInput] = useState("");

  // --- Attendance mark on mount ---
  useEffect(() => {
    if (!sessionId) return;
    if (user?.role === "STUDENT" || user?.role === "TUTOR") {
      api
        .post(`/api/v1/live/sessions/${sessionId}/attendance`)
        .catch((err) => {
          // Ignore already-exists (409) errors
          if (err instanceof AppError && err.status === 409) return;
        });
    }
  }, [sessionId]); // user.role intentionally excluded — role doesn't change mid-session

  // --- Token query ---
  const jitsiToken = useApiQuery<JitsiTokenResponse>(
    ["live", sessionId, "token"],
    `/api/v1/live/sessions/${sessionId}/token`,
    { enabled: !!sessionId }
  );

  // Attendance sidebar
  const attendancePolled = useApiQuery<{ attendance: Array<{ id: string; userId: string; joinedAt: string }> }>(
    ["live", sessionId, "attendance"],
    `/api/v1/live/sessions/${sessionId}/attendance`,
    { enabled: !!sessionId, refetchInterval: 30000 }
  );

  // --- Chat ---
  const chatMessages = useChatMessages(sessionId ?? "");
  const sendMessage = useSendMessage(sessionId ?? "");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.data]);

  const handleSend = () => {
    const text = chatInput.trim();
    if (!text) return;
    sendMessage.mutate(
      { message: text },
      {
        onSuccess: () => {
          setChatInput("");
        },
      }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSend();
  };

  // --- Jitsi embed ---
  useEffect(() => {
    if (!jitsiToken.data || !jitsiContainerRef.current) return;
    if (jitsiApiRef.current) return; // already mounted

    const { roomId, token } = jitsiToken.data;

    const initJitsi = () => {
      if (!jitsiContainerRef.current || !window.JitsiMeetExternalAPI) return;

      const api = new window.JitsiMeetExternalAPI("meet.jit.si", {
        roomName: roomId,
        jwt: token || undefined,
        parentNode: jitsiContainerRef.current,
        width: "100%",
        height: 560,
        configOverwrite: { startWithAudioMuted: false, disableDeepLinking: true },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          TOOLBAR_BUTTONS: ["microphone", "camera", "chat", "tileview", "hangup"],
        },
      });

      api.addListener("readyToClose", () => {
        if (user?.role === "TUTOR" || user?.role === "ADMIN") {
          apiFetch(`/api/v1/live/sessions/${sessionId}/end`).catch(() => {});
        }
        navigate("/dashboard");
      });

      jitsiApiRef.current = api;
    };

    if (window.JitsiMeetExternalAPI) {
      initJitsi();
      return;
    }

    // Avoid duplicate script tags
    const existing = document.querySelector('script[src="https://meet.jit.si/external_api.js"]');
    if (existing) {
      existing.addEventListener("load", initJitsi);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://meet.jit.si/external_api.js";
    script.async = true;
    script.onload = initJitsi;
    document.body.appendChild(script);
  }, [jitsiToken.data, sessionId, user?.role, navigate]);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      jitsiApiRef.current?.dispose();
      jitsiApiRef.current = null;
    };
  }, []);

  // --- End session handler ---
  const handleEndSession = async () => {
    try {
      await api.post(`/api/v1/live/sessions/${sessionId}/end`);
    } catch (err) {
      if (err instanceof AppError) {
        // Session may already be ended — navigate anyway
      }
    }
    navigate("/dashboard");
  };

  const canEndSession = user?.role === "TUTOR" || user?.role === "ADMIN";


  const attendees = attendancePolled.data?.attendance ?? [];
  const messages = chatMessages.data?.messages ?? [];

  return (
    <MainLayout>
      <div className="max-w-screen-xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-heading-lg font-bold text-text">Live Class</h1>
          {canEndSession && (
            <Button variant="danger" onClick={handleEndSession}>
              End Session
            </Button>
          )}
        </div>

        {/* Loading / Error */}
        {jitsiToken.isLoading && (
          <div className="flex justify-center py-8">
            <Spinner size="lg" />
          </div>
        )}
        {jitsiToken.isError && (
          <p className="text-danger text-body-sm">Failed to load session token.</p>
        )}

        {/* Session info banner */}
        {jitsiToken.data && (
          <div data-testid="session-info" className="flex items-center gap-4 px-4 py-2 bg-surface-2 border border-border-subtle rounded-lg text-body-sm text-text-muted">
            <span>Room: <span data-testid="room-id" className="font-mono font-semibold text-text">{jitsiToken.data.roomId}</span></span>
            <span>Provider: <span className="capitalize text-text">{jitsiToken.data.provider}</span></span>
          </div>
        )}

        {/* Three-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr_300px] gap-4">
          {/* Attendance sidebar */}
          <aside className="bg-surface border border-border-subtle rounded-lg p-4 space-y-2">
            <h2 className="text-heading-sm font-semibold text-text mb-2">Attendance</h2>
            {attendancePolled.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {attendancePolled.isError && (
              <p className="text-danger text-body-sm">Failed to load attendance.</p>
            )}
            {!attendancePolled.isLoading && attendees.length === 0 && (
              <p className="text-text-muted text-body-sm">No attendees yet.</p>
            )}
            <ul className="space-y-1">
              {attendees.map((a) => (
                <li key={a.id} className="text-body-sm text-text">
                  <span className="font-medium">{a.userId}</span>
                  {a.joinedAt && (
                    <span className="block text-text-dim text-caption">
                      {new Date(a.joinedAt).toLocaleTimeString()}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </aside>

          {/* Jitsi embed */}
          <div>
            {jitsiToken.data && (
              <div
                ref={jitsiContainerRef}
                id="jitsi-container"
                className="w-full rounded-lg overflow-hidden border border-border-subtle"
                style={{ minHeight: 560 }}
              />
            )}
          </div>

          {/* Chat panel */}
          <aside className="bg-surface border border-border-subtle rounded-lg p-4 flex flex-col gap-2">
            <h2 className="text-heading-sm font-semibold text-text mb-1">Chat</h2>

            {/* Messages */}
            <div
              className="flex-1 overflow-y-auto space-y-2 pr-1"
              style={{ maxHeight: 400 }}
            >
              {chatMessages.isLoading && (
                <div className="flex justify-center py-4">
                  <Spinner />
                </div>
              )}
              {chatMessages.isError && (
                <p className="text-danger text-body-sm">Failed to load messages.</p>
              )}
              {!chatMessages.isLoading && messages.length === 0 && (
                <p className="text-text-muted text-body-sm">No messages yet.</p>
              )}
              {messages.map((msg) => (
                <div key={msg.id} className="text-body-sm">
                  <span className="font-medium text-text">{msg.userId.slice(0, 8)}</span>
                  <span className="ml-2 text-text-dim text-caption">
                    {new Date(msg.sentAt).toLocaleTimeString()}
                  </span>
                  <p className="text-text mt-0.5">{msg.message}</p>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <div className="flex gap-2 mt-auto pt-2 border-t border-border-subtle">
              <input
                className="flex-1 px-3 py-2 rounded-md border border-border-subtle bg-bg text-text text-body-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Type a message…"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sendMessage.isPending}
              />
              <Button
                variant="primary"
                onClick={handleSend}
                disabled={sendMessage.isPending || !chatInput.trim()}
              >
                Send
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </MainLayout>
  );
}

// Local helper used only for the readyToClose fire-and-forget call
async function apiFetch(endpoint: string): Promise<void> {
  await fetch(endpoint, { method: "POST", credentials: "include" });
}
