import test from 'node:test';
import assert from 'node:assert/strict';

import { matchesSectors, sectorCounts, sectorKeyOf, sectorSelection } from './sectorFilter.js';

test('lit le secteur du board, « none » sans board ou sans secteur', () => {
  assert.equal(sectorKeyOf({ secteur_activite: 'BTP' }), 'BTP');
  assert.equal(sectorKeyOf({ secteur_activite: '  ' }), 'none');
  assert.equal(sectorKeyOf(null), 'none');
});

test('ne garde que les clés secteur du menu Filtre', () => {
  const picked = sectorSelection(new Set(['secteur:BTP', 'etat:Signé', 'secteur:none', 'loss']));
  assert.deepEqual([...picked], ['BTP', 'none']);
});

test('les secteurs cochés se cumulent ; rien de coché laisse tout passer', () => {
  const sectors = new Set(['BTP', 'none']);
  assert.equal(matchesSectors({ secteur_activite: 'BTP' }, sectors), true);
  assert.equal(matchesSectors(null, sectors), true);
  assert.equal(matchesSectors({ secteur_activite: 'Restauration' }, sectors), false);
  assert.equal(matchesSectors({ secteur_activite: 'Restauration' }, new Set()), true);
});

test('compte par secteur, du plus fréquent au moins fréquent, non renseigné en dernier', () => {
  const rows = [{ secteur_activite: 'BTP' }, null, { secteur_activite: 'Micro créche' }, { secteur_activite: 'BTP' }];
  const label = (s) => (s === 'Micro créche' ? 'Micro-crèche' : s);
  assert.deepEqual(sectorCounts(rows, label), [
    { key: 'BTP', count: 2, label: 'BTP' },
    { key: 'Micro créche', count: 1, label: 'Micro-crèche' },
    { key: 'none', count: 1, label: 'Non renseigné' },
  ]);
});
