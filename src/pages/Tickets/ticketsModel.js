// Outil de ticketing (dev 08/12/2026) : règles d'affichage des pages Tickets, sans React, testées à part.
// Le serveur décide des droits, des questions des formulaires, des applications et des statuts
// (GET /api/v1/tickets/meta) : ce fichier ne fait que les présenter. Rien ici ne nomme une personne (dépôt public).

export const KIND_LABEL = { signalement: 'Signalement', projet: 'Projet' };

// Une couleur = un statut, du plus neuf au plus fini ; « Refusé » en rouge.
const STATUS_TONE = { nouveau: 'blue', cadrage: 'lilac', en_cours: 'yellow', en_test: 'cyan', livre: 'green', refuse: 'red' };
export const statusTone = (key) => STATUS_TONE[key];
// Libellés de repli pour la page publique de suivi, qui n'a pas `meta` (le serveur les sert sinon).
const STATUS_FALLBACK = { nouveau: 'Nouveau', cadrage: 'Cadrage', en_cours: 'En cours', en_test: 'En test', livre: 'Livré', refuse: 'Refusé' };
export const statusLabel = (meta, key, fallback) => (meta?.statuses || []).find((s) => s.key === key)?.label || fallback || STATUS_FALLBACK[key] || key || '–';
export const CLOSED_STATUSES = new Set(['livre', 'refuse']);

export const ticketRef = (t) => t?.ref || (t?.number != null ? `T-${t.number}` : '');
export const applicationLabel = (meta, app) => {
  const key = typeof app === 'object' && app ? app.key : app;
  return (typeof app === 'object' && app?.label) || (meta?.applications || []).find((a) => a.key === key)?.label || key || '–';
};

// Une réponse vide : rien, des espaces, ou une liste vide.
const blank = (value) => value == null || (Array.isArray(value) ? value.length === 0 : String(value).trim() === '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Contrôle avant envoi, avec les règles que le serveur appliquera aussi : application, titre et réponses obligatoires,
// choix connus ; pour un invité, prénom, nom et e-mail.
export function validateTicket(form, { title, application, answers, guest } = {}, applications = null) {
  const errors = {};
  if (guest) {
    if (blank(guest.first_name)) errors.first_name = 'Le prénom est obligatoire.';
    if (blank(guest.last_name)) errors.last_name = 'Le nom est obligatoire.';
    if (blank(guest.email)) errors.email = 'L’e-mail est obligatoire.';
    else if (!EMAIL.test(String(guest.email).trim())) errors.email = 'Adresse e-mail invalide.';
  }
  if (blank(application)) errors.application = 'Choisissez l’application.';
  else if (applications && !applications.some((a) => a.key === application)) errors.application = 'Application inconnue.';
  if (blank(title)) errors.title = 'Champ obligatoire.';
  for (const q of form?.questions || []) {
    const value = answers?.[q.id];
    if (q.required && blank(value)) { errors[q.id] = 'Réponse obligatoire.'; continue; }
    if (q.type === 'choice' && !blank(value) && !(q.options || []).some((o) => o.key === value)) errors[q.id] = 'Choix inconnu.';
  }
  return errors;
}

// Réponses envoyées : sans les espaces autour, sans les questions laissées vides.
export function cleanAnswers(form, answers) {
  const out = {};
  for (const q of form?.questions || []) {
    const value = answers?.[q.id];
    if (blank(value)) continue;
    out[q.id] = typeof value === 'string' ? value.trim() : value;
  }
  return out;
}

// Erreur du serveur ramenée aux champs : `detail = {message, field}` (contrat), `detail.fields` ({champ: message}),
// la liste de pydantic (`loc` finit par le champ), ou un message général (`_`).
export function serverErrors(err) {
  const detail = err?.data?.detail;
  const out = {};
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    if (detail.field) out[detail.field] = String(detail.message || 'Valeur refusée.');
    for (const [field, message] of Object.entries(detail.fields || {})) out[field] = String(message);
    if (detail.message && !detail.field) out._ = String(detail.message);
  } else if (Array.isArray(detail)) {
    for (const item of detail) {
      const loc = Array.isArray(item?.loc) ? item.loc : [];
      const field = loc[loc.length - 1];
      if (typeof field === 'string' && field !== 'body' && field !== 'answers') out[field] = item.msg || 'Valeur refusée.';
      else out._ = item?.msg || 'Valeur refusée.';
    }
  } else if (typeof detail === 'string' && detail) {
    out._ = detail;
  }
  if (!Object.keys(out).length) out._ = err?.message || 'Envoi impossible.';
  return out;
}

