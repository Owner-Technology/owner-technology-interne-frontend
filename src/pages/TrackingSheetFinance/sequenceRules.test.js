// Séquences de relance configurées par la finance : le modèle de l'écran (sequenceRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  audienceReady, blankRule, conditionFor, dayLabel, editable, euros, fieldGroups, insertAt, journey, matchesSearch, missingFor, payloadOf, pickerRows,
  portfolioOf, portfolioOptions, presetsOn, renderTemplate, renderWhatsApp, sampleValues, scheduleLabel, schedulePayload, signatureDraft, signatureMissing,
  smsShape, stepTiming, templateGroups, toggleExcluded, unknownVariables, variablesIn, withKind, togglePreset, withPortfolio, badLink, clientValues, parsePasted, perClientOf, setClientValues, stepValuesFor, whatsappParts, withPerClient,
} from './sequenceRules.js';

const META = {
  fields: [
    { key: 'months', group: 'L’impayé', label: 'Impayé depuis', type: 'number', unit: 'mois', options: [] },
    { key: 'ever_paid', group: 'Les paiements', label: 'A déjà payé', type: 'bool', options: [] },
    { key: 'payment_mode', group: 'Les paiements', label: 'Modalité de paiement', type: 'enum', options: [{ value: 'MONTHLY', label: 'Mensuel' }, { value: 'YEARLY', label: 'Annuel' }] },
  ],
  operators: { number: [{ key: 'gte', label: 'au moins' }, { key: 'between', label: 'entre' }], bool: [{ key: 'is', label: 'est' }], enum: [{ key: 'in', label: 'est' }] },
  skips: [{ key: 'loss', label: 'Perte actée', locked: true }, { key: 'promise', label: 'Promesse de règlement en cours', locked: false }],
  variables: [{ key: 'societe', label: 'Nom de la société', sample: 'Société Exemple' }, { key: 'montant', label: 'Reste dû', sample: '369,60 €' }],
};

const ME = '11111111-1111-1111-1111-111111111111';
const COLLEAGUE = '22222222-2222-2222-2222-222222222222';
const WA = {
  ...META,
  me: ME,
  people: [{ id: COLLEAGUE, name: 'Camille Exemple' }, { id: ME, name: 'Moi Exemple' }],
  whatsapp: { templates: [
    { name: 'mandat_sepa_relance_1', label: 'Mandat SEPA à signer', group: 'Mandat non signé', rank: 1, text: 'Bonjour {{prenom}}, voici le lien : {{lien}}',
      fixed: [{ key: 'lien', label: 'Lien de paiement', per_client: true }] },
    { name: 'impayes_relance_2', label: 'Mensualités impayées, 2e relance', group: 'Impayés', rank: 2, text: 'Bonjour {{prenom}}, {{montant}} €', fixed: [] },
    { name: 'impayes_relance_1', label: 'Mensualités impayées', group: 'Impayés', rank: 1, text: 'Bonjour {{prenom}}, {{nombre}} mensualités', fixed: [] },
  ] },
};

test('une nouvelle séquence : créances antérieures de mes clients, un WhatsApp, tous les garde-fous cochés', () => {
  const rule = blankRule(WA);
  assert.deepEqual(rule.definition, { match: 'all', conditions: [
    { field: 'referent', op: 'in', value: [ME], value2: '' }, { field: 'months', op: 'gte', value: '1', value2: '' }] });
  assert.deepEqual(rule.skip, ['loss', 'promise']);
  assert.deepEqual(rule.steps, [{ channel: 'whatsapp', delay_days: 0, subject: '', body: '', template: 'impayes_relance_1', params: {} }]);
  assert.deepEqual(rule.excluded_clients, []);
  // Sans portefeuille (la direction) : tous les clients.
  assert.equal(portfolioOf(blankRule(META).definition), 'all');
  assert.equal(rule.send_hour, 10);
  assert.equal(rule.repeat_after_days, null);
  assert.equal(rule.schedule.kind, 'daily');
});

