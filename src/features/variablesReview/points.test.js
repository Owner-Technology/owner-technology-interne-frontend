import assert from "node:assert/strict";
import test from "node:test";
import { Rational } from "./calculation.js";
import { openPoints, pointsOf, readPoint, settlePoint } from "./points.js";

const KEY = "point:2026-12:ventes";
const month = { choice: "month", month: "2026-11", reason: "" };
const point = { period: "2026-12", order: 2, person: "A", label: "2 ventes peut-être déjà versées", assumed: "non",
  lines: [{ contractId: "c1", kind: "own" }, { contractId: "c2", kind: "team" }],
  options: [{ id: "non", label: "Comptées", effect: 0, set: { "sale:c1": null, "team:c2": null } },
    { id: "oui", label: "Déjà versées", effect: -1, set: { "sale:c1": month, "team:c2": month } }] };
const tier = { period: "2026-12", order: 1, person: "A", label: "Palier", assumed: "non", unpaid: true, lines: [{ contractId: "c1" }, { contractId: "c3" }],
  options: [{ id: "non", label: "Payées", effect: 0, set: { "crm:u:2026-12": { tierValidate: null } } },
    { id: "oui", label: "Toutes", effect: 1, set: { "crm:u:2026-12": { tierValidate: true } } }] };
const settings = { [KEY]: point, "point:2026-12:palier": tier, "crm:u:2026-12": { paidOut: "10" } };
const source = { entries: [{ contractId: "c1", client: "UN", person: "A", amountCell: "m1", paidOn: "2026-12-03" },
  { contractId: "c2", client: "DEUX", person: "B", amountCell: "m2", teamCell: "t2", teamHead: "A", paidOn: null },
  { contractId: "c3", client: "TROIS", person: "A", amountCell: "m3", paidOn: null }] };
const calculator = { value: (ref) => Rational.from({ m1: "275", m2: "300", t2: "75", m3: "40" }[ref]) };
const text = (r) => r.toFixed(2);

test("les points du mois, dans l'ordre, avec l'option comptée", () => {
  const list = pointsOf({ settings }, "2026-12");
  assert.deepEqual(list.map((p) => [p.label, p.applied.id, p.answer]), [["Palier", "non", null], [point.label, "non", null]]);
  assert.equal(openPoints(list).length, 2);
  assert.deepEqual(pointsOf({ settings }, "2026-11"), []);
});
test("un point illisible est ignoré", () => {
  assert.deepEqual(pointsOf({ settings: { [KEY]: { ...point, assumed: "autre" }, "point:2026-12:x": "?" } }, "2026-12"), []);
});
test("choisir applique les réglages, changer d'avis les défait", () => {
  const yes = settlePoint(settings, KEY, "oui");
  assert.deepEqual([yes["sale:c1"], yes["team:c2"], yes[KEY].answer], [month, month, "oui"]);
  const no = settlePoint(yes, KEY, "non");
  assert.equal("sale:c1" in no || "team:c2" in no, false);
  assert.equal(no[KEY].answer, "non");
  assert.equal(settings[KEY].answer, undefined);
});
test("un choix de relevé garde les autres réglages de la personne", () => {
  const yes = settlePoint(settings, "point:2026-12:palier", "oui");
  assert.deepEqual(yes["crm:u:2026-12"], { paidOut: "10", tierValidate: true });
  assert.deepEqual(settlePoint(yes, "point:2026-12:palier", "non")["crm:u:2026-12"], { paidOut: "10" });
});
test("l'écart possible suit ce qui est compté maintenant", () => {
  const [, before] = pointsOf({ settings }, "2026-12");
  assert.equal(text(readPoint(before, source, calculator).delta), "-350.00");
  const [, after] = pointsOf({ settings: settlePoint(settings, KEY, "oui") }, "2026-12");
  assert.equal(text(readPoint(after, source, calculator).delta), "350.00");
});
test("palier : seules les ventes pas encore payées pèsent", () => {
  const read = readPoint(pointsOf({ settings }, "2026-12")[0], source, calculator);
  assert.deepEqual([read.lines.map((l) => l.client), text(read.delta)], [["TROIS"], "40.00"]);
});
