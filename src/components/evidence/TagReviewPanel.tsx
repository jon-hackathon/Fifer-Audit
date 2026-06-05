"use client";

// src/components/evidence/TagReviewPanel.tsx
// Renders AI-suggested tags with accept/reject buttons

import { useState } from "react";
import { NistFamily, TagStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { TagBadge } from "./TagBadge";
import { CheckCircle, XCircle, ChevronDown, ChevronRight } from "lucide-react";

interface Tag {
  id: string;
  family: NistFamily;
  controlIds: string[];
  confidence: number;
  rationale: string;
  status: TagStatus;
}

interface TagReviewPanelProps {
  evidenceId: string;
  tags: Tag[];
  canReview: boolean;
  onTagUpdated?: (tagId: string, newStatus: TagStatus) => void;
}

export function TagReviewPanel({
  evidenceId,
  tags,
  canReview,
  onTagUpdated,
}: TagReviewPanelProps) {
  const [loadingTag, setLoadingTag] = useState<string | null>(null);
  const [expandedTag, setExpandedTag] = useState<string | null>(null);

  const handleTagAction = async (tagId: string, action: "ACCEPT" | "REJECT") => {
    setLoadingTag(tagId);
    try {
      const res = await fetch(`/api/v1/evidence/${evidenceId}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tagId, action }),
      });
      if (!res.ok) {
        const err = await res.json();
        console.error("Tag action failed:", err);
        return;
      }
      const data = await res.json();
      onTagUpdated?.(tagId, data.status);
    } finally {
      setLoadingTag(null);
    }
  };

  if (tags.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        No AI tags generated yet.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {tags.map((tag) => (
        <div
          key={tag.id}
          className="border rounded-lg p-3 bg-card"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <TagBadge family={tag.family} status={tag.status} controlIds={tag.controlIds} />
              <span className="text-xs text-muted-foreground font-mono truncate">
                {tag.controlIds.join(", ")}
              </span>
              <span
                className="text-xs text-muted-foreground"
                title="AI confidence score"
              >
                {Math.round(tag.confidence * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                onClick={() => setExpandedTag(expandedTag === tag.id ? null : tag.id)}
                aria-label="Toggle rationale"
              >
                {expandedTag === tag.id ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </Button>

              {canReview && tag.status !== "ACCEPTED" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                  onClick={() => handleTagAction(tag.id, "ACCEPT")}
                  disabled={loadingTag === tag.id}
                  aria-label={`Accept ${tag.family} tag`}
                >
                  <CheckCircle className="h-4 w-4" />
                </Button>
              )}

              {canReview && tag.status !== "REJECTED" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                  onClick={() => handleTagAction(tag.id, "REJECT")}
                  disabled={loadingTag === tag.id}
                  aria-label={`Reject ${tag.family} tag`}
                >
                  <XCircle className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {expandedTag === tag.id && (
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed border-t pt-2">
              {tag.rationale}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
