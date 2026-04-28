import { Router, type IRouter, type Request, type Response } from "express";
import { db, blocksTable, usersTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { BlockUserBody } from "@workspace/api-zod";
import { toContactProfile } from "../lib/profileMapper";

const router: IRouter = Router();

router.get("/blocks", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const rows = await db
    .select({ block: blocksTable, user: usersTable })
    .from(blocksTable)
    .innerJoin(usersTable, eq(usersTable.id, blocksTable.blockedId))
    .where(eq(blocksTable.blockerId, req.user.id));
  res.json(
    rows.map((r) => ({
      id: r.block.id,
      blockedUser: toContactProfile(r.user),
      createdAt: r.block.createdAt.toISOString(),
    })),
  );
});

router.post("/blocks", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = BlockUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const targetId = parsed.data.userId;
  if (targetId === req.user.id) {
    res.status(400).json({ error: "You cannot block yourself" });
    return;
  }
  const [target] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, targetId));
  if (!target) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const existing = await db
    .select()
    .from(blocksTable)
    .where(
      and(
        eq(blocksTable.blockerId, req.user.id),
        eq(blocksTable.blockedId, targetId),
      ),
    );
  let block = existing[0];
  if (!block) {
    const [inserted] = await db
      .insert(blocksTable)
      .values({ blockerId: req.user.id, blockedId: targetId })
      .returning();
    block = inserted!;
  }
  res.status(201).json({
    id: block.id,
    blockedUser: toContactProfile(target),
    createdAt: block.createdAt.toISOString(),
  });
});

router.delete("/blocks/:userId", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const targetId = req.params.userId as string;
  await db
    .delete(blocksTable)
    .where(
      and(
        eq(blocksTable.blockerId, req.user.id),
        eq(blocksTable.blockedId, targetId),
      ),
    );
  res.status(204).end();
});

export default router;
