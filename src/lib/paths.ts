import fs from "node:fs";
import path from "node:path";

export const PROJECTS_ROOT = path.join(process.cwd(), "projects");

export function resolveSafeProjectDir(projectId: string): string {
  const cleanId = projectId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanId || cleanId !== projectId) {
    throw new Error("Invalid project ID");
  }
  const resolved = path.resolve(PROJECTS_ROOT, cleanId);
  if (!resolved.startsWith(path.resolve(PROJECTS_ROOT) + path.sep)) {
    throw new Error("Invalid project path");
  }
  return resolved;
}

export function resolveSafeProjectFile(projectId: string, relativePath: string): string {
  const projectDir = resolveSafeProjectDir(projectId);
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) {
    throw new Error("Invalid file path");
  }
  const resolved = path.resolve(projectDir, normalized);
  if (
    resolved !== projectDir &&
    !resolved.startsWith(projectDir + path.sep)
  ) {
    throw new Error("Path traversal detected");
  }
  return resolved;
}

const KNOWN_WINDOWS_BIN_DIRS = (): string[] => {
  const localAppData = process.env.LOCALAPPDATA || "";
  const userProfile = process.env.USERPROFILE || "";
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const dirs: string[] = [];

  if (localAppData) {
    dirs.push(path.join(localAppData, "agy", "bin"));
    dirs.push(path.join(localAppData, "tectonic"));
    dirs.push(path.join(localAppData, "Programs", "MiKTeX", "miktex", "bin", "x64"));
  }
  if (userProfile) {
    dirs.push(path.join(userProfile, ".gemini", "bin"));
    dirs.push(path.join(userProfile, ".cargo", "bin"));
    dirs.push(path.join(userProfile, "scoop", "shims"));
  }
  dirs.push(path.join(programFiles, "MiKTeX", "miktex", "bin", "x64"));

  // Check TeX Live standard Windows directories
  for (const year of ["2026", "2025", "2024", "2023"]) {
    dirs.push(`C:\\texlive\\${year}\\bin\\windows`);
  }
  return dirs;
};

export function findExecutable(name: string): string | null {
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const searchDirs = [...pathDirs, ...(process.platform === "win32" ? KNOWN_WINDOWS_BIN_DIRS() : [])];

  const seen = new Set<string>();
  for (const dir of searchDirs) {
    const normDir = dir.toLowerCase();
    if (seen.has(normDir)) continue;
    seen.add(normDir);

    for (const ext of exts) {
      const candidate = path.join(dir, name.endsWith(ext) ? name : `${name}${ext}`);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // ignore inaccessible dirs
      }
    }
  }
  return null;
}

export function buildAugmentedEnv(): NodeJS.ProcessEnv {
  const extraDirs = process.platform === "win32" ? KNOWN_WINDOWS_BIN_DIRS().filter((d) => fs.existsSync(d)) : [];
  const existingPath = process.env.PATH || "";
  const combinedPath = [...extraDirs, existingPath].filter(Boolean).join(path.delimiter);
  return {
    ...process.env,
    PATH: combinedPath,
  };
}
