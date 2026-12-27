// Empaquette le moteur Python avec son interpréteur (ADR 0030).
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const tauri = join(repoRoot, "apps/desktop/src-tauri");
const project = join(tauri, "sidecar");
const output = join(tauri, "sidecar-dist");
const build = join(tauri, "target/sidecar-build");

// Version livrée aux utilisateurs, fixée pour que toutes les machines produisent la même.
const PYTHON = "3.11";

// Environnement à part : celui du développement ne reçoit pas PyInstaller.
const env = { ...process.env, UV_PROJECT_ENVIRONMENT: join(tauri, "target/sidecar-venv") };

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", env, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(`✗ ${command} ${args.slice(0, 3).join(" ")} : code ${result.status}`);
    process.exit(1);
  }
  return result;
}

const uv = ["run", "--project", project, "--python", PYTHON, "--locked", "--no-dev", "--group", "package"];
rmSync(output, { recursive: true, force: true });
run("uv", [
  ...uv, "pyinstaller", "--noconfirm", "--clean", "--log-level", "WARN",
  "--onedir", "--console", "--name", "sidecar",
  "--distpath", output, "--workpath", build, "--specpath", build,
  "--collect-submodules", "sidecar", "--collect-data", "sidecar",
  // Garde les licences des bibliothèques livrées.
  "--recursive-copy-metadata", "see-sidecar",
  "--exclude-module", "tkinter",
  join(project, "packaging/entry.py"),
]);

const name = process.platform === "win32" ? "sidecar.exe" : "sidecar";
const executable = join(output, "sidecar", name);
if (!existsSync(executable)) throw new Error(`moteur absent : ${executable}`);
const reply = run(executable, [], {
  stdio: ["pipe", "pipe", "inherit"],
  encoding: "utf8",
  timeout: 60_000,
  input: '{"jsonrpc":"2.0","id":1,"method":"health","params":{}}\n',
});
const health = JSON.parse(reply.stdout.trim().split("\n")[0]).result;
console.log(`✓ moteur empaqueté — protocole ${health.protocolVersion}, Python ${health.python}`);
