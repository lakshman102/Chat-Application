import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  conversationsTable,
  messagesTable,
  contactsTable,
  blocksTable,
} from "@workspace/db";
import { eq, ne, isNull, sql, and, or } from "drizzle-orm";

const router: IRouter = Router();

router.get("/summary", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const me = req.user.id;

  const [{ count: convCount }] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(conversationsTable)
    .where(
      or(
        eq(conversationsTable.userOneId, me),
        eq(conversationsTable.userTwoId, me),
      ),
    );

  const unreadRaw = await db.execute(sql`
    SELECT COUNT(*)::int AS unread
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    WHERE (c.user_one_id = ${me} OR c.user_two_id = ${me})
      AND m.sender_id <> ${me}
      AND m.read_at IS NULL
  `);
  const totalUnread = (unreadRaw.rows[0] as any)?.unread ?? 0;

  const [{ count: contactCount }] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(contactsTable)
    .where(eq(contactsTable.ownerId, me));

  const [{ count: blockedCount }] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(blocksTable)
    .where(eq(blocksTable.blockerId, me));

  res.json({
    totalUnread,
    conversationCount: convCount,
    contactCount,
    blockedCount,
  });
});

export default router;
