// Un chiffre répété d'un onglet à l'autre se calcule et s'écrit au même endroit : « leads par jour » dit 20,7 partout,
// jamais 21 ici et 20,7 là. Les jours comptent la période affichée (aujourd'hui compris), pas les jours où Meta a dépensé.
export const daysIn = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
export const perDay = (n, days) => (days > 0 && n != null ? String(Math.round((n / days) * 10) / 10).replace('.', ',') : '–');
