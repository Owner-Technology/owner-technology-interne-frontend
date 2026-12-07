// sequenceRules.js — séquences de relance que la finance configure elle-même : le modèle de l'écran.
//
// Tout le vocabulaire (champs, comparaisons, motifs, variables) vient du serveur
// (GET /finance-sequences/rules/meta) : l'écran n'en invente aucun, et c'est le
// serveur qui décide qui est relancé. Ici : la séquence vide, ce qui part au
// serveur, et l'aperçu d'un message (variables, longueur d'un SMS) pendant la saisie.

const VARIABLE = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g;
// Alphabet GSM 03.38 : au-delà, le SMS passe en Unicode (70 caractères par SMS au lieu de 160).
const GSM = new Set('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà');
const GSM_EXT = new Set('^{}\\[~]|€');

export const STATUS = {
  draft: { label: 'Brouillon', tone: 'grey' },
  active: { label: 'Active', tone: 'green' },
  paused: { label: 'En pause', tone: 'amber' },
  done: { label: 'Terminée', tone: 'blue' },
};

export const ENROLLMENT = {
  active: { label: 'En cours', tone: 'blue' },
  done: { label: 'Terminée', tone: 'grey' },
  settled: { label: 'A régularisé', tone: 'green' },
  handled: { label: 'Pris en charge', tone: 'amber' },
  stopped: { label: 'Arrêtée', tone: 'grey' },
};

export const CHANNEL = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'E-mail' };
export const CHANNEL_TONE = { whatsapp: 'green', sms: 'peach', email: 'blue' };
export const DEFAULT_TEMPLATE = 'impayes_relance_1';

// Une étape garde les champs de tous les canaux : passer de WhatsApp au SMS et revenir ne perd rien de la saisie.
export function blankStep(channel = 'whatsapp', first = false) {
  return { channel, delay_days: first ? 0 : 3, subject: '', body: '', template: DEFAULT_TEMPLATE, params: {} };
}

// Les situations les plus courantes, en un clic (dev 03/12/2026 : « rendre le parcours de création instinctif »).
// Chacune remplace les conditions, sauf le portefeuille ; « Sur mesure » ouvre les conditions détaillées.
// Filtres en un clic, cumulables (dev 03/12/2026 : « faut qu'ils puissent empiler les filtres »). Choisis d'après
// les vues de la page et les filtres enregistrés par la finance (prélèvement automatisé, retard, promesse).
export const PRESETS = [
  { key: 'current', label: 'Retard du mois', conditions: [{ field: 'months', op: 'eq', value: '0' }] },
  { key: 'prior', label: 'Créances antérieures', conditions: [{ field: 'months', op: 'gte', value: '1' }] },
  { key: 'not_auto', label: 'Non automatisé', conditions: [{ field: 'auto_debit', op: 'not_in', value: ['OUI'] }] },
  { key: 'never_paid', label: 'Onboardé, jamais payé', conditions: [{ field: 'ever_paid', op: 'is', value: false }, { field: 'onboarded_days', op: 'gte', value: '5' }] },
  { key: 'promise', label: 'Promesse dépassée', conditions: [{ field: 'promise_late', op: 'is', value: true }], unskip: ['promise'] },
];
const PORTFOLIO = 'referent';
const sameCondition = (a, b) => a.field === b.field && a.op === b.op
  && String(Array.isArray(a.value) ? a.value.join() : a.value) === String(Array.isArray(b.value) ? b.value.join() : b.value);

export const isPortfolio = (condition) => condition?.field === PORTFOLIO;

// Les filtres en un clic présents dans les conditions.
export function presetsOn(definition) {
  const list = definition?.conditions || [];
  return PRESETS.filter((p) => p.conditions.every((c) => list.some((o) => sameCondition(c, o)))).map((p) => p.key);
}

