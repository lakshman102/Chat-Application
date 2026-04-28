import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListContacts,
  useAddContact,
  useDeleteContact,
  useOpenConversation,
  getListContactsQueryKey,
  getListConversationsQueryKey,
  type Contact,
} from "@workspace/api-client-react";
import { ArrowLeft, MessageCircle, Trash2, Plus, Loader2 } from "lucide-react";
import { ChatAvatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export default function Contacts() {
  const { data, isLoading } = useListContacts();
  const addMutation = useAddContact();
  const deleteMutation = useDeleteContact();
  const openMutation = useOpenConversation();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [savedName, setSavedName] = useState("");

  const contacts = data ?? [];

  const onAdd = async () => {
    try {
      await addMutation.mutateAsync({
        data: { phoneNumber: phone.trim(), savedName: savedName.trim() },
      });
      qc.invalidateQueries({ queryKey: getListContactsQueryKey() });
      setOpen(false);
      setPhone("");
      setSavedName("");
      toast({ title: "Contact added" });
    } catch (e) {
      const err = e as { status?: number; data?: { error?: string } };
      toast({
        title: "Could not add contact",
        description:
          err.data?.error ??
          (err.status === 404
            ? "No user found with that phone number."
            : "Please try again."),
        variant: "destructive",
      });
    }
  };

  const onMessage = async (c: Contact) => {
    try {
      const conv = await openMutation.mutateAsync({
        data: { userId: c.user.id },
      });
      qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      navigate(`/c/${conv.id}`);
    } catch (e) {
      const err = e as { data?: { error?: string } };
      toast({
        title: "Cannot open chat",
        description: err.data?.error ?? "Please try again.",
        variant: "destructive",
      });
    }
  };

  const onDelete = async (c: Contact) => {
    await deleteMutation.mutateAsync({ id: c.id });
    qc.invalidateQueries({ queryKey: getListContactsQueryKey() });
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
        <h1 className="text-lg font-semibold flex-1">Contacts</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button
              className="p-2 rounded-full hover:bg-white/10"
              aria-label="Add contact"
              data-testid="button-open-add"
            >
              <Plus className="w-5 h-5" />
            </button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add a contact</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="addName">Saved name</Label>
                <Input
                  id="addName"
                  value={savedName}
                  onChange={(e) => setSavedName(e.target.value)}
                  placeholder="e.g. Mom"
                  data-testid="input-saved-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addPhone">Phone number</Label>
                <Input
                  id="addPhone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 555 5555"
                  data-testid="input-add-phone"
                />
              </div>
              <Button
                onClick={onAdd}
                disabled={
                  addMutation.isPending || !phone.trim() || !savedName.trim()
                }
                className="w-full"
                data-testid="button-confirm-add"
              >
                {addMutation.isPending && (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                )}
                Add contact
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </header>

      <div>
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : contacts.length === 0 ? (
          <div className="text-center px-6 py-16 text-muted-foreground">
            No contacts yet. Tap + to add someone by phone number.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {contacts.map((c: Contact) => (
              <li
                key={c.id}
                className="px-4 py-3 flex items-center gap-3 hover-elevate"
                data-testid={`contact-${c.id}`}
              >
                <ChatAvatar
                  name={c.savedName}
                  imageUrl={c.user.profileImageUrl}
                  size="lg"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{c.savedName}</p>
                  <p className="text-sm text-muted-foreground truncate">
                    {c.user.phoneNumber ?? c.user.displayName}
                  </p>
                </div>
                <button
                  onClick={() => onMessage(c)}
                  className="p-2 rounded-full hover-elevate text-primary"
                  aria-label="Message"
                  data-testid={`button-message-${c.id}`}
                >
                  <MessageCircle className="w-5 h-5" />
                </button>
                <button
                  onClick={() => onDelete(c)}
                  className="p-2 rounded-full hover-elevate text-destructive"
                  aria-label="Delete"
                  data-testid={`button-delete-${c.id}`}
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
