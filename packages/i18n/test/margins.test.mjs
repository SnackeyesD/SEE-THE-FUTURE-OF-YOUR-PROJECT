import assert from "node:assert/strict";
import test from "node:test";

import { compare } from "../scripts/check.mjs";

test("une espace de début perdue est signalée", () => {
  const sources = new Map([[" · épinglé", "écran:1"]]);
  assert.equal(compare("en", "ui", sources, { " · épinglé": " · pinned" }).length, 0);
  assert.match(compare("en", "ui", sources, { " · épinglé": "· pinned" })[0], /espace/);
});