// Ajoute un filtre à la pile, ou l'en retire. Un filtre remplace ce qui portait sur le même champ
// (« Retard du mois » et « Créances antérieures » ne se cumulent pas : personne ne serait dans les deux).
export function togglePreset(draft, key) {
  const preset = PRESETS.find((p) => p.key === key);
  if (!preset) return {};
  const list = draft.definition.conditions;
  if (presetsOn(draft.definition).includes(key)) {
    return {
      definition: { ...draft.definition, conditions: list.filter((o) => !preset.conditions.some((c) => sameCondition(c, o))) },
      skip: preset.unskip ? [...new Set([...draft.skip, ...preset.unskip])] : draft.skip,
    };
  }
  const fields = new Set(preset.conditions.map((c) => c.field));
  return {
    definition: { ...draft.definition, conditions: [...list.filter((o) => !fields.has(o.field)), ...preset.conditions.map((c) => ({ value2: '', ...c }))] },
    skip: preset.unskip ? draft.skip.filter((k) => !preset.unskip.includes(k)) : draft.skip,
  };
}

// Portefeuille : l'identifiant de la référente visée, ou « all ».
export function portfolioOf(definition) {
  const condition = (definition?.conditions || []).find(isPortfolio);
  return condition && condition.op === 'in' && condition.value?.length === 1 ? condition.value[0] : 'all';
}

export function withPortfolio(definition, who) {
  const others = (definition?.conditions || []).filter((c) => !isPortfolio(c));
  return { ...definition, conditions: who === 'all' ? others : [{ field: PORTFOLIO, op: 'in', value: [who], value2: '' }, ...others] };
}

// Le prénom ; le nom complet quand deux personnes ont le même prénom (deux homonymes).
export function shortName(name, all = []) {
  const [first = '', ...rest] = String(name || '').trim().split(/\s+/);
  const twins = all.filter((n) => String(n || '').trim().split(/\s+/)[0] === first).length > 1;
  return (twins && rest.length ? `${first} ${rest.join(' ')}` : first) || 'Sans nom';
}

// « Mes clients » d'abord, puis les autres personnes de la finance par leur prénom, puis tout le monde.
export function portfolioOptions(meta) {
  const me = meta?.me;
  const people = (meta?.people || []).filter((p) => p.id !== me);
  return [
    ...(me ? [{ key: me, label: 'Mes clients' }] : []),
    ...people.map((p) => ({ key: p.id, label: shortName(p.name, people.map((x) => x.name)), title: p.name })),
    { key: 'all', label: 'Tous' },
  ];
}

// Modèles WhatsApp rangés comme la finance les cherche : Impayés, Paiement échoué, Mandat non signé.
export function templateGroups(meta) {
  const groups = [];
  for (const t of [...(meta?.whatsapp?.templates || [])].sort((a, b) => a.rank - b.rank)) {
    const group = groups.find((g) => g.name === t.group) || groups[groups.push({ name: t.group, templates: [] }) - 1];
    group.templates.push(t);
  }
  const order = ['Impayés', 'Paiement échoué', 'Mandat non signé'];
  return groups.sort((a, b) => (order.indexOf(a.name) + 99) % 99 - (order.indexOf(b.name) + 99) % 99);
}

export function templateOf(meta, name) {
  return (meta?.whatsapp?.templates || []).find((t) => t.name === name) || null;
}

// Lien, facture, motif : une valeur pour tous, ou une par client (dev 03/12/2026 : « les liens peuvent être différents
// d'un client à l'autre »). Par défaut, ce que le serveur marque `per_client` dans le modèle.
export function perClientOf(template, step) {
  const keys = (template?.fixed || []).map((f) => f.key);
  if (Array.isArray(step?.per_client)) return keys.filter((k) => step.per_client.includes(k));
  return (template?.fixed || []).filter((f) => f.per_client).map((f) => f.key);
}

