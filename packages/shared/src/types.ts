/**
 * Shared domain types for the Adaptive Learning Platform.
 * These contracts are used by the backend (`@al/backend`), the web client
 * (`apps/web`) and the mobile app (`apps/mobile`).
 */

export type Role = "STUDENT" | "TUTOR" | "PARENT" | "ADMIN";

export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
export interface JsonObject { [key: string]: JsonValue }

export interface UserProfile {
  id: string;
  email: string;
  role: Role;
}

export interface UserView extends UserProfile {
  twoFactorEnabled: boolean;
  displayName: string | null;
  avatar: string | null;
  createdAt: string;
}

export interface UserAdmin {
  id: string;
  email: string;
  role: Role;
  twoFactorEnabled: boolean;
  displayName: string | null;
  createdAt: string;
}

export interface ParentStudentMap {
  parentId: string;
  studentId: string;
}

export interface ClassArm {
  id: string;
  classId: string;
  armName: string;
  assignedTutorId: string | null;
  config: Record<string, JsonValue>;
  createdAt: string;
}

export interface LiveSessionSummary {
  id: string;
  classArmId: string;
  roomId: string;
  startedAt: string;
  endedAt: string | null;
}

export interface ParentSneakPeekLog {
  id: string;
  parentId: string;
  sessionId: string;
  accessedAt: string;
  durationSeconds: number;
}

export interface TutorWorkLog {
  id: string;
  tutorId: string;
  hoursWorked: number;
  ratePerHour: number;
  verified: boolean;
  payoutStatus: string;
  createdAt: string;
}

