import React from "react";
import { useAdminAuth } from "../context/AuthContext.js";
import {
  ShieldAlert,
  LayoutDashboard,
  FileSpreadsheet,
  Briefcase,
  Users,
  ScrollText,
  LogOut,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

export function Navbar({ currentTab, onTabChange }: NavbarProps) {
  const { user, logout } = useAdminAuth();

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "reports", label: "Reports Queue", icon: FileSpreadsheet },
    { id: "jobs", label: "Job Moderation", icon: Briefcase },
    { id: "moderation", label: "Shops & Offers", icon: Store },
    { id: "users", label: "User Governance", icon: Users },
    { id: "campaigns", label: "Campaigns (UPI)", icon: Sparkles },
    { id: "audit", label: "Audit Trail", icon: ScrollText },
  ];

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-100 flex items-center gap-2">
              Ethye <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-mono">BACKOFFICE</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-slate-800/80 text-indigo-400 border border-slate-700/60 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* User Info & Logout */}
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-xs font-medium text-slate-200">{user?.fullName || "Admin"}</span>
            <span className="text-[11px] text-slate-500 font-mono truncate max-w-[140px]">{user?.email}</span>
          </div>

          <button
            onClick={() => logout()}
            title="Sign out"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-rose-900/50 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 text-xs transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
