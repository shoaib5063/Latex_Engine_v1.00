import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildAugmentedEnv, findExecutable, resolveSafeProjectDir, resolveSafeProjectFile } from "./paths";
import { getProjectMeta } from "./projects";
import { CompileDiagnostic, CompileResult, TexEngineName } from "./types";

export function detectTexEnvironment() {
  const engineNames: TexEngineName[] = ["pdflatex", "xelatex", "lualatex", "tectonic"];
  const engines: { name: TexEngineName; path: string }[] = [];

  for (const name of engineNames) {
    const found = findExecutable(name);
    if (found) engines.push({ name, path: found });
  }

  const hasBibtex = Boolean(findExecutable("bibtex"));
  const hasBiber = Boolean(findExecutable("biber"));
  const hasSynctex = Boolean(findExecutable("synctex"));

  return {
    installed: engines.length > 0,
    engines,
    hasBibtex,
    hasBiber,
    hasSynctex,
  };
}

function runCommandAsync(
  executable: string,
  args: string[],
  cwd: string,
  timeoutMs = 90_000
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(executable, args, {
      cwd,
      env: buildAugmentedEnv(),
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (killed) {
        stderr += `\n[Compiler timed out after ${timeoutMs / 1000}s]`;
      }
      resolve({ code: code ?? 1, stdout, stderr });
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: `${stderr}\n${err.message}` });
    });
  });
}

