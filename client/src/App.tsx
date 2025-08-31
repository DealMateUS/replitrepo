import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import Landing from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import Marketplace from "@/pages/marketplace";
import TeamDashboard from "@/pages/team-dashboard";
import NotFound from "@/pages/not-found";

function Router() {
  const { user, isAuthenticated, isLoading } = useAuth();

  // Check if user is a professional (agent or wholesaler)
  const isProfessional = (user as any)?.role === 'agent' || (user as any)?.role === 'wholesaler';
  const isTeamMember = (user as any)?.role === 'team';

  return (
    <Switch>
      {isLoading ? (
        <Route path="/" component={Landing} />
      ) : (
        <>
          {/* Show dashboard for professionals, landing for everyone else */}
          <Route path="/" component={isProfessional ? Dashboard : (isTeamMember ? TeamDashboard : Landing)} />
          {/* Allow direct dashboard access for professionals */}
          <Route path="/dashboard" component={Dashboard} />
          {/* Team dashboard for team members */}
          <Route path="/team" component={TeamDashboard} />
          {/* Marketplace accessible to everyone */}
          <Route path="/marketplace" component={Marketplace} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
