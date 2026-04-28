import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBlocks,
  useUnblockUser,
  getListBlocksQueryKey,
  type BlockedUser,
} from "@workspace/api-client-react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { ChatAvatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";

export default function Blocked() {
  const { data, isLoading } = useListBlocks();
  const unblockMutation = useUnblockUser();
  const qc = useQueryClient();
  const blocks = data ?? [];

  const onUnblock = async (b: BlockedUser) => {
    await unblockMutation.mutateAsync({ userId: b.blockedUser.id });
    qc.invalidateQueries({ queryKey: getListBlocksQueryKey() });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-primary text-primary-foreground px-2 py-3 flex items-center gap-2 sticky top-0 z-10">
        <Link href="/">
          <button
            className="p-2 rounded-full hover:bg-white/10"
            aria-label="Back"
            data-testid="button-back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </Link>
        <h1 className="text-lg font-semibold">Blocked contacts</h1>
      </header>

      {isLoading ? (
        <div className="flex items-center justify-center h-32">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : blocks.length === 0 ? (
        <div className="text-center px-6 py-16 text-muted-foreground">
          You haven't blocked anyone.
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {blocks.map((b) => (
            <li
              key={b.id}
              className="px-4 py-3 flex items-center gap-3"
              data-testid={`block-${b.id}`}
            >
              <ChatAvatar
                name={b.blockedUser.displayName}
                imageUrl={b.blockedUser.profileImageUrl}
                size="lg"
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">
                  {b.blockedUser.displayName}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onUnblock(b)}
                data-testid={`button-unblock-${b.id}`}
              >
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
