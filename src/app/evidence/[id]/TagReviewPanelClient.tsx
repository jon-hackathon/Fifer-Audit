"use client";

// Thin client wrapper for TagReviewPanel — manages local tag state updates

import { useState } from "react";
import { NistFamily, TagStatus } from "@prisma/client";
import { TagReviewPanel } from "@/components/evidence/TagReviewPanel";

interface Tag {
  id: string;
  family: NistFamily;
  controlIds: string[];
  confidence: number;
  rationale: string;
  status: TagStatus;
}

export function TagReviewPanelClient({
  evidenceId,
  initialTags,
  canReview,
}: {
  evidenceId: string;
  initialTags: Tag[];
  canReview: boolean;
}) {
  const [tags, setTags] = useState<Tag[]>(initialTags);

  const handleTagUpdated = (tagId: string, newStatus: TagStatus) => {
    setTags((prev) =>
      prev.map((t) => (t.id === tagId ? { ...t, status: newStatus } : t))
    );
  };

  return (
    <TagReviewPanel
      evidenceId={evidenceId}
      tags={tags}
      canReview={canReview}
      onTagUpdated={handleTagUpdated}
    />
  );
}
