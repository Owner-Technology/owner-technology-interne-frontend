import test from "node:test";
import assert from "node:assert/strict";
import { isHoliday } from "../../utils/frenchHolidays.js";
import {
  TYPES,
  DECLARABLE_TYPES,
  restrictedFinance,
  duration,
  periodOnDay,
  nextDay,
  absenceSpan,
  daysWithin,
  spanLabel,
  shownType,
} from "./absenceDates.js";
test("ni congé vacances ni maladie à la déclaration ; une ancienne maladie se lit « Indisponibilité »", () => {
  assert.deepEqual(Object.keys(DECLARABLE_TYPES), ["absence", "autre"]);
  assert.equal(TYPES.conge, "Congé vacances");
  assert.equal(TYPES.absence, "Indisponibilité");
  assert.equal(TYPES.maladie, "Indisponibilité");
  assert.equal(shownType("maladie"), "absence");
});
test("Finance : bornes exactes, mois court et années bissextiles", () => {
  for (const [start, end, expected] of [
    ["2026-09-05", "2026-09-05", true],
    ["2026-09-06", "2026-09-25", false],
    ["2026-09-26", "2026-09-26", true],
    ["2026-02-23", "2026-02-23", false],
    ["2026-02-24", "2026-02-24", true],
    ["2028-02-24", "2028-02-24", false],
    ["2028-02-25", "2028-02-25", true],
    ["2026-09-10", "2026-10-10", true],
  ])
    assert.equal(restrictedFinance(start, end), expected, start);
});
test("demi-journées et jours de travail spécifiques", () => {
  assert.equal(
    duration({
      start_date: "2026-09-21",
      end_date: "2026-09-21",
      period: "am",
    }),
    0.5,
  );
  assert.equal(
    duration({
      start_date: "2026-09-26",
      end_date: "2026-09-26",
      period: "pm",
    }),
    0,
  );
  assert.equal(
    duration(
      { start_date: "2026-09-26", end_date: "2026-09-26", period: "pm" },
      [6],
    ),
    0.5,
  );
});
test("les demandes en attente ne bloquent pas ; deux moitiés font une journée", () => {
  const a = { start_date: "2026-09-21", end_date: "2026-09-21", period: "am" };
  assert.equal(periodOnDay([{ ...a, status: "pending" }], a.start_date), null);
  assert.equal(periodOnDay([a, { ...a, period: "pm" }], a.start_date), "full");
  assert.equal(periodOnDay([a, a], a.start_date), "am");
});
test("les dates civiles traversent les changements d’heure", () => {
  assert.equal(nextDay("2026-10-25"), "2026-10-26");
  assert.equal(nextDay("2026-03-29"), "2026-03-30");
});

import {
  countDays,
  daySlots,
  isPast,
  isReview,
  monthEnd,
  newestFirst,
  shiftMonth,
} from "./absenceOverview.js";
test("RH : validations toutes dates, ordre par déclaration et non par début d’absence", () => {
  const older = {
    id: "a",
    kind: "absence",
    status: "declared",
    start_date: "2026-09-22",
    created_at: "2026-09-20T10:00:00Z",
  };
  const recentFuture = {
    ...older,
    id: "b",
    start_date: "2027-01-04",
    created_at: "2026-09-21T10:00:00Z",
  };
  const pending = {
    ...older,
    id: "c",
    kind: "request",
    status: "pending",
    created_at: "2026-09-21T11:00:00Z",
  };
  assert.deepEqual(
    [older, recentFuture, pending]
      .filter(isReview)
      .sort(newestFirst)
      .map((r) => r.id),
    ["c", "b", "a"],
  );
  assert.equal(isReview({ ...older, status: "approved" }), false);
  assert.equal(isReview({ ...pending, status: "rejected" }), false);
});
test("RH : historique et navigation ne dépendent pas du fuseau du navigateur", () => {
  assert.equal(isPast({ end_date: "2026-09-20" }, "2026-09-21"), true);
  assert.equal(isPast({ end_date: "2026-09-21" }, "2026-09-21"), false);
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(monthEnd("2028-02"), "2028-02-29");
});
test("RH : planning nominatif distingue les demi-journées sans compter les demandes", () => {
  const am = {
    id: "a",
    user_id: "u",
    kind: "absence",
    status: "approved",
    period: "am",
    absence_type: "conge",
    start_date: "2026-09-21",
    end_date: "2026-09-21",
    created_at: "2026-09-20T10:00:00Z",
  };
  const pending = { ...am, kind: "request", status: "pending", period: "pm" };
  assert.equal(daySlots([am, pending], am.start_date).pm, null);
  assert.equal(countDays([am, am, pending], am.start_date, am.end_date), 0.5);
  const pm = { ...am, period: "pm", absence_type: "autre" };
  assert.equal(daySlots([am, pm], am.start_date).pm.absence_type, "autre");
  assert.equal(countDays([am, pm], am.start_date, am.end_date), 1);
});