// Priorité posée par les devs ; sans priorité = « À trier ». Une couleur = un degré d'urgence.
const PRIORITY_FALLBACK = { critique: 'Critique', haute: 'Haute', moyenne: 'Moyenne', basse: 'Basse' };
const PRIORITY_COLOR = { critique: '#e5484d', haute: '#f08a24', moyenne: '#f5c33b', basse: '#3fb27f' };
export const priorityLabel = (meta, key) => (key ? (meta?.priorities || []).find((p) => p.key === key)?.label || PRIORITY_FALLBACK[key] || key : 'À trier');
export const priorityColor = (key) => PRIORITY_COLOR[key] || null;

// Jour (YYYY-MM-DD, heure de Paris) d'un horodatage ISO.
export const parisDay = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
};

// Liste affichée. Statut : « open » = pas encore livré ni refusé, « waiting » = attend une réponse du pôle tech,
// « late » = en retard, ou un statut précis. Priorité : une clé ou « none » (à trier). Preneur : un id ou « none ».
// Date de création : tickets créés ce jour-là ou après (heure de Paris). Plus récent en haut.
export function visibleTickets(list, { status = 'all', kind = 'all', application = 'all', priority = 'all', assignee = 'all', since = '', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const byStatus = (t) => {
    if (status === 'open') return !CLOSED_STATUSES.has(t.status);
    if (status === 'waiting') return Boolean(t.waiting_reply);
    if (status === 'late') return Boolean(t.late);
    return status === 'all' || t.status === status;
  };
  const byPriority = (t) => priority === 'all' || (priority === 'none' ? !t.priority : t.priority === priority);
  const byAssignee = (t) => assignee === 'all' || (assignee === 'none' ? !t.assignee : String(t.assignee?.id) === String(assignee));
  return (list || [])
    .filter(byStatus)
    .filter(byPriority)
    .filter(byAssignee)
    .filter((t) => kind === 'all' || t.kind === kind)
    .filter((t) => application === 'all' || (t.application?.key ?? t.application) === application)
    .filter((t) => !since || parisDay(t.created_at) >= since)
    .filter((t) => !q || `${ticketRef(t)} ${t.title || ''}`.toLowerCase().includes(q))
    .sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));
}

// Chiffres des tuiles : ouverts (nouveau, cadrage), en attente de réponse, en cours (en cours, en test), livrés.
export function ticketCounts(list) {
  const out = { open: 0, waiting: 0, active: 0, done: 0 };
  for (const t of list || []) {
    if (t.status === 'nouveau' || t.status === 'cadrage') out.open += 1;
    if (t.status === 'en_cours' || t.status === 'en_test') out.active += 1;
    if (t.status === 'livre') out.done += 1;
    if (t.waiting_reply) out.waiting += 1;
  }
  return out;
}

