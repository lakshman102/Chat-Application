import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@workspace/replit-auth-web";
import { Loader2 } from "lucide-react";
import "@/lib/setupApi";
import NotFound from "@/pages/not-found";
import Login from "@/pages/Login";
import Inbox from "@/pages/Inbox";
import Conversation from "@/pages/Conversation";
import Profile from "@/pages/Profile";
import Contacts from "@/pages/Contacts";
import Blocked from "@/pages/Blocked";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5_000,
    },
  },
});

function AuthedRoutes() {
  return (
    <Switch>
      <Route path="/" component={Inbox} />
      <Route path="/c/:id" component={Conversation} />
      <Route path="/profile" component={Profile} />
      <Route path="/contacts" component={Contacts} />
      <Route path="/blocked" component={Blocked} />
      <Route component={NotFound} />
    </Switch>
  );
}

function Gate() {
  const { isLoading, isAuthenticated } = useAuth();
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isAuthenticated) return <Login />;
  return <AuthedRoutes />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Gate />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