// Décompte d'une absence (08/12/2026). Deux absences réelles de fin d'année, lues en base :
//   A : lundi 21/12/2026 → dimanche 03/01/2027 ; B : lundi 21/12/2026 → lundi 04/01/2027, rythme lundi-vendredi.
// Valeurs comptées à la main sur le calendrier : 21-25/12 (5) + 28/12-01/01 (5) = 10, moins les deux fériés (vendredi
// 25/12 et vendredi 01/01 : « les jours fériés, c'est pas une absence », dev 08/12/2026) = 8 ; le lundi 04/01 en fait 9.
const YEAR_END_A = { start_date: "2026-12-21", end_date: "2027-01-03", period: "full" };
const YEAR_END_B = { start_date: "2026-12-21", end_date: "2027-01-04", period: "full" };
test("une absence : un seul nombre de jours, et le jour de reprise", () => {
  assert.deepEqual(absenceSpan(YEAR_END_A), { days: 8, resume: "2027-01-04" });
  assert.deepEqual(absenceSpan(YEAR_END_B), { days: 9, resume: "2027-01-05" });
});
test("finir un vendredi, un samedi ou un dimanche : même nombre de jours, même reprise", () => {
  for (const end of ["2027-01-01", "2027-01-02", "2027-01-03"])
    assert.deepEqual(absenceSpan({ ...YEAR_END_A, end_date: end }), { days: 8, resume: "2027-01-04" }, end);
});
test("le nombre de jours suit le rythme de la personne, la reprise aussi", () => {
  // Lundi, mardi, jeudi, vendredi : le mercredi ne compte pas (ni le vendredi 25, férié), une fin le mardi reprend le jeudi.
  const span = absenceSpan({ start_date: "2026-12-21", end_date: "2026-12-29", period: "full" }, [1, 2, 4, 5]);
  assert.deepEqual(span, { days: 5, resume: "2026-12-31" });
});
test("un férié n'est pas une absence, et on ne reprend pas un jour férié", () => {
  // Jeudi 24/12/2026 seul : 1 jour ; le vendredi 25 est férié, la reprise passe au lundi 28.
  assert.deepEqual(absenceSpan({ start_date: "2026-12-24", end_date: "2026-12-24", period: "full" }), { days: 1, resume: "2026-12-28" });
  // Le seul vendredi 25/12 : aucun jour à compter.
  assert.equal(spanLabel(absenceSpan({ start_date: "2026-12-25", end_date: "2026-12-25", period: "full" })), "Aucun jour travaillé sur ces dates");
});
test("fériés mobiles : lundi de Pâques, Ascension, lundi de Pentecôte (Pâques 2027 = dimanche 28 mars)", () => {
  for (const day of ["2027-03-29", "2027-05-06", "2027-05-17", "2027-01-01", "2026-11-11"]) assert.ok(isHoliday(day), day);
  for (const day of ["2027-03-28", "2027-05-07", "2026-12-24"]) assert.ok(!isHoliday(day), day);
});
test("demi-journée : une demi-journée, sans jour de reprise", () => {
  assert.deepEqual(absenceSpan({ start_date: "2026-12-03", end_date: "2026-12-03", period: "am" }), { days: 0.5, resume: null });
});
test("à cheval sur deux mois : la part du mois se lit à part, le total ne change pas", () => {
  assert.equal(daysWithin(YEAR_END_A, "2026-12-01", "2026-12-31"), 8);
  assert.equal(daysWithin(YEAR_END_A, "2027-01-01", "2027-01-31"), 0);
  assert.equal(absenceSpan(YEAR_END_A).days, 8);
  assert.equal(spanLabel(absenceSpan(YEAR_END_A)), "8 jours · reprise lun. 4 janv.");
  assert.equal(spanLabel({ days: 1, resume: "2026-12-10" }), "1 jour · reprise jeu. 10 déc.");
  assert.equal(spanLabel({ days: 0.5, resume: null }), "0,5 jour");
  assert.equal(spanLabel({ days: 0, resume: "2027-01-04" }), "Aucun jour travaillé sur ces dates");
});