export interface WorkLogResponse extends TutorWorkLog {
  createdAt: string;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  level: string;
  parentCourseId: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Module {
  id: string;
  courseId: string;
  title: string;
  order: number;
  contentUrl: string | null;
  videoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  order: number;
  content: JsonValue | null;
  durationSeconds: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Assessment {
  id: string;
  lessonId: string;
  type: string;
  config: Record<string, JsonValue>;
  maxScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  assessmentId: string;
  question: JsonValue;
  options: JsonValue[];
  correctAnswer: JsonValue[];
  points: number;
  difficulty: number;
  explanation: string | null;
}

export interface Submission {
  id: string;
  lessonId: string;
  studentId: string;
  answers: JsonValue;
  score: number | null;
  status: string;
  feedback: JsonValue | null;
  difficultyIntended: number | null;
  submittedAt: string | null;
  gradedAt: string | null;
}

export interface SocialFeedPrefs {
  id: string;
  userId: string;
  topics: string[];
  mutedSources: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  customerId: string;
  courseId?: string | null;
  amount: number;
  currency: string;
  status: string;
  checkoutId?: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface CheckoutResponse {
  invoiceId: string;
  checkoutUrl: string | null;
  note?: string;
}

export interface BachsWebhookResult {
  received: boolean;
  matched?: boolean;
  invoiceId?: string | null;
}

export interface Payout {
  id: string;
  tutorId: string;
  amount: number;
  method: string;
  status: string;
  createdAt: string;
  issuedAt: string | null;
  completedAt: string | null;
}

export type PayoutPatchResponse = Payout;

export interface GradeExportStatement {
  actor: string;
  verb: string;
  object: string;
  result: {
    score: number | null;
    submittedAt: string | null;
  };
}

export interface GradeExportResponse {
  statements: GradeExportStatement[];
}

export interface ScormExportRecord {
  studentId: string;
  lessonId: string;
  score: number | null;
  completion: "completed" | "incomplete";
}

export interface ScormExportResponse {
  records: ScormExportRecord[];
}

export interface CourseExport extends Course {
  modules: Array<Module & {
    lessons: Array<Lesson & {
      assessments: Array<Assessment & {
        items: Item[];
      }>;
    }>;
  }>;
}

export interface ScormXapiRecord {
  id: string;
  userId: string;
  actor: string | null;
  verb: string;
  object: string | null;
  statement: JsonValue;
  timestamp: string | null;
  createdAt: string;
}

export interface ClassEnrollment {
  id: string;
  classId: string;
  userId: string;
  enrolledAt: string;
}

export interface LiveAttendance {
  id: string;
  sessionId: string;
  userId: string;
  joinedAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entity: string;
  entityId: string;
  metadata: Record<string, JsonValue>;
  ipAddress: string | null;
  createdAt: string;
}

export interface LoginResponse {
  user: UserView;
  accessToken: string;
}

export interface TfaRequiredResponse {
  userId: string;
  tfaRequired: true;
  sessionId: string;
  message: string;
}

export interface SnekPeekRequest {
  durationSeconds: number;
}

export interface EmailVerificationResponse {
  message: string;
}

export interface PasswordResetResponse {
  message: string;
}

export interface ParentStudentLink {
  parentId: string;
  studentId: string;
  studentEmail?: string;
}

export interface LinkedStudent {
  id: string;
  email: string;
  role: string;
}

export interface ModuleResponse {
  id: string;
  courseId: string;
  title: string;
  order: number;
  contentUrl: string | null;
  videoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ItemResponse {
  id: string;
  assessmentId: string;
  question: JsonValue;
  options: JsonValue[];
  correctAnswer: JsonValue[];
  points: number;
  difficulty: number;
  explanation: string | null;
}

export interface SubmissionGradeResponse {
  id: string;
  lessonId: string;
  studentId: string;
  score: number | null;
  status: string;
  feedback: JsonValue | null;
  gradedAt: string | null;
}

export interface ClassEnrollmentResponse {
  id: string;
  classId: string;
  userId: string;
  enrolledAt: string;
  user?: {
    id: string;
    email: string;
    role: string;
    displayName: string | null;
  };
}

export interface LessonProgress {
  lessonId: string;
  completedAt: string;
}

export interface LessonCompletionResponse {
  lessonId: string;
  completedAt: string;
  firstCompletion: boolean;
}

export interface CertificateResult {
  complete: true;
  certificateId: string;
  courseId: string;
  userId: string;
  issuedAt: string;
}

export interface CertificateIncomplete {
  complete: false;
  completedLessons: number;
  totalLessons: number;
}

export type CertificateResponse = CertificateResult | CertificateIncomplete;

export interface VideoUploadResponse {
  moduleId: string;
  videoGuid: string;
  uploadUrl: string;
}

export interface ProgressResponse {
  progress: Array<{
    submissionId: string;
    lessonId: string;
    score: number | null;
    status: string;
    submittedAt: string | null;
  }>;
  completions: LessonProgress[];
}

export interface ChatMessage {
  id: string;
  userId: string;
  message: string;
  sentAt: string;
}

export interface ChatMessagesResponse {
  messages: ChatMessage[];
}

export interface SneakPeekTokenResponse {
  id: string;
  parentId: string;
  sessionId: string;
  accessedAt: string;
  durationSeconds: number;
  token: string;
  roomId: string;
  expiresAt: string;
}

export interface SneakPeekStatusResponse {
  active: boolean;
  remainingSeconds: number;
  accessedAt: string | null;
  durationSeconds: number | null;
}

export interface LiveSessionEndResponse extends LiveSessionSummary {
  attendanceCount: number;
}

export interface NewsItem {
  id: string;
  sourceName: string;
  title: string;
  description: string;
  url: string;
  topics: string[];
  publishedAt: string;
  safeScore: number;
  status: string;
}

export interface NewsIngestResponse {
  queued: boolean;
  message: string;
}

export interface NewsListResponse {
  items: NewsItem[];
  total: number;
}

export interface FeedItem extends NewsItem {
  source?: string;
  muted: boolean;
  tags: string[];
}

export interface FeedResponse {
  items: FeedItem[];
  prefs: SocialFeedPrefs | null;
}

export interface TutorApplication {
  id: string;
  userId: string;
  resumeUrl: string | null;
  subjects: string[];
  availability: Record<string, unknown>;
  experienceYears: number;
  parsedSkills: unknown | null;
  aiSummary: string | null;
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TutorApplicationResponse extends TutorApplication {
  user?: { email: string };
}

export interface ProctoringSessionResponse {
  id: string;
  lessonId: string | null;
  integrityScore: number;
  incidentCount: number;
  createdAt: string;
}

export interface ProctoringIncidentRequest {
  type: string;
  severity?: number;
}
