const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const testDir = path.join(root, ".local-test");
const queueDir = path.join(testDir, "queue");

fs.rmSync(testDir, { recursive: true, force: true });
fs.mkdirSync(queueDir, { recursive: true });

const env = { ...process.env, QUEUE_DIRECTORY: queueDir };
const isWindows = process.platform === "win32";

function startPnpm(args) {
  return spawn("pnpm", args, {
    cwd: root,
    env,
    shell: true,
    stdio: "inherit",
    detached: !isWindows,
  });
}

const children = [
  startPnpm(["--filter", "notifications", "mail:dev"]),
  startPnpm(["-r", "--parallel", "run", "start:test"]),
  startPnpm(["run", "simulate:payments"]),
];

console.log("");
console.log("Modo de teste: MailDev, Captura com Playwright e fila filesystem.");
console.log("  Web          http://localhost:3000");
console.log("  Gateway      http://localhost:3009  (documentação em /docs)");
console.log("  MailDev      http://127.0.0.1:1080");
console.log("  Pagamentos   http://localhost:3010/simulador  (simulador de confirmação)");
console.log(`  Spool        ${queueDir}`);
console.log("");

let stopping = false;

function stopAll(code) {
  if (stopping) return;
  stopping = true;

  for (const child of children) {
    if (child.exitCode !== null || child.pid === undefined) continue;

    if (isWindows) {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
    }
  }

  process.exit(code);
}

for (const child of children) {
  child.on("exit", (code) => stopAll(code ?? 1));
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
