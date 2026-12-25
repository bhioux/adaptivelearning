-- Baseline migration — hand-authored from schema.prisma
-- All statements use IF NOT EXISTS so this is safe to re-run against an already-provisioned DB.

-- Enum: Role
DO $$ BEGIN
  CREATE TYPE "Role" AS ENUM ('STUDENT', 'TUTOR', 'PARENT', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- users
CREATE TABLE IF NOT EXISTS "users" (
  "id"             TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "email"          TEXT NOT NULL,
  "password_hash"  TEXT NOT NULL,
  "role"           "Role" NOT NULL,
  "display_name"   TEXT,
  "avatar_url"     TEXT,
  "email_verified" BOOLEAN NOT NULL DEFAULT false,
  "totp_secret"    TEXT,
  "is_totp_enabled" BOOLEAN NOT NULL DEFAULT false,
  "created_at"     TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");

-- email_verification_tokens
CREATE TABLE IF NOT EXISTS "email_verification_tokens" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at"    TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "email_verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "email_verification_tokens_token_hash_key" ON "email_verification_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "email_verification_tokens_user_id_idx" ON "email_verification_tokens"("user_id");

-- password_reset_tokens
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at"    TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- parent_student_map
CREATE TABLE IF NOT EXISTS "parent_student_map" (
  "parent_id"  TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  CONSTRAINT "parent_student_map_pkey" PRIMARY KEY ("parent_id", "student_id"),
  CONSTRAINT "parent_student_map_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "users"("id"),
  CONSTRAINT "parent_student_map_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id")
);

-- classes
CREATE TABLE IF NOT EXISTS "classes" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "name"             TEXT NOT NULL,
  "code"             TEXT NOT NULL,
  "description"      TEXT NOT NULL DEFAULT '',
  "level"            TEXT NOT NULL DEFAULT '',
  "parent_course_id" TEXT,
  "is_published"     BOOLEAN NOT NULL DEFAULT false,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "classes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "classes_parent_course_id_fkey" FOREIGN KEY ("parent_course_id") REFERENCES "classes"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "classes_code_key" ON "classes"("code");

-- class_arms
CREATE TABLE IF NOT EXISTS "class_arms" (
  "id"                TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "class_id"          TEXT NOT NULL,
  "arm_name"          TEXT NOT NULL,
  "assigned_tutor_id" TEXT,
  "config"            JSONB NOT NULL DEFAULT '{}',
  "created_at"        TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"        TIMESTAMPTZ NOT NULL,
  CONSTRAINT "class_arms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_arms_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id"),
  CONSTRAINT "class_arms_assigned_tutor_id_fkey" FOREIGN KEY ("assigned_tutor_id") REFERENCES "users"("id")
);

-- live_sessions
CREATE TABLE IF NOT EXISTS "live_sessions" (
  "id"           TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "class_arm_id" TEXT NOT NULL,
  "room_id"      TEXT NOT NULL,
  "started_at"   TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ended_at"     TIMESTAMPTZ,
  CONSTRAINT "live_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "live_sessions_class_arm_id_fkey" FOREIGN KEY ("class_arm_id") REFERENCES "class_arms"("id")
);

-- live_attendance
CREATE TABLE IF NOT EXISTS "live_attendance" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "session_id" TEXT NOT NULL,
  "user_id"    TEXT NOT NULL,
  "joined_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "live_attendance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "live_attendance_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id"),
  CONSTRAINT "live_attendance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);

-- parent_sneak_peek_logs
CREATE TABLE IF NOT EXISTS "parent_sneak_peek_logs" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "parent_id"        TEXT NOT NULL,
  "session_id"       TEXT NOT NULL,
  "accessed_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  "duration_seconds" INT NOT NULL,
  CONSTRAINT "parent_sneak_peek_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "parent_sneak_peek_logs_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "users"("id"),
  CONSTRAINT "parent_sneak_peek_logs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id")
);
CREATE INDEX IF NOT EXISTS "parent_sneak_peek_logs_session_id_parent_id_idx" ON "parent_sneak_peek_logs"("session_id", "parent_id");

-- tutor_work_logs
CREATE TABLE IF NOT EXISTS "tutor_work_logs" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "tutor_id"      TEXT NOT NULL,
  "hours_worked"  DOUBLE PRECISION NOT NULL,
  "rate_per_hour" DOUBLE PRECISION NOT NULL,
  "verified"      BOOLEAN NOT NULL DEFAULT false,
  "payout_status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ NOT NULL,
  CONSTRAINT "tutor_work_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_work_logs_tutor_id_fkey" FOREIGN KEY ("tutor_id") REFERENCES "users"("id")
);

-- courses
CREATE TABLE IF NOT EXISTS "courses" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "title"            TEXT NOT NULL,
  "slug"             TEXT NOT NULL,
  "description"      TEXT NOT NULL DEFAULT '',
  "level"            TEXT NOT NULL DEFAULT '',
  "parent_course_id" TEXT,
  "is_published"     BOOLEAN NOT NULL DEFAULT false,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "courses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "courses_parent_course_id_fkey" FOREIGN KEY ("parent_course_id") REFERENCES "courses"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "courses_slug_key" ON "courses"("slug");

