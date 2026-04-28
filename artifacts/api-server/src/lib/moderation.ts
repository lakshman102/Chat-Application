import { openai } from "@workspace/integrations-openai-ai-server";
import { db, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "./logger";

export interface ModerationResult {
  flagged: boolean;
  reason: string | null;
  categories: string[];
}

const MAX_STRIKES = 3;

/** Run text content through the OpenAI moderation endpoint. */
export async function moderateText(text: string): Promise<ModerationResult> {
  if (!text || !text.trim()) {
    return { flagged: false, reason: null, categories: [] };
  }
  try {
    const result = await openai.moderations.create({
      model: "omni-moderation-latest",
      input: text,
    });
    const r = result.results[0];
    if (!r) return { flagged: false, reason: null, categories: [] };
    const categories: string[] = [];
    for (const [k, v] of Object.entries(r.categories)) {
      if (v === true) categories.push(k);
    }
    if (!r.flagged) {
      return { flagged: false, reason: null, categories };
    }
    return {
      flagged: true,
      reason: humanReason(categories),
      categories,
    };
  } catch (err) {
    logger.warn({ err }, "Moderation API call failed; allowing message through");
    return { flagged: false, reason: null, categories: [] };
  }
}

/** Run an image (by URL) through the OpenAI moderation endpoint. */
export async function moderateImageUrl(url: string): Promise<ModerationResult> {
  try {
    const result = await openai.moderations.create({
      model: "omni-moderation-latest",
      input: [{ type: "image_url", image_url: { url } }],
    });
    const r = result.results[0];
    if (!r) return { flagged: false, reason: null, categories: [] };
    const categories: string[] = [];
    for (const [k, v] of Object.entries(r.categories)) {
      if (v === true) categories.push(k);
    }
    if (!r.flagged) return { flagged: false, reason: null, categories };
    return {
      flagged: true,
      reason: humanReason(categories),
      categories,
    };
  } catch (err) {
    logger.warn({ err }, "Image moderation API call failed; allowing through");
    return { flagged: false, reason: null, categories: [] };
  }
}

function humanReason(categories: string[]): string {
  if (categories.some((c) => c.startsWith("sexual"))) {
    return "This message contains adult or sexual content, which isn't allowed.";
  }
  if (categories.some((c) => c.includes("harassment") || c.includes("hate"))) {
    return "This message was flagged as abusive or harassing language.";
  }
  if (categories.some((c) => c.includes("violence"))) {
    return "This message contains violent content that isn't allowed.";
  }
  if (categories.some((c) => c.includes("self-harm"))) {
    return "This message contains self-harm content that isn't allowed.";
  }
  return "This message was flagged by our moderation system.";
}

export interface StrikeResult {
  strikeCount: number;
  autoBlocked: boolean;
}

/** Increment the user's strike count, auto-blocking after MAX_STRIKES. */
export async function recordStrike(userId: string): Promise<StrikeResult> {
  const [updated] = await db
    .update(usersTable)
    .set({
      strikeCount: sql`${usersTable.strikeCount} + 1`,
      isBlocked: sql`CASE WHEN ${usersTable.strikeCount} + 1 >= ${MAX_STRIKES} THEN true ELSE ${usersTable.isBlocked} END`,
    })
    .where(eq(usersTable.id, userId))
    .returning({
      strikeCount: usersTable.strikeCount,
      isBlocked: usersTable.isBlocked,
    });
  return {
    strikeCount: updated?.strikeCount ?? 0,
    autoBlocked: updated?.isBlocked ?? false,
  };
}

export const MODERATION_MAX_STRIKES = MAX_STRIKES;
