"use client";

import React, { useState } from "react";
import { AlertCircle, AlertTriangle, Sparkles, X, Terminal } from "lucide-react";
import { CompileResult } from "@/lib/types";

interface CompileLogsProps {
  result: CompileResult | null;
  onJumpToLine: (file: string, line: number) => void;
  onAskAiToFix: () => void;
  onClose: () => void;
}

export default function CompileLogs({
  result,
  onJumpToLine,
  onAskAiToFix,
  onClose,
}: CompileLogsProps) {
  const [tab, setTab] = useState<"diagnostics" | "raw">("diagnostics");

  const errors = result?.diagnostics.filter((d) => d.severity === "error") ?? [];
  const warnings = result?.diagnostics.filter((d) => d.severity === "warning") ?? [];

  return (
    <div className="flex h-52 shrink-0 flex-col border-t border-[#2a2f3d] bg-[#12151d]">
      <div className="flex items-center justify-between border-b border-[#2a2f3d] px-3 py-1.5">
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-gray-200">
            <Terminal className="h-3.5 w-3.5 text-gray-400" />
            <span>Compiler Output</span>
          </div>

          <button
            onClick={() => setTab("diagnostics")}
            className={`rounded px-2 py-0.5 ${
              tab === "diagnostics"
                ? "bg-[#242938] text-white"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Diagnostics ({errors.length} err, {warnings.length} warn)
          </button>

          <button
            onClick={() => setTab("raw")}
            className={`rounded px-2 py-0.5 ${
              tab === "raw"
                ? "bg-[#242938] text-white"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Raw Log
          </button>
        </div>

        <div className="flex items-center gap-2">
          {result && (!result.success || errors.length > 0) && (
            <button
              onClick={onAskAiToFix}
              className="flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-0.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Sparkles className="h-3 w-3" />
              <span>Fix with Antigravity</span>
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 text-xs">
        {!result ? (
          <div className="p-2 text-gray-500">Run Recompile to inspect compiler logs.</div>
        ) : tab === "raw" ? (
          <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-gray-300">
            {result.log || "(empty log)"}
          </pre>
        ) : result.diagnostics.length === 0 ? (
          <div className="p-2 text-emerald-400">
            Build succeeded cleanly with zero warnings or errors ({(result.durationMs / 1000).toFixed(2)}s via {result.engine}).
          </div>
        ) : (
          <div className="space-y-1">
            {result.diagnostics.map((d, idx) => (
              <div
                key={`${d.file}-${d.line}-${idx}`}
                onClick={() => d.line && onJumpToLine(d.file, d.line)}
                className={`flex items-start gap-2 rounded border px-2.5 py-1.5 ${
                  d.line ? "cursor-pointer hover:brightness-110" : ""
                } ${
                  d.severity === "error"
                    ? "border-red-500/30 bg-red-500/10 text-red-200"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-200"
                }`}
              >
                {d.severity === "error" ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-mono text-[11px] opacity-80">
                    <span>{d.file}</span>
                    {d.line !== null && <span>Line {d.line}</span>}
                  </div>
                  <div className="mt-0.5 break-words">{d.message}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
