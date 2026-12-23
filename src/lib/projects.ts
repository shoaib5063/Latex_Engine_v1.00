import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { PROJECTS_ROOT, resolveSafeProjectDir, resolveSafeProjectFile } from "./paths";
import { FileNode, ProjectMeta, TexEngineName } from "./types";

const META_FILENAME = ".prismlocal.json";
const CHANGES_FILENAME = ".prismlocal-changes.json";
const CHAT_ASSETS_DIR = ".prismlocal-chat-assets";

const IGNORED_TREE_EXTENSIONS = new Set([
  ".aux",
  ".log",
  ".out",
  ".toc",
  ".lof",
  ".lot",
  ".fls",
  ".fdb_latexmk",
  ".synctex.gz",
  ".bbl",
  ".blg",
  ".bcf",
  ".run.xml",
  ".nav",
  ".snm",
  ".vrb",
]);

const BINARY_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".eps",
  ".ico",
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
  ".zip",
  ".gz",
]);

const STARTER_MAIN_TEX = `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{hyperref}
\\usepackage{geometry}
\\geometry{margin=1in}

\\title{\\textbf{PrismLocal: AI-Assisted \\LaTeX\\ Workspace}}
\\author{Your Name \\\\ \\texttt{research@example.org}}
\\date{\\today}

\\begin{document}

\\maketitle

\\begin{abstract}
Welcome to \\textbf{PrismLocal} — your local Overleaf/Prism-style \\LaTeX\\ studio paired with your \\textbf{Antigravity} assistant and local \\TeX\\ compilation. Edit this document, import a \\texttt{.zip} project exported from Prism, or ask Antigravity in the right sidebar to draft sections, build tables, or fix compiler errors.
\\end{abstract}

\\section{Introduction}
Typesetting mathematics locally gives you full control over packages, privacy, and build speed. For instance, the Gaussian integral:
\\begin{equation}
  \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
\\end{equation}
and Euler's identity $e^{i\\pi} + 1 = 0$ compile directly to PDF on your machine with SyncTeX support~\\cite{knuth1984texbook}.

\\section{Sample Comparison Table}
\\begin{table}[h]
  \\centering
  \\caption{Workflow capabilities in PrismLocal.}
  \\begin{tabular}{lll}
    \\toprule
    Feature & Local Engine & Antigravity AI \\\\
    \\midrule
    Multi-file Projects & Instant disk I/O & Full workspace context \\\\
    Citations & BibTeX / Biber & Auto-generate \\texttt{.bib} entries \\\\
    Error Diagnostics & Parsed \\texttt{.log} lines & One-click fix proposals \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}

\\bibliographystyle{plain}
\\bibliography{references}

\\end{document}
`;

const STARTER_BIB = `@book{knuth1984texbook,
  title     = {The {\\TeX}book},
  author    = {Knuth, Donald E.},
  year      = {1984},
  publisher = {Addison-Wesley}
}
`;

function sanitizeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "project"}-${suffix}`;
}

export function ensureWorkspaceInitialized(): void {
  if (!fs.existsSync(PROJECTS_ROOT)) {
    fs.mkdirSync(PROJECTS_ROOT, { recursive: true });
  }

  const entries = fs.readdirSync(PROJECTS_ROOT, { withFileTypes: true });
  const hasProjects = entries.some((e) => e.isDirectory() && fs.existsSync(path.join(PROJECTS_ROOT, e.name, META_FILENAME)));
  if (!hasProjects) {
    createProject("Sample Paper", "pdflatex", {
      "main.tex": STARTER_MAIN_TEX,
      "references.bib": STARTER_BIB,
    });
  }
}

export function listProjects(): ProjectMeta[] {
  ensureWorkspaceInitialized();
  const entries = fs.readdirSync(PROJECTS_ROOT, { withFileTypes: true });
  const projects: ProjectMeta[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(PROJECTS_ROOT, entry.name, META_FILENAME);
    if (!fs.existsSync(metaPath)) continue;
    try {
      const raw = fs.readFileSync(metaPath, "utf8");
      const meta = JSON.parse(raw) as ProjectMeta;
      projects.push(meta);
    } catch {
      // skip malformed project meta
    }
  }

  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getProjectMeta(projectId: string): ProjectMeta {
  const dir = resolveSafeProjectDir(projectId);
  const metaPath = path.join(dir, META_FILENAME);
  if (!fs.existsSync(metaPath)) {
    throw new Error("Project not found");
  }
  return JSON.parse(fs.readFileSync(metaPath, "utf8")) as ProjectMeta;
}

export function updateProjectMeta(projectId: string, patch: Partial<Pick<ProjectMeta, "name" | "mainFile" | "engine">>): ProjectMeta {
  const dir = resolveSafeProjectDir(projectId);
  const current = getProjectMeta(projectId);
  const updated: ProjectMeta = {
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, META_FILENAME), JSON.stringify(updated, null, 2), "utf8");
  return updated;
}

export function createProject(
  name: string,
  engine: TexEngineName = "pdflatex",
  initialFiles?: Record<string, string>,
  mainFile = "main.tex"
): ProjectMeta {
  if (!fs.existsSync(PROJECTS_ROOT)) {
    fs.mkdirSync(PROJECTS_ROOT, { recursive: true });
  }
  const id = sanitizeSlug(name);
  const dir = resolveSafeProjectDir(id);
  fs.mkdirSync(dir, { recursive: true });

  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id,
    name: name.trim() || "Untitled Project",
    mainFile,
    engine,
    createdAt: now,
    updatedAt: now,
  };
  fs.writeFileSync(path.join(dir, META_FILENAME), JSON.stringify(meta, null, 2), "utf8");

  const files = initialFiles ?? {
    "main.tex": `\\documentclass[11pt]{article}\n\\usepackage[utf8]{inputenc}\n\\title{${meta.name.replace(/[{}\\]/g, "")}}\n\\author{Author}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n\\section{Introduction}\nStart writing your document here.\n\n\\end{document}\n`,
  };

  for (const [relPath, content] of Object.entries(files)) {
    const target = resolveSafeProjectFile(id, relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  }

  return meta;
}

export function deleteProject(projectId: string): void {
  const dir = resolveSafeProjectDir(projectId);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function isBuildArtifact(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".synctex.gz")) return true;
  for (const ext of IGNORED_TREE_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return false;
}

export function isBinaryFilename(fileName: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function listProjectFiles(projectId: string, includeArtifacts = false): FileNode[] {
  const rootDir = resolveSafeProjectDir(projectId);
  if (!fs.existsSync(rootDir)) throw new Error("Project not found");

  function walk(currentDir: string, relPrefix: string): FileNode[] {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    const nodes: FileNode[] = [];

    for (const entry of entries) {
      if (
        entry.name === META_FILENAME ||
        entry.name === CHANGES_FILENAME ||
        entry.name === CHAT_ASSETS_DIR ||
        entry.name.startsWith(".git")
      ) {
        continue;
      }
      if (!includeArtifacts && !entry.isDirectory() && isBuildArtifact(entry.name)) continue;

      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: relPath,
          type: "folder",
          children: walk(fullPath, relPath),
        });
      } else {
        const stat = fs.statSync(fullPath);
        nodes.push({
          name: entry.name,
          path: relPath,
          type: "file",
          size: stat.size,
          isBinary: isBinaryFilename(entry.name),
        });
      }
    }

    return nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  return walk(rootDir, "");
}

export function readProjectFile(projectId: string, relPath: string): { content: string; isBinary: boolean } {
  const target = resolveSafeProjectFile(projectId, relPath);
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    throw new Error("File not found");
  }
  const binary = isBinaryFilename(relPath);
  if (binary) {
    const buf = fs.readFileSync(target);
    return { content: buf.toString("base64"), isBinary: true };
  }
  return { content: fs.readFileSync(target, "utf8"), isBinary: false };
}

export function writeProjectFile(projectId: string, relPath: string, content: string | Buffer): void {
  const target = resolveSafeProjectFile(projectId, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (Buffer.isBuffer(content)) {
    fs.writeFileSync(target, content);
  } else {
    fs.writeFileSync(target, content, "utf8");
  }
  const meta = getProjectMeta(projectId);
  updateProjectMeta(projectId, { name: meta.name });
}

export function createProjectFolder(projectId: string, relPath: string): void {
  const target = resolveSafeProjectFile(projectId, relPath);
  fs.mkdirSync(target, { recursive: true });
}

export function renameProjectEntry(projectId: string, oldPath: string, newPath: string): void {
  const src = resolveSafeProjectFile(projectId, oldPath);
  const dst = resolveSafeProjectFile(projectId, newPath);
  if (!fs.existsSync(src)) throw new Error("Source does not exist");
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.renameSync(src, dst);
}

export function deleteProjectEntry(projectId: string, relPath: string): void {
  const target = resolveSafeProjectFile(projectId, relPath);
  if (!fs.existsSync(target)) throw new Error("Target does not exist");
  fs.rmSync(target, { recursive: true, force: true });
}

export async function importProjectZip(zipBuffer: Buffer, projectName: string): Promise<ProjectMeta> {
  const zip = await JSZip.loadAsync(zipBuffer);
  const entries = Object.values(zip.files).filter((f) => !f.dir);

  // Strip common top-level wrapper folder if all entries share one (typical of Overleaf/Prism exports)
  const paths = entries.map((e) => e.name.replace(/\\/g, "/").replace(/^\/+/, ""));
  let commonPrefix = "";
  if (paths.length > 0 && paths[0].includes("/")) {
    const firstSeg = paths[0].split("/")[0] + "/";
    if (paths.every((p) => p.startsWith(firstSeg))) {
      commonPrefix = firstSeg;
    }
  }

  const meta = createProject(projectName, "pdflatex", {});
  const projectDir = resolveSafeProjectDir(meta.id);
  // Remove placeholder main.tex before extracting zip contents
  const placeholder = path.join(projectDir, "main.tex");
  if (fs.existsSync(placeholder)) fs.unlinkSync(placeholder);

  let detectedMain = "";
  const texCandidates: string[] = [];

  for (const entry of entries) {
    let rel = entry.name.replace(/\\/g, "/").replace(/^\/+/, "");
    if (commonPrefix && rel.startsWith(commonPrefix)) {
      rel = rel.slice(commonPrefix.length);
    }
    if (!rel || rel.startsWith("__MACOSX/") || rel.includes("..")) continue;

    const target = resolveSafeProjectFile(meta.id, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const data = await entry.async("nodebuffer");
    fs.writeFileSync(target, data);

    if (rel.toLowerCase().endsWith(".tex")) {
      texCandidates.push(rel);
      const text = data.toString("utf8");
      if (!detectedMain && /\\documentclass(\[.*?\])?\{/.test(text)) {
        detectedMain = rel;
      }
    }
  }

  if (!detectedMain) {
    detectedMain = texCandidates.find((c) => path.basename(c).toLowerCase() === "main.tex") || texCandidates[0] || "main.tex";
  }

  return updateProjectMeta(meta.id, { mainFile: detectedMain });
}

export async function exportProjectZip(projectId: string): Promise<Buffer> {
  const rootDir = resolveSafeProjectDir(projectId);
  const zip = new JSZip();

  function addDir(currentDir: string, prefix: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === META_FILENAME ||
        entry.name === CHANGES_FILENAME ||
        entry.name === CHAT_ASSETS_DIR ||
        entry.name.startsWith(".git")
      ) {
        continue;
      }
      if (!entry.isDirectory() && isBuildArtifact(entry.name)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        addDir(full, rel);
      } else {
        zip.file(rel, fs.readFileSync(full));
      }
    }
  }

  addDir(rootDir, "");
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
