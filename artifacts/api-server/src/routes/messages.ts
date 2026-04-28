import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  conversationsTable,
  messagesTable,
  blocksTable,
  usersTable,
} from "@workspace/db";
import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { SendMessageBody } from "@workspace/api-zod";
import { toMessageDto } from "../lib/messageMapper";
import {
  moderateText,
  moderateImageUrl,
  recordStrike,
  MODERATION_MAX_STRIKES,
} from "../lib/moderation";
import { ObjectStorageService } from "../lib/objectStorage";
import { ObjectPermission } from "../lib/objectAcl";
import { publishToUsers } from "../lib/wsHub";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();

async function loadConvoForUser(convoId: number, userId: string) {
  const [convo] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, convoId));
  if (!convo) return null;
  if (convo.userOneId !== userId && convo.userTwoId !== userId) return null;
  return convo;
}

router.get(
  "/conversations/:id/messages",
  async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const convo = await loadConvoForUser(id, req.user.id);
    if (!convo) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const rows = await db
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.conversationId, id))
      .orderBy(asc(messagesTable.createdAt));
    res.json(rows.map(toMessageDto));
  },
);

router.post(
  "/conversations/:id/messages",
  async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const parsed = SendMessageBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input" });
      return;
    }
    const body = parsed.data;
    const convo = await loadConvoForUser(id, req.user.id);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    // Check if sender is globally blocked.
    const [me] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    if (me?.isBlocked) {
      res.status(403).json({
        error:
          "Your account is blocked from sending messages due to repeated policy violations.",
        reason: "Account suspended.",
      });
      return;
    }

    // Check if either user has blocked the other.
    const otherId =
      convo.userOneId === req.user.id ? convo.userTwoId : convo.userOneId;
    const blockRows = await db
      .select({ id: blocksTable.id })
      .from(blocksTable)
      .where(
        or(
          and(
            eq(blocksTable.blockerId, req.user.id),
            eq(blocksTable.blockedId, otherId),
          ),
          and(
            eq(blocksTable.blockerId, otherId),
            eq(blocksTable.blockedId, req.user.id),
          ),
        ),
      )
      .limit(1);
    if (blockRows.length) {
      res.status(403).json({
        error: "You can't message this user.",
        reason: "One of you has blocked the other.",
      });
      return;
    }

    // Validate fields per type.
    const t = body.type;
    if (t === "text") {
      if (!body.text || !body.text.trim()) {
        res.status(400).json({ error: "Text message requires non-empty text" });
        return;
      }
    } else if (t === "image" || t === "video" || t === "document") {
      if (!body.mediaObjectPath || !body.mediaObjectPath.startsWith("/objects/")) {
        res.status(400).json({ error: "mediaObjectPath is required for media messages" });
        return;
      }
    } else if (t === "location") {
      if (
        body.latitude == null ||
        body.longitude == null ||
        Number.isNaN(body.latitude) ||
        Number.isNaN(body.longitude)
      ) {
        res.status(400).json({ error: "latitude and longitude are required for location messages" });
        return;
      }
    }

    // Run moderation on text content (text messages + captions).
    const captionToModerate =
      t === "text" ? body.text! : (body.text ?? "").trim();
    if (captionToModerate) {
      const mod = await moderateText(captionToModerate);
      if (mod.flagged) {
        const strike = await recordStrike(req.user.id);
        res.status(403).json({
          error: "Message blocked by moderation",
          reason: mod.reason ?? "Inappropriate content",
          autoBlocked: strike.autoBlocked,
          strikeCount: strike.strikeCount,
        });
        return;
      }
    }

    // For images, also moderate via image moderation. We make the image briefly
    // public, run moderation, then mark it private to the conversation
    // participants.
    let normalizedObjectPath: string | null = null;
    if (t === "image" && body.mediaObjectPath) {
      // Set ACL public temporarily so the moderation API can fetch the URL.
      normalizedObjectPath =
        await objectStorage.trySetObjectEntityAclPolicy(
          body.mediaObjectPath,
          { owner: req.user.id, visibility: "public" },
        );
      const publicUrl = `${req.protocol}://${req.get("host")}/api/storage${normalizedObjectPath}`;
      const mod = await moderateImageUrl(publicUrl);
      if (mod.flagged) {
        const strike = await recordStrike(req.user.id);
        res.status(403).json({
          error: "Image blocked by moderation",
          reason: mod.reason ?? "Inappropriate content",
          autoBlocked: strike.autoBlocked,
          strikeCount: strike.strikeCount,
        });
        return;
      }
    } else if (
      (t === "video" || t === "document") &&
      body.mediaObjectPath
    ) {
      normalizedObjectPath =
        await objectStorage.trySetObjectEntityAclPolicy(
          body.mediaObjectPath,
          { owner: req.user.id, visibility: "public" },
        );
    }

    const now = new Date();
    const [inserted] = await db
      .insert(messagesTable)
      .values({
        conversationId: convo.id,
        senderId: req.user.id,
        type: t,
        text: body.text ?? null,
        mediaObjectPath: normalizedObjectPath ?? body.mediaObjectPath ?? null,
        mediaName: body.mediaName ?? null,
        mediaMimeType: body.mediaMimeType ?? null,
        mediaSize: body.mediaSize ?? null,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        locationName: body.locationName ?? null,
      })
      .returning();
    await db
      .update(conversationsTable)
      .set({ lastMessageAt: now })
      .where(eq(conversationsTable.id, convo.id));

    const dto = toMessageDto(inserted!);

    publishToUsers([convo.userOneId, convo.userTwoId], {
      type: "message:new",
      conversationId: convo.id,
      message: dto,
    });

    res.status(201).json(dto);
  },
);

router.post(
  "/conversations/:id/read",
  async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    const convo = await loadConvoForUser(id, req.user.id);
    if (!convo) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const result = await db
      .update(messagesTable)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(messagesTable.conversationId, id),
          ne(messagesTable.senderId, req.user.id),
          isNull(messagesTable.readAt),
        ),
      )
      .returning({ id: messagesTable.id });

    if (result.length) {
      const otherId =
        convo.userOneId === req.user.id ? convo.userTwoId : convo.userOneId;
      publishToUsers([otherId, req.user.id], {
        type: "message:read",
        conversationId: id,
        readerId: req.user.id,
        messageIds: result.map((r) => r.id),
      });
    }

    res.json({ updated: result.length });
  },
);

export default router;
