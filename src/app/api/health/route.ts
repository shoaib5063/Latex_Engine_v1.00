import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { detectTexEnvironment } from "@/lib/latex";
import { buildAugmentedEnv, findExecutable } from "@/lib/paths";
import { EnvironmentStatus } from "@/lib/types";

const execFileAsync = promisify(execFile);

let cachedModels: { id: string; label: string }[] | null = null;
let cachedAt = 0;

export async function GET() {
  const tex = detectTexEnvironment();
  const agyPath = findExecutable("agy");

  let agyVersion: string | null = null;
  let agyAuthenticated = false;
  let agyModels: { id: string; label: string }[] = [];

  if (agyPath) {
    try {
      const { stdout } = await execFileAsync(agyPath, ["--version"], {
        env: buildAugmentedEnv(),
        timeout: 4000,
        windowsHide: true,
      });
      agyVersion = stdout.trim();
    } catch {
      agyVersion = null;
    }

    if (cachedModels && Date.now() - cachedAt < 5 * 60_000) {
      agyModels = cachedModels;
      agyAuthenticated = cachedModels.length > 0;
    } else {
      try {
        const { stdout } = await execFileAsync(agyPath, ["models"], {
          env: buildAugmentedEnv(),
          timeout: 15000,
          windowsHide: true,
        });
        const lines = stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("Fetching"));
        agyModels = lines.map((line) => {
          const [id, ...rest] = line.split(/\t+|\s{2,}/);
          return { id: id.trim(), label: (rest.join(" ") || id).trim() };
        });
        if (agyModels.length > 0) {
          cachedModels = agyModels;
          cachedAt = Date.now();
          agyAuthenticated = true;
        }
      } catch {
        agyAuthenticated = Boolean(cachedModels?.length);
        agyModels = cachedModels ?? [];
      }
    }
  }

  const status: EnvironmentStatus & { agyModels: { id: string; label: string }[] } = {
    tex,
    agy: {
      installed: Boolean(agyPath),
      path: agyPath,
      version: agyVersion,
      authenticated: agyAuthenticated,
    },
    agyModels,
    geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY),
  };

  return NextResponse.json(status);
}