-- modules
CREATE TABLE IF NOT EXISTS "modules" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "course_id"   TEXT NOT NULL,
  "title"       TEXT NOT NULL,
  "order"       INT NOT NULL,
  "content_url" TEXT,
  "video_url"   TEXT,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"  TIMESTAMPTZ NOT NULL,
  CONSTRAINT "modules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "modules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id")
);

-- lessons
CREATE TABLE IF NOT EXISTS "lessons" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "module_id"        TEXT NOT NULL,
  "title"            TEXT NOT NULL,
  "order"            INT NOT NULL,
  "content"          JSONB,
  "duration_seconds" INT,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "lessons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lessons_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "modules"("id")
);

-- assessments
CREATE TABLE IF NOT EXISTS "assessments" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "lesson_id"  TEXT NOT NULL,
  "type"       TEXT NOT NULL,
  "config"     JSONB NOT NULL DEFAULT '{}',
  "max_score"  DOUBLE PRECISION,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "assessments_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id")
);

-- items
CREATE TABLE IF NOT EXISTS "items" (
  "id"             TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "assessment_id"  TEXT NOT NULL,
  "question"       JSONB NOT NULL,
  "options"        JSONB NOT NULL DEFAULT '[]',
  "correct_answer" JSONB NOT NULL DEFAULT '[]',
  "points"         DOUBLE PRECISION NOT NULL,
  "difficulty"     INT NOT NULL,
  "explanation"    TEXT,
  "created_at"     TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ NOT NULL,
  CONSTRAINT "items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "items_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id")
);

-- submissions
CREATE TABLE IF NOT EXISTS "submissions" (
  "id"                  TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "lesson_id"           TEXT NOT NULL,
  "student_id"          TEXT NOT NULL,
  "answers"             JSONB NOT NULL,
  "score"               DOUBLE PRECISION,
  "status"              TEXT NOT NULL DEFAULT 'PENDING',
  "feedback"            JSONB,
  "difficulty_intended" INT,
  "submitted_at"        TIMESTAMPTZ,
  "graded_at"           TIMESTAMPTZ,
  "created_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"          TIMESTAMPTZ NOT NULL,
  CONSTRAINT "submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "submissions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id"),
  CONSTRAINT "submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id")
);
CREATE INDEX IF NOT EXISTS "submissions_student_id_lesson_id_idx" ON "submissions"("student_id", "lesson_id");

-- social_feed_prefs
CREATE TABLE IF NOT EXISTS "social_feed_prefs" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"       TEXT NOT NULL,
  "topics"        JSONB NOT NULL DEFAULT '[]',
  "muted_sources" JSONB NOT NULL DEFAULT '[]',
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ NOT NULL,
  CONSTRAINT "social_feed_prefs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_feed_prefs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "social_feed_prefs_user_id_key" ON "social_feed_prefs"("user_id");

-- invoices
CREATE TABLE IF NOT EXISTS "invoices" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "customer_id" TEXT NOT NULL,
  "course_id"   TEXT,
  "amount"      DOUBLE PRECISION NOT NULL,
  "currency"    TEXT NOT NULL DEFAULT 'USD',
  "status"      TEXT NOT NULL DEFAULT 'PENDING',
  "checkout_id" TEXT,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),
  "paid_at"     TIMESTAMPTZ,
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "invoices_customer_id_idx" ON "invoices"("customer_id");

-- payouts
CREATE TABLE IF NOT EXISTS "payouts" (
  "id"           TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "tutor_id"     TEXT NOT NULL,
  "amount"       DOUBLE PRECISION NOT NULL,
  "method"       TEXT NOT NULL,
  "status"       TEXT NOT NULL DEFAULT 'PENDING',
  "issued_at"    TIMESTAMPTZ DEFAULT now(),
  "completed_at" TIMESTAMPTZ,
  "created_at"   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "payouts_tutor_id_idx" ON "payouts"("tutor_id");

-- scorm_xapi_records
CREATE TABLE IF NOT EXISTS "scorm_xapi_records" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "actor"      TEXT,
  "verb"       TEXT NOT NULL,
  "object"     TEXT,
  "statement"  JSONB NOT NULL,
  "timestamp"  TIMESTAMPTZ NOT NULL DEFAULT now(),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "scorm_xapi_records_pkey" PRIMARY KEY ("id")
);

-- refresh_tokens
CREATE TABLE IF NOT EXISTS "refresh_tokens" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- audit_logs
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT,
  "user_email" TEXT,
  "action"     TEXT NOT NULL,
  "entity"     TEXT NOT NULL,
  "entity_id"  TEXT NOT NULL,
  "metadata"   JSONB NOT NULL DEFAULT '{}',
  "ip_address" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- class_enrollments
