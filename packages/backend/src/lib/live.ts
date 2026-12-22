import { createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

/**
 * Mint a short-lived join token for a live session.
 *   - jitsi   — self-hosted Jitsi Meet (JWT when JITSI_SECRET is set) or
 *               public meet.jit.si (no token). This is the default classroom.
 *   - daily   — HS256 JWT signed with the Daily API key
 *   - livekit — HS256 JWT with a video grant
 *   - none    — opaque random token (prototype)
 */

export interface LiveJoinToken {
  provider: string;
  token: string;
  url: string | null;
  expiresAt: string;
}

const hmac = (secret: string, value: string): string =>
  createHmac("sha256", secret).update(value).digest("base64url");

/** Jitsi room names are URL path segments: alphanumeric + dashes. */
function jitsiRoomName(roomId: string): string {
  return roomId.replace(/[^A-Za-z0-9]/g, "-").toLowerCase();
}

export function mintLiveToken(params: {
  roomId: string;
  userId: string;
  role: string;
  ttlSeconds?: number;
}): LiveJoinToken {
  const ttl = params.ttlSeconds ?? 60 * 60;
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttl;
  const expiresAt = new Date(exp * 1000).toISOString();

  switch (env.LIVE_PROVIDER) {
    case "jitsi": {
      const room = jitsiRoomName(params.roomId);
      const domain = env.JITSI_DOMAIN ?? "meet.jit.si";
      const url = `https://${domain}/${room}`;
      if (env.JITSI_SECRET) {
        const token = jwt.sign(
          {
            aud: env.JITSI_APP_ID ?? "jitsi",
            iss: env.JITSI_APP_ID ?? "jitsi",
            sub: params.userId,
            room,
            moderator: params.role !== "STUDENT" && params.role !== "parent",
            iat: now,
          },
          env.JITSI_SECRET,
          { algorithm: "HS256", expiresIn: ttl },
        );
        return { provider: "jitsi", token, url, expiresAt };
      }
      // Public Jitsi: no token required, just the room URL.
      return { provider: "jitsi", token: "", url, expiresAt };
    }
    case "daily":
      if (env.DAILY_API_KEY) {
        const token = jwt.sign(
          { sub: params.userId, room: params.roomId, role: params.role, iat: now, iss: "daily" },
          env.DAILY_API_KEY,
          { algorithm: "HS256", expiresIn: ttl },
        );
        return { provider: "daily", token, url: `https://api.daily.co/v1/rooms/${params.roomId}`, expiresAt };
      }
      break;
    case "livekit":
      if (env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET) {
        const token = jwt.sign(
          {
            sub: params.userId,
            name: params.userId,
            video: { roomJoin: true, room: params.roomId, canPublish: params.role !== "parent" },
            iat: now,
            iss: env.LIVEKIT_API_KEY,
          },
          env.LIVEKIT_API_SECRET,
          { algorithm: "HS256", expiresIn: ttl },
        );
        return { provider: "livekit", token, url: env.LIVEKIT_URL ?? null, expiresAt };
      }
      break;
    default:
      break;
  }

  const token = randomBytes(24).toString("hex");
  const signature = hmac(token, params.roomId).slice(0, 8);
  return {
    provider: "none",
    token: `${token}.${signature}`,
    url: null,
    expiresAt,
  };
}