import fs from "node:fs";
import path from "node:path";
import { structuredPatch } from "diff";
import { resolveSafeProjectDir, resolveSafeProjectFile } from "./paths";
import { isBinaryFilename } from "./projects";
import { DiffHunk, DiffLine, FileChange, PromptChangeSet } from "./types";

const CHANGES_FILENAME = ".prismlocal-changes.json";
const CHAT_ASSETS_DIR = ".prismlocal-chat-assets";
const MAX_STORED_CHANGESETS = 30;

const IGNORED_SNAPSHOT_EXTS = new Set([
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

function shouldSkipForSnapshot(name: string): boolean {
  if (name === ".prismlocal.json" || name === CHANGES_FILENAME || name.startsWith(".git")) {
    return true;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith(".synctex.gz")) return true;
  for (const ext of IGNORED_SNAPSHOT_EXTS) {
    if (lower.endsWith(ext)) return true;
  }
  return isBinaryFilename(name);
}

export function captureProjectTextSnapshot(projectId: string): Record<string, string> {
  const rootDir = resolveSafeProjectDir(projectId);
  const snapshot: Record<string, string> = {};
  if (!fs.existsSync(rootDir)) return snapshot;

  function walk(dir: string, prefix: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith(".git") || entry.name === CHAT_ASSETS_DIR) continue;
        walk(full, rel);
      } else {
        if (shouldSkipForSnapshot(entry.name)) continue;
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 1_000_000) {
            snapshot[rel] = fs.readFileSync(full, "utf8");
          }
        } catch {
          // ignore unreadable files
        }
      }
    }
  }

  walk(rootDir, "");
  return snapshot;
}

function buildHunks(relPath: string, oldText: string, newText: string): { hunks: DiffHunk[]; additions: number; deletions: number } {
  const patch = structuredPatch(relPath, relPath, oldText, newText, "", "", { context: 3 });
  const hunks: DiffHunk[] = [];
  let additions = 0;
  let deletions = 0;

  for (const h of patch.hunks) {
    let oldLine = h.oldStart;
    let newLine = h.newStart;
    const lines: DiffLine[] = [];

    for (const raw of h.lines) {
      if (raw.startsWith("\\")) continue; // "\ No newline at end of file"
      const prefix = raw[0];
      const content = raw.slice(1);
      if (prefix === "+") {
        additions++;
        lines.push({ type: "add", oldLine: null, newLine: newLine++, content });
      } else if (prefix === "-") {
        deletions++;
        lines.push({ type: "del", oldLine: oldLine++, newLine: null, content });
      } else {
        lines.push({ type: "context", oldLine: oldLine++, newLine: newLine++, content });
      }
    }

    hunks.push({
      oldStart: h.oldStart,
      oldLines: h.oldLines,
      newStart: h.newStart,
      newLines: h.newLines,
      lines,
    });
  }

  return { hunks, additions, deletions };
}

export function listChangeSets(projectId: string): PromptChangeSet[] {
  const rootDir = resolveSafeProjectDir(projectId);
  const filePath = path.join(rootDir, CHANGES_FILENAME);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PromptChangeSet[]) : [];
  } catch {
    return [];
  }
}

function saveChangeSets(projectId: string, list: PromptChangeSet[]): void {
  const rootDir = resolveSafeProjectDir(projectId);
  const filePath = path.join(rootDir, CHANGES_FILENAME);
  fs.writeFileSync(filePath, JSON.stringify(list.slice(0, MAX_STORED_CHANGESETS), null, 2), "utf8");
}

export function recordChangeSetIfChanged(
  projectId: string,
  prompt: string,
  before: Record<string, string>,
  after: Record<string, string>
): PromptChangeSet | null {
  const allPaths = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  const fileChanges: FileChange[] = [];

  for (const relPath of allPaths) {
    const hadBefore = Object.prototype.hasOwnProperty.call(before, relPath);
    const hasAfter = Object.prototype.hasOwnProperty.call(after, relPath);
    const oldText = hadBefore ? before[relPath] : "";
    const newText = hasAfter ? after[relPath] : "";

    if (hadBefore && hasAfter && oldText === newText) continue;

    const status: FileChange["status"] = !hadBefore
      ? "added"
      : !hasAfter
        ? "deleted"
        : "modified";

    const { hunks, additions, deletions } = buildHunks(relPath, oldText, newText);
    fileChanges.push({
      path: relPath,
      status,
      additions,
      deletions,
      hunks,
      reverted: false,
      beforeContent: hadBefore ? oldText : null,
      afterContent: hasAfter ? newText : null,
    });
  }

  if (fileChanges.length === 0) return null;

  const changeSet: PromptChangeSet = {
    id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: prompt.slice(0, 300),
    timestamp: new Date().toISOString(),
    reverted: false,
    files: fileChanges,
  };

  const existing = listChangeSets(projectId);
  saveChangeSets(projectId, [changeSet, ...existing]);
  return changeSet;
}

export function applyRevertAction(
  projectId: string,
  changeSetId: string,
  filePath?: string,
  action: "undo" | "redo" = "undo"
): { changeSet: PromptChangeSet; changeSets: PromptChangeSet[] } {
  const changeSets = listChangeSets(projectId);
  const idx = changeSets.findIndex((c) => c.id === changeSetId);
  if (idx < 0) {
    throw new Error("Change set not found");
  }

  const cs = changeSets[idx];
  const targets = filePath ? cs.files.filter((f) => f.path === filePath) : cs.files;
  if (targets.length === 0) {
    throw new Error("Target file not found in change set");
  }

  for (const fc of targets) {
    const absTarget = resolveSafeProjectFile(projectId, fc.path);

    if (action === "undo") {
      if (fc.status === "added") {
        if (fs.existsSync(absTarget)) {
          fs.unlinkSync(absTarget);
        }
      } else if (fc.beforeContent !== null) {
        fs.mkdirSync(path.dirname(absTarget), { recursive: true });
        fs.writeFileSync(absTarget, fc.beforeContent, "utf8");
      }
      fc.reverted = true;
    } else {
      if (fc.status === "deleted") {
        if (fs.existsSync(absTarget)) {
          fs.unlinkSync(absTarget);
        }
      } else if (fc.afterContent !== null) {
        fs.mkdirSync(path.dirname(absTarget), { recursive: true });
        fs.writeFileSync(absTarget, fc.afterContent, "utf8");
      }
      fc.reverted = false;
    }
  }

  cs.reverted = cs.files.every((f) => f.reverted);
  changeSets[idx] = cs;
  saveChangeSets(projectId, changeSets);

  return { changeSet: cs, changeSets };
}
