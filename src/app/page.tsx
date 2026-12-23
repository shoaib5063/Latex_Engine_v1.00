"use client";

import React, { useCallback, useEffect, useState } from "react";
import TopBar from "@/components/TopBar";
import FileTree from "@/components/FileTree";
import LatexEditor from "@/components/LatexEditor";
import PdfViewer from "@/components/PdfViewer";
import CompileLogs from "@/components/CompileLogs";
import AntigravityChat from "@/components/AntigravityChat";
import ReviewChangesModal from "@/components/ReviewChangesModal";
import { ImportZipModal, NewProjectModal, SettingsModal } from "@/components/Modals";
import {
  CompileResult,
  EnvironmentStatus,
  FileNode,
  ProjectMeta,
  PromptChangeSet,
  TexEngineName,
} from "@/lib/types";

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectMeta | null>(null);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [isBinary, setIsBinary] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [envStatus, setEnvStatus] = useState<
    (EnvironmentStatus & { agyModels?: { id: string; label: string }[] }) | null
  >(null);
  const [compiling, setCompiling] = useState(false);
  const [autoCompile, setAutoCompile] = useState(true);
  const [lastCompile, setLastCompile] = useState<CompileResult | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [showLogs, setShowLogs] = useState(false);
  const [showAi, setShowAi] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewChangeSetId, setReviewChangeSetId] = useState<string | null>(null);
  const [changeSets, setChangeSets] = useState<PromptChangeSet[]>([]);
  const [reverting, setReverting] = useState(false);

  const [provider, setProvider] = useState<"antigravity" | "gemini-api">("antigravity");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [jumpTarget, setJumpTarget] = useState<{ line: number; ts: number } | null>(null);
  const [highlightLocation, setHighlightLocation] = useState<{
    page: number;
    x: number;
    y: number;
    ts: number;
  } | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<{
    text: string;
    selectedCode?: string;
    compileLog?: string;
    ts: number;
  } | null>(null);

  const refreshEnv = useCallback(async () => {
    const res = await fetch("/api/health");
    if (res.ok) {
      const data = await res.json();
      setEnvStatus(data);
    }
  }, []);

  const loadFile = useCallback(async (projectId: string, filePath: string) => {
    const res = await fetch(
      `/api/projects/${projectId}/files?path=${encodeURIComponent(filePath)}`
    );
    if (!res.ok) return;
    const data = await res.json();
    setActiveFile(filePath);
    setFileContent(data.content ?? "");
    setIsBinary(Boolean(data.isBinary));
    setDirty(false);
  }, []);

  const loadChangeSets = useCallback(async (projectId: string) => {
    const res = await fetch(`/api/projects/${projectId}/changes`);
    if (res.ok) {
      const data = await res.json();
      setChangeSets(data.changeSets || []);
    }
  }, []);

  const loadProject = useCallback(
    async (projectId: string, preserveActiveFile = false) => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) return;
      const data = await res.json();
      const proj: ProjectMeta = data.project;
      const tree: FileNode[] = data.files || [];
      setActiveProject(proj);
      setFiles(tree);
      void loadChangeSets(projectId);

      const defaultPdf = (proj.mainFile || "main.tex").replace(/\.tex$/i, ".pdf");
      // Check if a compiled PDF already exists on disk
      const pdfCheck = await fetch(
        `/api/projects/${projectId}/pdf?file=${encodeURIComponent(defaultPdf)}`,
        { method: "GET" }
      );
      if (pdfCheck.ok) {
        setPdfUrl(
          `/api/projects/${projectId}/pdf?file=${encodeURIComponent(defaultPdf)}&t=${Date.now()}`
        );
      } else if (!preserveActiveFile) {
        setPdfUrl(null);
      }

      if (!preserveActiveFile) {
        setLastCompile(null);
        await loadFile(projectId, proj.mainFile || "main.tex");
      } else if (activeFile) {
        await loadFile(projectId, activeFile);
      }
    },
    [activeFile, loadFile]
  );

  const loadProjects = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (!res.ok) return;
    const data = await res.json();
    const list: ProjectMeta[] = data.projects || [];
    setProjects(list);
    if (list.length > 0 && !activeProject) {
      await loadProject(list[0].id);
    }
  }, [activeProject, loadProject]);

  useEffect(() => {
    void refreshEnv();
    void loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveCurrentFile = useCallback(async () => {
    if (!activeProject || !activeFile || isBinary || !dirty) return true;
    const res = await fetch(`/api/projects/${activeProject.id}/files`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: activeFile, content: fileContent }),
    });
    if (res.ok) {
      setDirty(false);
      return true;
    }
    return false;
  }, [activeProject, activeFile, isBinary, dirty, fileContent]);

  const handleCompile = useCallback(async () => {
    if (!activeProject || compiling) return;
    await saveCurrentFile();
    setCompiling(true);
    try {
      const res = await fetch(`/api/projects/${activeProject.id}/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engine: activeProject.engine,
          mainFile: activeProject.mainFile,
        }),
      });
      const result: CompileResult = await res.json();
      setLastCompile(result);
      if (result.pdfUrl) {
        setPdfUrl(result.pdfUrl);
      }
      if (!result.success) {
        setShowLogs(true);
      }
    } finally {
      setCompiling(false);
    }
  }, [activeProject, compiling, saveCurrentFile]);

  const handleSaveAndMaybeCompile = useCallback(async () => {
    await saveCurrentFile();
    if (autoCompile) {
      void handleCompile();
    }
  }, [saveCurrentFile, autoCompile, handleCompile]);

  const handleCreateProject = async (name: string, engine: TexEngineName) => {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, engine }),
    });
    if (res.ok) {
      const data = await res.json();
      await loadProjects();
      await loadProject(data.project.id);
    }
  };

  const handleImportZip = async (file: File, name: string) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("name", name);
    const res = await fetch("/api/projects", { method: "POST", body: fd });
    if (res.ok) {
      const data = await res.json();
      await loadProjects();
      await loadProject(data.project.id);
    }
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    if (!window.confirm(`Delete project "${activeProject.name}" permanently?`)) return;
    const res = await fetch(`/api/projects/${activeProject.id}`, { method: "DELETE" });
    if (res.ok) {
      setActiveProject(null);
      const listRes = await fetch("/api/projects");
      const listData = await listRes.json();
      const nextList: ProjectMeta[] = listData.projects || [];
      setProjects(nextList);
      if (nextList.length > 0) {
        await loadProject(nextList[0].id);
      }
    }
  };

  const handleChangeEngine = async (engine: TexEngineName) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine }),
    });
    if (res.ok) {
      const data = await res.json();
      setActiveProject(data.project);
      setProjects((prev) => prev.map((p) => (p.id === data.project.id ? data.project : p)));
    }
  };

  const handleSetMainFile = async (mainFile: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mainFile }),
    });
    if (res.ok) {
      const data = await res.json();
      setActiveProject(data.project);
    }
  };

  const handleCreateFile = async (relPath: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/files`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: relPath, content: "" }),
    });
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
      await loadFile(activeProject.id, relPath);
    }
  };

  const handleCreateFolder = async (relPath: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/files`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: relPath, type: "folder" }),
    });
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
    }
  };

  const handleUploadFiles = async (fileList: FileList) => {
    if (!activeProject) return;
    for (const f of Array.from(fileList)) {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("path", f.name);
      await fetch(`/api/projects/${activeProject.id}/files`, { method: "PUT", body: fd });
    }
    const res = await fetch(`/api/projects/${activeProject.id}`);
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
    }
  };

  const handleRenameEntry = async (oldPath: string, newPath: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/files`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oldPath, newPath }),
    });
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
      if (activeFile === oldPath) {
        await loadFile(activeProject.id, newPath);
      }
    }
  };

  const handleDeleteEntry = async (relPath: string) => {
    if (!activeProject) return;
    if (!window.confirm(`Delete "${relPath}"?`)) return;
    const res = await fetch(
      `/api/projects/${activeProject.id}/files?path=${encodeURIComponent(relPath)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
      if (activeFile === relPath) {
        setActiveFile(null);
        setFileContent("");
      }
    }
  };

  const handleJumpToLine = async (file: string, line: number) => {
    if (!activeProject) return;
    if (file && file !== activeFile) {
      await loadFile(activeProject.id, file);
    }
    setJumpTarget({ line, ts: Date.now() });
  };

  const handleForwardSync = async (line: number) => {
    if (!activeProject || !activeFile) return;
    const pdfFile = (activeProject.mainFile || "main.tex").replace(/\.tex$/i, ".pdf");
    const res = await fetch(`/api/projects/${activeProject.id}/synctex`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "forward", file: activeFile, line, pdfFile }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.location) {
        setHighlightLocation({ ...data.location, ts: Date.now() });
      }
    }
  };

  const handleInverseSync = useCallback(
    async (page: number, x: number, y: number) => {
      if (!activeProject) return;
      const pdfFile = (activeProject.mainFile || "main.tex").replace(/\.tex$/i, ".pdf");
      const res = await fetch(`/api/projects/${activeProject.id}/synctex`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "inverse", pdfFile, page, x, y }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.source?.file && data.source?.line) {
          await handleJumpToLine(data.source.file, data.source.line);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeProject]
  );

  const handleAskAiSelection = (selectedText: string) => {
    setShowAi(true);
    setPendingPrompt({
      text: "Explain or improve the selected LaTeX code.",
      selectedCode: selectedText,
      ts: Date.now(),
    });
  };

  const handleAskAiToFix = () => {
    if (!lastCompile) return;
    setShowAi(true);
    const diagText = lastCompile.diagnostics
      .slice(0, 12)
      .map((d) => `[${d.severity}] ${d.file}:${d.line ?? "?"}: ${d.message}`)
      .join("\n");
    setPendingPrompt({
      text: "Please diagnose and fix these LaTeX compilation errors in my project.",
      compileLog: diagText || lastCompile.log.slice(-4000),
      ts: Date.now(),
    });
  };

  const handleInsertCode = (code: string) => {
    if (!activeFile || isBinary) return;
    setFileContent((prev) => `${prev}${prev.endsWith("\n") ? "" : "\n"}${code}\n`);
    setDirty(true);
  };

  const handleAiFilesChanged = useCallback(
    async (newChangeSet?: PromptChangeSet | null) => {
      if (!activeProject) return;
      if (newChangeSet) {
        setChangeSets((prev) => [newChangeSet, ...prev.filter((c) => c.id !== newChangeSet.id)]);
      } else {
        await loadChangeSets(activeProject.id);
      }
      await loadProject(activeProject.id, true);
      if (autoCompile) {
        void handleCompile();
      }
    },
    [activeProject, autoCompile, handleCompile, loadChangeSets, loadProject]
  );

  const handleUndoOrRedo = useCallback(
    async (changeSetId: string, filePath?: string, action: "undo" | "redo" = "undo") => {
      if (!activeProject || reverting) return;
      setReverting(true);
      try {
        const res = await fetch(`/api/projects/${activeProject.id}/changes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ changeSetId, filePath, action }),
        });
        if (res.ok) {
          const data = await res.json();
          setChangeSets(data.changeSets || []);
          setFiles(data.files || []);
          if (activeFile) {
            const checkRes = await fetch(
              `/api/projects/${activeProject.id}/files?path=${encodeURIComponent(activeFile)}`
            );
            if (checkRes.ok) {
              const fileData = await checkRes.json();
              setFileContent(fileData.content ?? "");
              setIsBinary(Boolean(fileData.isBinary));
              setDirty(false);
            } else {
              await loadFile(activeProject.id, activeProject.mainFile || "main.tex");
            }
          }
          if (autoCompile) {
            void handleCompile();
          }
        }
      } finally {
        setReverting(false);
      }
    },
    [activeFile, activeProject, autoCompile, handleCompile, loadFile, reverting]
  );

  const latestActiveChangeSet = changeSets.find((c) => !c.reverted) || null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0f1117] text-gray-100">
      <TopBar
        projects={projects}
        activeProject={activeProject}
        envStatus={envStatus}
        compiling={compiling}
        autoCompile={autoCompile}
        lastCompile={lastCompile}
        showLogs={showLogs}
        showAi={showAi}
        latestActiveChangeSet={latestActiveChangeSet}
        totalChangeSets={changeSets.length}
        onSelectProject={(id) => void loadProject(id)}
        onNewProject={() => setShowNewModal(true)}
        onImportZip={() => setShowImportModal(true)}
        onDeleteProject={() => void handleDeleteProject()}
        onChangeEngine={(eng) => void handleChangeEngine(eng)}
        onCompile={() => void handleCompile()}
        onToggleAutoCompile={() => setAutoCompile((v) => !v)}
        onExportZip={() => {
          if (activeProject) {
            window.location.href = `/api/projects/${activeProject.id}/export`;
          }
        }}
        onDownloadPdf={() => {
          if (pdfUrl) window.open(pdfUrl, "_blank");
        }}
        onToggleLogs={() => setShowLogs((v) => !v)}
        onToggleAi={() => setShowAi((v) => !v)}
        onOpenReviewChanges={() => {
          setReviewChangeSetId(latestActiveChangeSet?.id || changeSets[0]?.id || null);
          setShowReviewModal(true);
        }}
        onQuickUndo={() => {
          if (latestActiveChangeSet) {
            void handleUndoOrRedo(latestActiveChangeSet.id, undefined, "undo");
          }
        }}
        onOpenSettings={() => setShowSettingsModal(true)}
      />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <FileTree
          files={files}
          activeFile={activeFile}
          mainFile={activeProject?.mainFile || "main.tex"}
          onSelectFile={(p) => activeProject && void loadFile(activeProject.id, p)}
          onCreateFile={(p) => void handleCreateFile(p)}
          onCreateFolder={(p) => void handleCreateFolder(p)}
          onUploadFiles={(list) => void handleUploadFiles(list)}
          onRenameEntry={(o, n) => void handleRenameEntry(o, n)}
          onDeleteEntry={(p) => void handleDeleteEntry(p)}
          onSetMainFile={(p) => void handleSetMainFile(p)}
        />

        {/* Center Workspace: Editor + PDF + Bottom Logs */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <LatexEditor
              filePath={activeFile}
              content={fileContent}
              isBinary={isBinary}
              dirty={dirty}
              jumpTarget={jumpTarget}
              onChange={(val) => {
                setFileContent(val);
                setDirty(true);
              }}
              onSave={() => void handleSaveAndMaybeCompile()}
              onCompile={() => void handleCompile()}
              onForwardSync={(line) => void handleForwardSync(line)}
              onAskAiSelection={handleAskAiSelection}
            />

            <PdfViewer
              pdfUrl={pdfUrl}
              compiling={compiling}
              highlightLocation={highlightLocation}
              onInverseSync={(page, x, y) => void handleInverseSync(page, x, y)}
              onCompile={() => void handleCompile()}
            />
          </div>

          {showLogs && (
            <CompileLogs
              result={lastCompile}
              onJumpToLine={(file, line) => void handleJumpToLine(file, line)}
              onAskAiToFix={handleAskAiToFix}
              onClose={() => setShowLogs(false)}
            />
          )}
        </div>

        {showAi && (
          <AntigravityChat
            projectId={activeProject?.id || null}
            files={files}
            activeFile={activeFile}
            envStatus={envStatus}
            pendingPrompt={pendingPrompt}
            provider={provider}
            geminiApiKey={geminiApiKey}
            changeSets={changeSets}
            onInsertCode={handleInsertCode}
            onFilesChanged={(cs) => void handleAiFilesChanged(cs)}
            onReviewChanges={(csId) => {
              setReviewChangeSetId(csId);
              setShowReviewModal(true);
            }}
            onUndoChangeSet={(csId, action) => void handleUndoOrRedo(csId, undefined, action)}
          />
        )}
      </main>

      <ReviewChangesModal
        open={showReviewModal}
        changeSets={changeSets}
        initialChangeSetId={reviewChangeSetId}
        reverting={reverting}
        onUndoOrRedo={handleUndoOrRedo}
        onJumpToFileLine={(file, line) => void handleJumpToLine(file, line)}
        onClose={() => setShowReviewModal(false)}
      />

      <NewProjectModal
        open={showNewModal}
        defaultEngine={envStatus?.tex.engines[0]?.name || "pdflatex"}
        onClose={() => setShowNewModal(false)}
        onCreate={(name, engine) => void handleCreateProject(name, engine)}
      />

      <ImportZipModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImportZip}
      />

      <SettingsModal
        open={showSettingsModal}
        envStatus={envStatus}
        provider={provider}
        geminiApiKey={geminiApiKey}
        onChangeProvider={setProvider}
        onChangeApiKey={setGeminiApiKey}
        onRefreshEnv={() => void refreshEnv()}
        onClose={() => setShowSettingsModal(false)}
      />
    </div>
  );
}
