import { Router, type IRouter, type Request, type Response } from "express";
import { db, contactsTable, usersTable } from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import { AddContactBody } from "@workspace/api-zod";
import { normalizePhone, toContactProfile } from "../lib/profileMapper";

const router: IRouter = Router();

router.get("/contacts", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const rows = await db
    .select({
      contact: contactsTable,
      user: usersTable,
    })
    .from(contactsTable)
    .innerJoin(usersTable, eq(usersTable.id, contactsTable.contactUserId))
    .where(eq(contactsTable.ownerId, req.user.id));

  res.json(
    rows.map((row) => ({
      id: row.contact.id,
      savedName: row.contact.savedName,
      createdAt: row.contact.createdAt.toISOString(),
      user: toContactProfile(row.user),
    })),
  );
});

router.post("/contacts", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const parsed = AddContactBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }
  const phone = normalizePhone(parsed.data.phoneNumber);
  if (!phone) {
    res.status(400).json({ error: "A valid phone number is required" });
    return;
  }
  const [target] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.phoneNumber, phone));
  if (!target) {
    res
      .status(404)
      .json({ error: "No Chatter user is registered with that phone number." });
    return;
  }
  if (target.id === req.user.id) {
    res.status(400).json({ error: "You cannot add yourself as a contact." });
    return;
  }
  const savedName = (parsed.data.savedName ?? "").trim();
  const display =
    savedName ||
    [target.firstName, target.lastName].filter(Boolean).join(" ").trim() ||
    target.displayName ||
    target.email ||
    phone;

  // Upsert contact
  const existing = await db
    .select()
    .from(contactsTable)
    .where(
      and(
        eq(contactsTable.ownerId, req.user.id),
        eq(contactsTable.contactUserId, target.id),
      ),
    );
  let contactRow = existing[0];
  if (contactRow) {
    if (savedName && contactRow.savedName !== display) {
      const [u] = await db
        .update(contactsTable)
        .set({ savedName: display })
        .where(eq(contactsTable.id, contactRow.id))
        .returning();
      contactRow = u!;
    }
  } else {
    const [inserted] = await db
      .insert(contactsTable)
      .values({
        ownerId: req.user.id,
        contactUserId: target.id,
        savedName: display,
      })
      .returning();
    contactRow = inserted!;
  }

  res.status(201).json({
    id: contactRow.id,
    savedName: contactRow.savedName,
    createdAt: contactRow.createdAt.toISOString(),
    user: toContactProfile(target),
  });
});

router.delete("/contacts/:id", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const result = await db
    .delete(contactsTable)
    .where(
      and(
        eq(contactsTable.id, id),
        eq(contactsTable.ownerId, req.user.id),
      ),
    )
    .returning({ id: contactsTable.id });
  if (!result.length) {
    res.status(404).json({ error: "Contact not found" });
    return;
  }
  res.status(204).end();
});

export default router;
