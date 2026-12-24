/** Refuse une traduction absente, en trop, vide, ou dont les variables diffèrent du français. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT, extractCatalog, extractExamples, extractPython, extractUi, placeholders } from "./extract.mjs";

export const TRANSLATED = ["en", "es", "de", "pt-BR"];

/** @returns {string[]} */
/** Un texte assemblé garde ses espaces : sans eux, deux mots se collent à l'écran. */
const margins = (text) => `${/^\s/.test(text)}${/\s$/.test(text)}`;

export function compare(language, domain, sources, catalog) {
  const problems = [];
  for (const [text, where] of sources) {
    const translation = catalog[text];
    if (translation === undefined) problems.push(`${language}/${domain} absent : « ${text} » (${where})`);
    else if (!translation.trim()) problems.push(`${language}/${domain} vide : « ${text} » (${where})`);
    else if (placeholders(text).join() !== placeholders(translation).join())
      problems.push(`${language}/${domain} variables différentes : « ${text} » → « ${translation} »`);
    else if (margins(text) !== margins(translation))
      problems.push(`${language}/${domain} espace de début ou de fin perdu : « ${text} »`);
  }
  for (const text of Object.keys(catalog))
    if (!sources.has(text)) problems.push(`${language}/${domain} inutilisé : « ${text} »`);
  return problems;
}

export function check() {
  const { keys, errors } = extractUi();
  const core = new Map([...extractCatalog(), ...extractExamples()]);
  const report = new Map([...extractPython()].filter(([text]) => !core.has(text)));
  const problems = [...errors];
  for (const language of TRANSLATED) {
    const read = (domain) =>
      JSON.parse(readFileSync(join(ROOT, "packages/i18n/locales", language, `${domain}.json`), "utf8"));
    const [coreTexts, uiTexts, reportTexts] = [read("core"), read("ui"), read("report")];
    problems.push(...compare(language, "core", core, coreTexts), ...compare(language, "ui", keys, uiTexts),
      ...compare(language, "report", report, reportTexts));
    for (const text of Object.keys(uiTexts))
      if (text in coreTexts && coreTexts[text] !== uiTexts[text])
        problems.push(`${language} deux traductions pour « ${text} »`);
  }
  return { problems, count: new Set([...keys.keys(), ...core.keys(), ...report.keys()]).size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { problems, count } = check();
  if (problems.length) {
    console.error(problems.join("\n"));
    console.error(`i18n:check : ${problems.length} problème(s).`);
    process.exit(1);
  }
  console.log(`i18n:check OK — ${count} textes, ${TRANSLATED.length} traductions.`);
}