test('le rythme : une seule fois, chaque jour, chaque semaine, chaque mois', () => {
  const weekdays = [{ key: 0, label: 'lundi' }, { key: 3, label: 'jeudi' }];
  assert.equal(scheduleLabel({ kind: 'daily' }, weekdays), 'Chaque jour ouvré');
  assert.equal(scheduleLabel({ kind: 'weekly', days: [0, 3] }, weekdays), 'Chaque lundi, jeudi');
  assert.equal(scheduleLabel({ kind: 'monthly', day: 5 }, weekdays), 'Le 5 de chaque mois');
  assert.equal(scheduleLabel({ kind: 'once', date: '2026-11-20' }, weekdays), 'Une seule fois, le 20 novembre');
  assert.equal(scheduleLabel({ kind: 'once', date: '' }, weekdays), 'Une seule fois, dès l’activation');
  assert.equal(dayLabel('2026-01-05'), '5 janvier');
  // Le serveur ne reçoit que ce qui sert au rythme choisi.
  const full = { kind: 'weekly', date: '2026-11-20', days: [3, 0], day: 5 };
  assert.deepEqual(schedulePayload(full), { kind: 'weekly', days: [0, 3] });
  assert.deepEqual(schedulePayload({ ...full, kind: 'monthly' }), { kind: 'monthly', day: 5 });
  assert.deepEqual(schedulePayload({ ...full, kind: 'once' }), { kind: 'once', date: '2026-11-20' });
  assert.deepEqual(schedulePayload({ ...full, kind: 'daily' }), { kind: 'daily' });
  // Chaque lundi ou chaque mois : un client toujours en retard la reçoit de nouveau ; une seule fois : jamais.
  const draft = blankRule(META);
  assert.deepEqual(withKind(draft, 'weekly'), { schedule: { ...draft.schedule, kind: 'weekly' }, repeat_after_days: 7 });
  assert.equal(withKind(draft, 'monthly').repeat_after_days, 28);
  assert.equal(withKind({ ...draft, repeat_after_days: 30 }, 'once').repeat_after_days, null);
  assert.deepEqual(payloadOf({ ...draft, name: 'Relance', ...withKind(draft, 'weekly') }).schedule, { kind: 'weekly', days: [0] });
});

test('les conditions sont rangées par thème, dans l’ordre du serveur', () => {
  assert.deepEqual(fieldGroups(META).map((g) => [g.name, g.fields.map((f) => f.key)]),
    [['L’impayé', ['months']], ['Les paiements', ['ever_paid', 'payment_mode']]]);
});

test('changer de champ remet la comparaison et la valeur du nouveau type', () => {
  assert.deepEqual(conditionFor(META, 'ever_paid'), { field: 'ever_paid', op: 'is', value: true, value2: '' });
  assert.deepEqual(conditionFor(META, 'payment_mode'), { field: 'payment_mode', op: 'in', value: ['MONTHLY'], value2: '' });
});

test('l’aperçu attend que chaque condition soit remplie', () => {
  const rule = { ...blankRule(META), definition: { match: 'all', conditions: [{ field: 'months', op: 'gte', value: '', value2: '' }] } };
  assert.equal(audienceReady(META, rule), false);
  rule.definition.conditions[0].value = '2';
  assert.equal(audienceReady(META, rule), true);
  rule.definition.conditions[0] = { field: 'months', op: 'between', value: '1', value2: '' };
  assert.equal(audienceReady(META, rule), false);
  rule.definition.conditions[0].value2 = '3,5';
  assert.equal(audienceReady(META, rule), true);
  rule.definition.conditions.push({ field: 'payment_mode', op: 'in', value: [] });
  assert.equal(audienceReady(META, rule), false);
  assert.equal(audienceReady(META, { definition: { conditions: [] } }), false);
});

test('ce qui part au serveur : le premier message sans délai, l’objet seulement pour un e-mail', () => {
  const draft = { ...blankRule(META), name: 'Impayés de deux mois', repeat_after_days: '30',
    steps: [{ channel: 'sms', delay_days: 5, subject: 'ignoré', body: 'Bonjour' }, { channel: 'email', delay_days: '3', subject: 'Impayé', body: 'Bonjour,' }] };
  const sent = payloadOf(draft, 'abc');
  assert.equal(sent.rule_id, 'abc');
  assert.deepEqual(sent.steps, [{ channel: 'sms', delay_days: 0, subject: null, body: 'Bonjour' }, { channel: 'email', delay_days: 3, subject: 'Impayé', body: 'Bonjour,' }]);
  assert.equal(sent.repeat_after_days, 30);
  assert.equal('rule_id' in payloadOf(draft), false);
});

