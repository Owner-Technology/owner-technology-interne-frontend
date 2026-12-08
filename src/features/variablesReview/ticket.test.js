// Ticket du mois à la manière de la feuille de paie : Rém. globale, Caisse, Rém. nette (données fictives).
import assert from "node:assert/strict";
import test from "node:test";
import { Rational, ZERO } from "./calculation.js";
import { teamTicket, ticketLines } from "./ticket.js";

const r = (value) => Rational.from(String(value));
const group = (amount = 0, count = 0, months = []) => ({ amount: r(amount), count, months, reasons: [], refs: [] });
const grossGroups = (over = {}) => ({ counted: group(), tiered: group(), tieredUnpaid: group(), deferred: group(), pending: group(), lost: group(), ...over });

// Head, septembre : fixe 1 500 ; 3 ventes signées en septembre et payées en octobre (5 910) ; 4 ventes d'avant payées
// en septembre (2 037) ; équipe : 3 ventes de septembre payées en septembre (183), 2 d'août payées en septembre
// (124,80), 8 de septembre pas payées en septembre (768), 1 perdue.
function september() {
  const gross = {
    count: 3,
    groups: grossGroups({ deferred: group(5910, 3, ["2026-10"]) }),
    before: { amount: r(2037), count: 4, bySigned: { "2026-05": { amount: r(420), count: 1 }, "2026-08": { amount: r(1617), count: 3 } } },
    later: { amount: r(5910), count: 3 },
  };
  const counted = [
    ...[54, 75, 54].map((v) => ({ entry: { signedMonth: "2026-09" }, value: r(v) })),
    ...["52.80", "72"].map((v) => ({ entry: { signedMonth: "2026-08" }, value: r(v) })),
  ];
  const teamShare = { counted, amount: r("307.80") };
  const missed = { team: { deferred: group(693, 7, ["2026-10"]), pending: group(75, 1), lost: group("115.20", 1) } };
  const model = { total: r("3844.80"), fixed: r(1500), bonuses: ZERO, remainder: ZERO, tier: null, fixedCell: "H1" };
  return { period: "2026-09", model, gross, teamShare, missed };
}

test("la part d'équipe se découpe en payée dans le mois, d'avant et en caisse", () => {
  const { period, teamShare, missed } = september();
  const team = teamTicket(period, teamShare, missed);
  assert.deepEqual([team.paid.count, team.paid.amount.toFixed(2)], [3, "183.00"]);
  assert.deepEqual([team.before.count, team.before.amount.toFixed(2)], [2, "124.80"]);
  assert.deepEqual([team.later.count, team.later.amount.toFixed(2)], [8, "768.00"]);
  assert.equal(team.lost.count, 1);
});

test("Rém. globale − Caisse + ventes d'avant = Rém. nette, comme la feuille de paie", () => {
  const ticket = ticketLines(september());
  // 1 500 + 5 910 + (183 + 768) = 8 361 ; caisse 5 910 + 768 ; avant 2 037 + 124,80 ; nette 3 844,80.
  assert.equal(ticket.globale.toFixed(2), "8361.00");
  assert.deepEqual([ticket.caisse.count, ticket.caisse.amount.toFixed(2)], [11, "6678.00"]);
  assert.deepEqual([ticket.before.count, ticket.before.amount.toFixed(2)], [6, "2161.80"]);
  assert.equal(ticket.globale.sub(ticket.caisse.amount).add(ticket.before.amount).toFixed(2), "3844.80");
  const byKey = Object.fromEntries(ticket.lines.map((l) => [l.key, l]));
  assert.deepEqual(ticket.lines.filter((l) => ["total", "net"].includes(l.kind)).map((l) => l.label), ["Rém. globale", "Rém. nette"]);
  assert.equal(byKey.team.amount.toFixed(2), "951.00");
  assert.equal(byKey["team-later"].count, "8 ventes");
  assert.equal(byKey["team-lost"].struck, true);
  assert.deepEqual([byKey.caisse.sign, byKey.before.sign, byKey.caisse.label], ["−", "+", "Caisse du mois"]);
  assert.equal(byKey.variable.amount.toFixed(2), "6861.00");
  assert.equal(byKey.pay.amount.toFixed(2), "3844.80");
});

test("un sales sans rien en caisse ni vente d'avant : la Rém. globale est la Rém. nette", () => {
  const gross = { count: 2, groups: grossGroups({ counted: group(516, 2) }), before: { amount: ZERO, count: 0, bySigned: {} }, later: { amount: ZERO, count: 0 } };
  const model = { total: r(1016), fixed: r(500), bonuses: ZERO, remainder: ZERO, tier: null, fixedCell: "H1" };
  const ticket = ticketLines({ period: "2026-10", model, gross, teamShare: null, missed: { own: {}, team: null } });
  assert.equal(ticket.globale.toFixed(2), "1016.00");
  assert.equal(ticket.caisse.count + ticket.before.count, 0);
  // Le variable (Rém. globale avant fixe et primes) a toujours sa ligne, même seul.
  assert.deepEqual(ticket.lines.map((l) => l.key), ["month", "month-paid", "variable", "fixed", "bonuses", "globale", "pay"]);
  assert.equal(ticket.lines.find((l) => l.key === "variable").amount.toFixed(2), "516.00");
});

test("barre du versé : le plein fait la Rém. nette, le hachuré la Caisse du mois", async () => {
  const { payBar } = await import("./payBarData.js");
  const ticket = ticketLines(september());
  const bar = payBar(ticket);
  assert.equal(bar.net.toFixed(2), ticket.lines.find((l) => l.key === "pay").amount.toFixed(2));
  assert.equal(bar.caisse.toFixed(2), ticket.caisse.amount.toFixed(2));
  // Septembre : commissions toutes en caisse, part d'équipe payée 183, fixe 1 500, ventes d'avant 2 161,80.
  assert.deepEqual(bar.paid.map((p) => [p.label, p.amount.toFixed(2)]), [["Part d’équipe payée", "183.00"], ["Fixe", "1500.00"], ["Ventes d’avant", "2161.80"]]);
  assert.deepEqual(bar.held.map((p) => [p.label, p.amount.toFixed(2)]), [["Commissions en caisse", "5910.00"], ["Part d’équipe en caisse", "768.00"]]);
});
