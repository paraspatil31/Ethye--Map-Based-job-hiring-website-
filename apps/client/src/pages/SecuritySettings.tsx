import { Link } from "wouter";
import { ArrowLeft, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";
import { getUser } from "@/lib/api";

export default function SecuritySettings() {
  const user = getUser();

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-[#0F172A]">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="gap-1.5">
                <ArrowLeft className="w-4 h-4" /> Dashboard
              </Button>
            </Link>
            <div className="flex items-center gap-1.5 font-bold text-sm">
              <Shield className="w-4 h-4 text-amber-600" />
              Account Security
            </div>
          </div>
          {user && (
            <span className="text-xs text-slate-500 hidden sm:inline">{user.email}</span>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <AccountSecurityPanel />
      </main>
    </div>
  );
}
