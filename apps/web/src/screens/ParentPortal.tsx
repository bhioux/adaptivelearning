import { useEffect, useState } from "react";
import { linkStudent, listLinkedStudents, requestSneakPeek, type LinkedStudent } from "../api";

export function ParentPortal() {
  const [students, setStudents] = useState<LinkedStudent[]>([]);
  const [studentId, setStudentId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [duration, setDuration] = useState("120");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    listLinkedStudents()
      .then((data) => setStudents(data.students))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load students"));
  };

  useEffect(load, []);

  const link = async () => {
    setMessage(null);
    try {
      await linkStudent(studentId.trim());
      setMessage("Student linked");
      setStudentId("");
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Link failed");
    }
  };

  const peek = async () => {
    setMessage(null);
    const seconds = Math.min(Number(duration) || 0, 120);
    if (seconds < 1) {
      setMessage("Duration must be ≥ 1 second");
      return;
    }
    try {
      const log = await requestSneakPeek(sessionId.trim(), seconds);
      setMessage(`Sneak peek granted for ${log.durationSeconds}s (session ${log.sessionId})`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sneak peek failed");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Parent portal</h1>
      <p className="muted text-sm">Linked students and time-boxed (120s) class sneak peeks.</p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="muted text-sm pad-top-4">{message}</p>}

      <div className="grid grid--2 gap-6 pad-top-8">
        <div className="card pad-6">
          <h2 className="heading-md">Linked students</h2>
          <ul className="plain-list pad-top-4">
            {students.map((student) => (
              <li key={student.id}>
                {student.email} <span className="muted text-xs">({student.role})</span>
              </li>
            ))}
            {students.length === 0 && <li className="muted">No linked students yet.</li>}
          </ul>
          <div className="field pad-top-4">
            <span>Link by student ID</span>
            <input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="Student UUID" />
          </div>
          <button className="btn btn--primary pad-top-4" onClick={() => void link()}>
            Link student
          </button>
        </div>

        <div className="card pad-6">
          <h2 className="heading-md">Request a sneak peek</h2>
          <p className="muted text-sm">View-only, listen-only, auto-terminates. One per parent per day.</p>
          <div className="field pad-top-4">
            <span>Session ID</span>
            <input value={sessionId} onChange={(e) => setSessionId(e.target.value)} placeholder="Live session UUID" />
          </div>
          <div className="field pad-top-4">
            <span>Duration (seconds, max 120)</span>
            <input type="number" min={1} max={120} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </div>
          <button className="btn btn--primary pad-top-4" onClick={() => void peek()}>
            Request access
          </button>
        </div>
      </div>
    </section>
  );
}