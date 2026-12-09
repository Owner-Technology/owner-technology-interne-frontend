// workYear.test.js — l'année de travail va de septembre à août (dev 08/12/2026 : « Année de sept. à août »).
// Lancement : `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';

import { workYearOf, workYearOfWeek, yearEnd, yearLabel, yearMonths, yearMondays, yearStart } from './workYear.js';
import { buildPeriod } from './workHoursPeriod.js';

const week = (monday, people, countedUntil = null) => {
  const d0 = new Date(monday + 'T00:00:00');
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(d0); d.setDate(d.getDate() + i); return d.toLocaleDateString('fr-CA'); });
  return { week_start: monday, counted_until: countedUntil || days[6], days, people };
};
const person = (daily, extra = {}) => ({ email: 'a@x.fr', name: 'A', pole: 'Devs', accessible: true, daily, total: daily.reduce((a, h) => a + h, 0), working_days: [1, 2, 3, 4, 5], ...extra });

test('le 31 août ferme une année, le 1er septembre en ouvre une', () => {
  assert.equal(workYearOf('2026-08-31'), 2025);
  assert.equal(workYearOf('2026-09-01'), 2026);
  assert.equal(workYearOf('2026-12-08'), 2026);
  assert.equal(workYearOf('2027-01-04'), 2026);
  assert.equal(yearStart(2026), '2026-09-01');
  assert.equal(yearEnd(2026), '2027-08-31');
  assert.equal(yearLabel(2026), '2026–2027');
});

test('les douze mois vont de septembre à août', () => {
  const months = yearMonths(2026);
  assert.equal(months.length, 12);
  assert.deepEqual([months[0], months[3], months[4], months[11]], ['2026-09', '2026-12', '2027-01', '2027-08']);
});

test('la semaine à cheval sur le 1er septembre ouvre la nouvelle année', () => {
  // Le 1er septembre 2026 est un mardi : la semaine du lundi 31 août appartient à 2026–2027.
  assert.equal(workYearOfWeek('2026-08-31'), 2026);
  assert.equal(workYearOfWeek('2026-08-24'), 2025);
  const mondays = yearMondays(2026, { since: '2026-05-04', until: '2026-12-07' });
  assert.equal(mondays[0], '2026-08-31');
  assert.equal(mondays.at(-1), '2026-12-07');
  assert.equal(mondays.length, 15);
});

test('rien avant le premier relevé : 2025–2026 commence à la première semaine lue', () => {
  const mondays = yearMondays(2025, { since: '2026-05-04', until: '2026-12-07' });
  assert.equal(mondays[0], '2026-05-04');
  assert.equal(mondays.at(-1), '2026-08-24');
});

test('vue Année : une colonne par mois, les jours d’août de la semaine à cheval ne comptent pas', () => {
  const weeks = [
    week('2026-08-31', [person([8, 8, 8, 8, 8, 0, 0])]),   // lun 31 août hors année, 4 jours en septembre
    week('2026-09-28', [person([8, 8, 8, 8, 8, 0, 0])]),   // 3 jours en septembre, 2 en octobre
    week('2026-10-05', [person([8, 8, 0, 0, 0, 0, 0])], '2026-10-06'),
  ];
  const period = buildPeriod({ mode: 'year', weeks, from: yearStart(2026), to: yearEnd(2026), months: yearMonths(2026) });
  assert.equal(period.cells.length, 12);
  const row = period.rows[0];
  assert.equal(row.cells[0].key, '2026-09');
  assert.equal(row.cells[0].hours, 56);          // 4 + 3 jours × 8 h
  assert.equal(row.cells[1].hours, 32);          // 2 + 2 jours × 8 h
  assert.equal(row.total, 88);
  assert.equal(row.cells[2].future, true);       // novembre : aucun jour relevé
  assert.equal(row.expectedNow, 88);             // 11 jours travaillés écoulés × 8 h
});
