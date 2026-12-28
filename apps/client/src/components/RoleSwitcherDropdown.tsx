import React, { useState, useEffect } from "react";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Building2,
  ChevronDown,
  LogOut,
  User,
  Briefcase,
  BookmarkCheck,
  Send,
  Loader2,
  Shield,
  Globe,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { auth, getUser, saveSession, clearSession, getToken, type AuthUser } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { EmployerSetupModal } from "./EmployerSetupModal";

interface RoleSwitcherDropdownProps {
  onRoleChanged?: (newRole: "seeker" | "recruiter") => void;
  onLanguageChange?: (lang: "en" | "hi" | "mr") => void;
  onOpenProfile?: () => void;
  profileReadiness?: number;
  className?: string;
}

export function RoleSwitcherDropdown({
  onRoleChanged,
  onLanguageChange,
  onOpenProfile,
  profileReadiness,
  className = "",
}: RoleSwitcherDropdownProps) {
  const { i18n } = useTranslation();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [user, setUser] = useState<AuthUser | null>(() => getUser());
  const [switching, setSwitching] = useState(false);
  const [showEmployerSetup, setShowEmployerSetup] = useState(false);

  const currentLang = ((i18n.language || "en").slice(0, 2) as "en" | "hi" | "mr");
  const handleSelectLanguage = (code: "en" | "hi" | "mr") => {
    void i18n.changeLanguage(code);
    onLanguageChange?.(code);
  };

  useEffect(() => {
    let active = true;
    auth
      .getMe()
      .then((res) => {
        if (!active || !res?.user) return;
        const currentToken = getToken() || "";
        const mergedUser: AuthUser = {
          ...res.user,
          roles:
            res.roles ||
            res.user.roles || [res.activeRole || res.user.activeRole || "seeker"],
          activeRole: res.activeRole || res.user.activeRole || "seeker",
          role: res.activeRole || res.user.activeRole || res.user.role || "seeker",
        };
        saveSession({ token: currentToken, user: mergedUser });
        setUser(mergedUser);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const roles = user.roles && user.roles.length > 0 ? user.roles : [user.role || "seeker"];
  const activeRole = user.activeRole || user.role || "seeker";
  const hasSeeker = roles.includes("seeker");
  const hasRecruiter = roles.includes("recruiter");

  const handleSwitch = async (targetRole: "seeker" | "recruiter") => {
    if (targetRole === activeRole) return;
    setSwitching(true);
    try {
      let resUser: AuthUser;
      try {
        const res = await auth.switchRole(targetRole);
        resUser = res.user;
      } catch (err: any) {
        // If role not yet enabled in DB, seamlessly add it and switch
        if (err?.code === "ROLE_NOT_ENABLED" || err?.statusCode === 403) {
          const addRes = await auth.addRole(targetRole, true);
          resUser = addRes.user;
        } else {
          throw err;
        }
      }

      const token = getToken() || "";
      const updatedUser: AuthUser = {
        ...user,
        ...resUser,
        activeRole: targetRole,
        role: targetRole,
      };
      saveSession({ token, user: updatedUser });
      setUser(updatedUser);
      onRoleChanged?.(targetRole);

      window.location.href =
        targetRole === "recruiter" ? "/dashboard/recruiter" : "/dashboard/seeker";
    } catch (err: any) {
      console.error("Failed to switch role:", err);
      toast({
        title: "Role Switch Failed",
        description: err?.message || "Could not switch roles. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSwitching(false);
    }
  };

  const handleAddEmployer = async () => {
    setSwitching(true);
    try {
      const res = await auth.addRole("employer", true);
      const token = getToken() || "";
      const updatedUser: AuthUser = {
        ...user,
        ...res.user,
        roles: Array.from(new Set([...roles, "recruiter"])),
        activeRole: "recruiter",
        role: "recruiter",
      };
      saveSession({ token, user: updatedUser });
      setUser(updatedUser);
      onRoleChanged?.("recruiter");

      window.location.href = "/dashboard/recruiter";
    } catch (err: any) {
      console.error("Failed to add employer role:", err);
      toast({
        title: "Could not switch to Employer Mode",
        description: err?.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setSwitching(false);
    }
  };

  const handleAddSeeker = async () => {
    setSwitching(true);
    try {
      const res = await auth.addRole("seeker", true);
      const token = getToken() || "";
      const updatedUser: AuthUser = {
        ...user,
        ...res.user,
        roles: Array.from(new Set([...roles, "seeker"])),
        activeRole: "seeker",
        role: "seeker",
      };
      saveSession({ token, user: updatedUser });
      setUser(updatedUser);
      onRoleChanged?.("seeker");

      window.location.href = "/dashboard/seeker";
    } catch (err: any) {
      console.error("Failed to add seeker role:", err);
      toast({
        title: "Could not switch to Job Seeker Mode",
        description: err?.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setSwitching(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await auth.logout();
    } catch {
      clearSession();
    }
    window.location.href = "/auth";
  };

  const initials = user.fullName
    ? user.fullName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "U";

  const isRecruiterMode = activeRole === "recruiter";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={`flex items-center gap-2.5 p-1.5 pl-2 pr-3 rounded-full border border-border/60 bg-white/70 hover:bg-white hover:border-primary/40 hover:shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/20 ${className}`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-sm ${
                isRecruiterMode
                  ? "bg-gradient-to-tr from-blue-600 to-indigo-500"
                  : "bg-gradient-to-tr from-primary to-orange-500"
              }`}
            >
              {switching ? <Loader2 className="w-4 h-4 animate-spin" /> : initials}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold leading-tight truncate max-w-[120px]">
                {user.fullName || "My Account"}
              </p>
              <div className="flex items-center gap-1 mt-0.5">
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-full ${
                    isRecruiterMode
                      ? "bg-blue-100 text-blue-700"
                      : "bg-orange-100 text-orange-700"
                  }`}
                >
                  {isRecruiterMode ? "Business Mode" : "Customer / Seeker"}
                </span>
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-64 p-2 rounded-2xl bg-white/95 backdrop-blur-md shadow-xl border border-slate-200/80"
        >
          <DropdownMenuLabel className="p-2 font-normal">
            <p className="text-sm font-bold truncate">{user.fullName || "User"}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </DropdownMenuLabel>

          <DropdownMenuSeparator className="my-1" />

          {/* Quick Context Links */}
          <div className="px-1 py-1">
            {isRecruiterMode ? (
              <>
                <DropdownMenuItem
                  onClick={() => navigate("/dashboard/recruiter")}
                  className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer"
                >
                  <Briefcase className="w-4 h-4 text-muted-foreground" />
                  <span>Business Dashboard</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setShowEmployerSetup(true)}
                  className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-muted-foreground" />
                  <span>Business Profile Setup</span>
                </DropdownMenuItem>
              </>
            ) : (
              <>
                <DropdownMenuItem
                  onClick={() => navigate("/dashboard/seeker")}
                  className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer font-semibold text-primary"
                >
                  <Briefcase className="w-4 h-4 text-primary" />
                  <span>Seeker Dashboard</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => (onOpenProfile ? onOpenProfile() : navigate("/profile"))}
                  className="flex items-center justify-between gap-2 text-xs p-2 rounded-xl cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground" />
                    <span>My Seeker Profile</span>
                  </span>
                  {typeof profileReadiness === "number" && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      {profileReadiness}%
                    </span>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => navigate("/saved-jobs")}
                  className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4 text-muted-foreground" />
                  <span>Saved Jobs</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => navigate("/applied-jobs")}
                  className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer"
                >
                  <Send className="w-4 h-4 text-muted-foreground" />
                  <span>My Applications</span>
                </DropdownMenuItem>
              </>
            )}
          </div>

          <DropdownMenuSeparator className="my-1" />

          {/* Language Switcher Section */}
          <div className="px-2 py-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Language
            </span>
            <div
              className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200/80"
              role="group"
              aria-label="Language switcher"
            >
              {(["en", "hi", "mr"] as const).map((code) => {
                const active = currentLang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectLanguage(code);
                    }}
                    aria-pressed={active}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase transition-colors ${
                      active
                        ? "bg-[#FACC15] text-[#18181B] shadow-xs"
                        : "text-zinc-500 hover:text-[#18181B]"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <DropdownMenuSeparator className="my-1" />

          <DropdownMenuItem
            onClick={() => navigate("/security")}
            className="flex items-center gap-2 text-xs p-2 rounded-xl cursor-pointer font-medium"
          >
            <Shield className="w-4 h-4 text-muted-foreground" />
            <span>Account Security</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={handleSignOut}
            className="flex items-center gap-2 text-xs text-destructive hover:bg-destructive/10 p-2 rounded-xl cursor-pointer font-medium"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <EmployerSetupModal
        open={showEmployerSetup}
        onOpenChange={setShowEmployerSetup}
        onComplete={(updatedUser) => {
          setUser(updatedUser);
          navigate("/dashboard/recruiter");
        }}
      />
    </>
  );
}
