// Carte de déviation du verre liquide : plate au centre, déviée vers l'intérieur sur le bord, neutre hors de la forme.
import test from "node:test";
import assert from "node:assert/strict";
import { lensBend, lensCore, lensMapPixels } from "./liquidGlass.js";

const at = (map, x, y) => { const i = (y * map.width + x) * 4; return [map.data[i], map.data[i + 1]]; };

test("la déviation est maximale au bord et nulle là où le verre est plat", () => {
  assert.ok(lensBend(0) > 0.9);
  assert.ok(lensBend(0.5) > 0 && lensBend(0.5) < lensBend(0.1));
  assert.equal(lensBend(1), 0);
  assert.equal(lensBend(3), 0);
});

test("le centre de l'île n'est pas déformé", () => {
  const map = lensMapPixels(200, 60, 26, 13);
  assert.deepEqual(at(map, 100, 30), [128, 128]);
});

test("chaque bord va chercher son image vers l'intérieur", () => {
  const map = lensMapPixels(200, 60, 26, 13);
  assert.ok(at(map, 0, 30)[0] > 200, "bord gauche : vers la droite");
  assert.ok(at(map, 199, 30)[0] < 56, "bord droit : vers la gauche");
  assert.ok(at(map, 100, 0)[1] > 200, "bord haut : vers le bas");
  assert.ok(at(map, 100, 59)[1] < 56, "bord bas : vers le haut");
});

test("hors de la forme arrondie, rien ne bouge", () => {
  const map = lensMapPixels(200, 60, 26, 13);
  assert.deepEqual(at(map, 0, 0), [128, 128]);
});

test("une pastille plus haute que large garde un rayon valable", () => {
  const map = lensMapPixels(30, 34, 999, 13);
  assert.equal(map.data.length, 30 * 34 * 4);
  assert.ok(at(map, 15, 0)[1] > 128);
});

test("le bord reste net, le centre est dépoli", () => {
  assert.equal(lensCore(0), 0);
  assert.equal(lensCore(0.3), 0);
  assert.equal(lensCore(0.8), 1);
  const map = lensMapPixels(200, 60, 30, 13);
  const blue = (x, y) => map.data[(y * map.width + x) * 4 + 2];
  assert.equal(blue(100, 1), 0);
  assert.equal(blue(100, 30), 255);
  assert.equal(blue(0, 0), 0);
});