export function withPerClient(template, step, key, perClient) {
  const current = perClientOf(template, step);
  const next = perClient ? [...current, key] : current.filter((k) => k !== key);
  return (template?.fixed || []).map((f) => f.key).filter((k) => next.includes(k));
}

const filledText = (v) => String(v ?? '').trim();

// Les valeurs saisies qui valent pour ce client : la sienne pour une variable « par client », la commune sinon.
export function stepValuesFor(template, step, clientId) {
  const perClient = perClientOf(template, step);
  const own = (clientId != null && step?.client_params?.[String(clientId)]) || {};
  const out = {};
  for (const f of template?.fixed || []) {
    const value = perClient.includes(f.key) ? own[f.key] : step?.params?.[f.key];
    if (filledText(value)) out[f.key] = filledText(value);
  }
  return out;
}

// Ce qui manque encore à ce client pour que le message parte (champs du modèle).
// Un lien qui ne commence pas par https:// compte comme manquant : le serveur le refuserait.
export const badLink = (key, value) => key === 'lien' && filledText(value) !== '' && !/^https:\/\/\S{4,}$/.test(filledText(value));

export function missingFor(template, step, clientId) {
  const filled = stepValuesFor(template, step, clientId);
  return (template?.fixed || []).filter((f) => !filled[f.key] || badLink(f.key, filled[f.key]));
}

// Les valeurs d'un client de la liste (`wa` du serveur), au format de l'aperçu.
export function clientValues(row, fallback) {
  if (!row?.wa) return fallback;
  return { ...fallback, societe: row.societe, ...Object.fromEntries(Object.entries(row.wa).map(([k, v]) => [`wa_${k}`, v])) };
}

