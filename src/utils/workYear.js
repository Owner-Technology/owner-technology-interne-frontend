// workYear.js — l'année de travail d'Owner : de septembre à août (dev 08/12/2026 : « Année de sept. à août »).
// Une seule définition pour la page « Heures et absences » : la moyenne par semaine, les jours off, la frise et la vue
// Année lisent toutes ces bornes. Une année se nomme par son année de départ (2026 = septembre 2026 → août 2027).
// Aucun React ici.
import { addDays, iso, mondayOf, fromIso } from "./workHoursPeriod.js";

const pad = (n) => String(n).padStart(2, "0");

export const workYearOf = (day) => { const y = Number(day.slice(0, 4)); return day.slice(5, 7) >= "09" ? y : y - 1; };
export const yearStart = (y) => `${y}-09-01`;
export const yearEnd = (y) => `${Number(y) + 1}-08-31`;
export const yearLabel = (y) => `${y}–${Number(y) + 1}`;
// Les douze mois, de septembre à août : « 2026-09 » … « 2027-08 ».
export const yearMonths = (y) => Array.from({ length: 12 }, (_, i) => `${Number(y) + (i >= 4 ? 1 : 0)}-${pad(((8 + i) % 12) + 1)}`);
// Une semaine appartient à l'année de son dimanche : celle qui est à cheval sur le 1er septembre ouvre la nouvelle
// année. Même règle que le serveur (work_year_weeks) : la moyenne par semaine compte les mêmes semaines des deux côtés.
export const workYearOfWeek = (monday) => workYearOf(addDays(monday, 6));
// Les lundis d'une année de travail, bornés à [since, until] (rien avant le premier relevé, rien après la semaine en cours).
export function yearMondays(y, { since, until }) {
  const out = [];
  for (let m = iso(mondayOf(fromIso(yearStart(y)))); workYearOfWeek(m) === Number(y) && m <= until; m = addDays(m, 7)) if (m >= since) out.push(m);
  return out;
}