test('une séquence relue du serveur redevient modifiable telle quelle', () => {
  const back = editable({ name: 'Relance', scope: 'owner', definition: { match: 'any', conditions: [{ field: 'months', op: 'gte', value: '2' }] },
    skip: ['loss'], steps: [{ channel: 'email', delay_days: 0, subject: null, body: 'Bonjour,' }], send_hour: 14, repeat_after_days: 60,
    schedule: { kind: 'once', date: null } }, META);
  assert.equal(back.definition.match, 'any');
  assert.equal(back.definition.conditions[0].value2, '');
  assert.equal(back.steps[0].subject, '');
  assert.deepEqual([back.scope, back.send_hour, back.repeat_after_days, back.skip], ['owner', 14, 60, ['loss']]);
  assert.deepEqual(back.schedule, { kind: 'once', date: '', days: [0], day: 5 });
});

test('les variables sont remplacées, et une variable inconnue est signalée', () => {
  const values = sampleValues(META, null);
  assert.equal(renderTemplate('{{ societe }} doit {{montant}}. {{inconnu}}', values), 'Société Exemple doit 369,60 €. ');
  assert.deepEqual(variablesIn('{{montant}} {{ Societe }}', '{{montant}}'), ['montant', 'societe']);
  assert.deepEqual(unknownVariables(META, 'Bonjour {{prenom}}', '{{montant}}'), ['prenom']);
  assert.deepEqual(sampleValues(META, { sample: { values: { societe: 'Vraie société' } } }), { societe: 'Vraie société' });
});

test('la longueur d’un SMS est comptée comme chez l’opérateur', () => {
  assert.deepEqual(smsShape('a'.repeat(160)), { length: 160, parts: 1, unicode: false, odd: [] });
  assert.equal(smsShape('a'.repeat(161)).parts, 2);
  assert.equal(smsShape('Montant : 100 €').length, 16);
  const odd = smsShape('Merci de régulariser, ça presse.');
  assert.deepEqual([odd.unicode, odd.odd, odd.parts], [true, ['ç'], 1]);
  assert.equal(smsShape('ê'.repeat(71)).parts, 2);
});

test('une variable s’insère à l’endroit du curseur', () => {
  assert.deepEqual(insertAt('Vous devez .', 11, 11, '{{montant}}'), { text: 'Vous devez {{montant}}.', caret: 22 });
  assert.deepEqual(insertAt('abc', undefined, undefined, 'X'), { text: 'abcX', caret: 4 });
  assert.deepEqual(insertAt('abcdef', 1, 4, 'X'), { text: 'aXef', caret: 2 });
});

test('le parcours se lit en jours depuis l’entrée', () => {
  const steps = [{ channel: 'sms', delay_days: 0 }, { channel: 'email', delay_days: 3 }, { channel: 'sms', delay_days: 7 }];
  assert.deepEqual(journey(steps).map((s) => [s.label, s.day]), [['SMS', 0], ['E-mail', 3], ['SMS', 10]]);
  assert.equal(stepTiming(steps[0], 0), 'Part dès que le client entre dans la séquence');
  assert.equal(stepTiming(steps[1], 1), 'Part 3 jours après le message précédent');
  assert.equal(stepTiming({ delay_days: 1 }, 1), 'Part 1 jour après le message précédent');
});

test('les montants s’écrivent à la française', () => {
  assert.equal(euros(260).replace(/\s/g, ' '), '260 €');
  assert.equal(euros(1234.5).replace(/\s/g, ' '), '1 234,50 €');
});

test('la signature : le formulaire part du compte et dit ce qui manque', () => {
  assert.deepEqual(signatureDraft(null), { full_name: '', title: '', phone: '', email: '' });
  const form = signatureDraft({ full_name: 'Camille Test', title: '', phone: null, email: 'camille@owner.test', photo_url: 'x' });
  assert.deepEqual(form, { full_name: 'Camille Test', title: '', phone: '', email: 'camille@owner.test' });
  assert.equal(signatureMissing(form), 'Indiquez votre titre.');
  assert.equal(signatureMissing({ ...form, title: 'Chargée de facturation' }), null);
  assert.equal(signatureMissing({ ...form, title: 'Chargée de facturation', email: 'camille' }), 'Indiquez une adresse e-mail valide.');
  assert.equal(signatureMissing({ ...form, full_name: ' ' }), 'Indiquez votre prénom et votre nom.');
  const draft = blankRule(META);
  assert.equal(draft.signature_user_id, null);
  assert.equal(payloadOf({ ...draft, signature_user_id: 'abc' }).signature_user_id, 'abc');
});

