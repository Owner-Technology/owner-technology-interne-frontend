// Date-only arithmetic deliberately uses UTC: no DST or browser-timezone drift.
import { isHoliday } from "../../utils/frenchHolidays.js";
// Libellés de tous les types connus. `conge` y reste pour que les indisponibilités déjà
// enregistrées (historique, planning, tooltips) gardent leur libellé.
// RH 15/12/2026 : l'équipe est prestataire, pas salariée : ni « maladie » ni « absence », on parle
// d'indisponibilité. « Maladie » ne se déclare plus et ne s'affiche plus ; les anciennes lignes
// `maladie` se lisent « Indisponibilité », comme `absence`.
export const TYPES = {
  conge: "Congé vacances",
  maladie: "Indisponibilité",
  absence: "Indisponibilité",
  autre: "Autre",
};
// Le type d'une ligne tel qu'il se montre (couleur, pictogramme) : une ancienne « maladie » est une indisponibilité.
export const shownType = (type) => (type === "maladie" ? "absence" : type);
// Types proposés à la déclaration : pas de congé vacances (l'équipe est entièrement prestataire), plus de maladie.
export const DECLARABLE_TYPES = Object.fromEntries(
  Object.entries(TYPES).filter(([type]) => type !== "conge" && type !== "maladie"),
);
export const PERIODS = {
  full: "Journée entière",
  am: "Matin",
  pm: "Après-midi",
};
// Plus de validation (RH 15/12/2026) : une déclaration est effective tout de suite ; « Vu » est l'accusé de réception
// de la direction/RH (`validated_at` côté serveur).
export const STATUSES = {
  pending: "En attente",
  declared: "Non vue",
  approved: "Vue",
  rejected: "Refusée",
  cancelled: "Annulée",
};
export const todayParis = () =>
  new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const dateObject = (day) => new Date(`${day}T12:00:00Z`);
export const nextDay = (day, offset = 1) => {
  const d = dateObject(day);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
export const fmtDate = (day) =>
  dateObject(day).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const rangeLabel = (item) =>
  item.start_date === item.end_date
    ? fmtDate(item.start_date)
    : `${fmtDate(item.start_date)} → ${fmtDate(item.end_date)}`;
export const daysLabel = (n) => `${Number(n).toLocaleString("fr-FR")} j`;
export function restrictedFinance(start, end) {
  if (!start || !end || end < start) return false;
  const d = dateObject(start),
    last = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate();
  return d.getUTCDate() <= 5 || end >= `${start.slice(0, 7)}-${last - 4}`;
}
// Jour travaillé pour une personne : un jour de son rythme qui n'est pas férié.
const worksOn = (day, workingDays) => workingDays.includes(dateObject(day).getUTCDay() || 7) && !isHoliday(day);
export function duration(item, workingDays = [1, 2, 3, 4, 5]) {
  if (!item.start_date || !item.end_date || item.end_date < item.start_date)
    return 0;
  let total = 0;
  for (let day = item.start_date; day <= item.end_date; day = nextDay(day)) {
    if (worksOn(day, workingDays))
      total += item.period === "am" || item.period === "pm" ? 0.5 : 1;
  }
  return total;
}
// LA RÈGLE DU DÉCOMPTE (08/12/2026), la même que `absence_span` côté serveur (app/services/absence_policy.py) :
// une absence va de son premier à son dernier jour, tous deux inclus ; seuls comptent les jours du rythme de la
// personne (lundi-vendredi par défaut), hors jours fériés (dev 08/12/2026 : « les jours fériés, c'est pas une
// absence »), une demi-journée vaut 0,5. Un samedi ou un dimanche en bout de période ne change donc rien. La reprise
// est le premier jour travaillé (ni hors rythme, ni férié) après le dernier jour d'absence.
// Tout nombre de jours affiché pour UNE absence vient d'ici : jamais la part d'un mois sous le même libellé.
export function absenceSpan(item, workingDays = [1, 2, 3, 4, 5]) {
  const days = duration(item, workingDays);
  if (!item.start_date || !item.end_date || item.end_date < item.start_date || !workingDays.length)
    return { days, resume: null };
  if (item.period === "am" || item.period === "pm") return { days, resume: null };
  let resume = nextDay(item.end_date);
  while (!worksOn(resume, workingDays)) resume = nextDay(resume);
  return { days, resume };
}
// Part d'une absence qui tombe dans une période (un mois affiché) : sert aux totaux de la période, pas à l'absence.
export const daysWithin = (item, start, end, workingDays) =>
  duration(
    {
      ...item,
      start_date: item.start_date > start ? item.start_date : start,
      end_date: item.end_date < end ? item.end_date : end,
    },
    workingDays,
  );
export const countLabel = (n) =>
  `${Number(n).toLocaleString("fr-FR")} ${n >= 2 ? "jours" : "jour"}`;
const resumeDay = (day) =>
  dateObject(day).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const spanLabel = ({ days, resume }) =>
  !days
    ? "Aucun jour travaillé sur ces dates"
    : countLabel(days) + (resume ? ` · reprise ${resumeDay(resume)}` : "");
export function periodOnDay(items, day) {
  const periods = items
    .filter(
      (a) =>
        a.start_date <= day &&
        a.end_date >= day &&
        (!a.status || ["declared", "approved"].includes(a.status)),
    )
    .map((a) => a.period || "full");
  if (
    periods.includes("full") ||
    (periods.includes("am") && periods.includes("pm"))
  )
    return "full";
  return periods[0] || null;
}
