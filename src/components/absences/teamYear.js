// Ce que l'année dit d'une personne côté absences, pour la ligne « Équipe » et sa fiche : ses absences effectives,
// ses jours off de l'année de travail [start, end] (pris jusqu'à aujourd'hui, à venir), par type, l'absence en cours et la prochaine.
// Les jours suivent LA règle du décompte (absenceDates.js) : jours du rythme de la personne, demi-journée 0,5.
import { countDays } from "./absenceOverview.js";

export function yearByPerson(rows, start, end, today) {
  const own = new Map();
  for (const row of rows) {
    if (row.kind !== "absence" || row.end_date < start || row.start_date > end) continue;
    const key = (row.email || "").toLowerCase();
    if (!own.has(key)) own.set(key, []);
    own.get(key).push(row);
  }
  const people = new Map();
  for (const [key, list] of own) {
    list.sort((a, b) => a.start_date.localeCompare(b.start_date));
    const total = countDays(list, start, end);
    const taken = today < start ? 0 : countDays(list, start, today < end ? today : end);
    // Par type, dans l'ordre où ils apparaissent dans l'année.
    const byType = [...new Set(list.map((r) => r.absence_type))].map((type) => ({ type, days: countDays(list.filter((r) => r.absence_type === type), start, end) })).filter((t) => t.days > 0);
    people.set(key, {
      rows: list,
      byType,
      total,
      taken,
      upcoming: total - taken,
      current: list.find((r) => r.start_date <= today && r.end_date >= today) || null,
      next: list.find((r) => r.start_date > today) || null,
    });
  }
  return people;
}
