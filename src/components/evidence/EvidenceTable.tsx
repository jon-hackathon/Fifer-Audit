"use client";

// src/components/evidence/EvidenceTable.tsx
// Filterable, sortable evidence dashboard table using TanStack Table

import { useState, useEffect, useCallback } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  ColumnDef,
  SortingState,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "./StatusBadge";
import { TagBadge } from "./TagBadge";
import { EvidenceStatus, NistFamily, TagStatus } from "@prisma/client";
import { format } from "date-fns";
import { ArrowUpDown, Download, Eye, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

interface EvidenceRow {
  id: string;
  filename: string;
  status: EvidenceStatus;
  system: { id: string; name: string };
  uploadedBy: { id: string; name: string; email: string };
  tags: Array<{
    id: string;
    family: NistFamily;
    controlIds: string[];
    confidence: number;
    rationale: string;
    status: TagStatus;
  }>;
  uploadedAt: string;
  sizeBytes: number;
}

const NIST_FAMILIES: NistFamily[] = [
  "AC", "AU", "AT", "CM", "CP", "IA", "IR", "MA", "MP", "PE",
  "PL", "PM", "PS", "PT", "RA", "CA", "SC", "SI", "SA", "SR",
];

const columns: ColumnDef<EvidenceRow>[] = [
  {
    accessorKey: "filename",
    header: ({ column }) => (
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3 h-8"
        onClick={() => column.toggleSorting()}
      >
        File <ArrowUpDown className="ml-2 h-3 w-3" />
      </Button>
    ),
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className="font-medium text-sm truncate max-w-[200px]" title={row.original.filename}>
          {row.original.filename}
        </p>
        <p className="text-xs text-muted-foreground">{row.original.system.name}</p>
      </div>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    id: "tags",
    header: "Control Families",
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-1 max-w-[200px]">
        {row.original.tags.length === 0 ? (
          <span className="text-xs text-muted-foreground italic">—</span>
        ) : (
          row.original.tags.map((tag) => (
            <TagBadge
              key={tag.id}
              family={tag.family}
              status={tag.status}
              controlIds={tag.controlIds}
            />
          ))
        )}
      </div>
    ),
  },
  {
    accessorKey: "uploadedBy",
    header: "Uploader",
    cell: ({ row }) => (
      <span className="text-sm">{row.original.uploadedBy.name}</span>
    ),
  },
  {
    accessorKey: "uploadedAt",
    header: ({ column }) => (
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3 h-8"
        onClick={() => column.toggleSorting()}
      >
        Uploaded <ArrowUpDown className="ml-2 h-3 w-3" />
      </Button>
    ),
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {format(new Date(row.original.uploadedAt), "MMM d, yyyy")}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <div className="flex items-center gap-1">
        <Link
          href={`/evidence/${row.original.id}`}
          aria-label="View evidence"
          className="inline-flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted transition-colors"
        >
          <Eye className="h-3.5 w-3.5" />
        </Link>
        <a
          href={`/api/v1/evidence/${row.original.id}/download`}
          download={row.original.filename}
          aria-label="Download evidence"
          className="inline-flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
        </a>
      </div>
    ),
  },
];

interface EvidenceTableProps {
  systemId?: string;
}

export function EvidenceTable({ systemId }: EvidenceTableProps) {
  const [data, setData] = useState<EvidenceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [familyFilter, setFamilyFilter] = useState<string>("ALL");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "uploadedAt", desc: true },
  ]);

  const LIMIT = 20;

  const fetchEvidence = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(LIMIT),
        ...(systemId && { systemId }),
        ...(search && { search }),
        ...(statusFilter !== "ALL" && { status: statusFilter }),
        ...(familyFilter !== "ALL" && { family: familyFilter }),
        ...(sorting[0] && {
          sortField: sorting[0].id === "uploadedAt" ? "uploadedAt" : "filename",
          sortDir: sorting[0].desc ? "desc" : "asc",
        }),
      });

      const res = await fetch(`/api/v1/evidence?${params}`);
      if (!res.ok) return;
      const json = await res.json();
      setData(json.data);
      setTotal(json.total);
    } finally {
      setLoading(false);
    }
  }, [page, systemId, search, statusFilter, familyFilter, sorting]);

  useEffect(() => {
    fetchEvidence();
    // Auto-refresh every 10 seconds to pick up tagging completions
    const interval = setInterval(fetchEvidence, 10000);
    return () => clearInterval(interval);
  }, [fetchEvidence]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <Input
          placeholder="Search by filename…"
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setSearch(e.target.value); setPage(1); }}
          className="max-w-[220px] h-8 text-sm"
          aria-label="Search evidence"
        />

        <Select
          value={statusFilter}
          onValueChange={(v: string | null) => { setStatusFilter(v ?? "ALL"); setPage(1); }}
        >
          <SelectTrigger className="h-8 w-[160px] text-sm" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {(["PENDING", "PROCESSING", "TAGGED", "ACCEPTED", "REJECTED"] as EvidenceStatus[]).map((s) => (
              <SelectItem key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={familyFilter}
          onValueChange={(v: string | null) => { setFamilyFilter(v ?? "ALL"); setPage(1); }}
        >
          <SelectTrigger className="h-8 w-[160px] text-sm" aria-label="Filter by NIST family">
            <SelectValue placeholder="All families" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All families</SelectItem>
            {NIST_FAMILIES.map((f) => (
              <SelectItem key={f} value={f}>{f}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="text-xs text-muted-foreground ml-auto">
          {total} item{total !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((_, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                  No evidence found
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-muted/50">
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
