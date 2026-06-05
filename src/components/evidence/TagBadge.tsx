// src/components/evidence/TagBadge.tsx

import { Badge } from "@/components/ui/badge";
import { NistFamily, TagStatus } from "@prisma/client";

// Each NIST family gets a distinct color for fast visual scanning
const FAMILY_COLORS: Partial<Record<NistFamily, string>> = {
  AC: "bg-blue-100 text-blue-800 border-blue-200",
  AU: "bg-cyan-100 text-cyan-800 border-cyan-200",
  AT: "bg-teal-100 text-teal-800 border-teal-200",
  CM: "bg-indigo-100 text-indigo-800 border-indigo-200",
  CP: "bg-purple-100 text-purple-800 border-purple-200",
  IA: "bg-violet-100 text-violet-800 border-violet-200",
  IR: "bg-red-100 text-red-800 border-red-200",
  MA: "bg-orange-100 text-orange-800 border-orange-200",
  MP: "bg-amber-100 text-amber-800 border-amber-200",
  PE: "bg-yellow-100 text-yellow-800 border-yellow-200",
  PL: "bg-lime-100 text-lime-800 border-lime-200",
  PM: "bg-green-100 text-green-800 border-green-200",
  PS: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PT: "bg-sky-100 text-sky-800 border-sky-200",
  RA: "bg-pink-100 text-pink-800 border-pink-200",
  CA: "bg-rose-100 text-rose-800 border-rose-200",
  SC: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
  SI: "bg-slate-100 text-slate-800 border-slate-200",
  SA: "bg-zinc-100 text-zinc-800 border-zinc-200",
  SR: "bg-stone-100 text-stone-800 border-stone-200",
};

interface TagBadgeProps {
  family: NistFamily;
  status: TagStatus;
  controlIds?: string[];
  className?: string;
}

const STATUS_OVERLAY: Record<TagStatus, string> = {
  AI_SUGGESTED: "opacity-80",
  ACCEPTED: "ring-2 ring-green-500 ring-offset-1",
  REJECTED: "line-through opacity-50",
};

export function TagBadge({ family, status, controlIds, className }: TagBadgeProps) {
  const colorClass = FAMILY_COLORS[family] ?? "bg-gray-100 text-gray-800 border-gray-200";
  const statusClass = STATUS_OVERLAY[status];
  const title = controlIds?.length
    ? `${family}: ${controlIds.join(", ")} — ${status.replace("_", " ")}`
    : `${family} — ${status.replace("_", " ")}`;

  return (
    <Badge
      variant="outline"
      className={`${colorClass} ${statusClass} font-mono text-xs ${className ?? ""}`}
      title={title}
      aria-label={title}
    >
      {family}
    </Badge>
  );
}
