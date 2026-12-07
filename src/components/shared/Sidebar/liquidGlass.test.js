// Verre liquide : le décalage suit la méthode documentée (profil bombé, loi de Snell), reste de l'ordre du bord, et la
// carte est plate au centre, déviée vers l'intérieur sur le bord, neutre hors de la forme.
import test from "node:test";
import assert from "node:assert/strict";
import { lensHeight, lensMapPixels, lensProfile, lensShift } from "./liquidGlass.js";

const at = (map, x, y) => { const i = (y * map.width + x) * 4; return [map.data[i], map.data[i + 1]]; };

test("le profil du bord : nul au bord, plein là où le verre devient plat (squircle convexe)", () => {
  assert.equal(lensHeight(0), 0);
  assert.equal(lensHeight(1), 1);
  assert.ok(Math.abs(lensHeight(0.5) - (1 - 0.5 ** 4) ** 0.25) < 1e-12);
});

test("le décalage vient de la loi de Snell : hauteur × tangente de la déviation (valeur calculée à la main)", () => {
  // x = 0,3 : hauteur 0,9338 ; pente 0,4213 → 22,85° ; réfracté asin(sin 22,85° / 1,5) = 15,00° ; tan 7,85° = 0,1378.
  assert.ok(Math.abs(lensShift(0.3, 1) - 0.9338 * 0.1378) < 0.002, String(lensShift(0.3, 1)));
  assert.equal(lensShift(0, 1), 0);
  assert.equal(lensShift(1, 1), 0);
});

test("le décalage est le plus fort près du bord, s'éteint vers le plat, et reste de l'ordre de la largeur du bord", () => {
  const p = lensProfile(1.5);
  assert.equal(p.bend.length, 127);
  assert.equal(Math.max(...p.bend), 1);
  assert.ok(p.bend.indexOf(1) < 12, "maximum près du bord");
  assert.ok(p.bend[126] < 0.01, "plat au bout du bord");
  assert.ok(p.max > 0.3 && p.max < 1.2, `décalage maximal ${p.max} largeur de bord`);
  for (let k = 12; k < 126; k++) assert.ok(p.bend[k + 1] <= p.bend[k] + 1e-9, "décroît sans rebond");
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

test("l'échelle du filtre : deux fois le plus grand décalage, en pixels", () => {
  const map = lensMapPixels(200, 60, 26, 20, 1.5);
  assert.ok(Math.abs(map.scale - lensProfile(1.5).max * 20 * 2) < 1e-9);
});

test("une pastille plus haute que large garde un rayon et un bord valables", () => {
  const map = lensMapPixels(30, 34, 999, 22);
  assert.equal(map.data.length, 30 * 34 * 4);
  assert.ok(at(map, 15, 0)[1] > 128);
  assert.deepEqual(at(map, 15, 17), [128, 128]);
});
