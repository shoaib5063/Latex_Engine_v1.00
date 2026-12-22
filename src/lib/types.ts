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

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  thoughts?: string;
  toolCalls?: ChatToolCall[];
  attachments?: string[];
  timestamp: number;
}
