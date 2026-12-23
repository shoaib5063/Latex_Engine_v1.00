"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Undo2,
  Redo2,
  GitCompare,
  FileDiff,
  FilePlus2,
  FileMinus2,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { FileChange, PromptChangeSet } from "@/lib/types";

interface ReviewChangesModalProps {
  open: boolean;
  changeSets: PromptChangeSet[];
  initialChangeSetId: string | null;
  reverting: boolean;
  onUndoOrRedo: (changeSetId: string, filePath?: string, action?: "undo" | "redo") => Promise<void>;
  onJumpToFileLine: (file: string, line: number) => void;
  onClose: () => void;
}

function StatusBadge({ status }: { status: FileChange["status"] }) {
  if (status === "added") {
    return (
      <span className="flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
        <FilePlus2 className="h-3 w-3" /> A
      </span>
    );
  }
  if (status === "deleted") {
    return (
      <span className="flex items-center gap-0.5 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-300">
        <FileMinus2 className="h-3 w-3" /> D
      </span>
    );
  }
  return (
    <span className="flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
      <FileDiff className="h-3 w-3" /> M
    </span>
  );
}

export default function ReviewChangesModal({
  open,
  changeSets,
  initialChangeSetId,
  reverting,
  onUndoOrRedo,
  onJumpToFileLine,
  onClose,
}: ReviewChangesModalProps) {
  const [selectedSetId, setSelectedSetId] = useState<string | null>(initialChangeSetId);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const targetId = initialChangeSetId || changeSets[0]?.id || null;
    setSelectedSetId(targetId);
    const cs = changeSets.find((c) => c.id === targetId) || changeSets[0];
    setSelectedFilePath(cs?.files[0]?.path || null);
  }, [open, initialChangeSetId, changeSets]);

  if (!open) return null;

  const activeSet = changeSets.find((c) => c.id === selectedSetId) || changeSets[0] || null;
  const activeFile =
    activeSet?.files.find((f) => f.path === selectedFilePath) || activeSet?.files[0] || null;

  const totalAdds = activeSet?.files.reduce((s, f) => s + f.additions, 0) ?? 0;
  const totalDels = activeSet?.files.reduce((s, f) => s + f.deletions, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex h-[84vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-[#2a2f3d] bg-[#13161e] shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <GitCompare className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Review Changes</h2>
            {activeSet && (
              <span className="rounded bg-[#1e222d] px-2 py-0.5 text-[11px] text-gray-300">
                {activeSet.files.length} file{activeSet.files.length === 1 ? "" : "s"} •{" "}
                <span className="text-emerald-400">+{totalAdds}</span>{" "}
                <span className="text-red-400">-{totalDels}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeSet && (
              <button
                disabled={reverting}
                onClick={() =>
                  void onUndoOrRedo(activeSet.id, undefined, activeSet.reverted ? "redo" : "undo")
                }
                className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium text-white disabled:opacity-50 ${
                  activeSet.reverted
                    ? "bg-indigo-600 hover:bg-indigo-500"
                    : "bg-red-600 hover:bg-red-500"
                }`}
              >
                {activeSet.reverted ? (
                  <>
                    <Redo2 className="h-3.5 w-3.5" />
                    <span>Re-apply All Changes</span>
                  </>
                ) : (
                  <>
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Undo All Changes</span>
                  </>
                )}
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {changeSets.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-gray-400">
            <CheckCircle2 className="h-8 w-8 text-gray-600" />
            <p>No AI file edits recorded for this project yet.</p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Left Sidebar: Prompt History + Files in Prompt */}
            <div className="flex w-72 shrink-0 flex-col border-r border-[#2a2f3d] bg-[#11141b]">
              <div className="border-b border-[#2a2f3d] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                AI Edit Prompts ({changeSets.length})
              </div>
              <div className="max-h-48 overflow-y-auto border-b border-[#2a2f3d] p-1.5 space-y-1">
                {changeSets.map((cs) => {
                  const isSel = cs.id === activeSet?.id;
                  return (
                    <button
                      key={cs.id}
                      onClick={() => {
                        setSelectedSetId(cs.id);
                        setSelectedFilePath(cs.files[0]?.path || null);
                      }}
                      className={`w-full rounded px-2 py-1.5 text-left text-xs transition-colors ${
                        isSel
                          ? "bg-indigo-600/20 border border-indigo-500/40 text-white"
                          : "text-gray-300 hover:bg-[#1a1e29]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-medium">{cs.prompt}</span>
                        {cs.reverted && (
                          <span className="shrink-0 rounded bg-gray-700/70 px-1 text-[10px] text-gray-300">
                            Undone
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10px] text-gray-500">
                        {new Date(cs.timestamp).toLocaleTimeString()} • {cs.files.length} file
                        {cs.files.length === 1 ? "" : "s"}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border-b border-[#2a2f3d] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Changed Files
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                {activeSet?.files.map((fc) => {
                  const isSel = fc.path === activeFile?.path;
                  return (
                    <button
                      key={fc.path}
                      onClick={() => setSelectedFilePath(fc.path)}
                      className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${
                        isSel
                          ? "bg-[#222736] text-white"
                          : "text-gray-300 hover:bg-[#1a1e29]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <StatusBadge status={fc.status} />
                        <span className={`truncate font-mono text-[11px] ${fc.reverted ? "line-through opacity-60" : ""}`}>
                          {fc.path}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px]">
                        <span className="text-emerald-400">+{fc.additions}</span>{" "}
                        <span className="text-red-400">-{fc.deletions}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Pane: Line-by-line Unified Diff */}
            <div className="flex min-w-0 flex-1 flex-col bg-[#0f1117]">
              {activeSet && activeFile ? (
                <>
                  <div className="flex items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-4 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusBadge status={activeFile.status} />
                      <span className="truncate font-mono font-medium text-gray-100">
                        {activeFile.path}
                      </span>
                      {activeFile.reverted && (
                        <span className="rounded bg-gray-700/70 px-1.5 py-0.5 text-[10px] text-gray-300">
                          Reverted
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {activeFile.status !== "deleted" && !activeFile.reverted && (
                        <button
                          onClick={() => {
                            const firstChanged =
                              activeFile.hunks[0]?.lines.find((l) => l.newLine !== null)?.newLine ||
                              1;
                            onJumpToFileLine(activeFile.path, firstChanged);
                            onClose();
                          }}
                          className="flex items-center gap-1 rounded border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-[11px] text-gray-200 hover:bg-[#2a2f3d]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Open in Editor</span>
                        </button>
                      )}
                      <button
                        disabled={reverting}
                        onClick={() =>
                          void onUndoOrRedo(
                            activeSet.id,
                            activeFile.path,
                            activeFile.reverted ? "redo" : "undo"
                          )
                        }
                        className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-50 ${
                          activeFile.reverted
                            ? "bg-indigo-600 hover:bg-indigo-500"
                            : "bg-red-600/90 hover:bg-red-500"
                        }`}
                      >
                        {activeFile.reverted ? (
                          <>
                            <Redo2 className="h-3 w-3" />
                            <span>Re-apply File</span>
                          </>
                        ) : (
                          <>
                            <Undo2 className="h-3 w-3" />
                            <span>Undo File</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto font-mono text-[12px] leading-5">
                    {activeFile.hunks.length === 0 ? (
                      <div className="p-4 text-xs text-gray-400">
                        No textual line differences recorded.
                      </div>
                    ) : (
                      activeFile.hunks.map((hunk, hIdx) => (
                        <div key={hIdx} className="border-b border-[#1e222d]">
                          <div className="bg-[#161b26] px-4 py-1 text-[11px] text-indigo-300">
                            @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
                          </div>
                          {hunk.lines.map((line, lIdx) => {
                            const bg =
                              line.type === "add"
                                ? "bg-emerald-500/12 text-emerald-100"
                                : line.type === "del"
                                  ? "bg-red-500/15 text-red-200"
                                  : "text-gray-300";
                            const marker =
                              line.type === "add" ? "+" : line.type === "del" ? "-" : " ";
                            const jumpLine = line.newLine ?? line.oldLine;
                            return (
                              <div
                                key={lIdx}
                                onClick={() => {
                                  if (jumpLine && !activeFile.reverted && activeFile.status !== "deleted") {
                                    onJumpToFileLine(activeFile.path, jumpLine);
                                    onClose();
                                  }
                                }}
                                className={`flex select-text hover:brightness-110 ${
                                  jumpLine && !activeFile.reverted ? "cursor-pointer" : ""
                                } ${bg}`}
                              >
                                <span className="w-11 shrink-0 select-none border-r border-[#242938] px-2 text-right text-[11px] text-gray-500">
                                  {line.oldLine ?? ""}
                                </span>
                                <span className="w-11 shrink-0 select-none border-r border-[#242938] px-2 text-right text-[11px] text-gray-500">
                                  {line.newLine ?? ""}
                                </span>
                                <span className="w-6 shrink-0 select-none text-center font-bold opacity-80">
                                  {marker}
                                </span>
                                <span className="whitespace-pre pr-4">{line.content}</span>
                              </div>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
