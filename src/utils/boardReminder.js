// « Rappel programmé » de la fiche client du board : moments proposés et libellés, en heure de Paris. Sans React.
const PARIS = "Europe/Paris";
const WEEKDAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const WEEKDAY_NAMES = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const pad = (n) => String(n).padStart(2, "0");

export const REMINDER_ROLES = ["customer_success_manager", "admin"];
const MORNING = 9;
const AFTERNOON = 14;
const EVENING = 17;

// Maintenant à Paris : le jour (« 2026-12-08 ») et les minutes écoulées depuis minuit.
export function parisNow(now = new Date()) {
  const [day, time] = now.toLocaleString("sv-SE", { timeZone: PARIS }).split(" ");
  const [h, m] = time.split(":").map(Number);
  return { day, minutes: h * 60 + m };
}

const utcNoon = (iso) => new Date(`${iso}T12:00:00Z`);
export const addDays = (iso, n) => { const d = utcNoon(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isWeekend = (iso) => [0, 6].includes(utcNoon(iso).getUTCDay());

export function nextBusinessDay(iso) {
  let day = addDays(iso, 1);
  while (isWeekend(day)) day = addDays(day, 1);
  return day;
}

// « Aujourd'hui », « Demain », « jeu. 10 » (ou « jeu. 10 déc. » avec `month`).
export function dayLabel(iso, today, { month = false } = {}) {
  if (iso === today) return "Aujourd'hui";
  if (iso === addDays(today, 1)) return "Demain";
  const d = utcNoon(iso);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}${month ? ` ${MONTHS[d.getUTCMonth()]}` : ""}`;
}

export const timeLabel = (hour, minute = 0) => `${hour} h${minute ? ` ${pad(minute)}` : ""}`;
export const toAt = (day, hour, minute) => `${day}T${pad(hour)}:${pad(minute)}`;

export function splitAt(at) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(at || "");
  return match ? { day: match[1], hour: Number(match[2]), minute: Number(match[3]) } : null;
}

// « demain à 9 h », « jeu. 10 déc. à 14 h 30 ».
export function reminderLabel(at, today) {
  const parts = splitAt(at);
  if (!parts) return "";
  const day = dayLabel(parts.day, today, { month: true });
  return `${day === "Aujourd'hui" ? "aujourd'hui" : day === "Demain" ? "demain" : day} à ${timeLabel(parts.hour, parts.minute)}`;
}

// À droite d'un moment proposé : « 16 h 05 » aujourd'hui, « mer. 9 h » dans la semaine, « mar. 15 déc., 9 h » au-delà.
export function whenLabel(at, today) {
  const parts = splitAt(at);
  if (!parts) return "";
  const time = timeLabel(parts.hour, parts.minute);
  if (parts.day === today) return time;
  const d = utcNoon(parts.day);
  const weekday = WEEKDAYS[d.getUTCDay()];
  return parts.day < addDays(today, 7) ? `${weekday} ${time}` : `${weekday} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${time}`;
}

// Les moments proposés : un clic pose le rappel. Dans une heure (arrondi aux 5 min), plus tard aujourd'hui s'il reste
// de la journée, le prochain jour ouvré matin et après-midi, puis dans une semaine (au lundi si ça tombe un week-end).
export function presets(now) {
  const { day, minutes } = now;
  const soon = Math.ceil((minutes + 60) / 5) * 5;
  const list = [{ key: "hour", label: "Dans 1 heure", at: toAt(soon < 1440 ? day : addDays(day, 1), Math.floor((soon % 1440) / 60), soon % 60) }];
  if (!isWeekend(day)) {
    if (minutes < 12 * 60) list.push({ key: "afternoon", label: "Cet après-midi", at: toAt(day, AFTERNOON, 0) });
    else if (minutes < 16 * 60) list.push({ key: "evening", label: "En fin de journée", at: toAt(day, EVENING, 0) });
  }
  const next = nextBusinessDay(day);
  const name = next === addDays(day, 1) ? "Demain" : WEEKDAY_NAMES[utcNoon(next).getUTCDay()];
  list.push({ key: "next-am", label: `${name} matin`, at: toAt(next, MORNING, 0) });
  list.push({ key: "next-pm", label: `${name} après-midi`, at: toAt(next, AFTERNOON, 0) });
  const week = isWeekend(addDays(day, 7)) ? nextBusinessDay(addDays(day, 7)) : addDays(day, 7);
  list.push({ key: "week", label: "Dans une semaine", at: toAt(week, MORNING, 0) });
  return list;
}

// « Autre moment » : le jour et l'heure proposés au départ (le prochain jour ouvré, le matin).
export const customStart = (today) => ({ day: nextBusinessDay(today), time: `${pad(MORNING)}:00` });

// Ce qu'il manque à « Autre moment » avant de pouvoir programmer, ou null quand tout est choisi. `time` : « 14:30 ».
export function missing(day, time, now) {
  if (!day) return "Choisir un jour";
  const match = /^(\d{2}):(\d{2})/.exec(time || "");
  if (!match) return "Choisir une heure";
  if (day < now.day || (day === now.day && Number(match[1]) * 60 + Number(match[2]) <= now.minutes)) return "Cette heure est passée";
  return null;
}

// Le rappel de la personne qui lit, puis ceux des autres.
export const mineOf = (reminders) => (reminders || []).find((r) => r.mine) || null;
export const othersOf = (reminders) => (reminders || []).filter((r) => !r.mine);
