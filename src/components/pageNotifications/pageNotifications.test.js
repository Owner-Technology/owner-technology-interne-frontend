import test from 'node:test';
import assert from 'node:assert/strict';
import {
  badgeText, dedupe, describe, forPage, groupByDay, idsOf, intentOf, isComplete, mergeLists, pageOfMenuItem,
  pageOfNotification, pageView, shortAge,
} from './pageNotifications.js';

// Données inventées, aux formes écrites par le serveur.
const at = (minutes) => new Date(Date.parse('2026-12-08T10:00:00Z') - minutes * 60000).toISOString();
const note = { id: 'a', type: 'finance_note_mention', title: 'Auteur Test vous a mentionné dans une note interne', message: 'Atelier Test : à vérifier',
  created_at: at(1), data: { client_id: 7, numero_client: 'n°7', note_id: '3', client: 'Atelier Test', path: '/tracking-finance?client=7&onglet=echanges' } };
const resume = { id: 'b', type: 'finance_resume_after_exit', title: 'n°8 repassé en « Signé » après une résiliation',
  message: 'Boutique Test (n°8) : résiliation au 01/11/2026, repassé en « Signé ».', created_at: at(2), data: { client_id: 8, numero_client: 'n°8', path: '/tracking-finance?client=8' } };
const board = { id: 'c', type: 'board_mention', title: 'Auteur Test vous a mentionné', message: 'Atelier Test : bonjour', created_at: at(3),
  data: { numero_client: 'n°7', comment_id: 41, client: 'Atelier Test', path: '/ceo/optilex-board?client=n%C2%B07&focus=comments' } };
const cabinet = { id: 'd', type: 'board_mention', title: 't', message: 'm', created_at: at(4), data: { path: '/optilex-board?client=n%C2%B07&focus=comments' } };
const weather = { id: 'e', type: 'owner_rating_regression', title: 'Baisse de la note client — 4/5 → 2/5',
  message: 'Atelier Test (n°7) : mécontent, 2/5.\nRappeler\nPar Auteur Test', created_at: at(5), data: { numero_client: 'n°7', meteo_id: 12 } };
const noNumber = { id: 'f', type: 'optilex_contract_alert', title: 'x', message: 'y', created_at: at(6), data: {} };
const salesMention = { id: 'g', type: 'board_mention', title: 't', message: 'm', created_at: at(7), data: { path: '/tracking-sheet?lead=4&focus=comments' } };
const pool = { id: 'h', type: 'pool_lead', title: 't', message: 'm', created_at: at(8), data: {} };
const all = [note, resume, board, cabinet, weather, noNumber, salesMention, pool];
const engine = (items, unreadCount = items.filter((n) => !n.read).length, extra = {}) => ({ items, unreadCount, byPage: null, byPageAt: 0, ...extra });

test('chaque notification va sur la page qu’elle ouvre, les autres sur aucune', () => {
  assert.equal(pageOfNotification(note, 'finance_team'), 'finance');
  assert.equal(pageOfNotification(resume, 'finance_director'), 'finance');
  assert.equal(pageOfNotification(board, 'ceo'), 'board');
  assert.equal(pageOfNotification(cabinet, 'optilex'), 'board');
  assert.equal(pageOfNotification(weather, 'ceo'), 'board');
  assert.equal(pageOfNotification(noNumber, 'optilex'), 'board');
  assert.equal(pageOfNotification(salesMention, 'sales'), null);
  assert.equal(pageOfNotification(pool, 'admin'), null);
  assert.equal(pageOfNotification(null, 'admin'), null);
  assert.deepEqual(forPage(all, 'finance', 'admin').map((n) => n.id), ['a', 'b']);
  assert.deepEqual(forPage(all, 'board', 'admin').map((n) => n.id), ['c', 'd', 'e', 'f']);
});

