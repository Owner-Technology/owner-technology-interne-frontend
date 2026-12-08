import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applicationLabel, cleanAnswers, dayLabel, durationText, eventText, githubLabel, hoursLabel, serverErrors,
  statusLabel, ticketHours, ticketRef, timeText, validateGuest, validateTicket, visibleTickets,
} from './ticketsModel.js';

const APPS = [{ key: 'saas_owner', label: 'SaaS Owner' }, { key: 'autre', label: 'Autre' }];   // clés d'exemple : la liste vient du serveur
const META = {
  statuses: [{ key: 'nouveau', label: 'Nouveau' }, { key: 'en_cours', label: 'En cours' }, { key: 'livre', label: 'Livré' }],
  applications: APPS,
  forms: {
    signalement: { questions: [
      { id: 'pole', label: 'Pôle', type: 'choice', required: true, options: [{ key: 'finance', label: 'Finance' }, { key: 'sales', label: 'Sales' }] },
      { id: 'objectif', label: 'Objectif', type: 'textarea', required: true },
      { id: 'lien', label: 'Lien', type: 'text' },
    ] },
  },
};

test('a ticket needs its application, a title, its required answers and a known choice', () => {
  const form = META.forms.signalement;
  assert.deepEqual(validateTicket(form, { title: ' ', answers: {} }, APPS),
    { application: 'Choisissez l’application.', title: 'Champ obligatoire.', pole: 'Réponse obligatoire.', objectif: 'Réponse obligatoire.' });
  assert.deepEqual(validateTicket(form, { title: 'Export vide', application: 'inconnue', answers: { pole: 'rh', objectif: 'x' } }, APPS),
    { application: 'Application inconnue.', pole: 'Choix inconnu.' });
  assert.deepEqual(validateTicket(form, { title: 'Export vide', application: 'saas_owner', answers: { pole: 'finance', objectif: 'x' } }, APPS), {});
});

test('a guest is invited with first name, last name, a valid e-mail, a company and 30, 90 or 180 days', () => {
  assert.deepEqual(validateGuest({ first_name: '', last_name: ' ', email: 'pas-un-mail', company: '', days: 60 }),
    { first_name: 'Le prénom est obligatoire.', last_name: 'Le nom est obligatoire.', email: 'Adresse e-mail invalide.', company: 'La société est obligatoire.', days: 'Choisissez la durée.' });
  assert.deepEqual(validateGuest({ first_name: 'A', last_name: 'B', email: 'a@b.fr', company: 'C', days: 90 }), {});
});

test('answers are trimmed and empty ones are not sent', () => {
  assert.deepEqual(cleanAnswers(META.forms.signalement, { objectif: '  ça plante ', pole: 'sales', lien: '   ', other: 'x' }), { objectif: 'ça plante', pole: 'sales' });
});

test('server errors land under their field, or as a general message', () => {
  assert.deepEqual(serverErrors({ data: { detail: { message: 'Un invité actif a déjà cette adresse.', field: 'email' } } }), { email: 'Un invité actif a déjà cette adresse.' });
  assert.deepEqual(serverErrors({ data: { detail: { message: 'Formulaire incomplet', fields: { objectif: 'Réponse obligatoire.' } } } }),
    { objectif: 'Réponse obligatoire.', _: 'Formulaire incomplet' });
  assert.deepEqual(serverErrors({ data: { detail: [{ loc: ['body', 'title'], msg: 'Field required' }] } }), { title: 'Field required' });
  assert.deepEqual(serverErrors({ data: { detail: 'Demande de projet réservée aux directeurs' } }), { _: 'Demande de projet réservée aux directeurs' });
  assert.deepEqual(serverErrors(new Error('Failed to fetch')), { _: 'Failed to fetch' });
});

test('labels come from the server meta', () => {
  assert.equal(statusLabel(META, 'en_cours'), 'En cours');
  assert.equal(statusLabel(META, 'cadrage', 'Cadrage'), 'Cadrage');
  assert.equal(applicationLabel(META, 'saas_owner'), 'SaaS Owner');
  assert.equal(applicationLabel(META, { key: 'x', label: 'Owner Pay' }), 'Owner Pay');
  assert.equal(ticketRef({ number: 12 }), 'T-12');
});

