import { lazy, Suspense, useEffect } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { bootstrapSession, getUser } from "@/lib/api";
import { LanguagePromptBanner } from "@/components/LanguagePromptBanner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { InstallPromptBanner } from "@/components/InstallPromptBanner";
import { PwaBottomNav } from "@/components/PwaBottomNav";

const Home = lazy(() => import("@/pages/Home"));
const Auth = lazy(() => import("@/pages/Auth"));
const SeekerDashboard = lazy(() => import("@/pages/SeekerDashboard"));
const RecruiterDashboard = lazy(() => import("@/pages/RecruiterDashboard"));
const MapExplorer = lazy(() => import("@/pages/MapExplorer"));
const SeekerProfile = lazy(() => import("@/pages/SeekerProfile"));
const AppliedJobs = lazy(() => import("@/pages/AppliedJobs"));
const SavedJobs = lazy(() => import("@/pages/SavedJobs"));
const JobDetail = lazy(() => import("@/pages/JobDetail"));
const PostJob = lazy(() => import("@/pages/PostJob"));
const BusinessProfile = lazy(() => import("@/pages/BusinessProfile"));
const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const SecuritySettings = lazy(() => import("@/pages/SecuritySettings"));
const NotFound = lazy(() => import("@/pages/not-found"));

const queryClient = new QueryClient();

function PageFallback() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-10 h-10 rounded-full border-2 border-primary/20 border-t-primary animate-spin mb-3" />
      <span className="text-xs text-muted-foreground font-medium tracking-wide">Loading Ethye...</span>
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<PageFallback />}>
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
        <Route path="/dashboard/seeker">{() => <SeekerDashboard />}</Route>
        <Route path="/dashboard/recruiter" component={RecruiterDashboard} />
        <Route path="/post-job" component={PostJob} />
        <Route path="/map" component={MapExplorer} />
        <Route path="/jobs/map" component={MapExplorer} />
        <Route path="/explore" component={MapExplorer} />
        <Route path="/jobs/:id" component={JobDetail} />
        <Route path="/businesses/:id" component={BusinessProfile} />
        <Route path="/profile" component={SeekerProfile} />
        <Route path="/security" component={SecuritySettings} />
        <Route path="/applied-jobs" component={AppliedJobs} />
        <Route path="/applications" component={AppliedJobs} />
        <Route path="/saved-jobs" component={SavedJobs} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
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
          <PwaBottomNav />
        </WouterRouter>
        <Toaster />
        <LanguagePromptBanner />
        <InstallPromptBanner />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
