"use client";

// src/components/evidence/EvidenceUploadZone.tsx
// Drag-and-drop file upload zone with progress and validation feedback

import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const ACCEPTED_TYPES = {
  "application/pdf": [".pdf"],
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "text/csv": [".csv"],
};

interface UploadResult {
  evidenceId: string;
  jobId: string;
  filename: string;
}

interface EvidenceUploadZoneProps {
  systemId: string;
  onUploadComplete?: (result: UploadResult) => void;
}

type UploadState =
  | { type: "idle" }
  | { type: "uploading"; progress: number; filename: string }
  | { type: "success"; result: UploadResult }
  | { type: "error"; message: string };

export function EvidenceUploadZone({
  systemId,
  onUploadComplete,
}: EvidenceUploadZoneProps) {
  const [state, setState] = useState<UploadState>({ type: "idle" });

  const uploadFile = useCallback(
    async (file: File) => {
      setState({ type: "uploading", progress: 10, filename: file.name });

      const formData = new FormData();
      formData.append("file", file);
      formData.append("systemId", systemId);

      try {
        setState({ type: "uploading", progress: 40, filename: file.name });

        const res = await fetch("/api/v1/upload", {
          method: "POST",
          body: formData,
        });

        setState({ type: "uploading", progress: 90, filename: file.name });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.message ?? "Upload failed");
        }

        const data: UploadResult = await res.json();
        setState({ type: "success", result: data });
        onUploadComplete?.(data);
      } catch (err) {
        setState({
          type: "error",
          message: err instanceof Error ? err.message : "Upload failed",
        });
      }
    },
    [systemId, onUploadComplete]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles[0]) {
        uploadFile(acceptedFiles[0]);
      }
    },
    [uploadFile]
  );

  const { getRootProps, getInputProps, isDragActive, fileRejections } =
    useDropzone({
      onDrop,
      maxFiles: 1,
      maxSize: MAX_SIZE,
      accept: ACCEPTED_TYPES,
      disabled: state.type === "uploading",
    });

  const reset = () => setState({ type: "idle" });

  return (
    <div className="space-y-3">
      {state.type === "success" ? (
        <div className="border-2 border-green-200 rounded-lg p-6 bg-green-50 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-green-600 mx-auto" />
          <p className="text-sm font-medium text-green-800">
            {state.result.filename} uploaded successfully
          </p>
          <p className="text-xs text-green-600">
            AI tagging has started in the background. Refresh to see results.
          </p>
          <Button variant="outline" size="sm" onClick={reset}>
            Upload another
          </Button>
        </div>
      ) : (
        <div
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
            isDragActive
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-primary/50",
            state.type === "uploading" && "cursor-not-allowed opacity-60"
          )}
        >
          <input {...getInputProps()} aria-label="Upload evidence file" />

          {state.type === "uploading" ? (
            <div className="space-y-3">
              <FileText className="h-8 w-8 text-muted-foreground mx-auto animate-pulse" />
              <p className="text-sm font-medium">{state.filename}</p>
              <Progress value={state.progress} className="max-w-xs mx-auto" />
              <p className="text-xs text-muted-foreground">Uploading…</p>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
              <p className="text-sm font-medium">
                {isDragActive ? "Drop the file here" : "Drag & drop or click to upload"}
              </p>
              <p className="text-xs text-muted-foreground">
                PDF, PNG, JPG, CSV — up to 10MB
              </p>
            </div>
          )}
        </div>
      )}

      {state.type === "error" && (
        <div className="flex items-center gap-2 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{state.message}</span>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-6 text-red-700"
            onClick={reset}
          >
            Try again
          </Button>
        </div>
      )}

      {fileRejections.length > 0 && (
        <div className="flex items-center gap-2 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{fileRejections[0]?.errors[0]?.message}</span>
        </div>
      )}
    </div>
  );
}
