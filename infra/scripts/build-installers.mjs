// Construit l'installeur du système courant et son empreinte SHA-256 (ADR 0030).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const tauri = join(repoRoot, "apps/desktop/src-tauri");
const output = join(repoRoot, "dist/installers");
const target = { linux: "deb", darwin: "dmg", win32: "nsis" }[process.platform];
if (!target) throw new Error(`système non pris en charge : ${process.platform}`);

const json = (path) => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const versions = {
  "package.json": json("package.json").version,
  "apps/desktop/package.json": json("apps/desktop/package.json").version,
  "tauri.conf.json": json("apps/desktop/src-tauri/tauri.conf.json").version,
  "Cargo.toml": readFileSync(join(tauri, "Cargo.toml"), "utf8").match(/^version = "(.+)"$/m)[1],
};
if (new Set(Object.values(versions)).size !== 1) {
  console.error("✗ versions différentes :", versions);
  process.exit(1);
}

function run(args) {
  // npm est un script .cmd sous Windows : il lui faut un shell.
  const result = spawnSync("npm", args, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(1);
}

if (!existsSync(join(repoRoot, "apps/desktop/public/pyodide/pyodide.asm.wasm"))) {
  run(["run", "sandbox:sync"]);
}
run(["run", "sidecar:build"]);
const bundles = join(tauri, "target/release/bundle", target);
rmSync(bundles, { recursive: true, force: true });
run(["run", "build", "-w", "@see/desktop", "--",
  "--bundles", target, "--config", "src-tauri/tauri.release.conf.json"]);

mkdirSync(output, { recursive: true });
const extension = { deb: ".deb", dmg: ".dmg", nsis: ".exe" }[target];
for (const file of readdirSync(bundles).filter((name) => name.endsWith(extension))) {
  const name = file.replaceAll(" ", "-");
  copyFileSync(join(bundles, file), join(output, name));
  const bytes = readFileSync(join(output, name));
  const hash = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(output, `${name}.sha256`), `${hash}  ${name}\n`);
  console.log(`✓ ${name} — ${(bytes.length / 1e6).toFixed(1)} Mo — ${hash}`);
}
