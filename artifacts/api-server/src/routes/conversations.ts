import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  conversationsTable,
  messagesTable,
  blocksTable,
  usersTable,
} from "@workspace/db";
import { and, desc, eq, or, sql, inArray } from "drizzle-orm";
import { OpenConversationBody } from "@workspace/api-zod";
import { toContactProfile } from "../lib/profileMapper";
import { toMessageDto } from "../lib/messageMapper";

const router: IRouter = Router();

function pair(a: string, b: string): { one: string; two: string } {
  return a < b ? { one: a, two: b } : { one: b, two: a };
}

async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  const rows = await db
    .select({ id: blocksTable.id })
    .from(blocksTable)
    .where(
      or(
        and(eq(blocksTable.blockerId, a), eq(blocksTable.blockedId, b)),
        and(eq(blocksTable.blockerId, b), eq(blocksTable.blockedId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

router.get("/conversations", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const me = req.user.id;
  const convos = await db
    .select()
    .from(conversationsTable)
    .where(
      or(
        eq(conversationsTable.userOneId, me),
        eq(conversationsTable.userTwoId, me),
      ),
    )
    .orderBy(desc(sql`COALESCE(${conversationsTable.lastMessageAt}, ${conversationsTable.createdAt})`));

  if (convos.length === 0) {
    res.json([]);
    return;
  }

  const otherIds = convos.map((c) => (c.userOneId === me ? c.userTwoId : c.userOneId));
  const others = await db
    .select()
    .from(usersTable)
    .where(inArray(usersTable.id, otherIds));
  const otherById = new Map(others.map((u) => [u.id, u]));

  // Last message per conversation
  const convoIds = convos.map((c) => c.id);
  const lastMsgRaw = await db.execute(sql`
    SELECT DISTINCT ON (conversation_id)
      id, conversation_id, sender_id, type, text, media_object_path,
      media_name, media_mime_type, media_size, latitude, longitude,
      location_name, read_at, created_at
    FROM messages
    WHERE conversation_id IN (${sql.join(convoIds.map((id) => sql`${id}`), sql`, `)})
    ORDER BY conversation_id, created_at DESC
  `);
  const lastByConvo = new Map<number, ReturnType<typeof toMessageDto>>();
  for (const row of lastMsgRaw.rows as any[]) {
    lastByConvo.set(row.conversation_id, toMessageDto({
      id: row.id,
      conversationId: row.conversation_id,
      senderId: row.sender_id,
      type: row.type,
      text: row.text,
      mediaObjectPath: row.media_object_path,
      mediaName: row.media_name,
      mediaMimeType: row.media_mime_type,
      mediaSize: row.media_size != null ? Number(row.media_size) : null,
      latitude: row.latitude,
      longitude: row.longitude,
      locationName: row.location_name,
      readAt: row.read_at ? new Date(row.read_at) : null,
      createdAt: new Date(row.created_at),
    }));
  }

  // Unread counts per convo (messages not from me with readAt null)
  const unreadRaw = await db.execute(sql`
    SELECT conversation_id, COUNT(*)::int AS unread
    FROM messages
    WHERE conversation_id IN (${sql.join(convoIds.map((id) => sql`${id}`), sql`, `)})
      AND sender_id <> ${me}
      AND read_at IS NULL
    GROUP BY conversation_id
  `);
  const unreadByConvo = new Map<number, number>();
  for (const row of unreadRaw.rows as any[]) {
    unreadByConvo.set(row.conversation_id, row.unread);
  }

  res.json(
    convos.map((c) => {
      const otherId = c.userOneId === me ? c.userTwoId : c.userOneId;
      const other = otherById.get(otherId);
      return {
        id: c.id,
        otherUser: other ? toContactProfile(other) : {
          id: otherId,
          displayName: "Unknown",
          phoneNumber: null,
          profileImageUrl: null,
          statusMessage: null,
          lastSeenAt: null,
        },
        createdAt: c.createdAt.toISOString(),
        lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
        unreadCount: unreadByConvo.get(c.id) ?? 0,
        lastMessage: lastByConvo.get(c.id) ?? null,
      };
    }),
  );
});

router.post("/conversations", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = OpenConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const otherId = parsed.data.userId;
  if (otherId === req.user.id) {
    res.status(400).json({ error: "You cannot start a conversation with yourself." });
    return;
  }
  const [other] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, otherId));
  if (!other) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (await isBlockedBetween(req.user.id, otherId)) {
    res.status(403).json({ error: "You can't message this user." });
    return;
  }

  const { one, two } = pair(req.user.id, otherId);
  let [convo] = await db
    .select()
    .from(conversationsTable)
    .where(
      and(
        eq(conversationsTable.userOneId, one),
        eq(conversationsTable.userTwoId, two),
      ),
    );
  if (!convo) {
    [convo] = await db
      .insert(conversationsTable)
      .values({ userOneId: one, userTwoId: two })
      .returning();
  }

  res.json({
    id: convo.id,
    otherUser: toContactProfile(other),
    createdAt: convo.createdAt.toISOString(),
    lastMessageAt: convo.lastMessageAt ? convo.lastMessageAt.toISOString() : null,
  });
});

router.get("/conversations/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [convo] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, id));
  if (!convo) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (convo.userOneId !== req.user.id && convo.userTwoId !== req.user.id) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const otherId = convo.userOneId === req.user.id ? convo.userTwoId : convo.userOneId;
  const [other] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, otherId));
  if (!other) {
    res.status(404).json({ error: "Other user not found" });
    return;
  }
  res.json({
    id: convo.id,
    otherUser: toContactProfile(other),
    createdAt: convo.createdAt.toISOString(),
    lastMessageAt: convo.lastMessageAt ? convo.lastMessageAt.toISOString() : null,
  });
});

export default router;