CREATE TABLE IF NOT EXISTS "class_enrollments" (
  "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "class_id"    TEXT NOT NULL,
  "user_id"     TEXT NOT NULL,
  "enrolled_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "class_enrollments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_enrollments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id"),
  CONSTRAINT "class_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "class_enrollments_class_id_user_id_key" ON "class_enrollments"("class_id", "user_id");

-- proctoring_sessions
CREATE TABLE IF NOT EXISTS "proctoring_sessions" (
  "id"              TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"         TEXT NOT NULL,
  "lesson_id"       TEXT,
  "status"          TEXT NOT NULL DEFAULT 'ACTIVE',
  "integrity_score" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "started_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ended_at"        TIMESTAMPTZ,
  CONSTRAINT "proctoring_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "proctoring_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE INDEX IF NOT EXISTS "proctoring_sessions_user_id_idx" ON "proctoring_sessions"("user_id");

-- proctoring_incidents
CREATE TABLE IF NOT EXISTS "proctoring_incidents" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "session_id" TEXT NOT NULL,
  "type"       TEXT NOT NULL,
  "severity"   DOUBLE PRECISION NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "proctoring_incidents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "proctoring_incidents_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "proctoring_sessions"("id")
);
CREATE INDEX IF NOT EXISTS "proctoring_incidents_session_id_idx" ON "proctoring_incidents"("session_id");

-- notifications
CREATE TABLE IF NOT EXISTS "notifications" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "channel"    TEXT NOT NULL DEFAULT 'in_app',
  "title"      TEXT NOT NULL,
  "body"       TEXT NOT NULL DEFAULT '',
  "read_at"    TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE INDEX IF NOT EXISTS "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- notification_prefs
CREATE TABLE IF NOT EXISTS "notification_prefs" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"    TEXT NOT NULL,
  "channels"   JSONB NOT NULL DEFAULT '[]',
  "muted"      JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "notification_prefs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_prefs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "notification_prefs_user_id_key" ON "notification_prefs"("user_id");

-- lesson_progress
CREATE TABLE IF NOT EXISTS "lesson_progress" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"       TEXT NOT NULL,
  "lesson_id"     TEXT NOT NULL,
  "completed_at"  TIMESTAMPTZ NOT NULL DEFAULT now(),
  "seconds_spent" INT,
  CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lesson_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
  CONSTRAINT "lesson_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_progress_user_id_lesson_id_key" ON "lesson_progress"("user_id", "lesson_id");
CREATE INDEX IF NOT EXISTS "lesson_progress_user_id_idx" ON "lesson_progress"("user_id");

-- certificates
CREATE TABLE IF NOT EXISTS "certificates" (
  "id"        TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"   TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "issued_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "cert_url"  TEXT,
  CONSTRAINT "certificates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "certificates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
  CONSTRAINT "certificates_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "certificates_user_id_course_id_key" ON "certificates"("user_id", "course_id");

-- live_chat_messages
CREATE TABLE IF NOT EXISTS "live_chat_messages" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "session_id" TEXT NOT NULL,
  "user_id"    TEXT NOT NULL,
  "message"    TEXT NOT NULL,
  "sent_at"    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "live_chat_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "live_chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "live_sessions"("id"),
  CONSTRAINT "live_chat_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE INDEX IF NOT EXISTS "live_chat_messages_session_id_idx" ON "live_chat_messages"("session_id");

-- news_feed_sources
CREATE TABLE IF NOT EXISTS "news_feed_sources" (
  "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "name"       TEXT NOT NULL,
  "url"        TEXT NOT NULL,
  "topics"     JSONB NOT NULL DEFAULT '[]',
  "is_active"  BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "news_feed_sources_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "news_feed_sources_name_key" ON "news_feed_sources"("name");

-- news_items
CREATE TABLE IF NOT EXISTS "news_items" (
  "id"           TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "source_name"  TEXT NOT NULL,
  "title"        TEXT NOT NULL,
  "description"  TEXT NOT NULL,
  "url"          TEXT NOT NULL,
  "topics"       JSONB NOT NULL DEFAULT '[]',
  "published_at" TIMESTAMPTZ NOT NULL,
  "safe_score"   DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "status"       TEXT NOT NULL DEFAULT 'approved',
  "created_at"   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "news_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "news_items_url_key" ON "news_items"("url");
CREATE INDEX IF NOT EXISTS "news_items_status_idx" ON "news_items"("status");
CREATE INDEX IF NOT EXISTS "news_items_published_at_idx" ON "news_items"("published_at");

-- tutor_applications
CREATE TABLE IF NOT EXISTS "tutor_applications" (
  "id"               TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  "user_id"          TEXT NOT NULL,
  "resume_url"       TEXT,
  "subjects"         JSONB NOT NULL DEFAULT '[]',
  "availability"     JSONB NOT NULL DEFAULT '{}',
  "experience_years" INT NOT NULL DEFAULT 0,
  "parsed_skills"    JSONB,
  "ai_summary"       TEXT,
  "status"           TEXT NOT NULL DEFAULT 'pending',
  "reviewed_by"      TEXT,
  "reviewed_at"      TIMESTAMPTZ,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "tutor_applications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_applications_user_id_key" ON "tutor_applications"("user_id");
