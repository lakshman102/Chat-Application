import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetConversation,
  useListMessages,
  useSendMessage,
  useMarkConversationRead,
  useBlockUser,
  getListMessagesQueryKey,
  getListConversationsQueryKey,
  getGetInboxSummaryQueryKey,
  type Message,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import {
  ArrowLeft,
  Send,
  Paperclip,
  MapPin,
  Image as ImageIcon,
  FileText,
  Video as VideoIcon,
  MoreVertical,
  Loader2,
  Ban,
  X,
} from "lucide-react";
import { ChatAvatar } from "@/components/Avatar";
import { formatTime } from "@/lib/format";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Button } from "@/components/ui/button";
import { useAuth } from "@workspace/replit-auth-web";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function Conversation() {
  const [, params] = useRoute("/c/:id");
  const id = Number(params?.id);
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: conv } = useGetConversation(id);
  const { data: msgsData, isLoading } = useListMessages(id);
  const sendMutation = useSendMessage();
  const readMutation = useMarkConversationRead();
  const blockMutation = useBlockUser();
  const { uploadFile, isUploading } = useUpload();

  const [text, setText] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const fileImageRef = useRef<HTMLInputElement>(null);
  const fileVideoRef = useRef<HTMLInputElement>(null);
  const fileDocRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const messages = msgsData ?? [];

  useEffect(() => {
    if (id && messages.length > 0) {
      readMutation.mutate({ id });
      qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      qc.invalidateQueries({ queryKey: getGetInboxSummaryQueryKey() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, messages.length]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length]);

  useWebSocket(true, (msg) => {
    if (
      (msg.type === "message:new" || msg.type === "message:read") &&
      msg.conversationId === id
    ) {
      qc.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
    }
  });

  if (!id || Number.isNaN(id)) {
    return <div className="p-4">Invalid conversation</div>;
  }

  const peer = conv?.otherUser;

  const send = async (body: Parameters<typeof sendMutation.mutate>[0]["data"]) => {
    try {
      await sendMutation.mutateAsync({ id, data: body });
      qc.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
      qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    } catch (e) {
      const err = e as { status?: number; data?: { error?: string; autoBlocked?: boolean } };
      if (err.status === 422) {
        toast({
          title: err.data?.autoBlocked
            ? "Account blocked"
            : "Message blocked",
          description:
            err.data?.error ??
            "Your message violates our community guidelines.",
          variant: "destructive",
        });
        if (err.data?.autoBlocked) {
          setTimeout(() => navigate("/"), 1500);
        }
      } else {
        toast({
          title: "Failed to send",
          description: "Please try again.",
          variant: "destructive",
        });
      }
    }
  };

  const onSendText = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    await send({ type: "text", text: t });
  };

  const onUploadFile = async (
    file: File,
    type: "image" | "video" | "document",
  ) => {
    const result = await uploadFile(file);
    if (!result) return;
    await send({
      type,
      mediaObjectPath: result.objectPath,
      mediaName: file.name,
      mediaMimeType: file.type,
      mediaSize: file.size,
    });
  };

  const onShareLocation = () => {
    if (!navigator.geolocation) {
      toast({ title: "Geolocation unavailable", variant: "destructive" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        send({
          type: "location",
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          locationName: "My location",
        });
      },
      () =>
        toast({
          title: "Location permission denied",
          variant: "destructive",
        }),
    );
  };

  const onBlock = async () => {
    if (!peer) return;
    await blockMutation.mutateAsync({ data: { userId: peer.id } });
    setConfirmBlock(false);
    navigate("/");
  };

  return (
    <div className="h-screen flex flex-col bg-[hsl(40,30%,94%)]">
      <header className="bg-primary text-primary-foreground px-2 py-2 flex items-center gap-2 sticky top-0 z-10">
        <Link href="/">
          <button
            className="p-2 rounded-full hover:bg-white/10"
            data-testid="button-back"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </Link>
        {peer && <ChatAvatar name={peer.displayName} imageUrl={peer.profileImageUrl} size="md" />}
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate" data-testid="text-peer-name">
            {peer?.displayName ?? "..."}
          </p>
          {peer?.statusMessage && (
            <p className="text-xs text-white/80 truncate">{peer.statusMessage}</p>
          )}
        </div>
        <DropdownMenu open={showMenu} onOpenChange={setShowMenu}>
          <DropdownMenuTrigger asChild>
            <button
              className="p-2 rounded-full hover:bg-white/10"
              data-testid="button-menu"
              aria-label="Menu"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => setConfirmBlock(true)}
              className="text-destructive"
              data-testid="menu-block"
            >
              <Ban className="w-4 h-4 mr-2" /> Block contact
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">
            Send your first message to start the conversation.
          </div>
        ) : (
          messages.map((m: Message) => (
            <MessageBubble
              key={m.id}
              message={m}
              isOwn={m.senderId === user?.id}
            />
          ))
        )}
      </div>

      <div className="bg-white border-t border-border px-2 py-2 flex items-end gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="p-2 rounded-full hover-elevate"
              data-testid="button-attach"
              aria-label="Attach"
              disabled={isUploading || sendMutation.isPending}
            >
              {isUploading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Paperclip className="w-5 h-5" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top">
            <DropdownMenuItem onClick={() => fileImageRef.current?.click()} data-testid="menu-image">
              <ImageIcon className="w-4 h-4 mr-2" /> Photo
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => fileVideoRef.current?.click()} data-testid="menu-video">
              <VideoIcon className="w-4 h-4 mr-2" /> Video
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => fileDocRef.current?.click()} data-testid="menu-doc">
              <FileText className="w-4 h-4 mr-2" /> Document
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onShareLocation} data-testid="menu-location">
              <MapPin className="w-4 h-4 mr-2" /> Location
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <input
          ref={fileImageRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadFile(f, "image");
            e.target.value = "";
          }}
        />
        <input
          ref={fileVideoRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadFile(f, "video");
            e.target.value = "";
          }}
        />
        <input
          ref={fileDocRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadFile(f, "document");
            e.target.value = "";
          }}
        />

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSendText();
            }
          }}
          placeholder="Message"
          rows={1}
          className="flex-1 resize-none rounded-2xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring max-h-32"
          data-testid="input-message"
          disabled={sendMutation.isPending}
        />

        <button
          onClick={onSendText}
          disabled={!text.trim() || sendMutation.isPending}
          className="p-3 rounded-full bg-primary text-primary-foreground disabled:opacity-50 hover-elevate"
          data-testid="button-send"
          aria-label="Send"
        >
          {sendMutation.isPending ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Send className="w-5 h-5" />
          )}
        </button>
      </div>

      <AlertDialog open={confirmBlock} onOpenChange={setConfirmBlock}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Block this contact?</AlertDialogTitle>
            <AlertDialogDescription>
              You will no longer receive messages from {peer?.displayName ?? "this user"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-block">
              <X className="w-4 h-4 mr-1" /> Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={onBlock}
              className="bg-destructive text-destructive-foreground"
              data-testid="button-confirm-block"
            >
              Block
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  return (
    <div className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[75%] rounded-lg px-3 py-2 shadow-sm ${
          isOwn
            ? "bg-[hsl(143,55%,85%)] rounded-tr-none"
            : "bg-white rounded-tl-none"
        }`}
        data-testid={`message-${message.id}`}
      >
        <MessageContent message={message} />
        <div className="text-[10px] text-muted-foreground text-right mt-1 leading-none">
          {formatTime(message.createdAt)}
          {isOwn && message.readAt && <span className="ml-1 text-primary">✓✓</span>}
        </div>
      </div>
    </div>
  );
}

function MessageContent({ message }: { message: Message }) {
  switch (message.type) {
    case "text":
      return <p className="text-sm whitespace-pre-wrap break-words">{message.text}</p>;
    case "image":
      return (
        <div>
          {message.mediaUrl && (
            <img
              src={message.mediaUrl}
              alt={message.mediaName ?? "Image"}
              className="rounded max-w-full max-h-64 object-cover"
              loading="lazy"
            />
          )}
          {message.text && <p className="text-sm mt-1">{message.text}</p>}
        </div>
      );
    case "video":
      return (
        <video
          src={message.mediaUrl ?? undefined}
          controls
          className="rounded max-w-full max-h-64"
        />
      );
    case "document":
      return (
        <a
          href={message.mediaUrl ?? "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 hover:underline"
        >
          <FileText className="w-5 h-5 text-primary" />
          <span className="text-sm">{message.mediaName ?? "Document"}</span>
        </a>
      );
    case "location":
      return (
        <a
          href={`https://www.google.com/maps?q=${message.latitude},${message.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 hover:underline"
        >
          <MapPin className="w-5 h-5 text-primary" />
          <span className="text-sm">{message.locationName ?? "Location"}</span>
        </a>
      );
    default:
      return null;
  }
}
