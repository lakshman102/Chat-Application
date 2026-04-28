import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  useListConversations,
  getListConversationsQueryKey,
  getGetInboxSummaryQueryKey,
  type ConversationListItem,
  type Message,
} from "@workspace/api-client-react";

function previewFor(m: Message | null): string {
  if (!m) return "No messages yet";
  switch (m.type) {
    case "text":
      return m.text ?? "";
    case "image":
      return "📷 Photo";
    case "video":
      return "🎬 Video";
    case "document":
      return `📄 ${m.mediaName ?? "Document"}`;
    case "location":
      return "📍 Location";
    default:
      return "";
  }
}
import { Settings, UserPlus, Ban, Loader2 } from "lucide-react";
import { ChatAvatar } from "@/components/Avatar";
import { formatRelative } from "@/lib/format";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Button } from "@/components/ui/button";

export default function Inbox() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { data, isLoading } = useListConversations();

  useWebSocket(true, (msg) => {
    if (msg.type === "message:new" || msg.type === "conversation:read") {
      qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      qc.invalidateQueries({ queryKey: getGetInboxSummaryQueryKey() });
    }
  });

  useEffect(() => {
    qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
  }, [qc]);

  const conversations = data ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <h1 className="text-xl font-semibold">Chatter</h1>
        <div className="flex items-center gap-1">
          <Link href="/contacts">
            <button
              className="p-2 rounded-full hover:bg-white/10"
              data-testid="button-contacts"
              aria-label="Contacts"
            >
              <UserPlus className="w-5 h-5" />
            </button>
          </Link>
          <Link href="/blocked">
            <button
              className="p-2 rounded-full hover:bg-white/10"
              data-testid="button-blocked"
              aria-label="Blocked users"
            >
              <Ban className="w-5 h-5" />
            </button>
          </Link>
          <Link href="/profile">
            <button
              className="p-2 rounded-full hover:bg-white/10"
              data-testid="button-profile"
              aria-label="Profile"
            >
              <Settings className="w-5 h-5" />
            </button>
          </Link>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="text-center px-6 py-16">
            <p className="text-muted-foreground mb-4">
              No conversations yet. Add a contact to start chatting.
            </p>
            <Button onClick={() => navigate("/contacts")} data-testid="button-add-first-contact">
              Add a contact
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {conversations.map((c: ConversationListItem) => (
              <li key={c.id}>
                <Link href={`/c/${c.id}`}>
                  <button
                    className="w-full text-left px-4 py-3 flex items-center gap-3 hover-elevate active-elevate-2"
                    data-testid={`conversation-${c.id}`}
                  >
                    <ChatAvatar
                      name={c.otherUser.displayName}
                      imageUrl={c.otherUser.profileImageUrl}
                      size="lg"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-medium truncate" data-testid={`conversation-name-${c.id}`}>
                          {c.otherUser.displayName}
                        </p>
                        {c.lastMessageAt && (
                          <span className="text-xs text-muted-foreground shrink-0 ml-2">
                            {formatRelative(c.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-0.5">
                        <p className="text-sm text-muted-foreground truncate">
                          {previewFor(c.lastMessage)}
                        </p>
                        {c.unreadCount > 0 && (
                          <span
                            className="ml-2 bg-primary text-primary-foreground text-xs rounded-full px-2 py-0.5 min-w-[20px] text-center"
                            data-testid={`unread-${c.id}`}
                          >
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
