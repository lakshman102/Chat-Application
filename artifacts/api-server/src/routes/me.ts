import { Router, type IRouter, type Request, type Response } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateMeBody } from "@workspace/api-zod";
import { ObjectStorageService } from "../lib/objectStorage";
import { ObjectPermission } from "../lib/objectAcl";
import { toUserProfile } from "../lib/profileMapper";

const router: IRouter = Router();
const objectStorage = new ObjectStorageService();

router.get("/me", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.user.id));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (user.isBlocked) {
    res.status(403).json({
      error:
        "Your account has been suspended for repeated policy violations.",
    });
    return;
  }
  res.json(toUserProfile(user));
});

router.patch("/me", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const body = parsed.data;
  const updates: Record<string, unknown> = {};

  if (body.displayName !== undefined) {
    updates.displayName = body.displayName;
  }
  if (body.statusMessage !== undefined) {
    updates.statusMessage = body.statusMessage;
  }
  if (body.phoneNumber !== undefined) {
    if (body.phoneNumber === null || body.phoneNumber === "") {
      updates.phoneNumber = null;
    } else {
      const normalized = body.phoneNumber.trim();
      // Phone uniqueness — check first
      const existing = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.phoneNumber, normalized));
      if (existing.length && existing[0]!.id !== req.user.id) {
        res
          .status(400)
          .json({ error: "That phone number is already in use." });
        return;
      }
      updates.phoneNumber = normalized;
    }
  }

  if (body.profileImageObjectPath !== undefined) {
    if (
      body.profileImageObjectPath &&
      body.profileImageObjectPath.startsWith("/objects/")
    ) {
      // Mark profile image as public so it can be served via signed-less GET.
      const normalized =
        await objectStorage.trySetObjectEntityAclPolicy(
          body.profileImageObjectPath,
          {
            owner: req.user.id,
            visibility: "public",
          },
        );
      updates.profileImageUrl = `/api/storage${normalized}`;
    } else if (
      body.profileImageObjectPath === null ||
      body.profileImageObjectPath === ""
    ) {
      updates.profileImageUrl = null;
    }
  }

  if (Object.keys(updates).length === 0) {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user.id));
    res.json(toUserProfile(user!));
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, req.user.id))
    .returning();
  res.json(toUserProfile(updated!));
});

export default router;
