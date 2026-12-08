// Jours fériés français (métropole), le même calendrier que le serveur (app/services/optilex_schedule.py,
// `french_holidays`) : agendas, finance, et depuis le 08/12/2026 le décompte des absences (un férié n'est pas une absence).
// Dates au format AAAA-MM-JJ, calcul en UTC (aucune dérive de fuseau).

// Dimanche de Pâques (algorithme de Meeus/Jones/Butcher, calendrier grégorien).
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(year, month - 1, day);
}

const key = (ms) => new Date(ms).toISOString().slice(0, 10);
const cache = new Map();

export function frenchHolidays(year) {
  if (!cache.has(year)) {
    const p = easter(year), day = 86400000;
    cache.set(year, new Set([
      `${year}-01-01`, key(p + day), `${year}-05-01`, `${year}-05-08`, key(p + 39 * day), key(p + 50 * day),
      `${year}-07-14`, `${year}-08-15`, `${year}-11-01`, `${year}-11-11`, `${year}-12-25`,
    ]));
  }
  return cache.get(year);
}

export const isHoliday = (day) => frenchHolidays(Number(day.slice(0, 4))).has(day);
