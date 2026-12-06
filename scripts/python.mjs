import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
export const backendDir = join(projectRoot, "backend");
export const frontendDir = join(projectRoot, "frontend");

/** Prefer the project virtual environment, fall back to the system interpreter. */
export function resolvePython() {
  const candidates =
    process.platform === "win32"
      ? [join(backendDir, ".venv", "Scripts", "python.exe")]
      : [join(backendDir, ".venv", "bin", "python3"), join(backendDir, ".venv", "bin", "python")];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  return process.platform === "win32" ? "python" : "python3";
}
