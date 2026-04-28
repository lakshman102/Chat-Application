import type { Message } from "@workspace/db";

export function toMessageDto(m: Message) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    type: m.type as "text" | "image" | "video" | "document" | "location",
    text: m.text ?? null,
    mediaUrl: m.mediaObjectPath
      ? `/api/storage${m.mediaObjectPath}`
      : null,
    mediaName: m.mediaName ?? null,
    mediaMimeType: m.mediaMimeType ?? null,
    mediaSize: m.mediaSize ?? null,
    latitude: m.latitude ?? null,
    longitude: m.longitude ?? null,
    locationName: m.locationName ?? null,
    createdAt: m.createdAt.toISOString(),
    readAt: m.readAt ? m.readAt.toISOString() : null,
  };
}