test('les filtres en un clic s’empilent, gardent le portefeuille et se retirent', () => {
  const draft = blankRule(WA);
  assert.deepEqual(presetsOn(draft.definition), ['prior']);
  const stacked = { ...draft, ...togglePreset(draft, 'not_auto') };
  const both = { ...stacked, ...togglePreset(stacked, 'promise') };
  assert.deepEqual(presetsOn(both.definition), ['prior', 'not_auto', 'promise']);
  assert.equal(portfolioOf(both.definition), ME);
  assert.deepEqual(both.skip, ['loss']);
  const current = { ...both, ...togglePreset(both, 'current') };
  assert.deepEqual(presetsOn(current.definition), ['current', 'not_auto', 'promise']);
  const back = { ...current, ...togglePreset(current, 'promise') };
  assert.deepEqual(presetsOn(back.definition), ['current', 'not_auto']);
  assert.ok(back.skip.includes('promise'));
});

test('le portefeuille : mes clients, ceux d’une collègue, ou tous', () => {
  assert.deepEqual(portfolioOptions(WA).map((o) => [o.key, o.label]), [[ME, 'Mes clients'], [COLLEAGUE, 'Camille'], ['all', 'Tous']]);
  const twins = { me: ME, people: [{ id: 'a', name: 'Camille Martin' }, { id: 'b', name: 'Camille Durand' }, { id: 'c', name: 'Nora Petit' }] };
  assert.deepEqual(portfolioOptions(twins).map((o) => o.label), ['Mes clients', 'Camille Martin', 'Camille Durand', 'Nora', 'Tous']);
  const def = blankRule(WA).definition;
  assert.equal(portfolioOf(withPortfolio(def, COLLEAGUE)), COLLEAGUE);
  assert.deepEqual(withPortfolio(def, 'all').conditions.map((c) => c.field), ['months']);
  assert.deepEqual(fieldGroups({ fields: [...META.fields, { key: 'referent', group: 'Le client', type: 'person' }] }).flatMap((g) => g.fields.map((f) => f.key)),
    ['months', 'ever_paid', 'payment_mode']);
  assert.deepEqual(conditionFor({ ...WA, fields: [{ key: 'referent', type: 'person' }], operators: { person: [{ key: 'in' }] } }, 'referent').value, [ME]);
});

test('une étape WhatsApp : le modèle rempli pour le client, et ce qui reste à saisir', () => {
  const [mandat] = WA.whatsapp.templates;
  const values = { societe: 'SAS Test', wa_prenom: 'Julien', wa_nombre: '3' };
  assert.equal(renderWhatsApp(mandat, values, {}), 'Bonjour Julien, voici le lien : [Lien de paiement]');
  assert.equal(renderWhatsApp(mandat, values, { lien: 'https://pay.test/a' }), 'Bonjour Julien, voici le lien : https://pay.test/a');
  assert.deepEqual(missingFor(mandat, { params: {} }, 1).map((f) => f.key), ['lien']);
  assert.deepEqual(missingFor(mandat, { per_client: [], params: { lien: 'https://pay.test/a' } }, 1), []);
  assert.deepEqual(templateGroups(WA).map((g) => [g.name, g.templates.map((t) => t.name)]),
    [['Impayés', ['impayes_relance_1', 'impayes_relance_2']], ['Mandat non signé', ['mandat_sepa_relance_1']]]);
  const sent = payloadOf({ ...blankRule(WA), name: 'WA', excluded_clients: [4],
    steps: [{ channel: 'whatsapp', delay_days: 9, subject: 'x', body: 'y', template: 'mandat_sepa_relance_1', params: { lien: 'https://x' } }] });
  assert.deepEqual(sent.steps, [{ channel: 'whatsapp', delay_days: 0, template: 'mandat_sepa_relance_1', params: { lien: 'https://x' }, client_params: {} }]);
  assert.deepEqual(sent.excluded_clients, [4]);
  const back = editable({ name: 'WA', steps: [{ channel: 'whatsapp', delay_days: 0, template: 'impayes_relance_2', params: {} }], excluded_clients: [4] }, WA);
  assert.deepEqual([back.steps[0].template, back.steps[0].body, back.excluded_clients], ['impayes_relance_2', '', [4]]);
});

