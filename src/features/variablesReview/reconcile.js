// Rapprochement avec le montant réellement payé (dev 15/12/2026 : « during the call, we see the page and we already see
// the gap and why there is that gap »). Logique pure, sans React (reconcile.test.js).
// - « paidOut » du relevé : le montant payé à la personne pour le mois, saisi sur la page ;
// - « paie:<AAAA-MM> » → { cutoff } : dernier jour dont les paiements comptent dans la paie du mois (appliqué par le
//   serveur : un paiement reçu après compte le mois suivant) ;
// - explainGap : les lignes dont la somme fait l'écart, au centime, ou rien si aucune combinaison ne tombe juste.
import { Rational } from "./calculation.js";
import { statementModel } from "./model.js";
import { carriedOf, entryIndex, missedOf, statementSettings, teamEntryIndex } from "./team.js";

export function paidOutOf(settings) {
  const raw = settings?.paidOut;
  if (raw == null || raw === "") return null;
  try {
    return Rational.from(String(raw));
  } catch {
    return null;
  }
}

export const cutoffKey = (period) => `paie:${period}`;
export function cutoffOf(draft, period) {
  const day = draft?.settings?.[cutoffKey(period)]?.cutoff;
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && day.startsWith(period) ? day : null;
}
export const cutoffsOf = (draft) =>
  JSON.stringify(Object.entries(draft?.settings || {}).filter(([k]) => k.startsWith("paie:")).sort(([a], [b]) => a.localeCompare(b)));

// Lignes qui tiennent au palier : son complément, ou une vente comptée ce mois sans être payée dans le mois.
export const tiedToTier = (line, period) =>
  line.kind === "tier" || (line.move === "out" && (!line.paidOn || line.paidOn.slice(0, 7) > period));

const cents = (amount) => Math.round(Number(amount.toFixed(2)) * 100);

// Plus petite combinaison de `pool` (dans l'ordre donné) dont la somme vaut `target` centimes ; null sinon.
function subset(pool, target, max) {
  for (let size = 1; size <= Math.min(max, pool.length); size++) {
    const pick = [];
    const search = (start, left, need) => {
      if (need === 0) return left === 0;
      for (let i = start; i <= pool.length - need; i++) {
        if (pool[i].c > left) continue;
        pick.push(pool[i]);
        if (search(i + 1, left - pool[i].c, need - 1)) return true;
        pick.pop();
      }
      return false;
    };
    if (search(0, target, size)) return pick;
  }
  return null;
}

// gap = calculé − payé. counted : lignes dans le calcul du mois ({ amount, paidOn, kind }) ; held : lignes hors calcul
// (pas encore payées, comptées un autre mois, caisse des mois d'avant).
// Écart positif : on retire d'abord ce qui est le moins « acquis » (complément de palier, ventes non payées, puis les
// paiements les plus récents), jour par jour ; le reste éventuel se cherche dans les lignes suivantes, ou, si on a
// trop retiré, dans les lignes hors calcul. Écart négatif : des lignes hors calcul ont été payées.
// Retour : { same, lines: [{ ...ligne, move: "out" | "in" }], rest } ; rest (centimes) ≠ 0 = écart sans explication.
export function explainGap(gap, counted = [], held = []) {
  const target = cents(gap);
  if (target === 0) return { same: true, lines: [], rest: 0 };
  const rank = (l) => (l.kind === "tier" ? "9" : l.paidOn || "8");
  const out = counted.map((l) => ({ ...l, c: cents(l.amount) })).filter((l) => l.c > 0)
    .sort((a, b) => rank(b).localeCompare(rank(a)));
  const back = held.map((l) => ({ ...l, c: cents(l.amount) })).filter((l) => l.c > 0);
  const moved = (lines, move) => lines.map((l) => {
    const line = { ...l, move };
    delete line.c;
    return line;
  });
  if (target < 0) {
    const pick = subset(back, -target, 4);
    return pick ? { same: false, lines: moved(pick, "in"), rest: 0 } : { same: false, lines: [], rest: target };
  }
  let sum = 0;
  for (let k = 0; k <= out.length; k++) {
    if (k) sum += out[k - 1].c;
    const left = target - sum;
    if (left === 0) return { same: false, lines: moved(out.slice(0, k), "out"), rest: 0 };
    if (k && k < out.length && rank(out[k]) === rank(out[k - 1])) continue;   // au milieu d'un même jour
    const pick = left > 0 ? subset(out.slice(k, k + 12), left, 2) : subset(back, -left, 3);
    if (pick) return { same: false, lines: [...moved(out.slice(0, k), "out"), ...moved(pick, left > 0 ? "out" : "in")], rest: 0 };
  }
  return { same: false, lines: [], rest: target };
}

// ── Les relevés d'un mois face au payé ──────────────────────────────────────────────────────────────────────────────

