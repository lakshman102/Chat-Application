import { MessageCircle } from "lucide-react";
import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "@/components/ui/button";

export default function Login() {
  const { login } = useAuth();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[hsl(168,40%,96%)] px-6">
      <div className="bg-primary rounded-full p-6 mb-6">
        <MessageCircle className="w-12 h-12 text-primary-foreground" />
      </div>
      <h1 className="text-3xl font-bold mb-2">Chatter</h1>
      <p className="text-muted-foreground mb-8 text-center max-w-sm">
        Connect with friends and family through realtime messaging, photos,
        videos, and more.
      </p>
      <Button
        size="lg"
        onClick={login}
        className="w-full max-w-xs"
        data-testid="button-login"
      >
        Sign in to continue
      </Button>
    </div>
  );
}
