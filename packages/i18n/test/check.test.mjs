import assert from "node:assert/strict";
import { test } from "node:test";

import { check, compare } from "../scripts/check.mjs";

const sources = new Map([["Bonjour {nom}", "a.tsx:1"]]);

test("signale une traduction absente, vide, en trop ou aux variables différentes", () => {
  assert.match(compare("en", "ui", sources, {})[0], /absent/);
  assert.match(compare("en", "ui", sources, { "Bonjour {nom}": " " })[0], /vide/);
  assert.match(compare("en", "ui", sources, { "Bonjour {nom}": "Hello {name}" })[0], /variables/);
  assert.match(compare("en", "ui", sources, { "Bonjour {nom}": "Hello {nom}", Vieux: "Old" })[0], /inutilisé/);
  assert.deepEqual(compare("en", "ui", sources, { "Bonjour {nom}": "Hello {nom}" }), []);
});

test("tous les textes de l'application sont traduits", () => {
  assert.deepEqual(check().problems, []);
});
