import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CheckCheck,
  Briefcase,
  Users,
  PhoneCall,
  MapPin,
  Info,
  Trash2,
  ExternalLink,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover.js";
import { Button } from "./ui/button.js";
import { Badge } from "./ui/badge.js";
import {
  notificationsApi,
  type ApiNotification,
  type NotificationType,
} from "../api/notifications.js";
import { getToken } from "@/lib/api";

function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));

  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case "application_status":
      return <Briefcase className="w-4 h-4 text-emerald-600" />;
    case "new_applicant":
      return <Users className="w-4 h-4 text-blue-600" />;
    case "contact_request":
      return <PhoneCall className="w-4 h-4 text-amber-600" />;
    case "job_alert":
      return <MapPin className="w-4 h-4 text-purple-600" />;
    case "system":
    default:
      return <Info className="w-4 h-4 text-primary" />;
  }
}

function getNotificationBg(type: NotificationType) {
  switch (type) {
    case "application_status":
      return "bg-emerald-50 border-emerald-100";
    case "new_applicant":
      return "bg-blue-50 border-blue-100";
    case "contact_request":
      return "bg-amber-50 border-amber-100";
    case "job_alert":
      return "bg-purple-50 border-purple-100";
    case "system":
    default:
      return "bg-primary/10 border-primary/20";
  }
}

export function NotificationBell({ className = "" }: { className?: string }) {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [hasNewPulse, setHasNewPulse] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await notificationsApi.list({ limit: 30 });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore fetch errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Subscribe to real-time notifications via SSE
  useEffect(() => {
    const token = getToken();
    if (!token) return;

    let src: EventSource | null = null;
    try {
      src = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      src.addEventListener("notification", (e: MessageEvent) => {
        try {
          const newNotif = JSON.parse(e.data) as ApiNotification;
          setNotifications((prev) => [newNotif, ...prev.filter((n) => n._id !== newNotif._id)]);
          setUnreadCount((c) => c + 1);
          setHasNewPulse(true);
          setTimeout(() => setHasNewPulse(false), 2000);
        } catch {
          // ignore parsing error
        }
      });
    } catch {
      // EventSource not supported
    }

    return () => {
      src?.close();
    };
  }, []);

  const handleMarkAsRead = async (id: string, link?: string) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      if (link) {
        setOpen(false);
        navigate(link);
      }
    } catch {
      // fallback navigate if link exists
      if (link) {
        setOpen(false);
        navigate(link);
      }
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await notificationsApi.delete(id);
      const target = notifications.find((n) => n._id === id);
      if (target && !target.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      setNotifications((prev) => prev.filter((n) => n._id !== id));
    } catch {
      // ignore
    }
  };

  const displayedNotifications =
    filter === "unread"
      ? notifications.filter((n) => !n.read)
      : notifications;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Notifications"
          className={`relative p-2.5 rounded-xl border border-border/60 hover:bg-slate-100/80 transition-all text-slate-700 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20 ${className}`}
        >
          <motion.div
            animate={hasNewPulse ? { rotate: [0, -15, 15, -10, 10, 0] } : {}}
            transition={{ duration: 0.5 }}
          >
            <Bell className="w-5 h-5" />
          </motion.div>

          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-white shadow-xs"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </motion.span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[360px] sm:w-[420px] p-0 rounded-2xl shadow-2xl border-border/80 bg-white overflow-hidden z-50"
      >
        {/* Header */}
        <div className="p-4 border-b border-border/40 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base text-slate-900">Notifications</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-xs px-2 py-0.5 rounded-full font-bold bg-primary/10 text-primary border-primary/20">
                {unreadCount} unread
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllRead}
              className="h-8 text-xs font-semibold gap-1 text-slate-600 hover:text-primary hover:bg-primary/10 rounded-lg"
            >
              <CheckCheck className="w-3.5 h-3.5 text-primary" /> Mark all read
            </Button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex border-b border-border/40 px-4 pt-2 gap-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`pb-2.5 transition-colors relative ${
              filter === "all"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-slate-800"
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`pb-2.5 transition-colors relative ${
              filter === "unread"
                ? "text-primary border-b-2 border-primary"
                : "text-muted-foreground hover:text-slate-800"
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {/* List Content */}
        <div className="max-h-[380px] overflow-y-auto divide-y divide-border/30">
          {loading && notifications.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Loading notifications...
            </div>
          ) : displayedNotifications.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Bell className="w-6 h-6 stroke-[1.5]" />
              </div>
              <p className="font-semibold text-sm text-slate-800 mb-1">
                {filter === "unread" ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                {filter === "unread"
                  ? "You've read all your recent notifications."
                  : "We'll notify you when an employer responds or a job matches your profile."}
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {displayedNotifications.map((notif) => (
                <motion.div
                  key={notif._id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  onClick={() => handleMarkAsRead(notif._id, notif.link)}
                  className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer group hover:bg-slate-50 relative ${
                    !notif.read ? "bg-amber-50/20" : ""
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 mt-0.5 ${getNotificationBg(
                      notif.type
                    )}`}
                  >
                    {getNotificationIcon(notif.type)}
                  </div>

                  <div className="flex-1 min-w-0 pr-6">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="font-bold text-xs text-slate-900 truncate">
                        {notif.title}
                      </span>
                      {!notif.read && (
                        <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {notif.message}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground font-medium">
                      <span>{timeAgo(notif.createdAt)}</span>
                      {notif.link && (
                        <span className="inline-flex items-center gap-0.5 text-primary hover:underline">
                          View <ExternalLink className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="absolute top-3.5 right-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={(e) => handleDelete(e, notif._id)}
                      className="p-1 text-slate-400 hover:text-red-500 rounded-md hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="p-2.5 border-t border-border/40 bg-slate-50/80 text-center">
            <span className="text-[11px] font-medium text-muted-foreground">
              Real-time updates enabled
            </span>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
export default NotificationBell;
