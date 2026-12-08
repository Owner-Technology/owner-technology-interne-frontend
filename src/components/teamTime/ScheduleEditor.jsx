// Arrivée et rythme de travail d'une personne (RH), dans sa fiche : date d'arrivée, rythme initial, puis les changements,
// chacun avec sa date d'effet. Un brouillon local, validé puis envoyé d'un bloc (PUT /api/v1/hr/work-hours/schedule) ;
// rien n'est rétroactif : un rythme ne vaut qu'à partir de sa date. La logique est celle de utils/workHoursPeriod.js, testée.
import { useState } from "react";
import { X } from "lucide-react";
import { DAY_LABELS, addDays, draftFromRow, validateDraft } from "../../utils/workHoursPeriod.js";

const DAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"];

function DayToggles({ days, onToggle, label }) {
  return (
    <div role="group" aria-label={label} className="tt-days">
      {DAY_SHORT.map((l, i) => (
        <button key={i} type="button" className="tt-daybtn" onClick={() => onToggle(i + 1)} title={DAY_LABELS[i]} aria-pressed={days.includes(i + 1)}>{l}</button>
      ))}
    </div>
  );
}

export default function ScheduleEditor({ row, today, onSave, onCancel, saving, error }) {
  const [draft, setDraft] = useState(() => draftFromRow(row));
  const [problem, setProblem] = useState(null);
  const [seq, setSeq] = useState(0);
  const checked = validateDraft(draft);
  const dirty = JSON.stringify(checked.payload) !== JSON.stringify(validateDraft(draftFromRow(row)).payload);
  const edit = (fn) => { setProblem(null); setDraft(fn); };
  const setRowOf = (key, patch) => edit((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const toggleDay = (key, day) => edit((d) => ({
    ...d,
    rows: d.rows.map((r) => (r.key !== key ? r : { ...r, days: r.days.includes(day) ? r.days.filter((x) => x !== day) : [...r.days, day].sort((a, b) => a - b) })),
  }));
  const addChange = () => {
    const taken = new Set(draft.rows.map((r) => r.from));
    let from = today;
    while (taken.has(from)) from = addDays(from, 1);
    const last = draft.rows[draft.rows.length - 1];
    edit((d) => ({ ...d, rows: [...d.rows, { key: `n${seq}`, from, days: [...last.days] }] }));
    setSeq((n) => n + 1);
  };
  const submit = () => {
    if (!checked.ok) { setProblem(checked.errors[0]); return; }
    onSave(checked.payload);
  };
  // Le rythme en vigueur aujourd'hui, et ceux à venir.
  const currentKey = draft.rows.reduce((best, r) => (r.from <= today && (best === null || r.from >= best.from) ? r : best), null)?.key;

  return (
    <div className="tt-editor" role="group" aria-label="Arrivée et rythme de travail">
      <label className="tt-field">
        <span className="fst-micro">Arrivée</span>
        <span className="tt-field-line">
          <input type="date" className="tt-input" value={draft.start} onChange={(e) => edit((d) => ({ ...d, start: e.target.value }))} />
          {draft.start && <button type="button" className="tt-link" onClick={() => edit((d) => ({ ...d, start: "" }))}>Effacer</button>}
        </span>
      </label>
      <span className="fst-micro">Rythme de travail</span>
      {draft.rows.map((r, i) => (
        <div key={r.key} className="tt-rhythm">
          <div className="tt-field-line">
            {i === 0 ? <span className="tt-rhythm-when">{draft.start ? "Dès l'arrivée" : "Rythme initial"}</span> : (
              <>
                <span className="tt-rhythm-when">À partir du</span>
                <input type="date" className="tt-input" aria-label={`Date d'effet du changement ${i}`} value={r.from} onChange={(e) => setRowOf(r.key, { from: e.target.value })} />
              </>
            )}
            <span className="fst-cell-muted">{r.days.length} j/sem{r.key === currentKey ? " · en cours" : r.from > today ? " · à venir" : ""}</span>
            {i > 0 && (
              <button type="button" className="tt-icon" onClick={() => edit((d) => ({ ...d, rows: d.rows.filter((x) => x.key !== r.key) }))} title="Supprimer ce changement" aria-label={`Supprimer le changement ${i}`}><X size={14} /></button>
            )}
          </div>
          <DayToggles days={r.days} onToggle={(d) => toggleDay(r.key, d)} label={i === 0 ? "Jours du rythme initial" : `Jours du changement ${i}`} />
        </div>
      ))}
      <button type="button" className="tt-link" onClick={addChange}>Ajouter un changement</button>
      {(problem || error) && <div className="fst-error" role="alert">{problem || error}</div>}
      <div className="tt-editor-foot">
        <button type="button" className="tt-link" onClick={onCancel}>Annuler</button>
        <button type="button" className="fst-btn is-dark is-small" disabled={saving || !dirty} onClick={submit}>{saving ? "Enregistrement…" : "Enregistrer"}</button>
      </div>
    </div>
  );
}