export function parseLatexLog(logText: string, defaultFile: string): CompileDiagnostic[] {
  const diagnostics: CompileDiagnostic[] = [];
  const seen = new Set<string>();
  const lines = logText.split(/\r?\n/);

  const fileLineErrRegex = /^(.+?):(\d+):\s+(.+)$/;
  const warningRegex = /^(?:LaTeX|Package\s+\S+|Class\s+\S+)\s+Warning:\s*(.+)$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. -file-line-error format: ./main.tex:25: Undefined control sequence.
    const flMatch = fileLineErrRegex.exec(line);
    if (flMatch && !line.startsWith("http")) {
      const file = flMatch[1].replace(/^\.\//, "").replace(/\\/g, "/");
      const lineNum = Number.parseInt(flMatch[2], 10);
      const message = flMatch[3].trim();
      const extra = lines[i + 1]?.trim().startsWith("l.") ? ` (${lines[i + 1].trim()})` : "";
      const key = `E:${file}:${lineNum}:${message}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({
          severity: "error",
          file,
          line: Number.isNaN(lineNum) ? null : lineNum,
          message: `${message}${extra}`,
          raw: line,
        });
      }
      continue;
    }

    // 2. Classic ! error format
    if (line.startsWith("! ")) {
      const message = line.slice(2).trim();
      let lineNum: number | null = null;
      for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
        const lMatch = /^l\.(\d+)\b/.exec(lines[j]);
        if (lMatch) {
          lineNum = Number.parseInt(lMatch[1], 10);
          break;
        }
      }
      const key = `E:${defaultFile}:${lineNum}:${message}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({
          severity: "error",
          file: defaultFile,
          line: lineNum,
          message,
          raw: line,
        });
      }
      continue;
    }

    // 3. LaTeX / Package warnings
    const warnMatch = warningRegex.exec(line);
    if (warnMatch) {
      const msg = warnMatch[1].trim();
      const lineRef = /on input line (\d+)/.exec(msg);
      const lineNum = lineRef ? Number.parseInt(lineRef[1], 10) : null;
      const key = `W:${defaultFile}:${lineNum}:${msg}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({
          severity: "warning",
          file: defaultFile,
          line: lineNum,
          message: msg,
          raw: line,
        });
      }
    }
  }

  return diagnostics;
}

export async function compileProject(
  projectId: string,
  overrideEngine?: TexEngineName,
  overrideMainFile?: string
): Promise<CompileResult> {
  const start = Date.now();
  const projectDir = resolveSafeProjectDir(projectId);
  const meta = getProjectMeta(projectId);
  const mainFile = overrideMainFile || meta.mainFile || "main.tex";
  const engine = overrideEngine || meta.engine || "pdflatex";

  const mainFullPath = resolveSafeProjectFile(projectId, mainFile);
  if (!fs.existsSync(mainFullPath)) {
    return {
      success: false,
      pdfAvailable: false,
      synctexAvailable: false,
      durationMs: Date.now() - start,
      engine,
      diagnostics: [
        {
          severity: "error",
          file: mainFile,
          line: null,
          message: `Main TeX file "${mainFile}" does not exist.`,
        },
      ],
      log: `Error: Main TeX file "${mainFile}" not found in project.`,
    };
  }

  const exePath = findExecutable(engine);
  if (!exePath) {
    return {
      success: false,
      pdfAvailable: false,
      synctexAvailable: false,
      durationMs: Date.now() - start,
      engine,
      diagnostics: [
        {
          severity: "error",
          file: mainFile,
          line: null,
          message: `LaTeX engine "${engine}" is not installed or not found on this machine.`,
        },
      ],
      log: `Compiler "${engine}" was not found. Please wait for MiKTeX installation to finish or install TeX Live / MiKTeX / Tectonic.`,
    };
  }

  const mainRelDir = path.dirname(mainFile);
  const compileCwd = mainRelDir === "." ? projectDir : path.join(projectDir, mainRelDir);
  const mainBase = path.basename(mainFile);
  const jobName = mainBase.replace(/\.tex$/i, "");
  const fullLogs: string[] = [];

  if (engine === "tectonic") {
    const res = await runCommandAsync(
      exePath,
      ["--synctex", "--keep-logs", mainBase],
      compileCwd
    );
    fullLogs.push(res.stdout, res.stderr);
    const pdfPath = path.join(compileCwd, `${jobName}.pdf`);
    const pdfRel = mainRelDir === "." ? `${jobName}.pdf` : `${mainRelDir}/${jobName}.pdf`;
    const synctexExists = fs.existsSync(path.join(compileCwd, `${jobName}.synctex.gz`));
    const pdfExists = fs.existsSync(pdfPath);
    const combinedLog = fullLogs.filter(Boolean).join("\n");
    return {
      success: res.code === 0 && pdfExists,
      pdfAvailable: pdfExists,
      pdfUrl: pdfExists ? `/api/projects/${projectId}/pdf?file=${encodeURIComponent(pdfRel)}&t=${Date.now()}` : undefined,
      synctexAvailable: synctexExists,
      durationMs: Date.now() - start,
      engine,
      diagnostics: parseLatexLog(combinedLog, mainFile),
      log: combinedLog,
    };
  }

  const texArgs = [
    "-interaction=nonstopmode",
    "-file-line-error",
    "-synctex=1",
    mainBase,
  ];

  // Pass 1
  const pass1 = await runCommandAsync(exePath, texArgs, compileCwd);
  fullLogs.push("=== Pass 1 ===", pass1.stdout, pass1.stderr);

  // Detect bibliography usage and run biber/bibtex if needed
  const mainTexContent = fs.readFileSync(mainFullPath, "utf8");
  const usesBiblatex = /\\usepackage(\[.*?\])?\{biblatex\}|\\addbibresource/.test(mainTexContent);
  const usesBibtex = /\\bibliography\{/.test(mainTexContent);

  let ranBib = false;
  if (usesBiblatex) {
    const biberPath = findExecutable("biber");
    if (biberPath && fs.existsSync(path.join(compileCwd, `${jobName}.bcf`))) {
      const bibRes = await runCommandAsync(biberPath, [jobName], compileCwd);
      fullLogs.push("=== Biber ===", bibRes.stdout, bibRes.stderr);
      ranBib = true;
    }
  } else if (usesBibtex) {
    const bibtexPath = findExecutable("bibtex");
    if (bibtexPath && fs.existsSync(path.join(compileCwd, `${jobName}.aux`))) {
      const auxText = fs.readFileSync(path.join(compileCwd, `${jobName}.aux`), "utf8");
      if (/\\bibdata|\\citation/.test(auxText)) {
        const bibRes = await runCommandAsync(bibtexPath, [jobName], compileCwd);
        fullLogs.push("=== BibTeX ===", bibRes.stdout, bibRes.stderr);
        ranBib = true;
      }
    }
  }

  // Pass 2 (and Pass 3 if bibliography ran or cross-refs need resolving)
  let lastExitCode = pass1.code;
  const needsSecondPass =
    ranBib ||
    /Rerun to get (cross-references|citations|outlines|page numbers) right/i.test(pass1.stdout) ||
    /\\tableofcontents|\\listoffigures|\\listoftables/.test(mainTexContent);

  if (needsSecondPass) {
    const pass2 = await runCommandAsync(exePath, texArgs, compileCwd);
    fullLogs.push("=== Pass 2 ===", pass2.stdout, pass2.stderr);
    lastExitCode = pass2.code;

    if (ranBib || /Rerun to get/i.test(pass2.stdout)) {
      const pass3 = await runCommandAsync(exePath, texArgs, compileCwd);
      fullLogs.push("=== Pass 3 ===", pass3.stdout, pass3.stderr);
      lastExitCode = pass3.code;
    }
  }

  const pdfPath = path.join(compileCwd, `${jobName}.pdf`);
  const logFilePath = path.join(compileCwd, `${jobName}.log`);
  const synctexExists = fs.existsSync(path.join(compileCwd, `${jobName}.synctex.gz`));
  const pdfExists = fs.existsSync(pdfPath);

  const rawLogFile = fs.existsSync(logFilePath) ? fs.readFileSync(logFilePath, "utf8") : "";
  const combinedLog = rawLogFile || fullLogs.filter(Boolean).join("\n");
  const pdfRel = mainRelDir === "." ? `${jobName}.pdf` : `${mainRelDir}/${jobName}.pdf`;

  const diagnostics = parseLatexLog(combinedLog, mainFile);

  return {
    success: lastExitCode === 0 && pdfExists,
    pdfAvailable: pdfExists,
    pdfUrl: pdfExists ? `/api/projects/${projectId}/pdf?file=${encodeURIComponent(pdfRel)}&t=${Date.now()}` : undefined,
    synctexAvailable: synctexExists,
    durationMs: Date.now() - start,
    engine,
    diagnostics,
    log: combinedLog,
  };
}

export async function synctexForward(
  projectId: string,
  texFile: string,
  line: number,
  pdfFile: string
): Promise<{ page: number; x: number; y: number; width: number; height: number } | null> {
  const synctexExe = findExecutable("synctex");
  if (!synctexExe) return null;

  const projectDir = resolveSafeProjectDir(projectId);
  const fullTex = resolveSafeProjectFile(projectId, texFile);
  const fullPdf = resolveSafeProjectFile(projectId, pdfFile);
  if (!fs.existsSync(fullTex) || !fs.existsSync(fullPdf)) return null;

  const res = await runCommandAsync(
    synctexExe,
    ["view", "-i", `${line}:1:${fullTex}`, "-o", fullPdf],
    projectDir,
    5000
  );

  const pageMatch = /Page:(\d+)/.exec(res.stdout);
  const xMatch = /x:([0-9.-]+)/.exec(res.stdout);
  const yMatch = /y:([0-9.-]+)/.exec(res.stdout);
  const wMatch = /W:([0-9.-]+)/.exec(res.stdout);
  const hMatch = /H:([0-9.-]+)/.exec(res.stdout);

  if (!pageMatch) return null;
  return {
    page: Number.parseInt(pageMatch[1], 10),
    x: xMatch ? Number.parseFloat(xMatch[1]) : 0,
    y: yMatch ? Number.parseFloat(yMatch[1]) : 0,
    width: wMatch ? Number.parseFloat(wMatch[1]) : 100,
    height: hMatch ? Number.parseFloat(hMatch[1]) : 20,
  };
}

export async function synctexInverse(
  projectId: string,
  pdfFile: string,
  page: number,
  x: number,
  y: number
): Promise<{ file: string; line: number } | null> {
  const synctexExe = findExecutable("synctex");
  if (!synctexExe) return null;

  const projectDir = resolveSafeProjectDir(projectId);
  const fullPdf = resolveSafeProjectFile(projectId, pdfFile);
  if (!fs.existsSync(fullPdf)) return null;

  const res = await runCommandAsync(
    synctexExe,
    ["edit", "-o", `${page}:${x}:${y}:${fullPdf}`],
    projectDir,
    5000
  );

  const inputMatch = /Input:(.+)/.exec(res.stdout);
  const lineMatch = /Line:(\d+)/.exec(res.stdout);
  if (!inputMatch || !lineMatch) return null;

  const absInput = path.resolve(inputMatch[1].trim());
  if (!absInput.startsWith(projectDir)) return null;
  const rel = path.relative(projectDir, absInput).replace(/\\/g, "/");
  return {
    file: rel,
    line: Number.parseInt(lineMatch[1], 10),
  };
}
