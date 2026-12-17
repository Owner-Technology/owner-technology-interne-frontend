// Les chiffres et les dates du tableau de bord s'écrivent ici, une seule fois : un même chiffre affiché à deux
// endroits (vue d'ensemble, onglet Meta Ads, budgets) sort de la même fonction, donc au même arrondi.
import { eur } from '../../pages/TrackingSheetFinance/statistics/model.js';

export const daysIn = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
export const perDay = (n, days) => (days > 0 && n != null ? String(Math.round((n / days) * 10) / 10).replace('.', ',') : '–');

export const euros = (n) => (n == null ? '–' : eur(Math.round(n)));
export const eur2 = (n) => (n == null ? '–' : eur(n, 2));
export const cpl = (spend, leads) => (leads ? eur2(spend / leads) : '–');
export const pct1 = (n) => (n == null ? '–' : `${String(n).replace('.', ',')} %`);

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const monthName = (m) => MONTHS[Number(m.slice(5, 7)) - 1];
export function shiftMonth(m, by) {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function monthRange(m, today) {
  const last = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
  const to = `${m}-${String(last).padStart(2, '0')}`;
  return { from: `${m}-01`, to: to > today ? today : to };
}
export const shiftDay = (d, by) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + by);
  return x.toISOString().slice(0, 10);
};
export const dayShort = (d) => `${Number(d.slice(8, 10)) === 1 ? '1er' : Number(d.slice(8, 10))} ${monthName(d)}`;
export const dayName = (day, today) => (day === today ? "Aujourd'hui" : day === shiftDay(today, -1) ? 'Hier'
  : `${Number(day.slice(8, 10))} ${monthName(day)}`);
export const dayTitle = (day, today) => {
  const name = dayName(day, today);
  return name === "Aujourd'hui" || name === 'Hier' ? `${name}, ${dayShort(day)}` : dayShort(day);
};

// Les statuts d'un RDV, dans l'ordre de lecture : (clé, libellé, couleur). Une couleur = un statut, sur la carte Présence
// comme sur un lead du panneau d'un canal.
export const RDV_PARTS = [
  ['held', 'Honorés', '#4cc96f'], ['no_show', 'Absents', '#f0a3a0'], ['cancelled', 'Annulés', '#d8d3cb'],
  ['to_reschedule', 'À reprogrammer', '#e8e2d8'], ['to_qualify', 'À qualifier', '#f3dc8c'], ['upcoming', 'À venir', '#c7bce4'],
];
