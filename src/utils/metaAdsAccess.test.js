import test from 'node:test';
import assert from 'node:assert/strict';
import { getVisibleSections } from './sidebarPermissions.js';

// Meta Ads ouvert aux RH (26/10) : l'onglet apparaît dans leur Acquisition. Depuis le 06/11 ils voyaient aussi « Gestion des
// leads » (lecture seule de la direction) ; retirée des menus le 19/11 (utils/hiddenPages.js).
const sections=[{key:'human',items:[{id:'work_hours'}]},{key:'acquisition',items:[{id:'perf_sales'},{id:'meta_ads'},{id:'leads_management'}]}];
const ids=(role)=>getVisibleSections(sections,role).flatMap(s=>s.items.map(item=>item.id));
// Depuis le 03/12/2026, Meta Ads n'est plus au menu que des admins (utils/hiddenPages.js) : la page reste ouverte par son adresse.
test('Meta Ads is in the menu of admins only',()=>{
  assert.deepEqual(ids('hr'),['work_hours','perf_sales']);
  assert.deepEqual(ids('admin'),['work_hours','perf_sales','meta_ads','leads_management']);
});
for (const role of ['sales','customer_success_manager']) {
  test(`${role} still does not see Meta Ads`,()=>{
    assert.equal(ids(role).includes('meta_ads'),false);
  });
}
