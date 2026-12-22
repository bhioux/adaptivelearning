/**
 * Course data hooks — modules and lesson detail.
 */

import { useApiQuery } from "./useApi";
import type { ModuleResponse, Lesson } from "@al/shared";

export function useCourseModules(courseId: string) {
  return useApiQuery<ModuleResponse[]>(
    ["courses", courseId, "modules"],
    `/api/v1/courses/${courseId}/modules`
  );
}

export function useLessonDetail(lessonId: string | null) {
  return useApiQuery<Lesson>(
    ["lessons", lessonId],
    `/api/v1/lessons/${lessonId}`,
    { enabled: !!lessonId }
  );
}
