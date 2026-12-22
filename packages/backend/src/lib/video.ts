import { createHmac } from "node:crypto";
import { env } from "../config/env";

/**
 * Secure video playback. A lesson stores a provider video id in `video_url`
 * (e.g. Bunny video id, Cloudflare UID, Mux playback id). We mint a short-lived
 * signed playback URL for the requested provider:
 *   - bunny      (primary)   — HMAC token, iframe.mediadelivery.net
 *   - cloudflare (secondary) — signed JWT, cloudflarestream.com
 *   - mux        (fallback)  — signed JWT, stream.mux.com
 *   - none                   — return the stored URL as-is (dev/prototype)
 */

export interface PlaybackUrl {
  provider: string;
  url: string | null;
  expiresAt: string;
  note?: string;
}

const hmac = (secret: string, value: string): string =>
  createHmac("sha256", secret).update(value).digest("base64url");

function bunnyUrl(videoId: string, libraryId: string, apiKey: string, expires: number): string {
  const token = hmac(apiKey, `${videoId}${expires}`);
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?token=${token}&expires=${expires}`;
}

function cloudflareUrl(uid: string, customerCode: string, token: string, expires: number): string {
  // Cloudflare signed tokens are HS256 JWTs with the video UID as `sub`.
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: uid, exp: expires })).toString("base64url");
  const signature = hmac(token, `${header}.${payload}`);
  return `https://customer-${customerCode}.cloudflarestream.com/${uid}/manifest/video.m3u8?token=${header}.${payload}.${signature}`;
}

function muxUrl(playbackId: string, tokenSecret: string, expires: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: playbackId, exp: expires })).toString("base64url");
  const signature = hmac(tokenSecret, `${header}.${payload}`);
  return `https://stream.mux.com/${playbackId}.m3u8?token=${header}.${payload}.${signature}`;
}

export function signPlaybackUrl(videoId: string, ttlSeconds = 4 * 60 * 60): PlaybackUrl {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const expiresAt = new Date(expires * 1000).toISOString();

  switch (env.VIDEO_PROVIDER) {
    case "bunny":
      if (env.BUNNY_LIBRARY_ID && env.BUNNY_API_KEY) {
        return { provider: "bunny", url: bunnyUrl(videoId, env.BUNNY_LIBRARY_ID, env.BUNNY_API_KEY, expires), expiresAt };
      }
      break;
    case "cloudflare":
      if (env.CLOUDFLARE_CUSTOMER_CODE && env.CLOUDFLARE_STREAM_TOKEN) {
        return {
          provider: "cloudflare",
          url: cloudflareUrl(videoId, env.CLOUDFLARE_CUSTOMER_CODE, env.CLOUDFLARE_STREAM_TOKEN, expires),
          expiresAt,
        };
      }
      break;
    case "mux":
      if (env.MUX_TOKEN_SECRET) {
        return { provider: "mux", url: muxUrl(videoId, env.MUX_TOKEN_SECRET, expires), expiresAt };
      }
      break;
    default:
      break;
  }

  // No provider configured (or misconfigured): fall back to the stored URL.
  return {
    provider: "none",
    url: videoId.startsWith("http") ? videoId : null,
    expiresAt,
    note: "No video provider configured — set VIDEO_PROVIDER + credentials for signed playback.",
  };
}