// Personnes qui ont pris au moins un ticket de la liste, en plus des devs servis par meta (filtre « Preneur »).
export function assigneeOptions(meta, list) {
  const seen = new Map((meta?.devs || []).map((d) => [String(d.id), d.name]));
  for (const t of list || []) if (t.assignee?.id != null && !seen.has(String(t.assignee.id))) seen.set(String(t.assignee.id), t.assignee.name);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr'));
}
export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// Délai prévu (YYYY-MM-DD) affiché à la française ; heures passées avec la virgule.
export const dayLabel = (day) => {
  const m = String(day || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
export const hoursLabel = (hours) => {
  if (hours == null || hours === '') return '';
  const n = Number(hours);
  if (!Number.isFinite(n)) return '';
  return `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} h`;
};
// Heures saisies (« 1,5 », « 2 ») : un nombre positif, sinon null.
export const parseHours = (value) => {
  const n = Number(String(value ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= 1000 ? n : null;
};
// Temps ajouté depuis la fiche : « 1,5 » ou « 2 » (heures), « 45 min », « 1h30 », « -15 min » pour corriger.
// Rend des heures (signées), ou null si la saisie ne se lit pas.
export const parseDuration = (value) => {
  const raw = String(value ?? '').trim().toLowerCase().replace(',', '.').replace(/\s+/g, '');
  const m = raw.match(/^([+-]?)(?:(\d+(?:\.\d+)?)h(?:(\d{1,2})(?:min|m)?)?|(\d+(?:\.\d+)?)(min|m)|(\d+(?:\.\d+)?)h?)$/);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const hours = m[2] != null ? Number(m[2]) + Number(m[3] || 0) / 60 : m[4] != null ? Number(m[4]) / 60 : Number(m[6]);
  return Number.isFinite(hours) && hours > 0 && hours <= 1000 ? sign * hours : null;
};
// Nouveau total après un ajout, au centième d'heure, jamais sous zéro.
export const addHours = (total, add) => Math.max(0, Math.round(((Number(total) || 0) + add) * 100) / 100);
// « Pris le … · prévu le … · livré le … » : les étapes connues du ticket, dans l'ordre.
export function ticketDates(t) {
  const short = (iso) => dayLabel(iso && iso.length > 10 ? parisDay(iso) : iso).slice(0, 5);
  const parts = [];
  if (t?.taken_at) parts.push(`Pris le ${short(t.taken_at)}`);
  if (t?.due_on) parts.push(`prévu le ${short(t.due_on)}`);
  if (t?.status === 'livre' && t?.closed_at) parts.push(`livré le ${short(t.closed_at)}`);
  if (parts.length) parts[0] = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return parts.join(' · ');
}
// Date du jour à Paris, au format des champs date.
export const todayParis = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

// Une durée courte en minutes, sinon en heures : « 45 min », « 1,5 h ».
export const durationLabel = (hours) => (Number(hours) < 1 ? `${Math.round(Number(hours) * 60)} min` : hoursLabel(hours));

// Passer en « Livré » demande le temps passé quand il n'est pas encore posé.
export const needsSpentHours = (ticket, nextStatus) => nextStatus === 'livre' && (ticket?.spent_hours == null || ticket.spent_hours === '');

export const githubLabel = (url) => {
  const m = String(url || '').match(/github\.com\/[^/]+\/([^/]+)\/(pull|commit|issues)\/([^/?#]+)/i);
  if (!m) return url;
  const repo = m[1].replace(/^owner-technology-interne-/, '');
  if (m[2] === 'commit') return `${repo} · ${m[3].slice(0, 7)}`;
  return `${repo} #${m[3]}`;
};
const shortRepo = (repo) => String(repo || '').split('/').pop().replace(/^owner-technology-interne-/, '');

// Ligne d'un événement de la frise, quand ce n'est pas un message.
export function eventText(meta, event, people = []) {
  const data = event?.data || {};
  const nameOf = (id) => people.find((p) => p.id === id)?.name;
  switch (event?.kind) {
    case 'created': return 'a ouvert le ticket';
    case 'status': return `a passé le ticket en « ${statusLabel(meta, data.to)} »`;
    case 'assign': {
      const who = data.to_name || nameOf(data.to);
      const due = data.due_on ? ` pour le ${dayLabel(data.due_on)}` : '';
      if (!who) return 'a retiré la prise en charge';
      return data.self || data.to === event?.author?.id ? `a pris le ticket${due}` : `a confié le ticket à ${who}${due}`;
    }
    case 'priority': return data.to ? `a mis la priorité « ${priorityLabel(meta, data.to)} »` : 'a remis le ticket à trier';
    case 'file': return `a joint « ${data.file_name || 'un fichier'} »`;
    case 'application': return `a rangé le ticket dans « ${applicationLabel(meta, data.to)} »`;
    case 'spent': {
      const to = Number(data.to ?? data.hours);
      const from = Number(data.from);
      if (data.from != null && Number.isFinite(from) && Number.isFinite(to) && to !== from) {
        const delta = to - from;
        return `a ${delta > 0 ? 'ajouté' : 'retiré'} ${durationLabel(Math.abs(delta))} (${hoursLabel(to)} au total)`;
      }
      return `a noté ${hoursLabel(to)} passées`;
    }
    case 'due': return `a prévu la livraison le ${dayLabel(data.to)}`;
    case 'push': return `a poussé ${shortRepo(data.repo)}${data.sha ? ` · ${String(data.sha).slice(0, 7)}` : ''}`;
    case 'github': {
      // PR attachée seule par le serveur (elle cite « T-12 ») ou fusionnée.
      if (data.action === 'linked') return `a ouvert la PR ${shortRepo(data.repo)} #${data.number}`;
      if (data.action === 'merged') return `a fusionné la PR ${shortRepo(data.repo)} #${data.number}`;
      const added = (data.added || []).length;
      const removed = (data.removed || []).length;
      if (added && !removed) return added > 1 ? `a lié ${added} liens GitHub` : 'a lié un lien GitHub';
      if (removed && !added) return removed > 1 ? `a retiré ${removed} liens GitHub` : 'a retiré un lien GitHub';
      return 'a mis à jour les liens GitHub';
    }
    default: return event?.body || '';
  }
}
