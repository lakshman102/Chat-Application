import {
  index,
  integer,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

export const contactsTable = pgTable(
  "contacts",
  {
    id: serial("id").primaryKey(),
    ownerId: varchar("owner_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    contactUserId: varchar("contact_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    savedName: varchar("saved_name", { length: 80 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("contacts_owner_contact_uniq").on(t.ownerId, t.contactUserId),
    index("contacts_owner_idx").on(t.ownerId),
  ],
);

export type Contact = typeof contactsTable.$inferSelect;
export type InsertContact = typeof contactsTable.$inferInsert;
