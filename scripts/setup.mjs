import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { backendDir, frontendDir, projectRoot } from "./python.mjs";

const isWindows = process.platform === "win32";
const npmCommand = isWindows ? "npm.cmd" : "npm";
const systemPython = isWindows ? "python" : "python3";
const venvPython = isWindows
  ? join(backendDir, ".venv", "Scripts", "python.exe")
  : join(backendDir, ".venv", "bin", "python3");

function run(label, command, args, cwd = projectRoot) {
  console.log(`\n[blacksite] ${label}`);
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: isWindows && command === npmCommand });
  if (result.error) {
    console.error(`[blacksite] ${label} failed: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[blacksite] ${label} failed with exit code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(venvPython)) {
  run("creating Python virtual environment", systemPython, ["-m", "venv", join("backend", ".venv")]);
} else {
  console.log("[blacksite] reusing existing Python virtual environment");
}

run("installing backend dependencies", venvPython, ["-m", "pip", "install", "-r", "requirements-dev.txt"], backendDir);
run("installing frontend dependencies", npmCommand, ["install"], frontendDir);
run("installing desktop dependencies", npmCommand, ["install"]);

console.log(
  "\n[blacksite] setup complete.\n" +
    "  npm run dev         React UI + FastAPI backend in the browser\n" +
    "  npm run dev:desktop Tauri desktop shell + backend\n" +
    "  npm test            backend and frontend test suites\n",
);
