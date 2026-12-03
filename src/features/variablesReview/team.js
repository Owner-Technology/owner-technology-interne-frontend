// Vue d'équipe et ventes d'une personne : logique pure, sans React (testée par team.test.js).
import { ZERO } from "./calculation.js";
import { statementModel } from "./model.js";
import { groupText, saleState, signedMonthOf, signedParis } from "./presentation.js";

export const statementSettings = (statement, draft) => ({
  ...statement.defaults,
  ...draft?.settings?.[statement.id],
});
export const isHead = (source, person) => /^head/i.test(source.profiles?.[person]?.role || "");
export const periodsOf = (source) => [...new Set(source.statements.map((s) => s.period))].sort();
export const entryIndex = (source) => new Map((source.entries || []).map((e) => [e.amountCell, e]));
export const teamEntryIndex = (source) =>
  new Map((source.entries || []).filter((e) => e.teamCell).map((e) => [e.teamCell, e]));

// Statut d'une vente dans le relevé d'un mois P, seule source pour la carte, la liste, les puces
// et le tableau. Règle du 26/10 : une vente compte dans le mois où le client a payé sa 1re échéance
// Owner ; une même vente peut donc figurer au relevé de sa signature et à celui de son paiement.
// - « counted » : dans les countedRefs du relevé (total du mois, y compris signée avant P) ;
// - « deferred » : signée en P, comptée un autre mois (payée plus tard) ;
// - « lost » : non comptée, client perdu ; « pending » : le reste (dont les ventes non déclarées) ;
// - « excluded » : « ne pas compter » choisi à la main sur la vente (entry.excluded, appliqué par le serveur à la
//   commission, à la part d'équipe et au palier) : hors paie, hors Caisse, hors manque à gagner.
// Relevé sans countedRefs (données d'avant le 26/10) : ancienne règle, entry.counted.
// monthKey : mois où la ligne compte, « countedMonth » pour la commission (paiement, ou signature sous palier),
// « teamCountedMonth » pour la part d'équipe (toujours le paiement du client, dev 28/10).
export function statusFor(statement, monthKey = "countedMonth") {
  const counted = Array.isArray(statement?.countedRefs) ? new Set(statement.countedRefs) : null;
  return (entry) => {
    if (entry?.excluded) return "excluded";
    if (counted ? counted.has(entry?.amountCell) : entry?.counted !== false) return "counted";
    const month = monthOf(entry, monthKey);
    if (counted && entry?.counted && month && month !== statement.period) return "deferred";
    return entry?.finance?.status === "lost" ? "lost" : "pending";
  };
}

// Source d'avant les paliers (sans teamCountedMonth) : la part comptait au même mois que la vente.
const monthOf = (entry, monthKey) => (entry && monthKey in entry ? entry[monthKey] : entry?.countedMonth);

// Part d'équipe d'un head pour le mois (relevé avec teamRefs) : les parts du total (model.teamRefs,
// ventes de l'équipe dont la 1re échéance est payée ce mois) et celles des ventes de l'équipe du relevé
// encore en attente, hors total (statut « pending » : perdues et reportées exclues).
export function teamShareOf(statement, teamEntries, model) {
  const valueOf = (ref) => {
    try {
      return model.calculator.value(ref);
    } catch {
      return null;
    }
  };
  const counted = (model.teamRefs || []).map((ref) => ({ ref, entry: teamEntries.get(ref), value: valueOf(ref) }));
  const status = statusFor({ period: statement.period, countedRefs: statement.countedTeamRefs || [] }, "teamCountedMonth");
  let amount = ZERO;
  const rows = [];
  for (const ref of statement.teamRefs || []) {
    const entry = teamEntries.get(ref);
    if (!entry || status({ ...entry, amountCell: ref }) !== "pending") continue;
    const value = valueOf(ref);
    rows.push({ ref, entry, value });
    if (value) amount = amount.add(value);
  }
  return { counted, amount: model.teamShare, pending: { amount, count: rows.length, rows } };
}

// n/N de la liste : ventes comptées dans le mois / ventes du relevé (mêmes statuts que les puces) ;
// manque à gagner du mois (missedOf), sommé dans l'en-tête de l'équipe.
function summarize(source, statement, draft, entries, teamEntries) {
  const refs = statement.entryRefs || [];
  const status = statusFor(statement);
  const counted = refs.filter((ref) => status(entries.get(ref) || { amountCell: ref }) === "counted").length;
  try {
    const model = statementModel(source, statement, draft.changes, statementSettings(statement, draft));
    return { total: model.total, missed: missedOf(statement, entries, model, teamEntries).total, counted, signed: refs.length, error: null };
  } catch (e) {
    return { total: null, missed: ZERO, counted, signed: refs.length, error: e.message };
  }
}