test('lien, facture, motif client par client : saisie, sélection, liste collée, aperçu du client', () => {
  const [mandat] = WA.whatsapp.templates;
  const step = { template: 'mandat_sepa_relance_1', params: { lien: 'https://pour-tous' } };
  assert.deepEqual(perClientOf(mandat, step), ['lien']);                       // par défaut : propre à chaque client
  assert.deepEqual(withPerClient(mandat, step, 'lien', false), []);
  assert.deepEqual(perClientOf(mandat, { ...step, per_client: [] }), []);
  assert.deepEqual(stepValuesFor(mandat, { ...step, per_client: [] }, 7), { lien: 'https://pour-tous' });
  const filled = { ...step, client_params: setClientValues({}, [7, 8], 'lien', 'https://pay.test/liste') };
  assert.deepEqual(stepValuesFor(mandat, filled, 8), { lien: 'https://pay.test/liste' });
  assert.deepEqual(missingFor(mandat, filled, 9).map((f) => f.label), ['Lien de paiement']);
  assert.deepEqual(setClientValues(filled.client_params, [8], 'lien', ' '), { 7: { lien: 'https://pay.test/liste' } });
  assert.equal(badLink('lien', 'pay.test'), true);
  assert.equal(badLink('lien', 'https://pay.test/a'), false);
  assert.deepEqual(missingFor(mandat, { ...filled, client_params: { 9: { lien: 'pay.test' } } }, 9).map((f) => f.key), ['lien']);
  const clients = [{ client_id: 7, numero_client: 'n°107', societe: 'SAS Alpha' }, { client_id: 8, numero_client: 'n°108', societe: 'Beta' }];
  const pasted = parsePasted('107\thttps://a.test/1\nbeta;https://b.test/2\n999 https://c.test\n\n108', clients, ['lien']);
  assert.deepEqual(pasted.values, { 7: { lien: 'https://a.test/1' }, 8: { lien: 'https://b.test/2' } });
  assert.deepEqual([pasted.found, pasted.unknown], [2, ['999 https://c.test', '108']]);
  const two = parsePasted('n°107\tF-1\tprovision insuffisante', clients, ['reference', 'motif']);
  assert.deepEqual(two.values, { 7: { reference: 'F-1', motif: 'provision insuffisante' } });
  const row = { client_id: 7, societe: 'SAS Alpha', wa: { prenom: 'Léa' } };
  const parts = whatsappParts(mandat, clientValues(row, {}), stepValuesFor(mandat, filled, 9));
  assert.deepEqual(parts.filter((p) => p.missing).map((p) => p.text), ['[Lien de paiement]']);
  assert.equal(renderWhatsApp(mandat, clientValues(row, {}), stepValuesFor(mandat, filled, 7)), 'Bonjour Léa, voici le lien : https://pay.test/liste');
  const sent = payloadOf({ ...blankRule(WA), name: 'WA', steps: [{ channel: 'whatsapp', template: 'mandat_sepa_relance_1', params: {}, per_client: ['lien'], client_params: filled.client_params }] });
  assert.deepEqual(sent.steps[0].per_client, ['lien']);
  assert.deepEqual(sent.steps[0].client_params, filled.client_params);
});

test('la liste à cocher : visés cochés, retirés décochés, triés par montant ; cocher et décocher', () => {
  const rows = pickerRows({ clients: [{ client_id: 1, amount: 100, societe: 'B' }, { client_id: 2, amount: 300, societe: 'A' }],
    excluded_clients: [{ client_id: 3, amount: 200, societe: 'C', referent_name: 'Camille' }] });
  assert.deepEqual(rows.map((r) => [r.client_id, r.checked]), [[2, true], [3, false], [1, true]]);
  assert.deepEqual(toggleExcluded([3], 1, false), [1, 3]);
  assert.deepEqual(toggleExcluded([1, 3], 3, true), [1]);
  assert.equal(matchesSearch(rows[1], 'cami'), true);
  assert.equal(matchesSearch(rows[0], 'zzz'), false);
});
