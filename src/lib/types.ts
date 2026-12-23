export type TexEngineName = "pdflatex" | "xelatex" | "lualatex" | "tectonic";

export interface ProjectMeta {
  id: string;
  name: string;
  mainFile: string;
  engine: TexEngineName;
  createdAt: string;
  updatedAt: string;
}

export interface FileNode {
  name: string;
  path: string;
  type: "file" | "folder";
  size?: number;
  isBinary?: boolean;
  children?: FileNode[];
}

export interface CompileDiagnostic {
  severity: "error" | "warning";
  file: string;
  line: number | null;
  message: string;
  raw?: string;
}

export interface CompileResult {
  success: boolean;
  pdfAvailable: boolean;
  pdfUrl?: string;
  synctexAvailable: boolean;
  durationMs: number;
  engine: string;
  diagnostics: CompileDiagnostic[];
  log: string;
}

export interface EnvironmentStatus {
  tex: {
    installed: boolean;
    engines: { name: TexEngineName; path: string }[];
    hasBibtex: boolean;
    hasBiber: boolean;
    hasSynctex: boolean;
  };
  agy: {
    installed: boolean;
    path: string | null;
    version: string | null;
    authenticated: boolean;
  };
  geminiApiConfigured: boolean;
}

export interface ChatToolCall {
  id: string;
  name: string;
  status: "running" | "done" | "error";
  detail?: string;
}

export interface DiffLine {
  type: "context" | "add" | "del";
  oldLine: number | null;
  newLine: number | null;
  content: string;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FileChange {
  path: string;
  status: "modified" | "added" | "deleted";
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
  reverted: boolean;
  beforeContent: string | null;
  afterContent: string | null;
}

export interface PromptChangeSet {
  id: string;
  prompt: string;
  timestamp: string;
  reverted: boolean;
  files: FileChange[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  thoughts?: string;
  toolCalls?: ChatToolCall[];
  attachments?: string[];
  changeSet?: PromptChangeSet;
  timestamp: number;
}