// Décroissant ; un total incalculable (null) passe après les autres.
function byTotalDesc(a, b) {
  if (a == null || b == null) return (a == null) - (b == null);
  const diff = b.sub(a).n;
  return diff > 0n ? 1 : diff < 0n ? -1 : 0;
}
const byTeamOrder = (a, b) =>
  (b.head - a.head) || byTotalDesc(a.total, b.total) || a.name.localeCompare(b.name, "fr");

// Une ligne par personne ayant un relevé ce mois-là : heads d'abord, puis total décroissant.
export function teamRows(source, draft, period) {
  const entries = entryIndex(source), teamEntries = teamEntryIndex(source);
  return source.statements
    .filter((s) => s.period === period)
    .map((statement) => ({
      statement,
      person: statement.person,
      name: source.profiles?.[statement.person]?.name || statement.person,
      head: isHead(source, statement.person),
      ...summarize(source, statement, draft, entries, teamEntries),
    }))
    .sort(byTeamOrder);
}

export function teamTotals(rows) {
  return rows.reduce(
    (acc, r) => ({
      total: r.total ? acc.total.add(r.total) : acc.total,
      missed: acc.missed.add(r.missed),
      blocked: acc.blocked + (r.error ? 1 : 0),
    }),
    { total: ZERO, missed: ZERO, blocked: 0 },
  );
}

// Groupes du tableau, dans l'ordre : comptées ce mois et signées dans le mois, comptées ce mois et signées
// avant (row.signedBefore), reportées, pas encore payées, perdues, non comptées par choix.
// « carried » : ventes des mois d'avant pas encore payées, montrées seulement sous leur filtre (pas dans « Toutes »).
export const SALE_GROUPS = ["counted", "counted-before", "deferred", "pending", "carried", "lost", "excluded"];
export const saleGroup = (row) => (row.status === "counted" && row.signedBefore ? "counted-before" : row.status);

// Par groupe, puis par date de signature.
export function sortSales(rows) {
  const key = (r) => signedParis(r.signedAt)?.key || "9999";
  return [...rows].sort(
    (a, b) =>
      SALE_GROUPS.indexOf(saleGroup(a)) - SALE_GROUPS.indexOf(saleGroup(b)) ||
      key(a).localeCompare(key(b)) ||
      String(a.client || "").localeCompare(String(b.client || ""), "fr"),
  );
}

// Groupe principal d'une ligne : les ventes signées avant et payées ce mois sont « Dans la paie », sous un intertitre.
const topGroup = (key) => (key === "counted-before" ? "counted" : key);

// Sections d'une liste triée (ventes, part d'équipe) : une par destination de l'argent, avec son en-tête (titre,
// nombre, total) et ses éléments, lignes et intertitre « signées avant » à sa place. stats : groupTotals de
// toutes les lignes (pas seulement la page affichée).
export function groupSections(rows, stats, period, laterMonths = []) {
  const sum = (keys) => keys.reduce((acc, k) => ({
    count: acc.count + (stats[k]?.count || 0), amount: acc.amount.add(stats[k]?.amount || ZERO),
  }), { count: 0, amount: ZERO });
  const sections = [];
  let previous = null;
  for (const row of rows) {
    const key = saleGroup(row);
    if (previous === null || topGroup(previous) !== topGroup(key)) {
      const totals = topGroup(key) === "counted" ? sum(["counted", "counted-before"]) : sum([key]);
      sections.push({ key: topGroup(key), text: groupText(topGroup(key), period, totals.count, laterMonths), total: totals.amount, items: [] });
    }
    const items = sections.at(-1).items;
    if (key === "counted-before" && previous !== "counted-before") {
      const totals = sum(["counted-before"]);
      items.push({ type: "sub", key, text: groupText(key, period, totals.count), total: totals.amount });
    }
    items.push({ type: "row", row });
    previous = key;
  }
  return sections;
}

// Nombre de ventes et sous-total de chaque groupe (toutes les pages), pour l'en-tête du groupe.
// row.amount : montant lisible de la ligne (null s'il ne l'est pas, compté dans le nombre seulement).
export function groupTotals(rows) {
  const out = {};
  for (const row of rows) {
    const group = (out[saleGroup(row)] ||= { count: 0, amount: ZERO });
    group.count++;
    if (row.amount) group.amount = group.amount.add(row.amount);
  }
  return out;
}

const matches = (row, { status = "ALL", channel = "ALL", query = "" }, ignore) =>
  (ignore === "status" || (status === "ALL" ? row.status !== "carried" : row.status === status)) &&
  (ignore === "channel" || channel === "ALL" || row.channel === channel) &&
  (!query || String(row.search || "").toLowerCase().includes(query.toLowerCase()));

