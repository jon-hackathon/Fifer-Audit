"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Server, FileText } from "lucide-react";

interface System {
  id: string;
  name: string;
  description: string | null;
  evidenceCount: number;
  createdAt: Date;
}

export function SystemsClient({
  initialSystems,
  canCreate,
}: {
  initialSystems: System[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/v1/systems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() || undefined }),
      });
      if (!res.ok) {
        const err = await res.json();
        setError(err.message ?? "Failed to create system");
        return;
      }
      setOpen(false);
      setName("");
      setDescription("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {initialSystems.length} system{initialSystems.length !== 1 ? "s" : ""}
        </p>
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-1.5" />
                New System
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create System</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4 mt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sys-name">System Name *</Label>
                  <Input
                    id="sys-name"
                    placeholder="e.g. GSS Production"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sys-desc">Description</Label>
                  <Textarea
                    id="sys-desc"
                    placeholder="Brief description of the system under assessment…"
                    value={description}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
                    rows={3}
                  />
                </div>
                {error && (
                  <p className="text-xs text-destructive">{error}</p>
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creating || !name.trim()}>
                    {creating ? "Creating…" : "Create System"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {initialSystems.map((system) => (
          <Link key={system.id} href={`/systems/${system.id}`} className="block group">
            <Card className="h-full hover:border-primary/50 transition-colors">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Server className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  {system.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {system.description && (
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-2">
                    {system.description}
                  </p>
                )}
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FileText className="h-3.5 w-3.5" />
                  {system.evidenceCount} evidence item{system.evidenceCount !== 1 ? "s" : ""}
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}

        {initialSystems.length === 0 && (
          <div className="col-span-3 py-16 text-center text-muted-foreground">
            <Server className="h-8 w-8 mx-auto mb-3 opacity-40" />
            <p className="text-sm">No systems yet.</p>
            {canCreate && (
              <p className="text-xs mt-1">Click &quot;New System&quot; to get started.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