// Lignes d'un relevé : dans le calcul du mois (counted) et hors calcul (held : pas encore payées, comptées un autre
// mois, caisse des mois d'avant ; les déjà payées d'abord, la plus tôt en tête).
export function statementLines(source, statement, model, entries, teamEntries) {
  const value = (ref) => {
    try {
      return model.calculator.value(ref);
    } catch {
      return null;
    }
  };
  const line = (kind, index) => (ref) => {
    const e = index.get(ref) || {};
    return { ref, kind, client: e.client || "", seller: kind === "team" ? e.person || "" : null, contractId: e.contractId || null,
      amount: value(ref), paidOn: e.paidOn || null, signedMonth: e.signedMonth || null };
  };
  const positive = (l) => l.amount && l.amount.n > 0n;
  const counted = [...model.amountRefs.map(line("own", entries)), ...(model.teamRefs || []).map(line("team", teamEntries))].filter(positive);
  if (model.tier && model.tier.complement.n > 0n)
    counted.push({ ref: "tier", kind: "tier", client: "", seller: null, contractId: null, amount: model.tier.complement, paidOn: null, signedMonth: statement.period });
  const missed = missedOf(statement, entries, model, teamEntries);
  const carried = carriedOf(source, statement, model);
  const held = [
    ...[...missed.own.deferred.refs, ...missed.own.pending.refs, ...carried.own.refs].map(line("own", entries)),
    ...(missed.team ? [...missed.team.deferred.refs, ...missed.team.pending.refs] : []).map(line("team", teamEntries)),
    ...(carried.team ? carried.team.refs : []).map(line("team", teamEntries)),
  ].filter(positive).sort((a, b) => (a.paidOn || "9").localeCompare(b.paidOn || "9"));
  return { counted, held };
}

// Une ligne par relevé du mois : calculé, payé, écart et les lignes qui le font. Écarts d'abord (le plus grand en
// tête), puis les identiques, puis les relevés sans montant payé.
// « La prime compte pour le palier » (réglage « tierBonuses » du relevé, appliqué par le serveur ; dev 15/12/2026 :
// « tu peux laisser le choix […] c'est lui qui regardera si c'est le cas ou pas »). Le choix n'existe que s'il change
// quelque chose : un palier atteint, une prime, et un total du mois (fixe + commissions, sans la prime) sous le palier.
// value : ce que le calcul applique ; chosen : choisi à la main ; clears : avec la prime, le palier est dépassé.
export function tierBonusesOf(statement, settings) {
  const tier = statement.tier;
  if (!tier?.reached) return null;
  const amount = Rational.from(tier.reached.amount), total = Rational.from(tier.monthTotal || "0");
  const bonuses = Rational.from(tier.bonuses || "0");
  if (!(bonuses.n > 0n) || !(amount.sub(total).n > 0n)) return null;
  return { value: tier.bonusesInTier === true, chosen: typeof settings?.tierBonuses === "boolean",
    clears: !(amount.sub(total.add(bonuses)).n > 0n) };
}

export function reconcileRows(source, draft, period) {
  const entries = entryIndex(source), teamEntries = teamEntryIndex(source);
  const order = (r) => (r.gap == null ? 2 : r.explanation.same ? 1 : 0);
  return source.statements.filter((s) => s.period === period).map((statement) => {
    const settings = statementSettings(statement, draft);
    const base = { statement, person: statement.person, name: source.profiles?.[statement.person]?.name || statement.person,
      paid: paidOutOf(settings), total: null, gap: null, explanation: null, tierBonuses: tierBonusesOf(statement, settings) };
    try {
      const model = statementModel(source, statement, draft.changes, settings);
      const gap = base.paid ? model.total.sub(base.paid) : null;
      const lines = gap ? statementLines(source, statement, model, entries, teamEntries) : null;
      // heldOwn : ses ventes signées dans le mois et hors calcul (pour savoir si la paie les a toutes versées).
      return { ...base, total: model.total, gap, explanation: gap ? explainGap(gap, lines.counted, lines.held) : null,
        heldOwn: lines ? lines.held.filter((l) => l.kind === "own" && l.signedMonth === period).length : 0 };
    } catch {
      return base;
    }
  }).sort((a, b) => order(a) - order(b)
    || (a.gap && b.gap ? Math.abs(cents(b.gap)) - Math.abs(cents(a.gap)) : 0) || a.name.localeCompare(b.name, "fr"));
}

// En-tête : relevés avec un montant payé, identiques, et les trois sommes de ces relevés (calculé, payé, écart).
export function reconcileSummary(rows) {
  const compared = rows.filter((r) => r.gap);
  const sum = (key) => compared.reduce((total, r) => total.add(r[key]), Rational.from("0"));
  return { compared: compared.length, same: compared.filter((r) => r.explanation.same).length,
    total: sum("total"), paid: sum("paid"), gap: sum("gap") };
}
