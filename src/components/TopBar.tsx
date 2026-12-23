"use client";

import React from "react";
import {
  Play,
  Loader2,
  FolderPlus,
  Upload,
  Download,
  FileArchive,
  Settings,
  Terminal,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Trash2,
  GitCompare,
  Undo2,
} from "lucide-react";
import {
  CompileResult,
  EnvironmentStatus,
  ProjectMeta,
  PromptChangeSet,
  TexEngineName,
} from "@/lib/types";

interface TopBarProps {
  projects: ProjectMeta[];
  activeProject: ProjectMeta | null;
  envStatus: (EnvironmentStatus & { agyModels?: { id: string; label: string }[] }) | null;
  compiling: boolean;
  autoCompile: boolean;
  lastCompile: CompileResult | null;
  showLogs: boolean;
  showAi: boolean;
  latestActiveChangeSet: PromptChangeSet | null;
  totalChangeSets: number;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onImportZip: () => void;
  onDeleteProject: () => void;
  onChangeEngine: (engine: TexEngineName) => void;
  onCompile: () => void;
  onToggleAutoCompile: () => void;
  onExportZip: () => void;
  onDownloadPdf: () => void;
  onToggleLogs: () => void;
  onToggleAi: () => void;
  onOpenReviewChanges: () => void;
  onQuickUndo: () => void;
  onOpenSettings: () => void;
}