// Le texte du modèle rempli, en morceaux : une valeur encore vide reste visible, entre crochets.
export function whatsappParts(template, values, params) {
  if (!template) return [];
  const filled = {};
  for (const [key, value] of Object.entries(values || {})) if (key.startsWith('wa_')) filled[key.slice(3)] = value;
  Object.assign(filled, Object.fromEntries(Object.entries(params || {}).filter(([, v]) => filledText(v))));
  const parts = [];
  const text = String(template.text || '');
  let last = 0;
  for (const m of text.matchAll(VARIABLE)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const name = m[1].trim();
    parts.push(filled[name] != null ? { text: String(filled[name]) } : { text: `[${template.fixed?.find((f) => f.key === name)?.label || name}]`, missing: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function renderWhatsApp(template, values, params) {
  return whatsappParts(template, values, params).map((p) => p.text).join('');
}

// Une valeur saisie pour des clients : vide = effacée.
export function setClientValues(clientParams, ids, key, value) {
  const out = { ...(clientParams || {}) };
  for (const id of ids) {
    const own = { ...(out[String(id)] || {}), [key]: value };
    if (!filledText(value)) delete own[key];
    if (Object.keys(own).length) out[String(id)] = own; else delete out[String(id)];
  }
  return out;
}

// « Coller une liste » : une ligne par client, copiée d'un tableur. N° client (ou nom de la société), puis les
// valeurs dans l'ordre des colonnes, séparées par une tabulation ou un point-virgule.
export function parsePasted(raw, clients, keys) {
  const digits = (v) => String(v || '').replace(/\D/g, '');
  const byNumber = new Map(clients.map((c) => [digits(c.numero_client), c.client_id]));
  const byName = new Map(clients.map((c) => [String(c.societe || '').trim().toLowerCase(), c.client_id]));
  const values = {};
  const unknown = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let cells = line.includes('\t') ? line.split('\t') : line.includes(';') ? line.split(';') : null;
    if (!cells) { const m = line.trim().match(/^(\S+)\s+(.+)$/); cells = m ? [m[1], m[2]] : [line]; }
    cells = cells.map((c) => c.trim());
    const id = byNumber.get(digits(cells[0])) ?? byName.get(cells[0].toLowerCase());
    const given = cells.slice(1).filter((c, i) => i < keys.length);
    if (id == null || !given.some(Boolean)) { unknown.push(line.trim()); continue; }
    values[String(id)] = { ...(values[String(id)] || {}), ...Object.fromEntries(keys.map((k, i) => [k, given[i] ?? '']).filter(([, v]) => v)) };
  }
  return { values, found: Object.keys(values).length, unknown };
}

// La liste à cocher : clients visés (cochés) et clients retirés à la main (décochés), triés par montant dû.
export function pickerRows(data) {
  const rows = [...(data?.clients || []).map((c) => ({ ...c, checked: true })), ...(data?.excluded_clients || []).map((c) => ({ ...c, checked: false }))];
  return rows.sort((a, b) => b.amount - a.amount || String(a.societe || '').localeCompare(String(b.societe || '')));
}

export function toggleExcluded(excluded, id, checked) {
  const list = (excluded || []).filter((x) => x !== id);
  return checked ? list : [...list, id].sort((a, b) => a - b);
}

export function matchesSearch(row, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return [row.societe, row.numero_client, row.referent_name].some((v) => String(v || '').toLowerCase().includes(q));
}

// Les champs rangés par thème (L'impayé, Les paiements, Le client), dans l'ordre du serveur. Le portefeuille a son
// propre choix en haut de l'écran : il n'est pas proposé parmi les conditions détaillées.
export function fieldGroups(meta) {
  const groups = [];
  for (const field of (meta?.fields || []).filter((f) => f.key !== PORTFOLIO)) {
    const name = field.group || 'Autres';
    const group = groups.find((g) => g.name === name) || groups[groups.push({ name, fields: [] }) - 1];
    group.fields.push(field);
  }
  return groups;
}

export function blankCondition(meta) {
  const field = meta?.fields?.find((f) => f.key !== PORTFOLIO);
  return field ? conditionFor(meta, field.key) : null;
}

// Changer de champ remet la comparaison et la valeur à celles du nouveau type.
export function conditionFor(meta, key) {
  const field = meta.fields.find((f) => f.key === key);
  const op = meta.operators[field.type][0].key;
  const value = field.type === 'bool' ? true : field.type === 'enum' ? [field.options[0]?.value].filter(Boolean)
    : field.type === 'person' ? [meta.me || 'none'] : '';
  return { field: key, op, value, value2: '' };
}

// Une nouvelle séquence : les créances antérieures de mes clients, relancées par WhatsApp.
export function blankRule(meta) {
  const mine = (meta?.people || []).some((p) => p.id === meta?.me);
  const draft = {
    name: '',
    scope: 'global',
    definition: { match: 'all', conditions: [] },
    skip: (meta?.skips || []).map((s) => s.key),
    steps: [blankStep('whatsapp', true)],
    excluded_clients: [],
    send_hour: 10,
    repeat_after_days: null,
    schedule: { kind: 'daily', date: '', days: [0], day: 5 },
    signature_user_id: null,
  };
  const preset = togglePreset(draft, 'prior');
  return { ...draft, ...preset, definition: mine ? withPortfolio(preset.definition, meta.me) : preset.definition };
}

// Quand les clients entrent : une seule fois, chaque jour ouvré, chaque semaine (jours choisis), chaque mois (jour choisi).
// Changer de rythme règle aussi « recommencer » : chaque lundi ou chaque mois, un client toujours en retard la reçoit de nouveau.
export const REPEAT_BY_KIND = { once: null, daily: null, weekly: 7, monthly: 28 };

export function withKind(draft, kind) {
  return { schedule: { ...draft.schedule, kind }, repeat_after_days: REPEAT_BY_KIND[kind] ?? null };
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function dayLabel(iso) {
  const [, month, day] = String(iso || '').slice(0, 10).split('-').map(Number);
  return month && day ? `${day} ${MONTHS[month - 1]}` : '';
}

// « Chaque lundi, jeudi », « Le 5 de chaque mois », « Une seule fois, le 20 novembre », « Chaque jour ouvré ».
export function scheduleLabel(schedule, weekdays = []) {
  const kind = schedule?.kind || 'daily';
  if (kind === 'once') return schedule.date ? `Une seule fois, le ${dayLabel(schedule.date)}` : 'Une seule fois, dès l’activation';
  if (kind === 'weekly') {
    const names = (schedule.days || []).map((d) => weekdays.find((w) => w.key === d)?.label).filter(Boolean);
    return names.length ? `Chaque ${names.join(', ')}` : 'Chaque semaine';
  }
  if (kind === 'monthly') return `Le ${Number(schedule.day) || 1} de chaque mois`;
  return 'Chaque jour ouvré';
}

export function schedulePayload(schedule) {
  const kind = schedule?.kind || 'daily';
  if (kind === 'once') return { kind, date: schedule.date || null };
  if (kind === 'weekly') return { kind, days: [...(schedule.days || [])].sort() };
  if (kind === 'monthly') return { kind, day: Number(schedule.day) || 0 };
  return { kind: 'daily' };
}

// La séquence telle que l'écran l'édite, à partir de ce que le serveur renvoie.
export function editable(rule, meta) {
  const base = blankRule(meta);
  return {
    name: rule.name || '',
    scope: rule.scope || base.scope,
    definition: { match: rule.definition?.match === 'any' ? 'any' : 'all', conditions: (rule.definition?.conditions || []).map((c) => ({ value2: '', ...c })) },
    skip: Array.isArray(rule.skip) ? rule.skip : base.skip,
    steps: (rule.steps?.length ? rule.steps : base.steps).map((s) => ({ ...blankStep(s.channel), ...s, subject: s.subject || '', body: s.body || '', params: s.params || {}, client_params: s.client_params || {} })),
    excluded_clients: Array.isArray(rule.excluded_clients) ? rule.excluded_clients : [],
    send_hour: rule.send_hour ?? base.send_hour,
    repeat_after_days: rule.repeat_after_days ?? null,
    schedule: { ...base.schedule, ...(rule.schedule || {}), date: rule.schedule?.date || '' },
    signature_user_id: rule.signature_user_id || null,
  };
}

// Ce qui part au serveur : la saisie telle quelle. C'est lui qui contrôle et qui explique un refus.
export function payloadOf(draft, ruleId) {
  return {
    ...(ruleId ? { rule_id: ruleId } : {}),
    name: draft.name,
    scope: draft.scope,
    definition: draft.definition,
    skip: draft.skip,
    steps: draft.steps.map((s, i) => {
      const delay = i === 0 ? 0 : Number(s.delay_days) || 0;
      if (s.channel === 'whatsapp') {
        return { channel: 'whatsapp', delay_days: delay, template: s.template, params: s.params || {},
          ...(Array.isArray(s.per_client) ? { per_client: s.per_client } : {}), client_params: s.client_params || {} };
      }
      return { channel: s.channel, delay_days: delay, subject: s.channel === 'email' ? s.subject : null, body: s.body };
    }),
    excluded_clients: draft.excluded_clients || [],
    send_hour: Number(draft.send_hour),
    repeat_after_days: draft.repeat_after_days ? Number(draft.repeat_after_days) : null,
    schedule: schedulePayload(draft.schedule),
    signature_user_id: draft.signature_user_id || null,
  };
}

// Une condition est-elle assez remplie pour demander un aperçu ? (Sinon on attend, sans afficher d'erreur.)
export function conditionReady(meta, condition) {
  const field = meta?.fields?.find((f) => f.key === condition?.field);
  if (!field) return false;
  if (field.type === 'number') {
    const filled = (v) => String(v ?? '').trim() !== '' && !Number.isNaN(Number(String(v).replace(',', '.')));
    return filled(condition.value) && (condition.op !== 'between' || filled(condition.value2));
  }
  if (field.type === 'enum' || field.type === 'person') return Array.isArray(condition.value) && condition.value.length > 0;
  return true;
}

export function audienceReady(meta, draft) {
  const list = draft?.definition?.conditions || [];
  return list.length > 0 && list.every((c) => conditionReady(meta, c));
}

export function variablesIn(...texts) {
  const found = new Set();
  for (const text of texts) for (const match of String(text || '').matchAll(VARIABLE)) found.add(match[1].trim().toLowerCase());
  return [...found].sort();
}

export function unknownVariables(meta, ...texts) {
  const known = new Set((meta?.variables || []).map((v) => v.key));
  return variablesIn(...texts).filter((key) => !known.has(key));
}

export function renderTemplate(text, values) {
  return String(text || '').replace(VARIABLE, (_, key) => values?.[key.trim().toLowerCase()] ?? '');
}

export function sampleValues(meta, preview) {
  return preview?.sample?.values || Object.fromEntries((meta?.variables || []).map((v) => [v.key, v.sample]));
}

// Longueur d'un SMS comme l'opérateur la compte (même règle que le serveur, `sms_shape`).
export function smsShape(content) {
  const chars = [...String(content || '')];
  const odd = [...new Set(chars.filter((c) => !GSM.has(c) && !GSM_EXT.has(c)))].sort();
  if (odd.length) {
    const length = String(content || '').length;
    return { length, parts: length <= 70 ? 1 : Math.ceil(length / 67), unicode: true, odd: odd.slice(0, 6) };
  }
  const length = chars.reduce((n, c) => n + (GSM_EXT.has(c) ? 2 : 1), 0);
  return { length, parts: length <= 160 ? 1 : Math.ceil(length / 153), unicode: false, odd: [] };
}

// Insère une variable à l'endroit du curseur d'un champ de texte.
export function insertAt(text, start, end, token) {
  const value = String(text || '');
  const from = Math.max(0, Math.min(start ?? value.length, value.length));
  const to = Math.max(from, Math.min(end ?? from, value.length));
  return { text: value.slice(0, from) + token + value.slice(to), caret: from + token.length };
}

export function stepTiming(step, index) {
  if (index === 0) return 'Part dès que le client entre dans la séquence';
  const days = Number(step.delay_days) || 0;
  return `Part ${days} jour${days > 1 ? 's' : ''} après le message précédent`;
}

// « SMS, puis e-mail à J+3, puis SMS à J+10 » : le parcours en une ligne.
export function journey(steps) {
  let day = 0;
  return (steps || []).map((step, index) => {
    day += index === 0 ? 0 : Number(step.delay_days) || 0;
    return { channel: step.channel, label: CHANNEL[step.channel] || step.channel, day };
  });
}

export function hourLabel(hour) {
  return `${hour} h`;
}

export function euros(value) {
  const amount = Number(value) || 0;
  const round = Math.abs(amount - Math.round(amount)) < 0.005;
  return `${amount.toLocaleString('fr-FR', { minimumFractionDigits: round ? 0 : 2, maximumFractionDigits: round ? 0 : 2 })} €`;
}

export function monthsLabel(months) {
  return months > 0 ? `${months} mois` : 'ce mois-ci';
}

// Signature d'e-mail : ce que la personne saisit (la photo part à part), et ce qui manque pour l'enregistrer.
export function signatureDraft(sig) {
  return { full_name: sig?.full_name || '', title: sig?.title || '', phone: sig?.phone || '', email: sig?.email || '' };
}

export function signatureMissing(form) {
  if ((form.full_name || '').trim().length < 2) return 'Indiquez votre prénom et votre nom.';
  if ((form.title || '').trim().length < 2) return 'Indiquez votre titre.';
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test((form.email || '').trim())) return 'Indiquez une adresse e-mail valide.';
  return null;
}
