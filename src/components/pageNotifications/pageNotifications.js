// Notifications rangées par page (demandes dev 07 et 08/12/2026) : chaque page n'affiche que les siennes. Une
// notification appartient à la page qu'elle ouvre (même règle de destination que la cloche,
// utils/notificationPresentation.js). Ce module ne fait que des calculs : classement, doublons, compteurs, texte d'une
// ligne, cible d'un clic. Testé par pageNotifications.test.js.
import { CLIENT_NOTIFICATION_TYPES, notificationTarget } from '../../utils/notificationPresentation.js';
import { timeOf } from '../shared/Sidebar/notificationGestures.js';

export const PAGE_LABELS = { finance: 'Suivi des finances', board: 'Board Opti’Lex' };

const PAGE_BY_PATH = {
  '/tracking-finance': 'finance', '/ceo/dispatch': 'finance',
  '/optilex-board': 'board', '/ceo/optilex-board': 'board',
};
// Entrées des menus de gauche qui portent une pastille : menu des tableaux de bord et « Mes pages ».
const PAGE_BY_MENU_ITEM = {
  dispatch: 'finance', 'page:finance': 'finance',
  optilex_board: 'board', 'page:optilex-board': 'board',
};
export const pageOfMenuItem = (id) => PAGE_BY_MENU_ITEM[id] || null;

