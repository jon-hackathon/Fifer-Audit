// src/components/evidence/StatusBadge.tsx

import { Badge } from "@/components/ui/badge";
import { EvidenceStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";

const STATUS_CONFIG: Record<
  EvidenceStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className?: string; showSpinner?: boolean }
> = {
  PENDING: {
    label: "Pending",
    variant: "secondary",
    className: "bg-yellow-100 text-yellow-800 hover:bg-yellow-100",
  },
  PROCESSING: {
    label: "Processing",
    variant: "secondary",
    className: "bg-blue-100 text-blue-800 hover:bg-blue-100",
    showSpinner: true,
  },
  TAGGED: {
    label: "Tagged",
    variant: "secondary",
    className: "bg-purple-100 text-purple-800 hover:bg-purple-100",
  },
  ACCEPTED: {
    label: "Accepted",
    variant: "default",
    className: "bg-green-100 text-green-800 hover:bg-green-100",
  },
  REJECTED: {
    label: "Rejected",
    variant: "destructive",
    className: "bg-red-100 text-red-800 hover:bg-red-100",
  },
};

interface StatusBadgeProps {
  status: EvidenceStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  return (
    <Badge
      variant={config.variant}
      className={`${config.className ?? ""} ${className ?? ""} gap-1`}
      aria-label={`Evidence status: ${config.label}`}
    >
      {config.showSpinner && (
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
      )}
      {config.label}
    </Badge>
  );
}
