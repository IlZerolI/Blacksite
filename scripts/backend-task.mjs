import { spawnSync } from "node:child_process";

import { backendDir, resolvePython } from "./python.mjs";

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/backend-task.mjs <python args>");
  process.exit(1);
}

const result = spawnSync(resolvePython(), args, {
  cwd: backendDir,
  stdio: "inherit",
  env: { ...process.env, PYTHONIOENCODING: "utf-8" },
});

if (result.error) {
  console.error(
    `[blacksite] could not run the backend interpreter: ${result.error.message}\n` +
      "Run `npm run setup` first.",
  );
  process.exit(1);
}

process.exit(result.status ?? 1);
