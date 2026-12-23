export interface ParsedEnv {
  NODE_ENV: string;
  PORT: number;
  CORS_ORIGIN: string[];
  DATABASE_URL: string;
  REDIS_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  ACCESS_TOKEN_TTL_MINUTES: number;
  REFRESH_TOKEN_TTL_DAYS: number;
  RATE_LIMIT_MAX: number;
  RATE_LIMIT_WINDOW_MS: number;
  OTEL_ENDPOINT: string | undefined;
  SENTRY_DSN: string | undefined;
  BACHS_SECRET_KEY: string | undefined;
  BACHS_WEBHOOK_SECRET: string | undefined;
  BACHS_WEBHOOK_SIGNATURE_HEADERS: string;
  BACHS_API_BASE: string;
  AI_SIDECAR_URL: string;
  LOG_LEVEL: string;
  SEED_PASSWORD: string;
  VIDEO_PROVIDER: string;
  BUNNY_LIBRARY_ID: string | undefined;
  BUNNY_API_KEY: string | undefined;
  CLOUDFLARE_CUSTOMER_CODE: string | undefined;
  CLOUDFLARE_STREAM_TOKEN: string | undefined;
  MUX_TOKEN_ID: string | undefined;
  MUX_TOKEN_SECRET: string | undefined;
  LIVE_PROVIDER: string;
  DAILY_API_KEY: string | undefined;
  LIVEKIT_URL: string | undefined;
  LIVEKIT_API_KEY: string | undefined;
  LIVEKIT_API_SECRET: string | undefined;
  JITSI_DOMAIN: string | undefined;
  JITSI_APP_ID: string | undefined;
  JITSI_SECRET: string | undefined;
  RESEND_API_KEY: string | undefined;
  APP_URL: string;
  CRON_WEBHOOK_SECRET: string;
  CLOUDINARY_CLOUD_NAME: string | undefined;
  CLOUDINARY_API_KEY: string | undefined;
  CLOUDINARY_API_SECRET: string | undefined;
  FREE_LLM_API_KEY: string | undefined;
}

const required = (input: Record<string, string | undefined>, name: string): string => {
  const value = input[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const int = (input: Record<string, string | undefined>, name: string, fallback: number): number => {
  const value = input[name];
  return value ? Number(value) : fallback;
};

export function parseEnv(input: Record<string, string | undefined>): ParsedEnv {
  return {
    NODE_ENV: input.NODE_ENV ?? "development",
    PORT: int(input, "PORT", 8000),
    CORS_ORIGIN: (input.CORS_ORIGIN ?? "http://localhost:5173,http://localhost:5174,http://localhost:4173").split(","),
    DATABASE_URL: required(input, "DATABASE_URL"),
    REDIS_URL: required(input, "REDIS_URL"),
    JWT_ACCESS_SECRET: required(input, "JWT_ACCESS_SECRET"),
    JWT_REFRESH_SECRET: required(input, "JWT_REFRESH_SECRET"),
    ACCESS_TOKEN_TTL_MINUTES: int(input, "ACCESS_TOKEN_TTL_MINUTES", 15),
    REFRESH_TOKEN_TTL_DAYS: int(input, "REFRESH_TOKEN_TTL_DAYS", 30),
    RATE_LIMIT_MAX: int(input, "RATE_LIMIT_MAX", 300),
    RATE_LIMIT_WINDOW_MS: int(input, "RATE_LIMIT_WINDOW_MS", 60_000),
    OTEL_ENDPOINT: input.OTEL_ENDPOINT,
    SENTRY_DSN: input.SENTRY_DSN,
    BACHS_SECRET_KEY: input.BACHS_SECRET_KEY,
    BACHS_WEBHOOK_SECRET: input.BACHS_WEBHOOK_SECRET,
    BACHS_WEBHOOK_SIGNATURE_HEADERS: input.BACHS_WEBHOOK_SIGNATURE_HEADERS ?? "bachs-signature,x-bachs-signature",
    BACHS_API_BASE: input.BACHS_API_BASE ?? "https://api.bachs.io",
    AI_SIDECAR_URL: input.AI_SIDECAR_URL ?? "http://localhost:8010",
    LOG_LEVEL: input.LOG_LEVEL ?? "info",
    SEED_PASSWORD: input.SEED_PASSWORD ?? "adaptivelearning-dev-pass",
    VIDEO_PROVIDER: (input.VIDEO_PROVIDER ?? "none").toLowerCase(),
    BUNNY_LIBRARY_ID: input.BUNNY_LIBRARY_ID,
    BUNNY_API_KEY: input.BUNNY_API_KEY,
    CLOUDFLARE_CUSTOMER_CODE: input.CLOUDFLARE_CUSTOMER_CODE,
    CLOUDFLARE_STREAM_TOKEN: input.CLOUDFLARE_STREAM_TOKEN,
    MUX_TOKEN_ID: input.MUX_TOKEN_ID,
    MUX_TOKEN_SECRET: input.MUX_TOKEN_SECRET,
    LIVE_PROVIDER: (input.LIVE_PROVIDER ?? "none").toLowerCase(),
    DAILY_API_KEY: input.DAILY_API_KEY,
    LIVEKIT_URL: input.LIVEKIT_URL,
    LIVEKIT_API_KEY: input.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: input.LIVEKIT_API_SECRET,
    JITSI_DOMAIN: input.JITSI_DOMAIN,
    JITSI_APP_ID: input.JITSI_APP_ID,
    JITSI_SECRET: input.JITSI_SECRET,
    RESEND_API_KEY: input.RESEND_API_KEY,
    APP_URL: input.APP_URL ?? "http://localhost:5173",
    CRON_WEBHOOK_SECRET: input.CRON_WEBHOOK_SECRET ?? "dev-cron-secret",
    CLOUDINARY_CLOUD_NAME: input.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: input.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: input.CLOUDINARY_API_SECRET,
    FREE_LLM_API_KEY: input.FREE_LLM_API_KEY,
  };
}

export const env: ParsedEnv = parseEnv(process.env);
