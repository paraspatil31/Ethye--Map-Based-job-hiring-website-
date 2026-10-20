import { useLocation, Link } from "wouter";
import { Home, Compass, Bookmark, Briefcase, User } from "lucide-react";
import { getUser } from "@/lib/api";

interface NavItem {
  label: string;
  href: string;
  icon: typeof Home;
  match: (path: string) => boolean;
}

export function PwaBottomNav() {
  const [location] = useLocation();
  const user = getUser();
  const isRecruiter = user?.activeRole === "recruiter" || user?.role === "recruiter";

  // Hide bottom nav on specific immersive flows (e.g. 5-step post job wizard)
  if (location === "/post-job") {
    return null;
  }

  const navItems: NavItem[] = [
    {
      label: "Home",
      href: "/",
      icon: Home,
      match: (p) => p === "/",
    },
    {
      label: "Explore",
      href: "/explore",
      icon: Compass,
      match: (p) => p === "/explore" || p === "/map" || p === "/jobs/map",
    },
    {
      label: "Saved",
      href: "/saved-jobs",
      icon: Bookmark,
      match: (p) => p === "/saved-jobs",
    },
    {
      label: isRecruiter ? "Dashboard" : "Applied",
      href: isRecruiter ? "/dashboard/recruiter" : "/applied-jobs",
      icon: Briefcase,
      match: (p) =>
        p.startsWith("/applied-jobs") ||
        p.startsWith("/applications") ||
        p.startsWith("/dashboard"),
    },
    {
      label: user ? "Profile" : "Sign In",
      href: user ? "/profile" : "/auth",
      icon: User,
      match: (p) => p === "/profile" || p === "/auth",
    },
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-md border-t border-border/80 px-2 pt-1 pb-[calc(0.35rem+env(safe-area-inset-bottom,0px))] shadow-[0_-2px_10px_rgba(0,0,0,0.06)]"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const isActive = item.match(location);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all duration-200 ${
                isActive
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground active:scale-95"
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? "scale-110 stroke-[2.25]" : "stroke-[1.75]"
                  }`}
                />
                {isActive && (
                  <span className="absolute -bottom-1 w-1 h-1 rounded-full bg-primary" />
                )}
              </div>
              <span className="text-[11px] leading-tight mt-1 tracking-tight">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
