import { useEffect, useMemo, useState } from "react";
import {
  getCourse,
  getCourseLessons,
  getLesson,
  getLessonVideo,
  submitProgress,
  type LessonDetail,
  type LessonSummary,
  type Playback,
} from "../api";

export function CoursePlayer({ courseId }: { courseId: string }) {
  const [title, setTitle] = useState("");
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LessonDetail | null>(null);
  const [video, setVideo] = useState<Playback | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCourse(courseId)
      .then((c) => setTitle(c.title))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load course"));
    getCourseLessons(courseId)
      .then((data) => {
        setLessons(data.lessons);
        setActiveId(data.lessons[0]?.id ?? null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load lessons"));
  }, [courseId]);

  useEffect(() => {
    if (!activeId) return;
    setDetail(null);
    setVideo(null);
    setAnswers({});
    setMessage(null);
    getLesson(activeId)
      .then(setDetail)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load lesson"));
    getLessonVideo(activeId)
      .then(setVideo)
      .catch(() => setVideo(null));
  }, [activeId]);

  const items = useMemo(() => detail?.items ?? [], [detail]);

  const submit = async () => {
    if (!activeId) return;
    setMessage(null);
    try {
      const result = await submitProgress(activeId, answers);
      setMessage(`Submitted — status: ${result.status}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Submit failed");
    }
  };

  return (
    <section className="pad-top-8">
      <a className="back-link" href="#/">← Dashboard</a>
      <h1 className="heading-xl">{title || "Course"}</h1>
      {error && <p className="form-error">{error}</p>}

      <div className="player">
        <nav className="lesson-list card">
          {lessons.length === 0 && <p className="muted pad-6">No lessons.</p>}
          {lessons.map((lesson) => (
            <button
              key={lesson.id}
              className={`lesson-item ${lesson.id === activeId ? "lesson-item--active" : ""}`}
              onClick={() => setActiveId(lesson.id)}
            >
              <span className="lesson-order">{lesson.order + 1}</span>
              <span>{lesson.title}</span>
            </button>
          ))}
        </nav>

        <div className="lesson-stage card pad-6">
          {!detail && <p className="muted">Select a lesson.</p>}
          {detail && (
            <>
              <h2 className="heading-md">{detail.title}</h2>
              {video?.url && (
                <div className="video-wrap pad-top-4">
                  <video className="video" src={video.url} controls preload="metadata" />
                  <p className="muted text-xs">
                    {video.provider} · signed URL expires {new Date(video.expiresAt).toLocaleTimeString()}
                  </p>
                </div>
              )}
              {video && !video.url && <p className="muted text-xs pad-top-4">{video.note ?? "No video available."}</p>}
              {items.length === 0 && <p className="muted text-sm">No quiz items for this lesson.</p>}
              {items.map((item, index) => (
                <fieldset key={item.id} className="quiz-item">
                  <legend className="quiz-question">
                    {index + 1}. {String(item.question)}
                  </legend>
                  <div className="quiz-options">
                    {(item.options as string[]).map((option, optionIndex) => (
                      <label key={optionIndex} className="quiz-option">
                        <input
                          type="radio"
                          name={item.id}
                          checked={answers[item.id] === optionIndex}
                          onChange={() => setAnswers((prev) => ({ ...prev, [item.id]: optionIndex }))}
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {items.length > 0 && (
                <button className="btn btn--primary pad-top-4" onClick={() => void submit()}>
                  Submit answers
                </button>
              )}
              {message && <p className="muted text-sm pad-top-4">{message}</p>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}