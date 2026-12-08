import test from "node:test";
import assert from "node:assert/strict";
import { addDays, customStart, dayLabel, mineOf, missing, nextBusinessDay, othersOf, parisNow, presets, reminderLabel, splitAt, timeLabel, toAt, whenLabel } from "./boardReminder.js";

test("now is read in Paris, whatever the clock of the computer", () => {
  assert.deepEqual(parisNow(new Date("2026-12-08T14:05:00Z")), { day: "2026-12-08", minutes: 15 * 60 + 5 });
  assert.deepEqual(parisNow(new Date("2026-07-01T22:30:00Z")), { day: "2026-07-02", minutes: 30 });
});

const moments = (now) => presets(now).map((p) => `${p.label} → ${p.at}`);

test("a Tuesday afternoon offers the hour to come, the end of the day, tomorrow and next week", () => {
  // Mardi 8 décembre 2026, 15 h 05.
  assert.deepEqual(moments({ day: "2026-12-08", minutes: 15 * 60 + 5 }), [
    "Dans 1 heure → 2026-12-08T16:05",
    "En fin de journée → 2026-12-08T17:00",
    "Demain matin → 2026-12-09T09:00",
    "Demain après-midi → 2026-12-09T14:00",
    "Dans une semaine → 2026-12-15T09:00",
  ]);
});

test("in the morning the afternoon is offered, and one hour from now is rounded up to five minutes", () => {
  assert.deepEqual(moments({ day: "2026-12-08", minutes: 9 * 60 + 12 }).slice(0, 2), ["Dans 1 heure → 2026-12-08T10:15", "Cet après-midi → 2026-12-08T14:00"]);
});

test("after 4 pm nothing more is offered for today but the hour to come", () => {
  assert.deepEqual(moments({ day: "2026-12-08", minutes: 16 * 60 }).slice(0, 2), ["Dans 1 heure → 2026-12-08T17:00", "Demain matin → 2026-12-09T09:00"]);
  assert.equal(presets({ day: "2026-12-08", minutes: 23 * 60 + 30 })[0].at, "2026-12-09T00:30");
});

test("on a Friday or a weekend the next moments fall on Monday, never on a day off", () => {
  // Vendredi 11 décembre 2026 : « demain » serait un samedi.
  assert.deepEqual(moments({ day: "2026-12-11", minutes: 10 * 60 }).slice(2), [
    "Lundi matin → 2026-12-14T09:00", "Lundi après-midi → 2026-12-14T14:00", "Dans une semaine → 2026-12-18T09:00",
  ]);
  // Samedi 12 : pas d'après-midi proposé, et « dans une semaine » passe au lundi 21.
  assert.deepEqual(moments({ day: "2026-12-12", minutes: 10 * 60 }), [
    "Dans 1 heure → 2026-12-12T11:00", "Lundi matin → 2026-12-14T09:00", "Lundi après-midi → 2026-12-14T14:00", "Dans une semaine → 2026-12-21T09:00",
  ]);
  // Dimanche 13 : lundi est demain.
  assert.equal(presets({ day: "2026-12-13", minutes: 10 * 60 })[1].label, "Demain matin");
  assert.equal(nextBusinessDay("2026-12-31"), "2027-01-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("each moment shows its real time, shorter when it is close", () => {
  assert.equal(whenLabel("2026-12-08T16:05", "2026-12-08"), "16 h 05");
  assert.equal(whenLabel("2026-12-09T09:00", "2026-12-08"), "mer. 9 h");
  assert.equal(whenLabel("2026-12-14T14:00", "2026-12-08"), "lun. 14 h");
  assert.equal(whenLabel("2026-12-15T09:00", "2026-12-08"), "mar. 15 déc., 9 h");
  assert.equal(whenLabel("", "2026-12-08"), "");
});

test("days and times read the way the team says them", () => {
  assert.equal(dayLabel("2026-12-08", "2026-12-08"), "Aujourd'hui");
  assert.equal(dayLabel("2026-12-09", "2026-12-08"), "Demain");
  assert.equal(dayLabel("2026-12-10", "2026-12-08"), "jeu. 10");
  assert.equal(dayLabel("2026-12-14", "2026-12-11"), "lun. 14");      // lundi n'est pas « demain » un vendredi
  assert.equal(timeLabel(9), "9 h");
  assert.equal(timeLabel(14, 30), "14 h 30");
  assert.equal(reminderLabel("2026-12-10T14:30", "2026-12-08"), "jeu. 10 déc. à 14 h 30");
  assert.equal(reminderLabel("2026-12-09T09:00", "2026-12-08"), "demain à 9 h");
  assert.equal(reminderLabel("2026-12-08T17:15", "2026-12-08"), "aujourd'hui à 17 h 15");
  assert.equal(reminderLabel("", "2026-12-08"), "");
});

test("the chosen slot goes to the server as Paris wall time and comes back the same", () => {
  assert.equal(toAt("2026-12-10", 9, 0), "2026-12-10T09:00");
  assert.deepEqual(splitAt("2026-12-10T09:00"), { day: "2026-12-10", hour: 9, minute: 0 });
  assert.equal(splitAt("demain"), null);
});

test("another moment starts on the next business morning and says what is still missing", () => {
  const now = { day: "2026-12-11", minutes: 15 * 60 + 5 };
  assert.deepEqual(customStart(now.day), { day: "2026-12-14", time: "09:00" });
  assert.equal(missing("", "09:00", now), "Choisir un jour");
  assert.equal(missing("2026-12-11", "", now), "Choisir une heure");
  assert.equal(missing("2026-12-11", "15:05", now), "Cette heure est passée");
  assert.equal(missing("2026-12-10", "18:00", now), "Cette heure est passée");
  assert.equal(missing("2026-12-11", "15:10", now), null);
  assert.equal(missing("2026-12-14", "08:00", now), null);
});

test("one's own reminder is told apart from the others", () => {
  const reminders = [{ id: 1, mine: false }, { id: 2, mine: true }];
  assert.deepEqual(mineOf(reminders), { id: 2, mine: true });
  assert.deepEqual(othersOf(reminders), [{ id: 1, mine: false }]);
  assert.equal(mineOf(undefined), null);
});
