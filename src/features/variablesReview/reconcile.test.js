import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Rational } from "./calculation.js";
import { cutoffOf, explainGap, paidOutOf, tierBonusesOf } from "./reconcile.js";

const line = (client, amount, paidOn, kind = "own") => ({ client, amount: Rational.from(String(amount)), paidOn, kind });
const names = (r) => r.lines.map((l) => `${l.move}:${l.client}`).sort();

describe("explainGap", () => {
  it("identique : rien à expliquer", () => {
    assert.deepEqual(explainGap(Rational.from("0"), [line("A", 100, "2026-11-30")]), { same: true, lines: [], rest: 0 });
  });
  it("les paiements du dernier jour font l'écart", () => {
    const counted = [line("A", "275", "2026-11-12"), line("B", "216", "2026-11-30"), line("C", "216", "2026-11-30")];
    assert.deepEqual(names(explainGap(Rational.from("432"), counted)), ["out:B", "out:C"]);
  });
  it("le dernier jour, puis la ligne la plus récente qui complète", () => {
    const counted = [line("A", "54", "2026-11-09"), line("B", "275", "2026-11-30"), line("C", "228", "2026-11-30", "team"),
      line("D", "369.6", "2026-11-27"), line("E", "54", "2026-11-27", "team")];
    assert.deepEqual(names(explainGap(Rational.from("503"), counted)), ["out:B", "out:C"]);
    assert.deepEqual(names(explainGap(Rational.from("557"), counted)), ["out:B", "out:C", "out:E"]);
  });
  it("palier : complément, ventes non payées, puis les plus récentes", () => {
    const counted = [line("Complément", "33", null, "tier"), line("Non payée", "300", null), line("Déc.", "216", "2026-12-07"),
      line("Payée", "672", "2026-11-23")];
    assert.deepEqual(names(explainGap(Rational.from("549"), counted)), ["out:Complément", "out:Déc.", "out:Non payée"]);
  });
  it("trop retiré : une ligne hors calcul a été payée", () => {
    const counted = [line("A", "115.2", "2026-11-30"), line("B", "228", "2026-11-30"), line("C", "500", "2026-11-27")];
    const held = [line("X", "75", null), line("Y", "54", null)];
    assert.deepEqual(names(explainGap(Rational.from("289.2"), counted, held)), ["in:Y", "out:A", "out:B"]);
  });
  it("écart négatif : des ventes hors calcul ont été payées", () => {
    const held = [line("X", "300", "2026-12-04"), line("Y", "300", "2026-12-04"), line("Z", "216", null)];
    assert.deepEqual(names(explainGap(Rational.from("-816"), [], held)), ["in:X", "in:Y", "in:Z"]);
  });
  it("aucune combinaison : l'écart reste entier", () => {
    assert.deepEqual(explainGap(Rational.from("-359"), [line("A", "270", "2026-11-30")], [line("X", "75", null)]), { same: false, lines: [], rest: -35900 });
  });
});

describe("réglages", () => {
  it("montant payé du relevé", () => {
    assert.equal(paidOutOf({ paidOut: "12081.40" }).toFixed(2), "12081.40");
    assert.equal(paidOutOf({}), null);
    assert.equal(paidOutOf({ paidOut: "abc" }), null);
  });
  it("arrêt de la paie : une date du mois, sinon rien", () => {
    assert.equal(cutoffOf({ settings: { "paie:2026-11": { cutoff: "2026-11-27" } } }, "2026-11"), "2026-11-27");
    assert.equal(cutoffOf({ settings: { "paie:2026-11": { cutoff: "2026-12-01" } } }, "2026-11"), null);
    assert.equal(cutoffOf({ settings: {} }, "2026-11"), null);
  });
});

describe("tierBonusesOf", () => {
  const statement = (tier) => ({ tier: { reached: { sales: 7, amount: "3200" }, monthTotal: "3167.00", bonuses: "375.00", bonusesInTier: false, ...tier } });
  it("palier atteint, prime, total sous le palier : le choix existe, et la prime suffit à le dépasser", () => {
    assert.deepEqual(tierBonusesOf(statement(), {}), { value: false, chosen: false, clears: true });
    assert.deepEqual(tierBonusesOf(statement({ bonusesInTier: true }), { tierBonuses: true }), { value: true, chosen: true, clears: true });
  });
  it("prime trop petite pour dépasser le palier : le choix existe, sans le dépasser", () => {
    assert.equal(tierBonusesOf(statement({ bonuses: "20.00" }), {}).clears, false);
  });
  it("pas de palier, pas de prime, ou total déjà au-dessus : pas de choix", () => {
    assert.equal(tierBonusesOf({ tier: { reached: null } }, {}), null);
    assert.equal(tierBonusesOf(statement({ bonuses: "0.00" }), {}), null);
    assert.equal(tierBonusesOf(statement({ monthTotal: "3320.00" }), {}), null);
  });
});
