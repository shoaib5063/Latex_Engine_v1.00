"use client";

import React, { useState } from "react";
import { X, CheckCircle2, AlertCircle, Upload, FolderPlus, RefreshCw } from "lucide-react";
import { EnvironmentStatus, TexEngineName } from "@/lib/types";

interface NewProjectModalProps {
  open: boolean;
  defaultEngine: TexEngineName;
  onClose: () => void;
  onCreate: (name: string, engine: TexEngineName) => void;
}

export function NewProjectModal({ open, defaultEngine, onClose, onCreate }: NewProjectModalProps) {
  const [name, setName] = useState("");
  const [engine, setEngine] = useState<TexEngineName>(defaultEngine);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-lg border border-[#2a2f3d] bg-[#161922] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderPlus className="h-4 w-4 text-blue-400" />
            <span>New LaTeX Project</span>
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onCreate(name.trim(), engine);
            setName("");
            onClose();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="mb-1 block text-gray-300">Project Name</label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. NeurIPS 2026 Paper"
              className="w-full rounded border border-[#2a2f3d] bg-[#0f1117] px-3 py-2 text-white outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-gray-300">Compiler Engine</label>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as TexEngineName)}
              className="w-full rounded border border-[#2a2f3d] bg-[#0f1117] px-3 py-2 text-white outline-none focus:border-blue-500"
            >
              <option value="pdflatex">pdflatex</option>
              <option value="xelatex">xelatex</option>
              <option value="lualatex">lualatex</option>
              <option value="tectonic">tectonic</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#2a2f3d] px-3 py-1.5 text-gray-300 hover:bg-[#1e222d]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="rounded bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-500 disabled:opacity-40"
            >
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ImportZipModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (file: File, name: string) => Promise<void>;
}

export function ImportZipModal({ open, onClose, onImport }: ImportZipModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [uploading, setUploading] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-lg border border-[#2a2f3d] bg-[#161922] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Upload className="h-4 w-4 text-emerald-400" />
            <span>Import Prism / Overleaf .zip</span>
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file) return;
            setUploading(true);
            try {
              await onImport(file, name.trim() || file.name.replace(/\.zip$/i, ""));
              setFile(null);
              setName("");
              onClose();
            } finally {
              setUploading(false);
            }
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="mb-1 block text-gray-300">Select exported .zip archive</label>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                if (picked && !name) {
                  setName(picked.name.replace(/\.zip$/i, ""));
                }
              }}
              className="w-full rounded border border-[#2a2f3d] bg-[#0f1117] p-2 text-gray-300 file:mr-3 file:rounded file:border-0 file:bg-[#1e222d] file:px-2.5 file:py-1 file:text-xs file:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-gray-300">Project Name (optional)</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Auto-detected from .zip filename"
              className="w-full rounded border border-[#2a2f3d] bg-[#0f1117] px-3 py-2 text-white outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#2a2f3d] px-3 py-1.5 text-gray-300 hover:bg-[#1e222d]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!file || uploading}
              className="rounded bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              {uploading ? "Importing..." : "Import Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  open: boolean;
  envStatus: (EnvironmentStatus & { agyModels?: { id: string; label: string }[] }) | null;
  provider: "antigravity" | "gemini-api";
  geminiApiKey: string;
  onChangeProvider: (p: "antigravity" | "gemini-api") => void;
  onChangeApiKey: (k: string) => void;
  onRefreshEnv: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  envStatus,
  provider,
  geminiApiKey,
  onChangeProvider,
  onChangeApiKey,
  onRefreshEnv,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-lg border border-[#2a2f3d] bg-[#161922] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Local Environment & AI Settings</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={onRefreshEnv}
              title="Re-scan local binaries"
              className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button onClick={onClose} className="text-gray-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 text-xs">
          {/* Local TeX Status */}
          <div className="rounded border border-[#2a2f3d] bg-[#0f1117] p-3">
            <div className="mb-2 flex items-center justify-between font-medium text-gray-200">
              <span>Local LaTeX Compilers</span>
              {envStatus?.tex.installed ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5" /> Not detected
                </span>
              )}
            </div>
            {envStatus?.tex.engines.length ? (
              <ul className="space-y-1 font-mono text-[11px] text-gray-400">
                {envStatus.tex.engines.map((e) => (
                  <li key={e.name} className="truncate">
                    <span className="text-emerald-300">{e.name}</span>: {e.path}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-400">
                No TeX binary detected yet. Install MiKTeX, TeX Live, or Tectonic and click Refresh.
              </p>
            )}
          </div>

          {/* Antigravity Status */}
          <div className="rounded border border-[#2a2f3d] bg-[#0f1117] p-3">
            <div className="mb-2 flex items-center justify-between font-medium text-gray-200">
              <span>Antigravity CLI (agy)</span>
              {envStatus?.agy.installed ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                  {envStatus.agy.authenticated ? "Connected" : "Installed"}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" /> Missing
                </span>
              )}
            </div>
            {envStatus?.agy.installed ? (
              <div className="space-y-1 font-mono text-[11px] text-gray-400">
                <div className="truncate">Path: {envStatus.agy.path}</div>
                <div>Version: {envStatus.agy.version || "unknown"}</div>
                <div>Models available: {envStatus.agyModels?.length ?? 0}</div>
              </div>
            ) : (
              <p className="text-gray-400">
                Run <code className="text-gray-200">irm https://antigravity.google/cli/install.ps1 | iex</code> then{" "}
                <code className="text-gray-200">agy</code> to sign in.
              </p>
            )}
          </div>

          {/* Chatbot Provider Selection */}
          <div className="rounded border border-[#2a2f3d] bg-[#0f1117] p-3 space-y-2.5">
            <div className="font-medium text-gray-200">AI Chatbot Provider</div>
            <div className="flex gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-gray-300">
                <input
                  type="radio"
                  checked={provider === "antigravity"}
                  onChange={() => onChangeProvider("antigravity")}
                  className="accent-indigo-500"
                />
                <span>Antigravity (Local Account)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-gray-300">
                <input
                  type="radio"
                  checked={provider === "gemini-api"}
                  onChange={() => onChangeProvider("gemini-api")}
                  className="accent-indigo-500"
                />
                <span>Gemini API Key (BYOK)</span>
              </label>
            </div>

            {provider === "gemini-api" && (
              <div>
                <label className="mb-1 block text-gray-400">
                  Gemini API Key (optional if GEMINI_API_KEY env var is set)
                </label>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => onChangeApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full rounded border border-[#2a2f3d] bg-[#161922] px-2.5 py-1.5 text-white outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
