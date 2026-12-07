// WhatsApp clients (dev 03/12/2026) : ce que l'onglet affiche d'une conversation, sans React. Heures de Paris.
import { formatPhoneDisplay } from '../../utils/phoneDisplay.js';

const TZ = 'Europe/Paris';
const DAY = 86400000;
const parisDay = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const dayIndex = (date) => Date.parse(`${parisDay(date)}T00:00:00Z`) / DAY;

export const MEDIA_LABELS = {
  image: 'Photo', video: 'Vidéo', audio: 'Message vocal', document: 'Document', sticker: 'Autocollant',
  location: 'Position', contacts: 'Contact', reaction: 'Réaction', unsupported: 'Message non pris en charge',
};

export const phoneLabel = (waPhone) => (waPhone ? formatPhoneDisplay(`+${waPhone}`) : '');

// Le nom d'une conversation : la société du client, sinon le nom WhatsApp, sinon le numéro.
export const conversationTitle = (conv) => conv?.client?.societe || conv?.contact_name || phoneLabel(conv?.wa_phone);

// Le texte d'un message : son texte, sinon le type de pièce (« Photo »), avec sa légende s'il en a une.
export function messageText(message) {
  if (!message) return '';
  if (!message.kind || message.kind === 'text') return message.body || '';
  const label = MEDIA_LABELS[message.kind] || MEDIA_LABELS.unsupported;
  return message.body ? `${label} · ${message.body}` : label;
}

export const timeLabel = (value) => new Date(value).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

// Heure dans la liste : l'heure aujourd'hui, « Hier », le jour de la semaine sur 7 jours, sinon la date.
export function listTime(value, now = new Date()) {
  const date = new Date(value);
  const gap = dayIndex(now) - dayIndex(date);
  if (gap <= 0) return timeLabel(date);
  if (gap === 1) return 'Hier';
  if (gap < 7) return date.toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long' });
  return date.toLocaleDateString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit' });
}

// Séparateur de jour dans le fil.
export function dayLabel(value, now = new Date()) {
  const date = new Date(value);
  const gap = dayIndex(now) - dayIndex(date);
  if (gap <= 0) return 'Aujourd’hui';
  if (gap === 1) return 'Hier';
  return date.toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: gap > 300 ? 'numeric' : undefined });
}

// Les messages groupés par jour de Paris, dans l'ordre du fil.
export function groupByDay(messages) {
  const groups = [];
  for (const message of messages || []) {
    const key = parisDay(new Date(message.created_at));
    if (groups.at(-1)?.key !== key) groups.push({ key, at: message.created_at, messages: [] });
    groups.at(-1).messages.push(message);
  }
  return groups;
}

// La fenêtre de réponse libre (24 h après le dernier message du client) : ouverte ou non, et le temps qui reste.
export function replyWindow(windowUntil, now = new Date()) {
  const left = windowUntil ? Date.parse(windowUntil) - now.getTime() : 0;
  if (left <= 0) return { open: false, label: '' };
  const hours = Math.floor(left / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  return { open: true, label: hours ? `${hours} h ${String(minutes).padStart(2, '0')}` : `${minutes} min` };
}

// Rond d'une discussion : les initiales (deux lettres au plus) sur une teinte douce, toujours la même pour un même nom.
const TONES = [
  { bg: '#d9f2e4', ink: '#0b7a4b' }, { bg: '#dcebfd', ink: '#1b6fd0' }, { bg: '#fde3d1', ink: '#c2500e' },
  { bg: '#e7e5fb', ink: '#4a3fc4' }, { bg: '#d4f1f5', ink: '#0f7286' }, { bg: '#fbefc0', ink: '#7a5a05' },
  { bg: '#fbdfe9', ink: '#b3255f' }, { bg: '#e3f3cf', ink: '#3f6b12' },
];

export function initials(name) {
  const words = String(name || '').replace(/[^\p{L}\p{N}\s'’]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (!/\p{L}/u.test(words.join(''))) return '#';   // un numéro seul, sans nom
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

export function avatarTone(name) {
  let hash = 0;
  for (const char of String(name || '')) hash = (hash * 31 + char.codePointAt(0)) % 997;
  return TONES[hash % TONES.length];
}
