"use client";

import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, ChevronRight } from "lucide-react";

const ACTION_COLORS: Record<string, string> = {
  EVIDENCE_UPLOADED: "bg-blue-100 text-blue-800",
  EVIDENCE_STATUS_CHANGED: "bg-purple-100 text-purple-800",
  EVIDENCE_DELETED: "bg-red-100 text-red-800",
  TAG_AI_ASSIGNED: "bg-cyan-100 text-cyan-800",
  TAG_ACCEPTED: "bg-green-100 text-green-800",
  TAG_REJECTED: "bg-red-100 text-red-800",
  TAG_OVERRIDDEN: "bg-orange-100 text-orange-800",
  USER_CREATED: "bg-emerald-100 text-emerald-800",
  USER_ROLE_CHANGED: "bg-amber-100 text-amber-800",
  USER_DEACTIVATED: "bg-slate-100 text-slate-800",
  SYSTEM_CREATED: "bg-lime-100 text-lime-800",
  SYSTEM_UPDATED: "bg-yellow-100 text-yellow-800",
  SYSTEM_DELETED: "bg-red-100 text-red-800",
};

interface AuditEntry {
  id: string;
  action: string;
  meta: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
  evidence: { id: string; filename: string } | null;
}

export function AuditTrailClient() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [search, setSearch] = useState(""); // filters by evidenceId (simplistic)

  const LIMIT = 50;

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(LIMIT),
        ...(actionFilter !== "ALL" && { action: actionFilter }),
        ...(search && { evidenceId: search }),
      });
      const res = await fetch(`/api/v1/audit?${params}`);
      if (!res.ok) return;
      const json = await res.json();
      setEntries(json.data);
      setTotal(json.total);
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, search]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const totalPages = Math.ceil(total / LIMIT);

  const ALL_ACTIONS = [
    "EVIDENCE_UPLOADED", "EVIDENCE_STATUS_CHANGED", "EVIDENCE_DELETED",
    "TAG_AI_ASSIGNED", "TAG_ACCEPTED", "TAG_REJECTED",
    "USER_CREATED", "USER_ROLE_CHANGED", "USER_DEACTIVATED",
    "SYSTEM_CREATED", "SYSTEM_UPDATED", "SYSTEM_DELETED",
  ];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <Select value={actionFilter} onValueChange={(v: string | null) => { setActionFilter(v ?? actionFilter); setPage(1); }}>
          <SelectTrigger className="h-8 w-[220px] text-sm">
            <SelectValue placeholder="All actions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All actions</SelectItem>
            {ALL_ACTIONS.map((a) => (
              <SelectItem key={a} value={a} className="text-xs">{a.replace(/_/g, " ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder="Filter by Evidence ID…"
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setSearch(e.target.value); setPage(1); }}
          className="h-8 text-sm max-w-[220px]"
        />
        <span className="text-xs text-muted-foreground ml-auto">{total} entries</span>
      </div>

      {/* Entries list */}
      <div className="rounded-md border divide-y">
        {loading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="p-3 flex items-center gap-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-24 ml-auto" />
            </div>
          ))
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No audit entries found.
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="p-3 flex items-start gap-3 hover:bg-muted/30 text-sm">
              <Badge
                variant="secondary"
                className={`${ACTION_COLORS[entry.action] ?? "bg-gray-100 text-gray-800"} font-mono text-[10px] shrink-0 mt-0.5`}
              >
                {entry.action.replace(/_/g, " ")}
              </Badge>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {entry.user && (
                    <span className="font-medium">{entry.user.name}</span>
                  )}
                  {entry.evidence && (
                    <a
                      href={`/evidence/${entry.evidence.id}`}
                      className="text-muted-foreground hover:underline truncate max-w-[200px]"
                    >
                      {entry.evidence.filename}
                    </a>
                  )}
                </div>
                {Object.keys(entry.meta).length > 0 && (
                  <p className="text-xs text-muted-foreground mt-0.5 font-mono truncate">
                    {JSON.stringify(entry.meta).slice(0, 120)}
                  </p>
                )}
              </div>
              <time
                className="text-xs text-muted-foreground shrink-0"
                dateTime={entry.createdAt}
              >
                {format(new Date(entry.createdAt), "MMM d HH:mm:ss")}
              </time>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" className="h-7 w-7"
              disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" size="icon" className="h-7 w-7"
              disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
