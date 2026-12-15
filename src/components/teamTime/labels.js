// Libellés et clés de « Heures et indisponibilités », écrits une seule fois pour les deux vues et la fiche.
import { CalendarOff, Ellipsis, TreePalm } from "lucide-react";
import { PERIODS, absenceSpan, dateObject, shownType, spanLabel } from "../absences/absenceDates";

export const dayLabel = (day, year) => dateObject(day).toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// L'année n'apparaît, sur le dernier jour, que si ce n'est pas celle en cours.
export function datesLabel(row, today) {
  const end = dayLabel(row.end_date, row.end_date.slice(0, 4) !== today.slice(0, 4));
  return row.start_date === row.end_date ? end : `${dayLabel(row.start_date)} → ${end}`;
}
export const countOf = (row) => (row.period && row.period !== "full" ? PERIODS[row.period] + " · " : "") + spanLabel(absenceSpan(row, row.working_days));
export const rowKey = (row) => row.kind + "-" + row.id;
export const personKey = (row) => (row.email || "").toLowerCase();

// Une couleur par type d'indisponibilité, la même sur les étiquettes, les barres du planning et la frise de l'année.
const TYPE_TONE = { conge: "lilac", absence: "yellow", autre: "cyan" };
export const typeTone = (type) => TYPE_TONE[shownType(type)] || undefined;
// Le type se lit à sa couleur ET à son pictogramme (jamais à la couleur seule).
const ICONS = { conge: TreePalm, absence: CalendarOff, autre: Ellipsis };
export const typeIcon = (type) => ICONS[shownType(type)];
export const arrivalLabel = (start) => (start ? capital(new Date(start + "T00:00:00").toLocaleDateString("fr-FR", { month: "short", year: "numeric" })) : null);
export const daysShort = (n) => `${Number(n).toLocaleString("fr-FR")} j`;
// L'absence qui couvre un jour, parmi celles d'une personne.
export const absenceOn = (rows, day) => (rows || []).find((r) => r.start_date <= day && r.end_date >= day) || null;