// Jours off de l'année de travail (septembre → août) par personne (ligne « Équipe ») : cas réel, compté à la main.
// 21/12/2026 → 04/01/2027 tient en entier dans 2026–2027 : 5 + 5 + lundi 4 − fériés 25/12 et 01/01 = 9 jours ; le 08/12,
// seule la demi-journée du 12/11 est prise, 9 jours à venir.
test("yearByPerson : jours off de l'année de travail, pris et à venir, par type, absence suivante", async () => {
  const { yearByPerson } = await import("./teamYear.js");
  const year = ["2026-09-01", "2027-08-31"];
  const a = { kind: "absence", email: "A@x.fr", user_id: 1, start_date: "2026-12-21", end_date: "2027-01-04", period: "full", absence_type: "autre", working_days: [1, 2, 3, 4, 5] };
  const b = { kind: "absence", email: "a@x.fr", user_id: 1, start_date: "2026-11-12", end_date: "2026-11-12", period: "am", absence_type: "maladie", working_days: [1, 2, 3, 4, 5] };
  const pending = { kind: "request", status: "pending", email: "a@x.fr", user_id: 1, start_date: "2026-12-10", end_date: "2026-12-11", period: "full", working_days: [1, 2, 3, 4, 5] };
  const me = yearByPerson([a, b, pending], ...year, "2026-12-08").get("a@x.fr");
  assert.equal(me.total, 9.5);
  assert.equal(me.taken, 0.5);
  assert.equal(me.upcoming, 9);
  assert.deepEqual(me.byType, [{ type: "maladie", days: 0.5 }, { type: "autre", days: 9 }]);
  assert.equal(me.current, null);
  assert.equal(me.next, a);
  assert.equal(yearByPerson([a], ...year, "2026-12-24").get("a@x.fr").current, a);
  // À cheval sur le 1er septembre : lun 24/08 → ven 04/09/2026. En 2026–2027, mardi 1er → vendredi 4 = 4 jours ; en 2025–2026, 6.
  const summer = { kind: "absence", email: "a@x.fr", user_id: 1, start_date: "2026-08-24", end_date: "2026-09-04", period: "full", absence_type: "absence", working_days: [1, 2, 3, 4, 5] };
  assert.equal(yearByPerson([summer], ...year, "2026-12-08").get("a@x.fr").total, 4);
  assert.equal(yearByPerson([summer], "2025-09-01", "2026-08-31", "2026-12-08").get("a@x.fr").total, 6);
});

test("monthBars : une barre par absence, bornée au mois affiché", async () => {
  const { monthBars } = await import("./absenceOverview.js");
  const a = { kind: "absence", start_date: "2026-12-21", end_date: "2027-01-04", period: "full" };
  const half = { kind: "absence", start_date: "2026-12-03", end_date: "2026-12-03", period: "am" };
  const pending = { kind: "request", start_date: "2026-12-10", end_date: "2026-12-11", period: "full" };
  assert.deepEqual(monthBars([a, half, pending], "2026-12-01", "2026-12-31").map(({ from, to, before, after }) => [from, to, before, after]), [[3, 3, false, false], [21, 31, false, true]]);
  assert.deepEqual(monthBars([a], "2027-01-01", "2027-01-31").map(({ from, to, before, after }) => [from, to, before, after]), [[1, 4, true, false]]);
});
