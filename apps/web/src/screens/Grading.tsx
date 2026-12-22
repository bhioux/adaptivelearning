import { useEffect, useState } from "react";
import { getPendingSubmissions, gradeSubmission, type PendingSubmission } from "../api";

export function Grading() {
  const [queue, setQueue] = useState<PendingSubmission[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    getPendingSubmissions()
      .then((data) => setQueue(data.submissions))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load queue"));
  };

  useEffect(load, []);

  const grade = async (id: string) => {
    setMessage(null);
    const raw = scores[id];
    const score = Number(raw);
    if (raw === undefined || Number.isNaN(score) || score < 0) {
      setMessage("Enter a valid score first");
      return;
    }
    try {
      await gradeSubmission(id, { score, status: "GRADED" });
      setMessage(`Graded ${id}`);
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Grade failed");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Grading queue</h1>
      <p className="muted text-sm">Pending submissions awaiting a score.</p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="muted text-sm pad-top-4">{message}</p>}

      <div className="stack pad-top-8">
        {queue.length === 0 && <p className="muted">Queue is empty.</p>}
        {queue.map((submission) => (
          <div key={submission.id} className="card grading-row">
            <div>
              <strong>{submission.studentEmail}</strong>
              <p className="muted text-xs">Lesson {submission.lessonId}</p>
            </div>
            <div className="row">
              <input
                className="score-input"
                type="number"
                min={0}
                placeholder="Score"
                value={scores[submission.id] ?? ""}
                onChange={(e) => setScores((prev) => ({ ...prev, [submission.id]: e.target.value }))}
              />
              <button className="btn btn--primary" onClick={() => void grade(submission.id)}>
                Grade
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}