"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EvidenceUploadZone } from "@/components/evidence/EvidenceUploadZone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Upload } from "lucide-react";

export function SystemDetailClient({
  systemId,
  systemName,
}: {
  systemId: string;
  systemName: string;
}) {
  const router = useRouter();
  const [uploadCount, setUploadCount] = useState(0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Upload className="h-4 w-4 text-muted-foreground" />
          Upload Evidence to {systemName}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <EvidenceUploadZone
          systemId={systemId}
          onUploadComplete={() => {
            setUploadCount((c) => c + 1);
            // Refresh server data to show new evidence
            setTimeout(() => router.refresh(), 1000);
          }}
        />
        {uploadCount > 0 && (
          <p className="text-xs text-muted-foreground mt-2">
            {uploadCount} file{uploadCount !== 1 ? "s" : ""} uploaded this session.
            AI tagging runs in the background — refresh to see results.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
