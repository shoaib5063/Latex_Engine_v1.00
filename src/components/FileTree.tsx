"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Folder,
  FolderOpen,
  FilePlus,
  FolderPlus,
  Upload,
  Trash2,
  Edit3,
  Star,
  Image as ImageIcon,
  FileCode2,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { FileNode } from "@/lib/types";

interface FileTreeProps {
  files: FileNode[];
  activeFile: string | null;
  mainFile: string;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onUploadFiles: (files: FileList) => void;
  onRenameEntry: (oldPath: string, newPath: string) => void;
  onDeleteEntry: (path: string) => void;
  onSetMainFile: (path: string) => void;
}

function getFileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".tex") || lower.endsWith(".sty") || lower.endsWith(".cls")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-blue-400" />;
  }
  if (lower.endsWith(".bib")) {
    return <FileText className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  }
  if (/\.(png|jpe?g|gif|webp|svg|pdf)$/.test(lower)) {
    return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-purple-400" />;
  }
  return <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" />;
}

export default function FileTree({
  files,
  activeFile,
  mainFile,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onUploadFiles,
  onRenameEntry,
  onDeleteEntry,
  onSetMainFile,
}: FileTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);
  const [newName, setNewName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreating(null);
      return;
    }
    if (creating === "file") onCreateFile(trimmed);
    if (creating === "folder") onCreateFolder(trimmed);
    setCreating(null);
    setNewName("");
  };

  const handleRenameSubmit = (e: React.FormEvent, oldPath: string) => {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== oldPath) {
      onRenameEntry(oldPath, trimmed);
    }
    setRenamingPath(null);
  };

  const renderNodes = (nodes: FileNode[], depth = 0) =>
    nodes.map((node) => {
      const isFolder = node.type === "folder";
      const isOpen = Boolean(expanded[node.path]);
      const isActive = node.path === activeFile;
      const isMain = node.path === mainFile;

      if (renamingPath === node.path) {
        return (
          <form
            key={node.path}
            onSubmit={(e) => handleRenameSubmit(e, node.path)}
            className="px-2 py-0.5"
            style={{ paddingLeft: `${8 + depth * 12}px` }}
          >
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={() => setRenamingPath(null)}
              className="w-full rounded border border-blue-500 bg-[#0f1117] px-1.5 py-0.5 text-xs text-white outline-none"
            />
          </form>
        );
      }

      return (
        <div key={node.path}>
          <div
            onClick={() => (isFolder ? toggleFolder(node.path) : onSelectFile(node.path))}
            className={`group flex cursor-pointer items-center justify-between px-2 py-1 text-xs transition-colors ${
              isActive
                ? "bg-blue-500/20 text-blue-200"
                : "text-gray-300 hover:bg-[#1e222d] hover:text-white"
            }`}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {isFolder ? (
                <>
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 shrink-0 text-gray-500" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0 text-gray-500" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  ) : (
                    <Folder className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  )}
                </>
              ) : (
                getFileIcon(node.name)
              )}
              <span className="truncate">{node.name}</span>
              {isMain && (
                <span
                  title="Main TeX entry file"
                  className="rounded bg-blue-500/20 px-1 text-[10px] font-medium text-blue-300"
                >
                  main
                </span>
              )}
            </div>

            <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
              {!isFolder && node.name.toLowerCase().endsWith(".tex") && !isMain && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetMainFile(node.path);
                  }}
                  title="Set as main TeX file"
                  className="rounded p-0.5 text-gray-400 hover:bg-[#2a2f3d] hover:text-amber-300"
                >
                  <Star className="h-3 w-3" />
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingPath(node.path);
                  setRenameValue(node.path);
                }}
                title="Rename"
                className="rounded p-0.5 text-gray-400 hover:bg-[#2a2f3d] hover:text-white"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteEntry(node.path);
                }}
                title="Delete"
                className="rounded p-0.5 text-gray-400 hover:bg-red-500/20 hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {isFolder && isOpen && node.children && (
            <div>{renderNodes(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });

  return (
    <aside className="flex h-full w-56 shrink-0 flex-col border-r border-[#2a2f3d] bg-[#13161e] select-none">
      <div className="flex items-center justify-between border-b border-[#2a2f3d] px-2.5 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Files
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setCreating("file");
              setNewName("section.tex");
            }}
            title="New File"
            className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setCreating("folder");
              setNewName("sections");
            }}
            title="New Folder"
            className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => uploadInputRef.current?.click()}
            title="Upload file or image"
            className="rounded p-1 text-gray-400 hover:bg-[#1e222d] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onUploadFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreateSubmit} className="border-b border-[#2a2f3d] p-2">
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onBlur={() => setCreating(null)}
            placeholder={creating === "file" ? "path/to/file.tex" : "folder-name"}
            className="w-full rounded border border-blue-500 bg-[#0f1117] px-2 py-1 text-xs text-white outline-none"
          />
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-1">
        {files.length === 0 ? (
          <div className="px-3 py-4 text-xs text-gray-500">No files yet</div>
        ) : (
          renderNodes(files)
        )}
      </div>
    </aside>
  );
}
