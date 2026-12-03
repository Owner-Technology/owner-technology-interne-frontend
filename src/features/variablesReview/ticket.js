// Lignes du ticket du mois (dev 28/10/2026 : « clair comme un ticket de caisse » ; dev 30/11/2026 : présenter la
// Rém. globale, la Rém. nette et la Caisse comme la feuille de paie) : une seule source pour la carte et le relevé PDF
// envoyé au sales. Les trois chiffres de la feuille de paie « Apports d'affaires » :
// - Rém. globale : fixe + primes + commissions de toutes les ventes signées dans le mois, payées ou non, et, pour un
//   head, sa part sur les ventes de son équipe signées dans le mois ; les clients perdus n'y sont pas (montrés barrés) ;
// - Caisse du mois : dans la Rém. globale, ce dont le client n'a pas payé la 1re échéance dans le mois (versé quand
//   il paie) ; la carte y ajoute ce qui reste des mois d'avant (team.js, carriedOf) pour la Caisse en cumul ;
// - Rém. nette : ce qui est versé pour le mois = Rém. globale − Caisse du mois + ventes des mois d'avant payées ce mois.
// Le variable (Rém. globale avant fixe et primes) a toujours sa ligne.
//
// Ligne : { key, label, kind (sub | note | subtotal | total | net), count, amount (Rational ou texte), struck, pill
// (« au palier »), attention, sign, action, icon }. action / icon : ce que la carte branche au clic ; le PDF les ignore.
import { Rational, ZERO } from "./calculation.js";
import { monthName, signedMonthOf } from "./presentation.js";

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
const s = (n) => (n > 1 ? "s" : "");
const salesText = (n) => (n ? plural(n, "vente") : "");

// Calcul du complément, sous sa ligne : « 3 200,00 € garantis − 3 054,00 € de fixe et commissions » (primes à part).
export const tierNote = ({ guaranteed, total, over, bonusesInTier = false }, format) => {
  const what = bonusesInTier ? "fixe, commissions et primes" : "fixe et commissions";
  return over ? `${what} au-dessus des ${format(guaranteed)} garantis` : `${format(guaranteed)} garantis − ${format(total)} de ${what}`;
};

// Part d'équipe d'un head, découpée comme ses ventes : signée dans le mois et payée dans le mois (paid), signée dans le
// mois et pas payée dans le mois (later : la Caisse), signée avant et payée ce mois (before).
export function teamTicket(period, teamShare, missed) {
  const zero = () => ({ amount: ZERO, count: 0 });
  const paid = zero(), before = zero(), later = zero();
  for (const { entry, value } of teamShare?.counted || []) {
    const group = signedMonthOf(entry) && signedMonthOf(entry) < period ? before : paid;
    group.count++;
    if (value) group.amount = group.amount.add(value);
  }
  for (const key of ["deferred", "pending"]) {
    const g = missed?.team?.[key];
    if (!g) continue;
    later.count += g.count;
    later.amount = later.amount.add(g.amount);
  }
  return { paid, before, later, lost: missed?.team?.lost || zero() };
}

