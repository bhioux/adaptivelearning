import { useEffect, useState } from "react";
import {
  createAssessment,
  createCourse,
  createLesson,
  getCourseLessons,
  listCourses,
  type CourseSummary,
  type LessonSummary,
} from "../api";

export function Authoring() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // course form
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [level, setLevel] = useState("");

  // lesson form
  const [courseId, setCourseId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [order, setOrder] = useState("0");

  // assessment form
  const [lessonId, setLessonId] = useState("");
  const [type, setType] = useState<"quiz" | "assessment" | "assignment">("quiz");
  const [maxScore, setMaxScore] = useState("100");

  const loadCourses = () => {
    listCourses()
      .then((data) => setCourses(data.courses))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load courses"));
  };

  useEffect(loadCourses, []);

  useEffect(() => {
    if (!courseId) {
      setLessons([]);
      return;
    }
    getCourseLessons(courseId)
      .then((data) => setLessons(data.lessons))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load lessons"));
  }, [courseId]);

  const selectedCourse = courses.find((c) => c.id === courseId) ?? null;

  const submitCourse = async () => {
    setMessage(null);
    try {
      const created = await createCourse({ title: title.trim(), slug: slug.trim(), level: level.trim() });
      setMessage(`Created course “${created.title}”`);
      setTitle("");
      setSlug("");
      setLevel("");
      loadCourses();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Create failed");
    }
  };

  const submitLesson = async () => {
    setMessage(null);
    try {
      await createLesson({ moduleId, title: lessonTitle.trim(), order: Number(order) || 0 });
      setMessage("Lesson created");
      setLessonTitle("");
      if (courseId) {
        const data = await getCourseLessons(courseId);
        setLessons(data.lessons);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Create failed");
    }
  };

  const submitAssessment = async () => {
    setMessage(null);
    try {
      await createAssessment({
        lessonId,
        type,
        config: {},
        maxScore: Number(maxScore) || undefined,
      });
      setMessage("Assessment created");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Create failed");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Authoring</h1>
      <p className="muted text-sm">Create courses, lessons, and assessments.</p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="muted text-sm pad-top-4">{message}</p>}

      <div className="grid grid--2 gap-6 pad-top-8">
        <div className="card pad-6">
          <h2 className="heading-md">New course</h2>
          <div className="field pad-top-4">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field pad-top-4">
            <span>Slug</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="intro-to-algebra" />
          </div>
          <div className="field pad-top-4">
            <span>Level</span>
            <input value={level} onChange={(e) => setLevel(e.target.value)} placeholder="Grade 4" />
          </div>
          <button className="btn btn--primary pad-top-4" onClick={() => void submitCourse()}>
            Create course
          </button>
        </div>

        <div className="card pad-6">
          <h2 className="heading-md">New lesson</h2>
          <div className="field pad-top-4">
            <span>Course</span>
            <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">Select a course…</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field pad-top-4">
            <span>Module</span>
            <select value={moduleId} onChange={(e) => setModuleId(e.target.value)} disabled={!selectedCourse}>
              <option value="">Select a module…</option>
              {selectedCourse?.modules.map((module) => (
                <option key={module.id} value={module.id}>
                  {module.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field pad-top-4">
            <span>Lesson title</span>
            <input value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} />
          </div>
          <div className="field pad-top-4">
            <span>Order</span>
            <input type="number" min={0} value={order} onChange={(e) => setOrder(e.target.value)} />
          </div>
          <button className="btn btn--primary pad-top-4" onClick={() => void submitLesson()}>
            Create lesson
          </button>
        </div>

        <div className="card pad-6">
          <h2 className="heading-md">New assessment</h2>
          <div className="field pad-top-4">
            <span>Lesson</span>
            <select value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
              <option value="">Select a lesson…</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field pad-top-4">
            <span>Type</span>
            <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              <option value="quiz">quiz</option>
              <option value="assessment">assessment</option>
              <option value="assignment">assignment</option>
            </select>
          </div>
          <div className="field pad-top-4">
            <span>Max score</span>
            <input type="number" min={0} value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
          </div>
          <button className="btn btn--primary pad-top-4" onClick={() => void submitAssessment()}>
            Create assessment
          </button>
        </div>
      </div>
    </section>
  );
}