export const filterSales = (rows, filters) => rows.filter((r) => matches(r, filters));

// Compteurs des puces : chaque compteur = nombre de lignes affichées si on clique la puce
// (les autres filtres restent appliqués). La somme des statuts = « Toutes ».
export function saleCounts(rows, filters) {
  const status = { ALL: 0, counted: 0, deferred: 0, pending: 0, carried: 0, lost: 0, excluded: 0 }, channel = { ALL: 0 };
  for (const r of rows) {
    if (matches(r, filters, "status")) {
      if (r.status !== "carried") status.ALL++;
      status[r.status]++;
    }
    if (matches(r, filters, "channel")) {
      channel.ALL++;
      channel[r.channel] = (channel[r.channel] || 0) + 1;
    }
  }
  return { status, channel };
}

// Ventes en attente (hors perdues) regroupées par statut Finance, pour la bulle d'explication.
export function pendingBreakdown(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (r.status !== "pending") continue;
    const g = groups.get(r.finance.key) || { key: r.finance.key, label: r.finance.label, hint: r.finance.hint, count: 0 };
    g.count++;
    groups.set(r.finance.key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

// Ventes du relevé hors rémunération du mois, par statut (mêmes statuts que le tableau, statusFor) :
// « pending » client pas encore payé (détail par statut Finance) et « lost » client perdu font le manque à gagner
// (total) ; « deferred » client payé après le mois n'en fait pas partie : la commission est versée avec la paie du
// mois du paiement (later). Rémunération et manque à gagner ne s'additionnent pas : la rémunération contient des
// ventes signées les mois précédents. Pour un head, même découpage pour les parts de son équipe (teamRefs).
// Montants au barème du mois (model.calculator), comme le tableau ; une valeur illisible compte dans n, pas dans la somme.
export const MISSED_STATUSES = ["deferred", "pending", "lost"];

function missedGroups(refs, status, entryOf, valueOf, currentMonth, monthKey = "countedMonth") {
  const groups = Object.fromEntries(MISSED_STATUSES.map((key) => [key, { amount: ZERO, count: 0, refs: [], months: [], reasons: [] }]));
  for (const ref of refs) {
    const entry = entryOf(ref);
    if (!entry) continue;
    const group = groups[status({ ...entry, amountCell: ref })];
    if (!group) continue; // comptée : dans la rémunération du mois
    const value = valueOf(ref);
    group.count++;
    group.refs.push(ref);
    if (value) group.amount = group.amount.add(value);
    const month = monthOf(entry, monthKey);
    if (month && !group.months.includes(month)) group.months.push(month);
    const state = saleState(entry, currentMonth);
    const reason = group.reasons.find((r) => r.key === state.key);
    if (reason) reason.count++;
    else group.reasons.push({ key: state.key, label: state.label, count: 1 });
  }
  for (const group of Object.values(groups)) {
    group.months.sort();
    group.reasons.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
  }
  return groups;
}

// currentMonth (AAAA-MM, facultatif) : distingue une 1re échéance à venir d'une échéance non payée.
export function missedOf(statement, entries, model, teamEntries, currentMonth) {
  const valueOf = (ref) => {
    try {
      return model.calculator.value(ref);
    } catch {
      return null;
    }
  };
  const own = missedGroups(statement.entryRefs || [], statusFor(statement), (ref) => entries.get(ref), valueOf, currentMonth);
  const team = Array.isArray(statement.teamRefs) && teamEntries
    ? missedGroups(statement.teamRefs, statusFor({ period: statement.period, countedRefs: statement.countedTeamRefs || [] }, "teamCountedMonth"),
      (ref) => teamEntries.get(ref), valueOf, currentMonth, "teamCountedMonth")
    : null;
  const sum = (keys) => [own, team].filter(Boolean).reduce((s, groups) => keys.reduce((t, key) => t.add(groups[key].amount), s), ZERO);
  return { own, team, total: sum(["pending", "lost"]), later: sum(["deferred"]) };
}

// Caisse des mois d'avant (dev 30/11/2026, comme la feuille de paie : la Caisse d'un mois garde ce qui n'est toujours
// pas payé des mois précédents). Ventes de la personne signées avant le mois du relevé, pas perdues, et pas encore
// comptées à la fin de ce mois (payées plus tard, ou pas encore payées) ; pour un head, même chose pour les parts sur
// les ventes de son équipe. Montants des cellules du serveur (coefficient de chaque vente).
// Le cumul part de septembre 2026, comme la feuille de paie (grilles du 01/09/2026) : une vente plus ancienne jamais
// payée (client en pause ou impayé depuis des mois) reste visible dans son mois de signature, pas dans la Caisse.
// Un client en pause au board n'est pas en Caisse (dev 01/12/2026, calcul de Paul : « moi je compte pas aller en pause »).
export const CARRIED_FROM_MONTH = "2026-09";
export function carriedOf(source, statement, model) {
  const period = statement.period;
  const group = () => ({ amount: ZERO, count: 0, refs: [] });
  const own = group(), team = Array.isArray(statement.teamRefs) ? group() : null;
  const open = (entry, monthKey) => {
    const signed = signedMonthOf(entry), counted = monthOf(entry, monthKey);
    return !!signed && signed >= CARRIED_FROM_MONTH && signed < period && entry.finance?.status !== "lost" && !entry.retracted
      && !entry.excluded && entry.finance?.boardState !== "Pause" && (!counted || counted > period);
  };
  const add = (to, ref) => {
    to.count++;
    to.refs.push(ref);
    try {
      to.amount = to.amount.add(model.calculator.value(ref));
    } catch { /* valeur illisible : comptée dans le nombre seulement */ }
  };
  for (const entry of source.entries || []) {
    if (entry.person === statement.person && open(entry, "countedMonth")) add(own, entry.amountCell);
    if (team && entry.teamCell && entry.teamHead === statement.person && open(entry, "teamCountedMonth")) add(team, entry.teamCell);
  }
  return { own, team, amount: own.amount.add(team ? team.amount : ZERO), count: own.count + (team ? team.count : 0) };
}

// Règle de paliers en vigueur un mois donné (la dernière commencée au plus tard ce mois), générale (userId null) ou
// d'une personne ; null sans règle. Le serveur applique les paliers ; l'éditeur part de ces règles.
export function latestTierRule(rules, userId, month) {
  return (rules || [])
    .filter((r) => (r.userId ?? null) === (userId ?? null) && r.fromMonth <= month)
    .sort((a, b) => a.fromMonth.localeCompare(b.fromMonth))
    .at(-1) || null;
}
// Premier mois qu'un changement de palier peut encore toucher : la paie de M est versée le 1er de M+1, donc le mois
// de la date de lecture (AAAA-MM-JJ) n'est pas encore versé ; un mois affiché plus tard reste le sien.
export const tierFromMonth = (period, today) => {
  const open = String(today || "").slice(0, 7);
  return open && period < open ? open : period;
};

// Brut du mois (dev 28/10 : « toutes les ventes qu'il a faites en octobre », « la commission du mois séparée des
// clients qui paient plus tard », « commission ventes antérieures ») : ventes de la personne signées dans le mois par
// statut du relevé (statusFor), et ventes signées avant et payées ce mois (before). Montants au barème du mois.
// Sous palier, une vente comptée ce mois sans y être payée est « tiered » (payée plus tard) ou « tieredUnpaid ».
export const GROSS_STATUSES = ["counted", "tiered", "tieredUnpaid", "deferred", "pending", "lost", "excluded"];
const tieredIn = (entry, period) => entry.tierMonth === period && entry.paidMonth !== period;

export function grossOf(statement, entries, model) {
  const status = statusFor(statement);
  const groups = Object.fromEntries(GROSS_STATUSES.map((key) => [key, { amount: ZERO, count: 0, months: [] }]));
  const before = { amount: ZERO, count: 0, bySigned: {} };
  let count = 0;
  for (const ref of statement.entryRefs || []) {
    const entry = entries.get(ref);
    if (!entry) continue;
    let key = status({ ...entry, amountCell: ref });
    if (key === "counted" && tieredIn(entry, statement.period)) key = entry.paidMonth ? "tiered" : "tieredUnpaid";
    const signed = signedMonthOf(entry);
    let value = null;
    try {
      value = model.calculator.value(ref);
    } catch {
      value = null;
    }
    const group = signed === statement.period ? groups[key] : key === "counted" && signed < statement.period ? before : null;
    if (!group) continue;
    group.count++;
    if (value) group.amount = group.amount.add(value);
    if (group === before) {
      const bySigned = (before.bySigned[signed] ||= { amount: ZERO, count: 0 });
      bySigned.count++;
      if (value) bySigned.amount = bySigned.amount.add(value);
      continue;
    }
    count++;
    const month = key === "tiered" ? entry.paidMonth : entry.countedMonth;
    if (month && !group.months.includes(month)) group.months.push(month);
  }
  for (const group of Object.values(groups)) group.months.sort();
  // Clients qui paient plus tard : signées dans le mois, payées un mois suivant ou pas encore payées.
  const later = { amount: groups.deferred.amount.add(groups.pending.amount), count: groups.deferred.count + groups.pending.count };
  return { count, groups, before, later };
}