export function ticketLines({ period, model, gross, teamShare, missed, bonuses = [], fixedMissing = false }) {
  const month = monthName(period);
  const g = gross.groups;
  const team = teamShare ? teamTicket(period, teamShare, missed) : null;
  const tier = model.tier;
  const ownMonth = g.counted.amount.add(g.tiered.amount).add(g.tieredUnpaid.amount).add(gross.later.amount);
  const teamMonth = team ? team.paid.amount.add(team.later.amount) : ZERO;
  const caisse = { amount: gross.later.amount.add(team ? team.later.amount : ZERO), count: gross.later.count + (team ? team.later.count : 0) };
  const before = { amount: gross.before.amount.add(team ? team.before.amount : ZERO), count: gross.before.count + (team ? team.before.count : 0) };
  // Rém. globale = Rém. nette − ventes antérieures payées ce mois + Caisse (mêmes cellules, mêmes coefficients).
  const globale = model.total.sub(before.amount).add(caisse.amount);
  const variable = globale.sub(model.fixed).sub(model.bonuses).sub(model.remainder);
  const tieredMonths = g.tiered.months, deferredMonths = g.deferred.months;
  const lines = [];
  const add = (line) => lines.push(line);

  add({ key: "month", label: "Commissions des ventes du mois", count: salesText(gross.count - g.lost.count - (g.excluded?.count || 0)) || "0 vente",
    amount: ownMonth, action: "sales:ALL", icon: "chevron" });
  if (g.counted.count) add({ key: "month-paid", kind: "sub", label: `dont payée${s(g.counted.count)} en ${month}`,
    count: salesText(g.counted.count), amount: g.counted.amount, action: "sales:counted" });
  if (g.tiered.count) add({ key: "month-tiered", kind: "sub", pill: true,
    label: `dont payée${s(g.tiered.count)} ${tieredMonths.length === 1 ? `en ${monthName(tieredMonths[0], period)}` : "plus tard"}`,
    count: salesText(g.tiered.count), amount: g.tiered.amount, action: "sales:counted" });
  if (g.tieredUnpaid.count) add({ key: "month-tiered-unpaid", kind: "sub", pill: true,
    label: `dont pas encore payée${s(g.tieredUnpaid.count)}`, count: salesText(g.tieredUnpaid.count),
    amount: g.tieredUnpaid.amount, action: "sales:counted" });
  if (g.deferred.count) add({ key: "month-deferred", kind: "sub",
    label: `dont payée${s(g.deferred.count)} ${deferredMonths.length === 1 ? `en ${monthName(deferredMonths[0], period)}` : "plus tard"}`,
    count: salesText(g.deferred.count), amount: g.deferred.amount, action: "sales:deferred" });
  if (g.pending.count) add({ key: "month-pending", kind: "sub", label: `dont pas encore payée${s(g.pending.count)}`,
    count: salesText(g.pending.count), amount: g.pending.amount, action: "sales:pending" });
  if (g.lost.count) add({ key: "month-lost", kind: "sub", struck: true,
    label: `client${s(g.lost.count)} perdu${s(g.lost.count)}, non compté${s(g.lost.count)}`,
    count: salesText(g.lost.count), amount: g.lost.amount, action: "sales:lost" });
  if (g.excluded?.count) add({ key: "month-excluded", kind: "sub", struck: true,
    label: `non comptée${s(g.excluded.count)}, choix sur la vente`, count: salesText(g.excluded.count),
    amount: g.excluded.amount, action: "sales:excluded" });
  if (tier) {
    const guaranteed = Rational.from(tier.reached.amount);
    add({ key: "tier", label: `Complément palier ${tier.reached.sales} ventes`, amount: tier.complement, action: "tiers", icon: "pencil" });
    add({ key: "tier-math", kind: "note", tier: { guaranteed, total: tier.monthTotal, over: tier.complement.n === 0n,
      bonusesInTier: tier.bonusesInTier } });
  }
  if (team) {
    add({ key: "team", label: "Part d’équipe du mois", count: salesText(team.paid.count + team.later.count) || "0 vente",
      amount: teamMonth, action: "team", icon: "chevron" });
    if (team.paid.count) add({ key: "team-paid", kind: "sub", label: `dont payée${s(team.paid.count)} en ${month}`,
      count: salesText(team.paid.count), amount: team.paid.amount, action: "team" });
    if (team.later.count) add({ key: "team-later", kind: "sub", label: `dont pas encore payée${s(team.later.count)} fin ${month}`,
      count: salesText(team.later.count), amount: team.later.amount, action: "team" });
    if (team.lost.count) add({ key: "team-lost", kind: "sub", struck: true,
      label: `client${s(team.lost.count)} perdu${s(team.lost.count)}, non compté${s(team.lost.count)}`,
      count: salesText(team.lost.count), amount: team.lost.amount, action: "team" });
  }
  // Variable du mois : la Rém. globale avant fixe et primes, toujours montrée.
  add({ key: "variable", kind: "subtotal", label: tier ? `Variable du mois · palier ${tier.reached.sales} ventes` : "Variable du mois",
    detail: "avant fixe et primes", amount: variable });
  add({ key: "fixed", label: "Fixe", amount: model.fixedCell ? model.fixed : "Non identifié", attention: fixedMissing ? "Fixe à saisir" : null,
    disabled: !model.fixedCell, action: "fixed", icon: "pencil" });
  add({ key: "bonuses", label: "Primes", amount: model.bonuses, action: "bonus", icon: "plus" });
  for (const b of bonuses) add({ key: `bonus-${b.id}`, kind: "sub", label: b.label, detail: b.reason, amount: Rational.from(b.amount),
    bonus: b, action: "bonus-remove" });
  if (model.remainder.n !== 0n) add({ key: "remainder", label: "Autres ajustements", amount: model.remainder });
  add({ key: "globale", kind: "total", label: "Rém. globale", amount: globale });
  if (caisse.count) add({ key: "caisse", label: "Caisse du mois", detail: `clients pas encore payés fin ${month}`, count: salesText(caisse.count),
    amount: caisse.amount, sign: "−", action: g.pending.count ? "sales:pending" : gross.later.count ? "sales:deferred" : "team", icon: "chevron" });
  if (before.count) {
    add({ key: "before", label: `Ventes d’avant payées en ${month}`, count: salesText(before.count),
      amount: before.amount, sign: "+", action: gross.before.count ? "sales:counted" : "team", icon: "chevron" });
    for (const [signed, b] of Object.entries(gross.before.bySigned).sort(([a], [c]) => a.localeCompare(c)))
      add({ key: `before-${signed}`, kind: "sub", label: `dont signée${s(b.count)} en ${monthName(signed, period)}`,
        count: salesText(b.count), amount: b.amount, action: "sales:counted" });
    if (team?.before.count) add({ key: "before-team", kind: "sub", label: "dont part d’équipe",
      count: salesText(team.before.count), amount: team.before.amount, action: "team" });
  }
  add({ key: "pay", kind: "net", label: "Rém. nette", detail: "versée ce mois", amount: model.total, action: "breakdown", icon: "chevron" });
  return { globale, caisse, before, variable, lines, brut: globale };
}

// Les trois chiffres de la feuille de paie « Apports d'affaires » (dev 30/11/2026), calculés une fois pour la page :
// - « Rém. globale » : fixe, primes, commissions de toutes les ventes signées dans le mois (payées ou non) et, pour
//   un head, sa part sur les ventes de son équipe signées dans le mois ; clients perdus exclus ;
// - « Caisse » : ce que les clients n'ont pas encore payé, en cumul : les ventes du mois (payées un mois suivant, ou
//   pas encore payées) et ce qui reste des mois d'avant (carried) ; versé avec la paie du mois où le client paie ;
// - « Rém. nette » : versée pour le mois = Rém. globale − Caisse du mois + ventes d'avant payées ce mois.
// Le ticket (ticketLines) est la même source que le relevé PDF.
export function personFigures({ period, model, gross, teamShare, missed, carried, bonuses, fixedMissing }) {
  const ticket = model && gross ? ticketLines({ period, model, gross, teamShare, missed, bonuses, fixedMissing }) : null;
  const globale = ticket ? ticket.globale : model?.total ?? null;
  const caisse = ticket ? (carried ? ticket.caisse.amount.add(carried.amount) : ticket.caisse.amount) : null;
  return { ticket, globale, caisse };
}
