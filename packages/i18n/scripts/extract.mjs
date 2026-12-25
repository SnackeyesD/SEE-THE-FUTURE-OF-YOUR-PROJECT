/** Textes à traduire : appels `t`, `msg` et `plural` des écrans, textes du catalogue moteur. */
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ts = createRequire(import.meta.url)("typescript");

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const SOURCES = ["apps/desktop/src", "packages/ui/src"];
const CATALOG = "packages/protocol/src/catalog.generated.ts";
const PYTHON = [
  "packages/engine/engine",
  "packages/reporting/see_reporting",
  "apps/desktop/src-tauri/sidecar/sidecar",
];
const EXAMPLES = "data/examples";
const EXAMPLE_IDENTIFIERS = new Set(["id", "url", "sourceUrl"]);
const TEXT_FIELDS = new Set([
  "label",
  "title",
  "description",
  "limitation",
  "warning",
  "targetLabel",
  "unit",
  "soldLabel",
  "summary",
]);

/** Planches de développement, absentes du parcours utilisateur. */
const DEV_ONLY = /(ComponentsShowcase|TokenBoard)\.tsx$/;
/** Noms propres et symboles affichés tels quels. */
const UNTRANSLATED = new Set(["See The Future", "SF"]);

function walk(directory, files = []) {
  for (const entry of readdirSync(join(ROOT, directory), { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path, files);
    else if (DEV_ONLY.test(entry.name)) continue;
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.|\.d\.ts$/.test(entry.name)) files.push(path);
  }
  return files;
}

function parse(path) {
  const kind = path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(
    path,
    readFileSync(join(ROOT, path), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
}

/** @returns {{ keys: Map<string, string>, errors: string[] }} */
export function extractUi(sources = SOURCES) {
  const keys = new Map();
  const errors = [];
  for (const path of sources.flatMap((source) => (/\.tsx?$/.test(source) ? [source] : walk(source)))) {
    const file = parse(path);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        const texts =
          name === "plural"
            ? node.arguments.slice(1, 3)
            : name === "t" || name === "msg"
              ? node.arguments.slice(0, 1)
              : [];
        for (const argument of texts) {
          const line = file.getLineAndCharacterOfPosition(argument.getStart()).line + 1;
          const where = `${relative(ROOT, join(ROOT, path)).split(sep).join("/")}:${line}`;
          if (ts.isStringLiteral(argument)) keys.set(argument.text, where);
          else if (ts.isTemplateExpression(argument)) errors.push(`${where} texte non constant`);
        }
      }
      if (ts.isJsxText(node) && /\p{L}{2}/u.test(node.text) && !UNTRANSLATED.has(node.text.trim())) {
        const line = file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        errors.push(`${path.split(sep).join("/")}:${line} texte affiché sans t() : ${node.text.trim()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return { keys, errors };
}

export function extractCatalog() {
  const keys = new Map();
  const visit = (node) => {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isStringLiteral(node.initializer) &&
      TEXT_FIELDS.has(node.name.getText().replace(/"/g, "")) &&
      /\p{L}{2}/u.test(node.initializer.text) &&
      !/^currency(\/|$)/.test(node.initializer.text)
    ) {
      keys.set(node.initializer.text, CATALOG);
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(CATALOG));
  return keys;
}

/** Phrases des projets d'exemple, traduites à l'affichage et à l'import ; jamais un identifiant. */
export function extractExamples() {
  const keys = new Map();
  for (const entry of readdirSync(join(ROOT, EXAMPLES), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = `${EXAMPLES}/${entry.name}/template.json`;
    const template = JSON.parse(readFileSync(join(ROOT, path), "utf8"));
    const visit = (value, field) => {
      if (EXAMPLE_IDENTIFIERS.has(field)) return;
      if (typeof value === "string") {
        if (value.includes(" ")) keys.set(value, path);
      } else if (value && typeof value === "object") {
        for (const [key, item] of Object.entries(value)) visit(item, Array.isArray(value) ? field : key);
      }
    };
    visit(template);
  }
  return keys;
}

/** Textes écrits en Python : appels `t` et `msg` du moteur, du rapport et du sidecar. */
export function extractPython() {
  const keys = new Map();
  for (const directory of PYTHON) {
    for (const name of readdirSync(join(ROOT, directory))) {
      if (!name.endsWith(".py")) continue;
      const source = readFileSync(join(ROOT, directory, name), "utf8");
      for (const call of source.matchAll(/\b(?:t|msg)\(\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g)) {
        const text = [...call[1].matchAll(/"(?:[^"\\]|\\.)*"/g)].map((part) => JSON.parse(part[0])).join("");
        const line = source.slice(0, call.index).split("\n").length;
        keys.set(text, `${directory}/${name}:${line}`);
      }
    }
  }
  return keys;
}

export function placeholders(text) {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
}
