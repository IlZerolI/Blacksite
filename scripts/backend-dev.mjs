import { spawn } from "node:child_process";

import { backendDir, resolvePython } from "./python.mjs";

const desktop = process.argv.includes("--desktop");
const python = resolvePython();
const port = process.env.BLACKSITE_API_PORT ?? "8756";

const args = [
  "-m",
  "uvicorn",
  "app.main:create_app",
  "--factory",
  "--host",
  "127.0.0.1",
  "--port",
  port,
];

if (process.env.BLACKSITE_RELOAD === "1") {
  args.push("--reload");
}

console.log(`[blacksite] backend: ${python} ${args.join(" ")}`);

const child = spawn(python, args, {
  cwd: backendDir,
  env: {
    ...process.env,
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
    BLACKSITE_DESKTOP_SHELL: desktop ? "desktop" : "browser",
  },
  stdio: "inherit",
  windowsHide: false,
});

const shutdown = (signal) => {
  if (!child.killed) child.kill(signal);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

child.on("error", (error) => {
  console.error(
    `[blacksite] failed to launch the backend: ${error.message}\n` +
      "Run `npm run setup` to create the Python virtual environment.",
  );
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
