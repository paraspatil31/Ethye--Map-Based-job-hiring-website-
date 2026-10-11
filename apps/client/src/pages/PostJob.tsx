import React from "react";
import { useLocation, Link } from "wouter";
import { ArrowLeft, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import PostJobStepper from "@/components/PostJobStepper";
import { getUser } from "@/lib/api";

export default function PostJobPage() {
  const [, navigate] = useLocation();
  const user = getUser();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-card/85 backdrop-blur-md border-b border-border/70 px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/dashboard/recruiter")}
              className="rounded-xl text-xs gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Recruiter Dashboard</span>
            </Button>
            <div className="h-4 w-px bg-border hidden sm:block" />
            <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">
              Post a Job in ≤ 2 Minutes
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {user && (
              <span className="text-muted-foreground hidden sm:inline">
                Posting as{" "}
                <span className="font-bold text-foreground">
                  {user.companyName || user.fullName || user.email}
                </span>
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              asChild
              className="rounded-xl text-xs border-border"
            >
              <Link href="/explore">View Live Map</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 sm:py-10 flex flex-col items-center justify-center">
        <PostJobStepper
          onSuccess={(job) => {
            console.log("Job created successfully:", job);
          }}
          onCancel={() => {
            navigate("/dashboard/recruiter");
          }}
        />
      </main>
    </div>
  );
}