test('entrées de menu qui portent une pastille', () => {
  assert.equal(pageOfMenuItem('dispatch'), 'finance');
  assert.equal(pageOfMenuItem('page:optilex-board'), 'board');
  assert.equal(pageOfMenuItem('perf_sales'), null);
});

test('la même notification envoyée deux fois compte une fois et se lit d’un coup', () => {
  const twin = { id: 'x', type: 'onboarding_google_change', title: 'T : N', message: 'm', created_at: at(1), data: { numero_client: 'n°1', lead_id: 5 } };
  const other = { ...twin, id: 'y', data: { lead_id: 5, numero_client: 'n°1' }, read: true };
  const later = { ...twin, id: 'z', created_at: at(90) };
  const out = dedupe([twin, other, later]);
  assert.deepEqual(out.map((n) => n.id), ['x', 'z']);
  assert.deepEqual(idsOf(out[0]), ['x', 'y']);
  assert.equal(out[0].read, false);
});

test('deux messages différents ne sont jamais confondus', () => {
  const one = { ...board, id: 'm1', data: { ...board.data, comment_id: 1 } };
  const two = { ...board, id: 'm2', data: { ...board.data, comment_id: 2 } };
  assert.equal(dedupe([one, two]).length, 2);
});

test('liste du menu complète : la page se compte sans rien demander de plus', () => {
  const view = pageView('finance', { role: 'admin', engine: engine(all) });
  assert.equal(view.count, 2);
  assert.deepEqual(view.unread.map((n) => n.id), ['a', 'b']);
  assert.equal(view.all, null);
});

test('rien de connu : pas de compteur (jamais « 0 » à la place)', () => {
  const view = pageView('finance', { role: 'admin' });
  assert.equal(view.count, null);
  assert.equal(view.unread, null);
});

test('liste du menu partielle : compte du serveur, moins les lectures enregistrées depuis', () => {
  const partial = engine([pool], 40, { byPage: { finance: 3, board: 0 }, byPageAt: 1000 });
  assert.equal(isComplete(partial), false);
  assert.equal(pageView('finance', { role: 'admin', engine: partial }).count, 3);
  assert.equal(pageView('board', { role: 'admin', engine: partial }).count, 0);
  const read = new Map([['a', { at: 2000, page: 'finance', primary: true }], ['old', { at: 500, page: 'finance', primary: true }]]);
  assert.equal(pageView('finance', { role: 'admin', engine: partial, read }).count, 2);
});

test('serveur sans compte par page : la liste complète des non lues complète celle du menu', () => {
  const partial = engine([pool], 40);
  assert.equal(pageView('finance', { role: 'admin', engine: partial }).count, null);
  const view = pageView('finance', { role: 'admin', engine: partial, all: { list: [pool, note, resume, board], at: 5 } });
  assert.equal(view.count, 2);
});

test('une lecture enregistrée sort des non lus et reste dans « Tous », lue', () => {
  const read = new Map([['a', { at: 1, page: 'finance', primary: true }]]);
  const history = { list: [note, resume, { ...note, id: 'old', created_at: at(5000), read: true }], limit: 500 };
  const view = pageView('finance', { role: 'admin', engine: engine(all), history, read });
  assert.deepEqual(view.unread.map((n) => n.id), ['b']);
  assert.equal(view.count, 1);
  assert.deepEqual(view.all.map((n) => [n.id, !!n.read]), [['a', true], ['b', false], ['old', true]]);
  assert.equal(view.truncated, false);
});

test('« Tous » contient aussi les non lues trop anciennes, sans doublon, les plus récentes d’abord', () => {
  const merged = mergeLists([{ id: 'a', created_at: at(10), read: true }], [{ id: 'a', created_at: at(10) }, { id: 'z', created_at: at(9000) },
    { id: 'n', created_at: at(1).replace('Z', '') }]);
  assert.deepEqual(merged.map((n) => n.id), ['n', 'a', 'z']);
  assert.equal(merged[1].read, true);
});

