import test from "node:test";
import assert from "node:assert/strict";
import { myAbsenceRows } from "./myAbsenceRows.js";

const ME = "u-1";
const TODAY = "2026-12-11";

test("Mes absences : ses absences et ses demandes encore ouvertes, dans l'ordre des dates", () => {
  const absences = [
    { id: "a2", start_date: "2027-01-05", end_date: "2027-01-06", absence_type: "conge", validated_at: "2026-12-01T10:00:00Z" },
    { id: "a1", start_date: "2026-12-21", end_date: "2026-12-24", absence_type: "absence", validated_at: null },
  ];
  const requests = [
    { id: "r1", start_date: "2026-12-30", end_date: "2026-12-31", status: "pending" },
    { id: "r2", start_date: "2026-12-15", end_date: "2026-12-15", status: "approved" },        // devenue une absence
    { id: "r3", start_date: "2026-11-02", end_date: "2026-11-03", status: "rejected" },       // refus passé
    { id: "r4", start_date: "2026-12-18", end_date: "2026-12-18", status: "rejected" },       // refus à venir : on le voit
    { id: "r5", start_date: "2026-12-19", end_date: "2026-12-19", status: "cancelled" },
  ];
  const rows = myAbsenceRows(absences, requests, [1, 2, 3, 4], ME, TODAY);
  assert.deepEqual(rows.map((r) => r.id), ["r4", "a1", "r1", "a2"]);
  assert.deepEqual(rows.map((r) => r.status), ["rejected", "declared", "pending", "approved"]);
  assert.ok(rows.every((r) => r.user_id === ME && r.working_days.length === 4));
  assert.deepEqual(rows.map((r) => r.kind), ["request", "absence", "request", "absence"]);
});

test("Mes absences : rien à montrer", () => {
  assert.deepEqual(myAbsenceRows([], [], undefined, ME, TODAY), []);
  assert.deepEqual(myAbsenceRows(null, null, undefined, ME, TODAY), []);
});
