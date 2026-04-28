import {
  bigint,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { conversationsTable } from "./conversations";
import { usersTable } from "./auth";

export const messagesTable = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversationsTable.id, { onDelete: "cascade" }),
    senderId: varchar("sender_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 16 }).notNull(), // text | image | video | document | location
    text: text("text"),
    mediaObjectPath: varchar("media_object_path"),
    mediaName: varchar("media_name"),
    mediaMimeType: varchar("media_mime_type"),
    mediaSize: bigint("media_size", { mode: "number" }),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    locationName: varchar("location_name"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("messages_conversation_idx").on(t.conversationId, t.createdAt),
    index("messages_sender_idx").on(t.senderId),
  ],
);

export type Message = typeof messagesTable.$inferSelect;
export type InsertMessage = typeof messagesTable.$inferInsert;