test('texte d’une ligne : quoi, où, quel client, sans répéter son nom', () => {
  assert.deepEqual(describe(note), { title: 'Auteur Test vous a mentionné dans une note interne', client: 'Atelier Test', numero: 'n°7',
    excerpt: 'À vérifier', where: 'Note interne' });
  assert.deepEqual(describe(resume), { title: 'Repassé en « Signé » après une résiliation', client: 'Boutique Test', numero: 'n°8',
    excerpt: 'Résiliation au 01/11/2026, repassé en « Signé ».', where: 'États à traiter' });
  const alert = describe({ type: 'optilex_client_repeche', title: 'Client repêché : Atelier Test',
    message: 'Atelier Test (n°7) reste client : repêché par Auteur Test.', data: { numero_client: 'n°7' } });
  assert.deepEqual(alert, { title: 'Client repêché', client: 'Atelier Test', numero: 'n°7', excerpt: 'Reste client : repêché par Auteur Test.', where: 'Repêchage' });
  assert.equal(describe(weather).client, 'Atelier Test');
  assert.match(describe(weather).excerpt, /^Mécontent, 2\/5\./);
});

test('cible Finance : la note exacte, ou la décision à prendre', () => {
  assert.deepEqual(intentOf('finance', note, 'admin'), { client: 7, tab: 'exchanges', note: '3', target: { kind: 'note', id: '3' } });
  assert.deepEqual(intentOf('finance', resume, 'finance_team'), { client: 8, tab: 'payments', target: { kind: 'state-review' } });
  assert.equal(intentOf('finance', { type: 'finance_note_mention', data: {} }, 'admin'), null);
});

test('cible du board : le message, la météo, la rubrique ou le bloc exact', () => {
  assert.deepEqual(intentOf('board', board, 'ceo'), { numero: 'n°7', tab: 'echanges', target: { kind: 'comment', id: '41' }, comment: '41' });
  assert.deepEqual(intentOf('board', weather, 'ceo'), { numero: 'n°7', tab: 'echanges', target: { kind: 'weather', id: '12' }, rating: '12' });
  const of = (type, data) => intentOf('board', { type, data: { numero_client: 'n°7', ...data } }, 'ceo');
  assert.deepEqual(of('optilex_client_repeche', { sheet_id: 9 }).target, { kind: 'history', id: 'conservation-9' });
  assert.equal(of('optilex_client_repeche', { sheet_id: 9 }).tab, 'historique');
  assert.deepEqual(of('optilex_resiliation_alert', { comment_id: 4 }).target, { kind: 'comment', id: '4' });
  assert.equal(of('optilex_resiliation_alert', { comment_id: null }).tab, 'historique');
  assert.deepEqual(of('optilex_contract_alert', {}).target, { kind: 'convention' });
  assert.deepEqual(of('onboarding_google_change', {}).target, { kind: 'rdv' });
  assert.equal(intentOf('board', noNumber, 'ceo'), null);
});

test('âge court et jours, à l’heure de Paris', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  assert.equal(shortAge('2026-12-07T11:59:40Z', now), 'à l’instant');
  assert.equal(shortAge('2026-12-07T11:48:00', now), '12 min');
  assert.equal(shortAge('2026-12-07T09:00:00Z', now), '3 h');
  assert.equal(shortAge('2026-12-06T20:00:00Z', now), 'hier');
  assert.match(shortAge('2026-12-03T10:00:00Z', now), /^3 déc/);
  assert.equal(shortAge(null, now), '');
  const groups = groupByDay([{ created_at: '2026-12-07T09:00:00Z' }, { created_at: '2026-12-06T09:00:00Z' },
    { created_at: '2026-12-03T09:00:00Z' }, { created_at: '2026-11-03T09:00:00Z' }], now);
  assert.deepEqual(groups.map((g) => g.label), ['Aujourd’hui', 'Hier', '7 derniers jours', 'Plus ancien']);
});

test('compteur borné', () => {
  assert.equal(badgeText(7), '7');
  assert.equal(badgeText(140), '99+');
});
