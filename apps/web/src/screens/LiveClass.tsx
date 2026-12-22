import { useState } from "react";
import { createLiveSession, getLiveSession, getLiveToken, joinLiveSession, type LiveJoin, type LiveSession } from "../api";

export function LiveClass() {
  const [classArmId, setClassArmId] = useState("");
  const [session, setSession] = useState<LiveSession | null>(null);
  const [detail, setDetail] = useState<{ armName: string | null; attendanceCount: number } | null>(null);
  const [joinInfo, setJoinInfo] = useState<LiveJoin | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const create = async () => {
    setMessage(null);
    try {
      const created = await createLiveSession(classArmId.trim());
      setSession(created);
      const info = await getLiveSession(created.id);
      setDetail({ armName: info.armName, attendanceCount: info.attendanceCount });
      setJoinInfo(await getLiveToken(created.id));
      setMessage(`Room ready: ${created.roomId}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to create session");
    }
  };

  const join = async () => {
    if (!session) return;
    setMessage(null);
    try {
      await joinLiveSession(session.id);
      const info = await getLiveSession(session.id);
      setDetail({ armName: info.armName, attendanceCount: info.attendanceCount });
      setJoinInfo(await getLiveToken(session.id));
      setMessage("Joined — attendance recorded");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to join");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Live classroom</h1>
      <p className="muted text-sm">
        Live classes run on Jitsi Meet (public <code>meet.jit.si</code> or self-hosted with JWT auth).
        Daily and LiveKit are available as alternate providers via <code>LIVE_PROVIDER</code>.
      </p>
      {message && <p className="muted text-sm pad-top-4">{message}</p>}

      <div className="card pad-6 pad-top-4">
        <div className="field">
          <span>Class arm ID</span>
          <input value={classArmId} onChange={(e) => setClassArmId(e.target.value)} placeholder="class_arms.id" />
        </div>
        <button className="btn btn--primary pad-top-4" onClick={() => void create()}>
          Start session
        </button>
      </div>

      {session && (
        <div className="card pad-6 pad-top-8">
          <h2 className="heading-md">Room {session.roomId}</h2>
          <p className="muted text-sm">
            {detail?.armName ? `Arm: ${detail.armName}` : "Arm: —"} · Attendance: {detail?.attendanceCount ?? 0}
          </p>
          <button className="btn pad-top-4" onClick={() => void join()}>
            Join &amp; record attendance
          </button>
          {joinInfo && (
            <div className="pad-top-4">
              <p className="muted text-xs">
                Provider: {joinInfo.provider} · token expires {new Date(joinInfo.expiresAt).toLocaleTimeString()}
              </p>
              {joinInfo.token ? (
                <code className="token-preview">{joinInfo.token.slice(0, 24)}…</code>
              ) : (
                <p className="muted text-xs">No token required — public room.</p>
              )}
              {joinInfo.url && (
                <p className="text-sm">
                  <a className="btn btn--primary" href={joinInfo.url} target="_blank" rel="noreferrer">
                    Open classroom →
                  </a>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}