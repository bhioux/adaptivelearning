/**
 * CoursePlayerPage — course module/lesson browser with video and adaptive quiz.
 */

import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { MainLayout } from "../../layouts/MainLayout";
import { VideoPlayer } from "../../components/courses/VideoPlayer";
import { LessonSidebar } from "../../components/courses/LessonSidebar";
import { Card, CardHeader, CardBody, Spinner, Button } from "../../components/ui";
import { useLessonDetail } from "../../hooks/useCourseData";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";
import { api, AppError } from "../../lib/api";
import type { Item, CertificateResponse } from "@al/shared";

interface LessonVideoResponse {
  url?: string;
  signedUrl?: string;
}

interface AdaptiveNextResponse {
  item: Item | null;
  mastery: boolean;
  ability: number;
  lessonId: string;
}

interface SessionItem {
  itemId: string;
  correct: boolean;
}

function QuizSection({ lessonId, courseId }: { lessonId: string; courseId: string }) {
  const { user } = useAuth();

  const [sessionItems, setSessionItems] = useState<SessionItem[]>([]);
  const [currentItem, setCurrentItem] = useState<Item | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [quizDone, setQuizDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [showCertButton, setShowCertButton] = useState(false);
  const [certResult, setCertResult] = useState<CertificateResponse | null>(null);
  const [certLoading, setCertLoading] = useState(false);

  const proctoringSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!started || user?.role !== "STUDENT") return;

    // Start proctoring session
    api
      .post<{ id: string }>("/api/v1/proctoring/sessions", { lessonId })
      .then((res) => {
        proctoringSessionIdRef.current = res.id;
      })
      .catch(() => {
        // best-effort
      });

    const reportIncident = (type: string, severity: number) => {
      const id = proctoringSessionIdRef.current;
      if (!id) return;
      api
        .post(`/api/v1/proctoring/sessions/${id}/incident`, { type, severity })
        .catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.hidden) reportIncident("tab_switch", 2);
    };
    const handleBlur = () => reportIncident("blur", 1);
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) reportIncident("fullscreen_exit", 1);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      // End session on unmount (best-effort — mirrors the quiz complete path)
      const id = proctoringSessionIdRef.current;
      if (id) {
        api.post(`/api/v1/proctoring/sessions/${id}/end`, {}).catch(() => {});
        proctoringSessionIdRef.current = null;
      }
    };
  }, [started, user?.role, lessonId]);

  const handleQuizComplete = async (items: SessionItem[]) => {
    setQuizDone(true);

    // End proctoring session before progress calls
    const proctoringId = proctoringSessionIdRef.current;
    if (proctoringId) {
      try {
        await api.post(`/api/v1/proctoring/sessions/${proctoringId}/end`, {});
      } catch {
        // best-effort
      }
      proctoringSessionIdRef.current = null;
    }

    try {
      await api.post("/api/v1/progress", {
        lessonId,
        answers: items,
        intendedDifficulty: 1,
      });
    } catch {
      // Non-fatal
    }
    try {
      await api.post("/api/v1/progress/complete", { lessonId });
    } catch {
      // Non-fatal
    }
    setShowCertButton(true);
  };

  const handleStartQuiz = async () => {
    setStarted(true);
    setSessionItems([]);
    setLoading(true);
    setSelectedAnswer(null);
    setFeedback(null);
    try {
      const res = await api.post<AdaptiveNextResponse>("/api/v1/adaptive/next", {
        lessonId,
        answeredItemIds: [],
      });
      if (!res.item) {
        setQuizDone(true);
      } else {
        setCurrentItem(res.item);
      }
    } catch {
      setFeedback("Failed to load next question.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerSelect = (answer: string) => {
    if (!currentItem || selectedAnswer !== null) return;
    const correct = currentItem.correctAnswer.map(String).includes(answer);
    setSelectedAnswer(answer);
    setFeedback(correct ? "Correct!" : `Incorrect. ${currentItem.explanation ?? ""}`);
    setSessionItems((prev) => [...prev, { itemId: currentItem.id, correct }]);
  };

  const handleNextQuestion = async () => {
    const updatedItems = sessionItems; // already updated by handleAnswerSelect
    if (updatedItems.length >= 10) {
      await handleQuizComplete(updatedItems);
      return;
    }
    setLoading(true);
    setSelectedAnswer(null);
    setFeedback(null);
    try {
      const res = await api.post<AdaptiveNextResponse>("/api/v1/adaptive/next", {
        lessonId,
        answeredItemIds: updatedItems.map((i) => i.itemId),
      });
      if (!res.item) {
        await handleQuizComplete(updatedItems);
      } else {
        setCurrentItem(res.item);
      }
    } catch {
      setFeedback("Failed to load next question.");
    } finally {
      setLoading(false);
    }
  };

  const handleGetCertificate = async () => {
    if (!user) return;
    setCertLoading(true);
    try {
      const res = await api.get<CertificateResponse>(
        `/api/v1/certificates/${courseId}/${user.id}`
      );
      setCertResult(res);
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to fetch certificate.";
      setFeedback(message);
    } finally {
      setCertLoading(false);
    }
  };

  if (!started) {
    return (
      <div className="mt-6">
        <Button onClick={handleStartQuiz}>Start Quiz</Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center mt-6">
        <Spinner />
      </div>
    );
  }

  if (quizDone) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <div className="p-4 rounded-lg bg-surface-2 text-success text-body-sm font-medium">
          Quiz complete! Great work.
        </div>
        {showCertButton && !certResult && (
          <Button onClick={handleGetCertificate} disabled={certLoading}>
            {certLoading ? "Loading..." : "Get Certificate"}
          </Button>
        )}
        {certResult && (
          <div className="p-4 rounded-lg bg-surface-2 text-body-sm">
            {certResult.complete ? (
              <>
                <p className="text-success font-semibold">🎓 Certificate earned!</p>
                <p className="text-text-muted mt-1">
                  Certificate ID:{" "}
                  <span className="font-mono text-text">{certResult.certificateId}</span>
                </p>
              </>
            ) : (
              <p className="text-text-muted">
                {certResult.completedLessons}/{certResult.totalLessons} lessons complete
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (!currentItem) return null;

  const question =
    typeof currentItem.question === "string"
      ? currentItem.question
      : JSON.stringify(currentItem.question);

  return (
    <Card className="mt-6">
      <CardHeader>
        <div className="flex items-center gap-2">
          <h3 className="text-heading-sm font-semibold text-text">Quiz</h3>
          {user?.role === "STUDENT" && (
            <span className="inline-flex items-center gap-1 text-caption text-text-muted bg-surface-2 border border-border-subtle rounded px-2 py-0.5">
              🔒 Monitored
            </span>
          )}
        </div>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <p className="text-body-sm text-text">{question}</p>
        <ul className="space-y-2">
          {currentItem.options.map((opt, idx) => {
            const optStr = typeof opt === "string" ? opt : JSON.stringify(opt);
            return (
              <li key={idx}>
                <button
                  onClick={() => handleAnswerSelect(optStr)}
                  disabled={!!selectedAnswer}
                  className={`w-full text-left px-4 py-2 rounded-md border text-body-sm transition-colors ${
                    selectedAnswer === optStr
                      ? "border-primary bg-primary-bg text-primary"
                      : "border-border-subtle hover:bg-surface-2 text-text"
                  }`}
                >
                  {optStr}
                </button>
              </li>
            );
          })}
        </ul>
        {feedback && (
          <div
            className={`p-3 rounded-md text-body-sm ${
              feedback.startsWith("Correct")
                ? "bg-[rgba(40,167,69,0.12)] text-success"
                : "bg-[rgba(220,53,69,0.12)] text-danger"
            }`}
          >
            {feedback}
          </div>
        )}
        {selectedAnswer && (
          <Button size="sm" onClick={handleNextQuestion}>
            Next question
          </Button>
        )}
      </CardBody>
    </Card>
  );
}

function LessonContent({ lessonId, courseId }: { lessonId: string; courseId: string }) {
  const lesson = useLessonDetail(lessonId);
  const videoData = useApiQuery<LessonVideoResponse>(
    ["lessons", lessonId, "video"],
    `/api/v1/lessons/${lessonId}/video`
  );

  if (lesson.isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner size="lg" />
      </div>
    );
  }

  if (lesson.isError) {
    return <p className="text-danger text-body-sm">Failed to load lesson.</p>;
  }

  if (!lesson.data) return null;

  const signedUrl = videoData.data?.signedUrl ?? videoData.data?.url ?? null;

  return (
    <div>
      <h2 className="text-heading-md font-bold text-text mb-4">{lesson.data.title}</h2>
      <VideoPlayer src={signedUrl} title={lesson.data.title} />
      <QuizSection lessonId={lessonId} courseId={courseId} />
    </div>
  );
}

export function CoursePlayerPage() {
  const { id: courseId } = useParams<{ id: string }>();
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);

  if (!courseId) {
    return (
      <MainLayout>
        <p className="text-danger">Invalid course URL.</p>
      </MainLayout>
    );
  }

  return (
    <MainLayout
      sidebar={
        <LessonSidebar
          courseId={courseId}
          selectedLessonId={selectedLessonId}
          onSelectLesson={setSelectedLessonId}
        />
      }
    >
      {selectedLessonId ? (
        <LessonContent lessonId={selectedLessonId} courseId={courseId} />
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-heading-sm font-semibold text-text mb-2">Select a lesson to begin</p>
          <p className="text-text-muted text-body-sm">Choose a module and lesson from the sidebar.</p>
        </div>
      )}
    </MainLayout>
  );
}
