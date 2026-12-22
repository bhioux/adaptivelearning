import { prisma } from "../db/prisma";
import { logger } from "./logger";
import type { JsonValue } from "@al/shared";

/**
 * Emit an xAPI statement for a learner action and persist it
 * (scorm_xapi_records). Best-effort: never throws into the request flow.
 */
export async function emitXapi(
  userId: string,
  verb: string,
  object: string,
  statement: Record<string, JsonValue> = {},
): Promise<void> {
  try {
    await prisma.scorm_xapi_records.create({
      data: {
        user_id: userId,
        actor: userId,
        verb,
        object,
        statement: statement as never,
      },
    });
  } catch (err) {
    logger.warn({ err, userId, verb }, "xAPI statement write failed");
  }
}