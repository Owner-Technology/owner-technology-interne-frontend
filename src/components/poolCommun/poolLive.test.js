import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCall, elapsedLabel, firstName, holdLeft, mergeLive, nextLabel, waitLabel } from "./poolLive.js";

const T = Date.parse("2026-12-02T10:00:00Z");

test("le temps écoulé défile à la seconde pendant une heure", () => {
  assert.equal(elapsedLabel("2026-12-02T09:59:58Z", T), "2 s");
  assert.equal(elapsedLabel("2026-12-02T09:55:55Z", T), "4 min 05 s");
  assert.equal(elapsedLabel("2026-12-02T08:59:00Z", T), null);
  assert.equal(elapsedLabel(null, T), null);
});

test("le délai se lit en minutes:secondes et ne descend pas sous zéro", () => {
  assert.equal(waitLabel(T + 252000, T), "4:12");
  assert.equal(waitLabel(T - 5000, T), "0:00");
});

test("prénom du dernier appelant", () => {
  assert.equal(firstName("Lamia Ben Ali"), "Lamia");
  assert.equal(firstName(""), "");
});

test("la lecture légère met à jour les compteurs et retire les leads sortis", () => {
  const data = { traitement: [{ id: 1, pool_calls: 2 }, { id: 2, pool_calls: 8 }, { id: 3 }], reactivite: [], totals: { traitement: 40, reactivite: 0 } };
  const live = { calls: [{ id: 1, pool_calls: 3, pool_last_caller_name: "Ana B", pool_last_call_at: "x", my_calls: 1, my_last_call_at: "x" }], exited: [2] };
  const out = mergeLive(data, live);
  assert.deepEqual(out.traitement.map((l) => [l.id, l.pool_calls]), [[1, 3], [3, undefined]]);
  assert.equal(out.traitement[0].pool_last_caller_name, "Ana B");
  assert.equal(out.totals.traitement, 39);
  assert.equal(mergeLive(data, { calls: [], exited: [] }), data);
});

test("le 9e appel garde la ligne chez son appelant avec l'heure de fin du sursis", () => {
  const data = { traitement: [{ id: 1, pool_calls: 8 }, { id: 2, pool_calls: 1 }], reactivite: [], totals: { traitement: 2 } };
  const held = { held: true, hold_until: "2026-12-02T10:15:00Z", pool_calls: 9, pool_last_caller_name: "Ana B",
    pool_last_call_at: "2026-12-02T10:00:00Z", my_calls: 4, my_last_call_at: "2026-12-02T10:00:00Z" };
  const out = applyCall(data, 1, held);
  assert.deepEqual([out.traitement[0].pool_calls, out.traitement[0].my_calls, out.traitement[0].hold_until], [9, 4, "2026-12-02T10:15:00Z"]);
  assert.equal(out.traitement[1], data.traitement[1]);
  assert.equal(applyCall(data, 2, { pool_calls: 2 }).traitement[1].hold_until, undefined, "un appel ordinaire n'ouvre aucun sursis");
  // La lecture légère ne touche pas au sursis.
  assert.equal(mergeLive(out, { calls: [{ id: 1, pool_calls: 9 }], exited: [] }).traitement[0].hold_until, "2026-12-02T10:15:00Z");
});

test("le sursis se compte en secondes restantes, jamais sous zéro", () => {
  assert.equal(holdLeft("2026-12-02T10:14:32Z", T), 872);
  assert.equal(holdLeft("2026-12-02T09:59:00Z", T), 0);
  assert.equal(holdLeft(null, T), 0);
});

test("la suite d'un geste se lit avec son délai", () => {
  assert.equal(nextLabel({ at: "2026-12-02T10:00:00Z", next_status: "Répondeur", next_status_at: "2026-12-02T10:02:00Z" }),
    "mis en « Répondeur » 2 min après");
  assert.equal(nextLabel({ at: "x" }), "");
});

test("le rafraîchissement de l'historique ajoute les nouveaux gestes en tête sans effacer les pages ouvertes", async () => {
  const { mergeHistory } = await import("./poolLive.js");
  const loaded = [{ id: 5, label: "a" }, { id: 4 }, { id: 2 }, { id: 1 }];
  const fresh = [{ id: 7 }, { id: 6 }, { id: 5, label: "b" }, { id: 4 }];
  assert.deepEqual(mergeHistory(loaded, fresh).map((r) => r.id), [7, 6, 5, 4, 2, 1]);
  assert.equal(mergeHistory(loaded, fresh)[2].label, "b");
  assert.deepEqual(mergeHistory(null, fresh).map((r) => r.id), [7, 6, 5, 4]);
});