test('the list filters by status, open or late tickets, type, application and search, newest first', () => {
  const list = [
    { number: 1, title: 'Export Excel vide', kind: 'signalement', application: { key: 'saas_owner' }, status: 'livre', updated_at: '2026-12-01T10:00:00Z' },
    { number: 2, title: 'Automatiser la paie', kind: 'projet', application: { key: 'autre' }, status: 'nouveau', updated_at: '2026-12-08T09:00:00Z' },
    { number: 3, title: 'Board lent', kind: 'signalement', application: { key: 'saas_owner' }, status: 'en_cours', late: true, updated_at: '2026-12-07T09:00:00Z' },
  ];
  assert.deepEqual(visibleTickets(list).map((t) => t.number), [2, 3, 1]);
  assert.deepEqual(visibleTickets(list, { status: 'open' }).map((t) => t.number), [2, 3]);
  assert.deepEqual(visibleTickets(list, { status: 'late' }).map((t) => t.number), [3]);
  assert.deepEqual(visibleTickets(list, { kind: 'signalement' }).map((t) => t.number), [3, 1]);
  assert.deepEqual(visibleTickets(list, { application: 'autre' }).map((t) => t.number), [2]);
  assert.deepEqual(visibleTickets(list, { query: 't-3' }).map((t) => t.number), [3]);
});

test('deadline and hours', () => {
  assert.equal(dayLabel('2026-12-10'), '10/12/2026');
  assert.equal(hoursLabel(1.5), '1,5 h');
  assert.equal(hoursLabel(null), '');
});

test('time spent is computed: running since the start, treated in once closed, nothing before the start', () => {
  assert.equal(durationText(0.2), '12 min');
  assert.equal(durationText(0), '1 min');
  assert.equal(durationText(3.9), '3 h');
  assert.equal(durationText(52), '2 j 4 h');
  assert.equal(durationText(48), '2 j');
  assert.equal(durationText(null), '');
  const now = Date.parse('2026-12-08T12:00:00Z');
  const running = { status: 'en_cours', running: true, started_at: '2026-12-08T09:00:00Z', spent_hours: 2.5 };
  assert.equal(ticketHours(running, now), 3);
  assert.equal(timeText(running, now), 'En cours depuis 3 h');
  assert.equal(timeText({ ...running, status: 'en_test' }, now + 30 * 60000), 'En cours depuis 3 h');
  assert.equal(timeText({ status: 'livre', running: false, started_at: '2026-12-01T08:00:00Z', spent_hours: 52.4 }, now), 'Traité en 2 j 4 h');
  assert.equal(timeText({ status: 'refuse', running: false, spent_hours: 0.5 }, now), 'Traité en 30 min');
  assert.equal(timeText({ status: 'nouveau', running: false, spent_hours: null }, now), '');
  assert.equal(timeText({ status: 'cadrage', running: false, started_at: null, spent_hours: null }, now), '');
});

test('GitHub links and pull requests are shown short', () => {
  const pr = { repo: 'Owner-Technology/owner-technology-interne-frontend', number: 440 };
  assert.equal(eventText(META, { kind: 'github', data: { ...pr, action: 'linked' } }), 'a ouvert la PR frontend #440');
  assert.equal(eventText(META, { kind: 'github', data: { ...pr, action: 'merged' } }), 'a fusionné la PR frontend #440');
  assert.equal(githubLabel('https://github.com/Owner-Technology/owner-technology-interne-backend/pull/491'), 'backend #491');
  assert.equal(githubLabel('https://github.com/Owner-Technology/owner-technology-interne-frontend/commit/5e2dab0abcdef'), 'frontend · 5e2dab0');
});

