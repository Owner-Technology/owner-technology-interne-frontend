import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isUnderConstruction } from "./underConstruction.js";

// Le menu des tableaux de bord (dashboardMenu.jsx, du JSX que Node n'importe pas) lu comme texte : chaque onglet et son nom.
const menu = readFileSync(new URL("./dashboardMenu.jsx", import.meta.url), "utf8");
const tabs = [...menu.matchAll(/\{ key: '([a-z_]+)', label: (['"])(.+?)\2/g)].map(([, key, , label]) => ({ key, label }));

test("le point orange est posé sur les six pages en construction, et seulement sur elles (dev 11/12/2026)", () => {
  const marked = tabs.filter((t) => isUnderConstruction(t.key)).map((t) => t.label).sort();
  assert.deepEqual(marked, ["Analyse financière", "Gestion des ads", "Perf Sales", "Perf Setters", "Séquences email", "Variables Sales"]);
});

test("une page de « Mes pages » hérite du point par son onglet", () => {
  assert.equal(isUnderConstruction("ads_management"), true);
  assert.equal(isUnderConstruction("leaderboard"), false);
  assert.equal(isUnderConstruction(undefined), false);
});
