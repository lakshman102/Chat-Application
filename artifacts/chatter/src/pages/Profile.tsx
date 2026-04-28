import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useUpdateMe,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { useAuth } from "@workspace/replit-auth-web";
import { ArrowLeft, Camera, LogOut, Loader2 } from "lucide-react";
import { ChatAvatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export default function Profile() {
  const { data: profile, isLoading } = useGetMe();
  const updateMutation = useUpdateMe();
  const { uploadFile, isUploading } = useUpload();
  const { logout } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName ?? "");
      setPhoneNumber(profile.phoneNumber ?? "");
      setStatusMessage(profile.statusMessage ?? "");
    }
  }, [profile]);

  const onSave = async () => {
    try {
      await updateMutation.mutateAsync({
        data: {
          displayName: displayName.trim() || undefined,
          phoneNumber: phoneNumber.trim() || null,
          statusMessage: statusMessage.trim() || null,
        },
      });
      qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: "Profile saved" });
    } catch (e) {
      const err = e as { data?: { error?: string } };
      toast({
        title: "Failed to save",
        description: err.data?.error ?? "Please try again.",
        variant: "destructive",
      });
    }
  };

  const onUploadAvatar = async (file: File) => {
    const result = await uploadFile(file);
    if (!result) {
      toast({ title: "Upload failed", variant: "destructive" });
      return;
    }
    try {
      await updateMutation.mutateAsync({
        data: { profileImageObjectPath: result.objectPath },
      });
      qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: "Photo updated" });
    } catch (e) {
      const err = e as { data?: { error?: string; autoBlocked?: boolean } };
      toast({
        title: "Photo rejected",
        description:
          err.data?.error ?? "The image violates our community guidelines.",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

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
        <h1 className="text-lg font-semibold">Profile</h1>
      </header>

      <div className="max-w-md mx-auto p-6 space-y-6">
        <div className="flex flex-col items-center">
          <div className="relative">
            <ChatAvatar
              name={profile?.displayName}
              imageUrl={profile?.profileImageUrl}
              size="xl"
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={isUploading || updateMutation.isPending}
              className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-2 hover-elevate"
              data-testid="button-change-avatar"
              aria-label="Change photo"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadAvatar(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="displayName">Display name</Label>
            <Input
              id="displayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              data-testid="input-display-name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phoneNumber">Phone number</Label>
            <Input
              id="phoneNumber"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+1 555 555 5555"
              data-testid="input-phone-number"
            />
            <p className="text-xs text-muted-foreground">
              Friends use your phone number to find you.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="status">Status</Label>
            <Input
              id="status"
              value={statusMessage}
              onChange={(e) => setStatusMessage(e.target.value)}
              placeholder="Hey there! I am using Chatter."
              data-testid="input-status"
            />
          </div>
          <Button
            onClick={onSave}
            disabled={updateMutation.isPending}
            className="w-full"
            data-testid="button-save"
          >
            {updateMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : null}
            Save changes
          </Button>
        </div>

        {profile?.isBlocked && (
          <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded p-3 text-sm">
            Your account has been blocked due to repeated community guideline
            violations.
          </div>
        )}

        <Button
          variant="outline"
          onClick={logout}
          className="w-full"
          data-testid="button-logout"
        >
          <LogOut className="w-4 h-4 mr-2" /> Sign out
        </Button>
      </div>
    </div>
  );
}