test('timeline lines say what changed', () => {
  assert.equal(eventText(META, { kind: 'created' }), 'a ouvert le ticket');
  assert.equal(eventText(META, { kind: 'status', data: { to: 'livre' } }), 'a passé le ticket en « Livré »');
  // Forme envoyée par le serveur : assignee_id, assignee { name }, due_on.
  const dev = { id: 'u1', name: 'Dev Un' };
  assert.equal(eventText(META, { kind: 'assign', author: { id: 'u1' }, data: { assignee_id: 'u1', assignee: dev, due_on: '2026-12-10' } }), 'a pris le ticket pour le 10/12/2026');
  assert.equal(eventText(META, { kind: 'assign', author: { id: 'u2' }, data: { assignee_id: 'u1', assignee: dev } }), 'a confié le ticket à Dev Un');
  assert.equal(eventText(META, { kind: 'assign', author: { id: 'u2' }, data: { assignee_id: 'u1' } }, [dev]), 'a confié le ticket à Dev Un');
  assert.equal(eventText(META, { kind: 'assign', data: { assignee_id: null, assignee: null } }), 'a retiré la prise en charge');
  assert.equal(eventText(META, { kind: 'application', data: { to: 'autre' } }), 'a rangé le ticket dans « Autre »');
  // Version invité : { taken, due_on }, sans nom.
  assert.equal(eventText(META, { kind: 'assign', data: { taken: true, due_on: '2026-12-10' } }, [], { guest: true }), 'a pris le ticket en charge pour le 10/12/2026');
  assert.equal(eventText(META, { kind: 'assign', data: { taken: false, due_on: null } }, [], { guest: true }), 'a remis le ticket en attente');
  assert.equal(eventText(META, { kind: 'push', data: { repo: 'Owner-Technology/owner-technology-interne-backend', sha: 'abcdef123456' } }), 'a poussé backend · abcdef1');
});

test('priority, tiles, waiting, assignee and creation date filters', async () => {
  const m = await import('./ticketsModel.js');
  const meta = { priorities: [{ key: 'haute', label: 'Haute' }], devs: [{ id: 3, name: 'Dev Un' }] };
  assert.equal(m.priorityLabel(meta, 'haute'), 'Haute');
  assert.equal(m.priorityLabel(meta, 'critique'), 'Critique');
  assert.equal(m.priorityLabel(meta, null), 'À trier');
  assert.equal(m.priorityColor(null), null);
  const list = [
    { number: 1, status: 'nouveau', waiting_reply: true, priority: 'haute', created_at: '2026-12-07T23:30:00Z', updated_at: '2026-12-08T08:00:00Z' },
    { number: 2, status: 'en_cours', assignee: { id: 3, name: 'Dev Un' }, created_at: '2026-12-06T10:00:00Z', updated_at: '2026-12-08T07:00:00Z' },
    { number: 3, status: 'en_test', assignee: { id: 9, name: 'Dev Deux' }, created_at: '2026-12-01T10:00:00Z' },
    { number: 4, status: 'livre', created_at: '2026-11-30T10:00:00Z' },
    { number: 5, status: 'cadrage', created_at: '2026-12-02T10:00:00Z' },
  ];
  assert.deepEqual(m.ticketCounts(list), { open: 2, waiting: 1, active: 2, done: 1 });
  assert.deepEqual(m.visibleTickets(list, { status: 'waiting' }).map((t) => t.number), [1]);
  assert.deepEqual(m.visibleTickets(list, { priority: 'none' }).map((t) => t.number), [2, 5, 3, 4]);
  assert.deepEqual(m.visibleTickets(list, { assignee: '3' }).map((t) => t.number), [2]);
  assert.deepEqual(m.visibleTickets(list, { assignee: 'none' }).map((t) => t.number), [1, 5, 4]);
  // 23 h 30 UTC le 07/12 = 00 h 30 à Paris le 08/12.
  assert.deepEqual(m.visibleTickets(list, { since: '2026-12-08' }).map((t) => t.number), [1]);
  assert.deepEqual(m.assigneeOptions(meta, list).map((p) => p.name), ['Dev Deux', 'Dev Un']);
  assert.equal(m.firstName('Dev Un'), 'Dev');
  assert.equal(m.eventText(meta, { kind: 'priority', data: { to: 'haute' } }), 'a mis la priorité « Haute »');
});

test('the dates line', async () => {
  const m = await import('./ticketsModel.js');
  assert.equal(m.ticketDates({ taken_at: '2026-12-07T09:00:00Z', due_on: '2026-12-09', status: 'livre', closed_at: '2026-12-08T23:30:00Z' }),
    'Pris le 07/12 · prévu le 09/12 · livré le 09/12');
  assert.equal(m.ticketDates({ due_on: '2026-12-09', status: 'en_cours' }), 'Prévu le 09/12');
  assert.equal(m.ticketDates({ status: 'nouveau' }), '');
});
