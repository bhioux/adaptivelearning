/**
 * LiveClassPage — Jitsi-embedded live class with attendance list and chat.
 */

import { useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { MainLayout } from "../../layouts/MainLayout";
import { Card, CardHeader, CardBody, Spinner, Button } from "../../components/ui";
import { useLiveSession, useLiveAttendance } from "../../hooks/useLiveData";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";
import { api, AppError } from "../../lib/api";
import { ChatPlaceholder } from "../../components/live/ChatPlaceholder";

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
      }
    ) => { dispose: () => void };
  }
}

interface JitsiTokenResponse {
  token: string;
  room_id: string;
}

export function LiveClassPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const jitsiApiRef = useRef<{ dispose: () => void } | null>(null);

  const session = useLiveSession(sessionId ?? "");
  const attendance = useLiveAttendance(sessionId ?? "");
  const jitsiToken = useApiQuery<JitsiTokenResponse>(
    ["live", sessionId, "token"],
    `/api/v1/live/sessions/${sessionId}/token`,
    { enabled: !!sessionId }
  );

  // Load Jitsi IFrame API and initialise once we have the token
  useEffect(() => {
    if (!jitsiToken.data || !jitsiContainerRef.current) return;

    const { token, room_id } = jitsiToken.data;

    const initJitsi = () => {
      if (!jitsiContainerRef.current || !window.JitsiMeetExternalAPI) return;
      jitsiApiRef.current = new window.JitsiMeetExternalAPI("meet.jit.si", {
        roomName: room_id,
        jwt: token,
        parentNode: jitsiContainerRef.current,
        width: "100%",
        height: 500,
      });
    };

    // If the script is already loaded, init immediately
    if (window.JitsiMeetExternalAPI) {
      initJitsi();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://meet.jit.si/external_api.js";
    script.async = true;
    script.onload = initJitsi;
    document.body.appendChild(script);

    return () => {
      jitsiApiRef.current?.dispose();
      jitsiApiRef.current = null;
    };
  }, [jitsiToken.data]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      jitsiApiRef.current?.dispose();
    };
  }, []);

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

  return (
    <MainLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Session Info */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-heading-lg font-bold text-text">Live Class</h1>
            {session.data && (
              <p className="text-text-muted text-body-sm mt-1">
                Room: {session.data.roomId}
                {session.data.startedAt && (
                  <span className="ml-3">
                    Started {new Date(session.data.startedAt).toLocaleTimeString()}
                  </span>
                )}
              </p>
            )}
          </div>
          {canEndSession && (
            <Button variant="danger" onClick={handleEndSession}>
              End Session
            </Button>
          )}
        </div>

        {/* Loading / Error state */}
        {(session.isLoading || jitsiToken.isLoading) && (
          <div className="flex justify-center py-8">
            <Spinner size="lg" />
          </div>
        )}
        {(session.isError || jitsiToken.isError) && (
          <p className="text-danger text-body-sm">Failed to load session details.</p>
        )}

        {/* Jitsi embed */}
        {jitsiToken.data && (
          <div
            ref={jitsiContainerRef}
            id="jitsi-container"
            className="w-full rounded-lg overflow-hidden border border-border-subtle"
            style={{ minHeight: 500 }}
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Attendance */}
          <Card>
            <CardHeader>
              <h2 className="text-heading-sm font-semibold text-text">Attendance</h2>
            </CardHeader>
            <CardBody>
              {attendance.isLoading && (
                <div className="flex justify-center py-4">
                  <Spinner />
                </div>
              )}
              {attendance.isError && (
                <p className="text-danger text-body-sm">Failed to load attendance.</p>
              )}
              {attendance.data && attendance.data.length === 0 && (
                <p className="text-text-muted text-body-sm">No attendees yet.</p>
              )}
              {attendance.data && attendance.data.length > 0 && (
                <ul className="space-y-1">
                  {attendance.data.map((a) => (
                    <li key={a.id} className="text-body-sm text-text">
                      {a.userId}
                      {a.joinedAt && (
                        <span className="ml-2 text-text-dim text-caption">
                          joined {new Date(a.joinedAt).toLocaleTimeString()}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {/* Chat */}
          <Card>
            <CardHeader>
              <h2 className="text-heading-sm font-semibold text-text">Chat</h2>
            </CardHeader>
            <CardBody>
              <ChatPlaceholder />
            </CardBody>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
