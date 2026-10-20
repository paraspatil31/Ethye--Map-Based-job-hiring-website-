import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Auth from "@/pages/Auth";
import SeekerDashboard from "@/pages/SeekerDashboard";
import RecruiterDashboard from "@/pages/RecruiterDashboard";
import MapExplorer from "@/pages/MapExplorer";
import SeekerProfile from "@/pages/SeekerProfile";
import AppliedJobs from "@/pages/AppliedJobs";
import SavedJobs from "@/pages/SavedJobs";
import JobDetail from "@/pages/JobDetail";
import PostJob from "@/pages/PostJob";
import BusinessProfile from "@/pages/BusinessProfile";

import { useEffect } from "react";
import VerifyEmail from "@/pages/VerifyEmail";
import ResetPassword from "@/pages/ResetPassword";
import { bootstrapSession, getUser } from "@/lib/api";
import { LanguagePromptBanner } from "@/components/LanguagePromptBanner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { InstallPromptBanner } from "@/components/InstallPromptBanner";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/auth" component={Auth} />
      <Route path="/auth/verify-email" component={VerifyEmail} />
      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/auth/reset-password" component={ResetPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/dashboard">
        {() => {
          const user = getUser();
          const activeRole = user?.activeRole || user?.role;
          if (activeRole === "recruiter") {
            window.location.replace("/dashboard/recruiter");
          } else {
            window.location.replace("/dashboard/seeker");
          }
          return null;
        }}
      </Route>
      <Route path="/dashboard/seeker" component={SeekerDashboard} />
      <Route path="/dashboard/recruiter" component={RecruiterDashboard} />
      <Route path="/post-job" component={PostJob} />
      <Route path="/map" component={MapExplorer} />
      <Route path="/jobs/map" component={MapExplorer} />
      <Route path="/explore" component={MapExplorer} />
      <Route path="/jobs/:id" component={JobDetail} />
      <Route path="/businesses/:id" component={BusinessProfile} />
      <Route path="/profile" component={SeekerProfile} />
      <Route path="/applied-jobs" component={AppliedJobs} />
      <Route path="/applications" component={AppliedJobs} />
      <Route path="/saved-jobs" component={SavedJobs} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    // Silently restore session using httpOnly refresh token cookie (AUTH-003)
    bootstrapSession().catch(() => {});
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <OfflineBanner />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
        <LanguagePromptBanner />
        <InstallPromptBanner />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