export function pageOfNotification(notif, role) {
  if (!notif) return null;
  // Alertes d'un client du board : elles lui appartiennent, même sans numéro pour ouvrir la fiche.
  if (CLIENT_NOTIFICATION_TYPES.includes(notif.type)) return 'board';
  const target = notificationTarget(notif, role);
  return target ? PAGE_BY_PATH[target.split(/[?#]/)[0]] || null : null;
}

export const forPage = (list, page, role) => (list || []).filter((n) => pageOfNotification(n, role) === page);

const time = (n) => timeOf(n.created_at) || 0;

// Union sans doublon d'identifiant (la première version vue l'emporte), les plus récentes d'abord.
export function mergeLists(...lists) {
  const byId = new Map();
  for (const list of lists) for (const n of list || []) if (!byId.has(n.id)) byId.set(n.id, n);
  return [...byId.values()].sort((a, b) => time(b) - time(a));
}

// La même notification envoyée deux fois à la même personne (rendez-vous modifié : à l'animateur et aux admins) : une
// seule ligne, lue d'un coup (`alsoIds`). Même texte, même contenu, même minute ; le serveur compte avec la même règle.
export function dedupe(list) {
  const out = [];
  const seen = new Map();
  for (const n of list || []) {
    const data = Object.keys(n.data || {}).sort().map((k) => [k, n.data[k]]);
    const key = JSON.stringify([n.type, n.title, n.message, data, Math.floor(time(n) / 60000)]);
    const at = seen.get(key);
    if (at === undefined) { seen.set(key, out.length); out.push(n); continue; }
    const kept = out[at];
    out[at] = { ...kept, read: !!(kept.read && n.read), alsoIds: [...(kept.alsoIds || []), n.id] };
  }
  return out;
}
export const idsOf = (n) => [n.id, ...(n.alsoIds || [])];

// Lues sur ce poste (enregistrées par le serveur) : une réponse partie avant ne les rallume pas.
export const applyReads = (list, read) => (list || []).map((n) => (!n.read && read.has(n.id) ? { ...n, read: true } : n));

// La liste du menu contient-elle toutes les non lues de la personne ?
export const isComplete = (engine) => !!engine && engine.items.filter((n) => !n.read).length >= engine.unreadCount;

// Ce que la page sait de ses notifications.
// engine : liste et compteurs du menu ; all : toutes les non lues (serveur sans compte par page) ; unread / history : ce
// que le panneau de la page a demandé ; read : lectures enregistrées (id → { at, page, primary }).
// `null` = pas encore connu (jamais « 0 » à la place).
export function pageView(page, { role, engine = null, all = null, unread = null, history = null, read = new Map() }) {
  const complete = isComplete(engine);
  const fetched = [unread, all].filter(Boolean).sort((a, b) => b.at - a.at)[0] || null;
  const source = complete ? engine.items : fetched ? mergeLists(engine?.items, fetched.list) : null;
  const pick = (list) => dedupe(forPage(applyReads(list, read), page, role));
  const open = pick(source || mergeLists(engine?.items, history?.list)).filter((n) => !n.read);

  let count = null;
  const counted = engine?.byPage?.[page];
  if (complete) count = open.length;
  else if (Number.isFinite(counted)) {
    // Lues depuis que le serveur a compté : retirées en attendant sa prochaine réponse.
    const since = [...read.values()].filter((r) => r.primary && r.page === page && r.at > engine.byPageAt).length;
    count = Math.max(0, counted - since);
  } else if (source || open.length) count = open.length;

  return {
    count,
    unread: source || open.length ? open : null,
    all: history ? pick(mergeLists(open, history.list)) : null,
    truncated: !!history && history.list.length >= history.limit,
  };
}

const WHERE = {
  finance_note_mention: 'Note interne', finance_resume_after_exit: 'États à traiter', board_mention: 'Commentaire',
  owner_rating_regression: 'Météo client', optilex_contract_alert: 'Convention', onboarding_google_change: 'Onboarding',
  optilex_resiliation_alert: 'Résiliation', optilex_client_repeche: 'Repêchage',
};
const capital = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

// Le texte d'une ligne, à partir de ce que le serveur a écrit : ce qui s'est passé (titre), où (rubrique), pour quel
// client, et le détail, sans répéter le nom du client à chaque étage.
export function describe(n) {
  const data = n.data || {};
  const numero = String(data.numero_client || '');
  let title = String(n.title || '').trim();
  let text = String(n.message || '').trim();
  let client = String(data.client || '').trim();
  const cut = title.indexOf(' : ');
  // « En cours de résiliation : Nom »
  if (!client && cut > 0) { client = title.slice(cut + 3).trim(); title = title.slice(0, cut).trim(); }
  // « Nom (n°7) … » en tête du message
  if (!client && numero) {
    const at = text.indexOf(` (${numero})`);
    if (at > 0 && at <= 120) client = text.slice(0, at).trim();
  }
  if (numero && title.startsWith(`${numero} `)) title = capital(title.slice(numero.length + 1));
  for (const head of [client && numero && `${client} (${numero})`, client, numero]) {
    if (head && text.startsWith(head)) { text = capital(text.slice(head.length).replace(/^\s*[:,.]?\s*/, '')); break; }
  }
  return { title, client, numero, excerpt: text, where: WHERE[n.type] || 'Fiche client' };
}

// Où mène une notification : la fiche, la rubrique et l'élément exact. `null` : aucune fiche à ouvrir.
export function intentOf(page, n, role) {
  const data = n.data || {};
  const query = new URLSearchParams((notificationTarget(n, role) || '').split('?')[1] || '');
  const comment = data.comment_id ?? query.get('comment');
  if (page === 'finance') {
    const client = Number(data.client_id || query.get('client'));
    if (!client) return null;
    if (n.type === 'finance_resume_after_exit') return { client, tab: 'payments', target: { kind: 'state-review' } };
    const note = data.note_id ?? query.get('note');
    return { client, tab: 'exchanges', note: note ? String(note) : null,
      target: note ? { kind: 'note', id: String(note) } : { kind: 'tab', id: 'exchanges' } };
  }
  const numero = String(data.numero_client || query.get('client') || '');
  if (!numero) return null;
  const tab = (id, target = { kind: 'tab', id }) => ({ numero, tab: id, target });
  const message = (id) => ({ ...tab('echanges', { kind: 'comment', id: String(id) }), comment: String(id) });
  switch (n.type) {
    case 'board_mention': return comment ? message(comment) : tab('echanges');
    case 'owner_rating_regression': return data.meteo_id
      ? { ...tab('echanges', { kind: 'weather', id: String(data.meteo_id) }), rating: String(data.meteo_id) } : tab('echanges');
    case 'optilex_resiliation_alert': return comment ? message(comment) : tab('historique');
    case 'optilex_client_repeche': return data.sheet_id
      ? tab('historique', { kind: 'history', id: `conservation-${data.sheet_id}` }) : tab('historique');
    case 'optilex_contract_alert': return { numero, tab: null, target: { kind: 'convention' } };
    case 'onboarding_google_change': return { numero, tab: null, target: { kind: 'rdv' } };
    default: return { numero, tab: null, target: { kind: 'fiche' } };
  }
}

const PARIS_DAY = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const SHORT_DATE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
const dayOf = (t) => PARIS_DAY.format(t);

// Âge court d'une notification : « 12 min », « 3 h », « hier », « 3 déc. ».
export function shortAge(value, now = Date.now()) {
  const t = timeOf(value);
  if (!Number.isFinite(t)) return '';
  const minutes = Math.floor((now - t) / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `${minutes} min`;
  if (dayOf(t) === dayOf(now)) return `${Math.floor(minutes / 60)} h`;
  if (dayOf(t) === dayOf(now - 86400000)) return 'hier';
  return SHORT_DATE.format(t);
}

// La liste coupée en jours, dans son ordre.
export function groupByDay(list, now = Date.now()) {
  const label = (n) => {
    const t = timeOf(n.created_at);
    if (!Number.isFinite(t)) return 'Plus ancien';
    if (dayOf(t) === dayOf(now)) return 'Aujourd’hui';
    if (dayOf(t) === dayOf(now - 86400000)) return 'Hier';
    return now - t < 7 * 86400000 ? '7 derniers jours' : 'Plus ancien';
  };
  const groups = [];
  for (const n of list || []) {
    const name = label(n);
    if (groups.at(-1)?.label !== name) groups.push({ label: name, items: [] });
    groups.at(-1).items.push(n);
  }
  return groups;
}

export const badgeText = (n) => (n > 99 ? '99+' : String(n));
