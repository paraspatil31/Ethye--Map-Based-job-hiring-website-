import React from "react";

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  const config: Record<string, { bg: string; text: string; border: string }> = {
    clean: { bg: "bg-emerald-500/10", text: "text-emerald-400", border: "border-emerald-500/20" },
    active: { bg: "bg-emerald-500/10", text: "text-emerald-400", border: "border-emerald-500/20" },
    flagged: { bg: "bg-amber-500/10", text: "text-amber-400", border: "border-amber-500/20" },
    under_review: { bg: "bg-sky-500/10", text: "text-sky-400", border: "border-sky-500/20" },
    actioned: { bg: "bg-rose-500/10", text: "text-rose-400", border: "border-rose-500/20" },
    removed: { bg: "bg-rose-500/10", text: "text-rose-400", border: "border-rose-500/20" },
    paused: { bg: "bg-slate-500/10", text: "text-slate-400", border: "border-slate-500/20" },
    open: { bg: "bg-blue-500/10", text: "text-blue-400", border: "border-blue-500/20" },
    reviewed: { bg: "bg-indigo-500/10", text: "text-indigo-400", border: "border-indigo-500/20" },
    dismissed: { bg: "bg-slate-500/10", text: "text-slate-400", border: "border-slate-500/20" },
    suspended: { bg: "bg-orange-500/10", text: "text-orange-400", border: "border-orange-500/20" },
    banned: { bg: "bg-red-500/15", text: "text-red-400", border: "border-red-500/30" },
  };

  const style = config[normalized] || {
    bg: "bg-slate-800",
    text: "text-slate-300",
    border: "border-slate-700",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border font-mono tracking-tight ${style.bg} ${style.text} ${style.border}`}
    >
      {status}
    </span>
  );
}
