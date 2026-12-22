/**
 * CoursePlayerPage — course module/lesson browser with video and adaptive quiz.
 */

import { useState } from "react";
import { useParams } from "react-router-dom";
import { MainLayout } from "../../layouts/MainLayout";
import { VideoPlayer } from "../../components/courses/VideoPlayer";
import { LessonSidebar } from "../../components/courses/LessonSidebar";
import { Card, CardHeader, CardBody, Spinner, Button } from "../../components/ui";
import { useLessonDetail } from "../../hooks/useCourseData";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";
import { api } from "../../lib/api";
import type { Item } from "@al/shared";

interface LessonVideoResponse {
  url?: string;
  signedUrl?: string;
}

interface AdaptiveNextResponse {
  item: Item | null;
  done?: boolean;
}

function QuizSection({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const [currentItem, setCurrentItem] = useState<Item | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);

  const fetchNextItem = async () => {
    setLoading(true);
    setSelectedAnswer(null);
    setFeedback(null);
    try {
      const res = await api.post<AdaptiveNextResponse>("/api/v1/adaptive/next", {
        lessonId,
        userId: user?.id,
      });
      if (res.done || !res.item) {
        setDone(true);
        setCurrentItem(null);
      } else {
        setCurrentItem(res.item);
      }
    } catch {
      setFeedback("Failed to load next question.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = async (answer: string) => {
    if (!currentItem) return;
    setSelectedAnswer(answer);
    const isCorrect = currentItem.correctAnswer.includes(answer);
    setFeedback(isCorrect ? "Correct!" : `Incorrect. ${currentItem.explanation ?? ""}`);

    // Post progress
    try {
      await api.post("/api/v1/progress", {
        lessonId,
        answers: [{ itemId: currentItem.id, answer }],
        score: isCorrect ? currentItem.points : 0,
      });
    } catch {
      // Non-fatal — keep going
    }
  };

  if (!started) {
    return (
      <div className="mt-6">
        <Button onClick={() => { setStarted(true); fetchNextItem(); }}>
          Start Quiz
        </Button>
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

  if (done) {
    return (
      <div className="mt-6 p-4 rounded-lg bg-surface-2 text-success text-body-sm font-medium">
        Quiz complete! Great work.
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
        <h3 className="text-heading-sm font-semibold text-text">Quiz</h3>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <p className="text-body-sm text-text">{question}</p>
        <ul className="space-y-2">
          {currentItem.options.map((opt, idx) => {
            const optStr = typeof opt === "string" ? opt : JSON.stringify(opt);
            return (
              <li key={idx}>
                <button
                  onClick={() => handleAnswer(optStr)}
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
          <Button size="sm" onClick={fetchNextItem}>
            Next question
          </Button>
        )}
      </CardBody>
    </Card>
  );
}

function LessonContent({ lessonId }: { lessonId: string }) {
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
      <QuizSection lessonId={lessonId} />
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
        <LessonContent lessonId={selectedLessonId} />
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-heading-sm font-semibold text-text mb-2">Select a lesson to begin</p>
          <p className="text-text-muted text-body-sm">Choose a module and lesson from the sidebar.</p>
        </div>
      )}
    </MainLayout>
  );
}
