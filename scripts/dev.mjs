import { spawn } from "node:child_process";
const env = {
  ...process.env,
  WRANGLER_REGISTRY_PATH: "/tmp/packpassport-registry",
  WRANGLER_LOG_PATH: "/tmp/packpassport-wrangler.log",
};
const children = [
  spawn(
    "pnpm",
    ["exec", "wrangler", "dev", "--port", "18987", "--inspector-port", "18988"],
    { stdio: "inherit", env },
  ),
  spawn("pnpm", ["exec", "vite", "--host", "127.0.0.1", "--port", "3000"], {
    stdio: "inherit",
    env,
  }),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((c) => c.kill("SIGTERM"));
  process.exitCode = code;
}
children.forEach((c) => c.on("exit", (code) => stop(code || 0)));
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
