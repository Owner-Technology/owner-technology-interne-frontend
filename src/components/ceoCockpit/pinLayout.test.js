import test from 'node:test';
import assert from 'node:assert/strict';
import { placePins } from './pinLayout.js';

test('deux petits segments au début : le premier monte, le trait du second ne traverse rien', () => {
  // 891 € sur 1 200 px : 87 € puis 76 € puis 728 € ; étiquettes de 320, 300 et 350 px.
  const out = placePins([
    { from: 0, to: 117, w: 320, last: false },
    { from: 117, to: 219, w: 300, last: false },
    { from: 219, to: 1200, w: 350, last: true },
  ], 1200);
  assert.deepEqual(out[0], { x: 0, end: false, level: 1 });
  assert.deepEqual(out[1], { x: 117, end: false, level: 0 });
  // La dernière se pose au bout de son segment plutôt que d'ajouter un troisième étage.
  assert.deepEqual(out[2], { x: 1200, end: true, level: 0 });
});

test('des étiquettes qui ne se gênent pas restent au début de leur segment, sur un seul étage', () => {
  const out = placePins([{ from: 0, to: 500, w: 200, last: false }, { from: 500, to: 800, w: 200, last: true }], 1000);
  assert.deepEqual(out, [{ x: 0, end: false, level: 0 }, { x: 500, end: false, level: 0 }]);
});

test('une étiquette qui sortirait à droite s\'écrit vers la gauche', () => {
  const [only] = placePins([{ from: 900, to: 1000, w: 300, last: false }], 1000);
  assert.deepEqual(only, { x: 900, end: true, level: 0 });
});

test('une seule campagne : son étiquette part du début', () => {
  assert.deepEqual(placePins([{ from: 0, to: 400, w: 250, last: true }], 1000), [{ x: 0, end: false, level: 0 }]);
});

test('aucune étiquette n\'en chevauche une autre, même à quatre', () => {
  const pins = [
    { from: 0, to: 60, w: 260, last: false }, { from: 60, to: 130, w: 280, last: false },
    { from: 130, to: 220, w: 240, last: false }, { from: 220, to: 900, w: 300, last: true },
  ];
  const out = placePins(pins, 900);
  const boxes = out.map((o, i) => ({ ...o, l: o.end ? o.x - pins[i].w : o.x, r: o.end ? o.x : o.x + pins[i].w }));
  for (const a of boxes) for (const b of boxes) {
    if (a === b) continue;
    assert.ok(!(a.level === b.level && a.l < b.r && b.l < a.r), 'deux étiquettes se chevauchent');
    assert.ok(!(a.level > b.level && a.x > b.l && a.x < b.r), 'un trait traverse une étiquette');
  }
});