export default function TopBar({
  projects,
  activeProject,
  envStatus,
  compiling,
  autoCompile,
  lastCompile,
  showLogs,
  showAi,
  latestActiveChangeSet,
  totalChangeSets,
  onSelectProject,
  onNewProject,
  onImportZip,
  onDeleteProject,
  onChangeEngine,
  onCompile,
  onToggleAutoCompile,
  onExportZip,
  onDownloadPdf,
  onToggleLogs,
  onToggleAi,
  onOpenReviewChanges,
  onQuickUndo,
  onOpenSettings,
}: TopBarProps) {
  const installedEngines = new Set(envStatus?.tex.engines.map((e) => e.name) ?? []);
  const errorCount = lastCompile?.diagnostics.filter((d) => d.severity === "error").length ?? 0;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#2a2f3d] bg-[#161922] px-3 text-sm">
      {/* Left: Brand & Project Selector */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 font-semibold tracking-tight text-white">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold shadow-sm">
            TeX
          </div>
          <span className="hidden sm:inline">PrismLocal</span>
        </div>

        <div className="h-4 w-px bg-[#2a2f3d]" />

        <div className="relative flex items-center">
          <select
            value={activeProject?.id || ""}
            onChange={(e) => onSelectProject(e.target.value)}
            className="max-w-[200px] appearance-none rounded-md border border-[#2a2f3d] bg-[#1e222d] py-1 pl-2.5 pr-7 text-xs font-medium text-gray-100 outline-none hover:border-gray-500 focus:border-blue-500"
            title="Switch project"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-gray-400" />
        </div>

        <button
          onClick={onNewProject}
          title="New Project"
          className="flex items-center gap-1 rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 hover:bg-[#272c3a]"
        >
          <FolderPlus className="h-3.5 w-3.5 text-blue-400" />
          <span className="hidden md:inline">New</span>
        </button>

        <button
          onClick={onImportZip}
          title="Import .zip from Prism or Overleaf"
          className="flex items-center gap-1 rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 hover:bg-[#272c3a]"
        >
          <Upload className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden md:inline">Import .zip</span>
        </button>

        {projects.length > 1 && activeProject && (
          <button
            onClick={onDeleteProject}
            title="Delete current project"
            className="rounded-md p-1.5 text-gray-400 hover:bg-red-500/10 hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Center: Engine & Compile Controls */}
      <div className="flex items-center gap-2">
        {activeProject && (
          <select
            value={activeProject.engine}
            onChange={(e) => onChangeEngine(e.target.value as TexEngineName)}
            className="rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 outline-none focus:border-blue-500"
            title="LaTeX Engine"
          >
            {(["pdflatex", "xelatex", "lualatex", "tectonic"] as TexEngineName[]).map((eng) => (
              <option key={eng} value={eng}>
                {eng} {installedEngines.has(eng) ? "" : "(not installed)"}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={onCompile}
          disabled={compiling || !activeProject}
          title="Compile PDF (Ctrl+Enter)"
          className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          {compiling ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current" />
          )}
          <span>{compiling ? "Compiling..." : "Recompile"}</span>
        </button>

        <button
          onClick={onToggleAutoCompile}
          title="Auto-compile on save (Ctrl+S)"
          className={`hidden sm:flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
            autoCompile
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-[#2a2f3d] bg-[#1e222d] text-gray-400 hover:text-gray-200"
          }`}
        >
          <span>Auto</span>
        </button>

        {lastCompile && (
          <button
            onClick={onToggleLogs}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
              lastCompile.success
                ? "bg-emerald-500/10 text-emerald-300"
                : "bg-red-500/15 text-red-300"
            }`}
            title="View compiler logs"
          >
            {lastCompile.success ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" />
            )}
            <span className="hidden lg:inline">
              {lastCompile.success
                ? `${(lastCompile.durationMs / 1000).toFixed(1)}s`
                : `${errorCount || 1} error${errorCount === 1 ? "" : "s"}`}
            </span>
          </button>
        )}
      </div>

      {/* Right: Export, Logs, AI Toggle, Settings */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onDownloadPdf}
          disabled={!lastCompile?.pdfAvailable}
          title="Download compiled PDF"
          className="flex items-center gap-1 rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 hover:bg-[#272c3a] disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">PDF</span>
        </button>

        <button
          onClick={onExportZip}
          disabled={!activeProject}
          title="Export project as .zip"
          className="flex items-center gap-1 rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 hover:bg-[#272c3a] disabled:opacity-40"
        >
          <FileArchive className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">.zip</span>
        </button>

        <button
          onClick={onToggleLogs}
          title="Toggle Compiler Logs"
          className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
            showLogs
              ? "border-blue-500/50 bg-blue-500/15 text-blue-300"
              : "border-[#2a2f3d] bg-[#1e222d] text-gray-300 hover:bg-[#272c3a]"
          }`}
        >
          <Terminal className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Logs</span>
        </button>

        <button
          onClick={onOpenReviewChanges}
          disabled={totalChangeSets === 0}
          title="Review AI Changes"
          className="flex items-center gap-1 rounded-md border border-[#2a2f3d] bg-[#1e222d] px-2 py-1 text-xs text-gray-200 hover:bg-[#272c3a] disabled:opacity-40"
        >
          <GitCompare className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden xl:inline">Changes</span>
          {latestActiveChangeSet && (
            <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-300">
              {latestActiveChangeSet.files.filter((f) => !f.reverted).length}
            </span>
          )}
        </button>

        {latestActiveChangeSet && (
          <button
            onClick={onQuickUndo}
            title={`Undo previous AI edit: "${latestActiveChangeSet.prompt}"`}
            className="flex items-center gap-1 rounded-md border border-red-500/35 bg-red-500/15 px-2 py-1 text-xs text-red-200 hover:bg-red-500/25"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Undo AI</span>
          </button>
        )}

        <button
          onClick={onToggleAi}
          title="Toggle Antigravity Assistant"
          className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
            showAi
              ? "border-indigo-500/60 bg-indigo-500/20 text-indigo-200"
              : "border-[#2a2f3d] bg-[#1e222d] text-gray-300 hover:bg-[#272c3a]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          <span>Antigravity</span>
        </button>

        <button
          onClick={onOpenSettings}
          title="Environment & Settings"
          className="relative rounded-md border border-[#2a2f3d] bg-[#1e222d] p-1.5 text-gray-300 hover:bg-[#272c3a]"
        >
          <Settings className="h-3.5 w-3.5" />
          {envStatus && (!envStatus.tex.installed || !envStatus.agy.installed) && (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" />
          )}
        </button>
      </div>
    </header>
  );
}
