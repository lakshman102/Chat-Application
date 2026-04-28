import {
  index,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

export const conversationsTable = pgTable(
  "conversations",
  {
    id: serial("id").primaryKey(),
    // Always store with userOneId < userTwoId lexicographically to enforce uniqueness
    userOneId: varchar("user_one_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    userTwoId: varchar("user_two_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("conversations_pair_uniq").on(t.userOneId, t.userTwoId),
    index("conversations_user_one_idx").on(t.userOneId),
    index("conversations_user_two_idx").on(t.userTwoId),
  ],
);

export type Conversation = typeof conversationsTable.$inferSelect;
export type InsertConversation = typeof conversationsTable.$inferInsert;
