import test from 'node:test';
import assert from 'node:assert/strict';
import { leadCountRows, withUniqueDays } from './model.js';

const december = { shown: 952, unique: 952, webinar: 0, duplicates: 5, site: 6, gap: 0, meta: 963 };

test('le détail va des leads uniques au compteur de Meta', () => {
  assert.deepEqual(leadCountRows(december).map((r) => [r.key, r.value]), [['unique', '952'], ['duplicates', '+ 5'], ['site', '+ 6'], ['meta', '963']]);
});

test('un écart se dit avec son signe, le webinaire à part', () => {
  assert.deepEqual(leadCountRows({ ...december, duplicates: 2, site: 0, gap: -10, unique: 850, meta: 842 }).map((r) => r.value), ['850', '+ 2', '− 10', '842']);
  assert.equal(leadCountRows({ ...december, webinar: 30, meta: 993 })[1].value, '+ 30');
});

test('pas d’astérisque quand les deux comptes sont égaux ou que Meta n’est pas lu', () => {
  assert.equal(leadCountRows({ ...december, duplicates: 0, site: 0, meta: 952 }), null);
  assert.equal(leadCountRows({ ...december, meta: null, gap: null }), null);
  assert.equal(leadCountRows(undefined), null);
});

test('jour par jour : leads uniques affichés, coût par lead sur ceux de Meta', () => {
  const days = [{ date: '2026-12-28', leads: 43, spend: 963.05 }];
  assert.deepEqual(withUniqueDays(days, { ...december, by_day: { '2026-12-28': 42 } }), [{ date: '2026-12-28', leads: 42, meta_leads: 43, spend: 963.05 }]);
  assert.equal(withUniqueDays(days, { ...december, webinar: 3, by_day: {} }), days);
  assert.equal(withUniqueDays(days, null), days);
});
