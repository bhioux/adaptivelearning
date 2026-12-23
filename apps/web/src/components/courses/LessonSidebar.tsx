/**
 * LessonSidebar — collapsible module list with clickable lessons.
 */

import { useState } from "react";
import { cn } from "../../lib/utils";
import { useCourseModules } from "../../hooks/useCourseData";
import { useApiQuery } from "../../hooks/useApi";
import { Spinner } from "../../components/ui";
import type { Lesson } from "@al/shared";

interface ProgressResponse {
  progress: unknown[];
  completions: Array<{ lessonId: string; completedAt: string }>;
}

interface LessonSidebarProps {
  courseId: string;
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string) => void;
}

export function LessonSidebar({ courseId, selectedLessonId, onSelectLesson }: LessonSidebarProps) {
  const modules = useCourseModules(courseId);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());

  const progressData = useApiQuery<ProgressResponse>(['progress'], '/api/v1/progress');
  const completedIds = new Set((progressData.data?.completions ?? []).map(c => c.lessonId));

  const toggleModule = (moduleId: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  if (modules.isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Spinner />
      </div>
    );
  }

  if (modules.isError) {
    return <p className="text-danger text-body-sm p-4">Failed to load modules.</p>;
  }

  if (!modules.data || modules.data.length === 0) {
    return <p className="text-text-muted text-body-sm p-4">No modules available.</p>;
  }

  return (
    <nav className="flex flex-col gap-1" aria-label="Course modules">
      {modules.data.map((mod) => (
        <div key={mod.id}>
          <button
            className="w-full flex items-center justify-between px-3 py-2 text-body-sm font-semibold text-text rounded-md hover:bg-surface-2 transition-colors"
            onClick={() => toggleModule(mod.id)}
            aria-expanded={expandedModules.has(mod.id)}
          >
            <span>{mod.title}</span>
            <span className="text-text-muted">{expandedModules.has(mod.id) ? "▲" : "▼"}</span>
          </button>

          {expandedModules.has(mod.id) && (
            <ModuleLessons
              moduleId={mod.id}
              selectedLessonId={selectedLessonId}
              onSelectLesson={onSelectLesson}
              completedIds={completedIds}
            />
          )}
        </div>
      ))}
    </nav>
  );
}

function ModuleLessons({
  moduleId,
  selectedLessonId,
  onSelectLesson,
  completedIds,
}: {
  moduleId: string;
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string) => void;
  completedIds: Set<string>;
}) {
  const lessons = useApiQuery<Lesson[]>(
    ["modules", moduleId, "lessons"],
    `/api/v1/modules/${moduleId}/lessons`
  );

  if (lessons.isLoading) {
    return (
      <div className="flex justify-center py-2 pl-4">
        <Spinner size="sm" />
      </div>
    );
  }

  if (lessons.isError) {
    return <p className="text-danger text-caption pl-4 py-1">Failed to load lessons.</p>;
  }

  if (!lessons.data || lessons.data.length === 0) {
    return <p className="text-text-dim text-caption pl-4 py-1">No lessons.</p>;
  }

  return (
    <ul className="ml-3 mt-1 space-y-0.5">
      {lessons.data.map((lesson) => {
        const isActive = lesson.id === selectedLessonId;
        const isCompleted = completedIds.has(lesson.id);
        return (
          <li key={lesson.id}>
            <button
              onClick={() => onSelectLesson(lesson.id)}
              className={cn(
                "w-full text-left px-3 py-1.5 text-body-sm rounded-md transition-colors flex items-center gap-2",
                isActive
                  ? "bg-primary-bg text-primary font-medium"
                  : "text-text-muted hover:text-text hover:bg-surface-2"
              )}
            >
              <span className="w-4">
                {isCompleted ? (
                  <span className="text-success">✓</span>
                ) : isActive && !isCompleted ? (
                  <span className="text-primary">▶</span>
                ) : null}
              </span>
              {lesson.title}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
