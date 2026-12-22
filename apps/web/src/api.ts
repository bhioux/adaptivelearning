import type { UserView } from "@al/shared";

const BASE = "/api/v1";
const TOKEN_KEY = "al-token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

interface ErrorBody {
  error?: { code?: string; message?: string };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;

  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as ErrorBody)?.error?.message ?? `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

// --- auth ---

export interface LoginResult {
  user: UserView;
  accessToken?: string;
  tfaRequired?: boolean;
  sessionId?: string;
  message?: string;
}

export async function login(email: string, password: string): Promise<LoginResult> {
  const result = await request<LoginResult>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (result.accessToken) setToken(result.accessToken);
  return result;
}

export async function fetchMe(): Promise<{ id: string; email: string; role: string }> {
  return request<{ id: string; email: string; role: string }>("/auth/me");
}

export async function logout(): Promise<void> {
  await request<void>("/auth/logout", { method: "POST" });
  setToken(null);
}

// --- courses ---

export interface ModuleSummary {
  id: string;
  courseId: string;
  title: string;
  order: number;
  contentUrl: string | null;
  videoUrl: string | null;
}

export interface CourseSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  level: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  modules: ModuleSummary[];
}

export interface LessonSummary {
  id: string;
  moduleId: string;
  title: string;
  order: number;
  durationSeconds: number | null;
}

export interface ItemSummary {
  id: string;
  assessmentId: string;
  question: unknown;
  options: unknown[];
  correctAnswer: unknown[];
  points: number;
  difficulty: number;
  explanation: string | null;
}

export interface LessonDetail extends LessonSummary {
  assessments: Array<{ id: string; lessonId: string; type: string; maxScore: number | null }>;
  items: ItemSummary[];
}

export async function listCourses(): Promise<{ courses: CourseSummary[] }> {
  return request<{ courses: CourseSummary[] }>("/courses");
}

export async function getCourse(id: string): Promise<CourseSummary> {
  return request<CourseSummary>(`/courses/${id}`);
}

export async function getCourseLessons(courseId: string): Promise<{ lessons: LessonSummary[] }> {
  return request<{ lessons: LessonSummary[] }>(`/courses/${courseId}/lessons`);
}

export async function getLesson(id: string): Promise<LessonDetail> {
  return request<LessonDetail>(`/lessons/${id}`);
}

export async function submitProgress(
  lessonId: string,
  answers: unknown,
  intendedDifficulty?: number,
): Promise<{ id: string; lessonId: string; status: string }> {
  return request<{ id: string; lessonId: string; status: string }>("/progress", {
    method: "POST",
    body: JSON.stringify({ lessonId, answers, intendedDifficulty }),
  });
}

export interface ProgressEntry {
  submissionId: string;
  lessonId: string;
  score: number | null;
  status: string;
  submittedAt: string | null;
}

export async function getProgress(): Promise<{ progress: ProgressEntry[] }> {
  return request<{ progress: ProgressEntry[] }>("/progress");
}

// --- social feed ---

export interface FeedItem {
  id: string;
  source: string;
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  topics: string[];
}

export async function getFeed(): Promise<{ items: FeedItem[]; prefs: { topics: string[]; mutedSources: string[] } | null }> {
  return request("/feed");
}

export async function putFeedPrefs(prefs: { topics?: string[]; mutedSources?: string[] }): Promise<{ topics: string[]; mutedSources: string[] }> {
  return request("/feed/prefs", { method: "PUT", body: JSON.stringify(prefs) });
}

// --- grading (tutor/admin) ---

export interface PendingSubmission {
  id: string;
  lessonId: string;
  studentId: string;
  studentEmail: string;
  status: string;
  submittedAt: string | null;
}

export async function getPendingSubmissions(): Promise<{ submissions: PendingSubmission[] }> {
  return request<{ submissions: PendingSubmission[] }>("/submissions/pending");
}

export async function gradeSubmission(
  id: string,
  grade: { score: number; status?: "GRADED" | "RETURNED"; feedback?: unknown },
): Promise<{ id: string; status: string; score: number | null }> {
  return request(`/submissions/${id}/grade`, { method: "PATCH", body: JSON.stringify(grade) });
}

// --- admin users ---

export interface AdminUser {
  id: string;
  email: string;
  role: string;
  twoFactorEnabled: boolean;
  displayName: string | null;
  createdAt: string;
}

export async function listUsers(): Promise<{ users: AdminUser[] }> {
  return request<{ users: AdminUser[] }>("/users");
}

export async function createUser(input: {
  email: string;
  password: string;
  role: string;
  displayName?: string;
}): Promise<AdminUser> {
  return request<AdminUser>("/users", { method: "POST", body: JSON.stringify(input) });
}

export async function deleteUser(id: string): Promise<void> {
  return request<void>(`/users/${id}`, { method: "DELETE" });
}

// --- parent ---

export interface LinkedStudent {
  id: string;
  email: string;
  role: string;
}

export async function listLinkedStudents(): Promise<{ students: LinkedStudent[] }> {
  return request<{ students: LinkedStudent[] }>("/parents/students");
}

export async function linkStudent(studentId: string): Promise<{ parentId: string; studentId: string; studentEmail: string }> {
  return request("/parents/students", { method: "POST", body: JSON.stringify({ studentId }) });
}

export async function requestSneakPeek(
  sessionId: string,
  durationSeconds: number,
): Promise<{ id: string; sessionId: string; durationSeconds: number }> {
  return request(`/parents/sneak_peek/sessions/${sessionId}`, {
    method: "POST",
    body: JSON.stringify({ durationSeconds }),
  });
}

// --- live ---

export interface LiveSession {
  id: string;
  classArmId: string;
  roomId: string;
  startedAt: string;
  endedAt: string | null;
}

export async function createLiveSession(classArmId: string): Promise<LiveSession> {
  return request<LiveSession>("/live/sessions", { method: "POST", body: JSON.stringify({ classArmId }) });
}

export async function getLiveSession(id: string): Promise<LiveSession & { armName: string | null; attendanceCount: number }> {
  return request(`/live/sessions/${id}`);
}

export async function joinLiveSession(id: string): Promise<{ sessionId: string; userId: string }> {
  return request(`/live/sessions/${id}/attendance`, { method: "POST" });
}

// --- classes ---

export interface ClassSummary {
  id: string;
  name: string;
  code: string;
  description: string;
  level: string;
  isPublished: boolean;
  class_arms: Array<{ id: string; armName: string; assignedTutorId: string | null }>;
}

export async function listClasses(): Promise<{ classes: ClassSummary[] }> {
  return request<{ classes: ClassSummary[] }>("/classes");
}

export async function listEnrollments(classId: string): Promise<{
  enrollments: Array<{ id: string; userId: string; enrolledAt: string; user: { id: string; email: string; role: string; displayName: string | null } }>;
}> {
  return request(`/classes/${classId}/enrollments`);
}

export async function enrollUser(classId: string, userId: string): Promise<{ id: string; userId: string }> {
  return request(`/classes/${classId}/enrollments`, { method: "POST", body: JSON.stringify({ userId }) });
}

// --- video + live tokens (Phase 3) ---

export interface Playback {
  provider: string;
  url: string | null;
  expiresAt: string;
  note?: string;
}

export async function getLessonVideo(lessonId: string): Promise<Playback> {
  return request<Playback>(`/lessons/${lessonId}/video`);
}

export interface LiveJoin {
  provider: string;
  token: string;
  url: string | null;
  expiresAt: string;
}

export async function getLiveToken(
  sessionId: string,
): Promise<LiveJoin & { sessionId: string; roomId: string }> {
  return request(`/live/sessions/${sessionId}/token`);
}

// --- authoring (admin) ---

export async function createCourse(input: {
  title: string;
  slug: string;
  description?: string;
  level?: string;
}): Promise<CourseSummary> {
  return request<CourseSummary>("/courses", { method: "POST", body: JSON.stringify(input) });
}

export async function createLesson(input: {
  moduleId: string;
  title: string;
  order: number;
  durationSeconds?: number;
}): Promise<LessonSummary> {
  return request<LessonSummary>("/lessons", { method: "POST", body: JSON.stringify(input) });
}

export async function createAssessment(input: {
  lessonId: string;
  type: "quiz" | "assessment" | "assignment";
  config: Record<string, unknown>;
  maxScore?: number;
}): Promise<{ id: string; lessonId: string; type: string }> {
  return request("/assessments", { method: "POST", body: JSON.stringify(input) });
}

// --- notifications ---

export interface NotificationItem {
  id: string;
  channel: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export async function getNotifications(): Promise<{ notifications: NotificationItem[]; unread: number }> {
  return request("/notifications");
}

export async function markNotificationRead(id: string): Promise<{ ok: boolean }> {
  return request(`/notifications/${id}/read`, { method: "POST" });
}

export async function markAllNotificationsRead(): Promise<{ ok: boolean }> {
  return request("/notifications/read-all", { method: "POST" });
}