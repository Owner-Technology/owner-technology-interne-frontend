// Fiche d'une personne, ouverte depuis une ligne de « Heures et absences » : son année de travail (septembre → août).
//   · trois chiffres : son arrivée, ses heures par semaine en moyenne, ses jours off (pris, à venir) ;
//   · le dessin de son année : ses heures semaine par semaine et, dessous, ses absences sur la même échelle de temps ;
//     les jours off par type servent de légende (même couleur, même pictogramme que les segments) ;
//   · ses absences de l'année, avec leurs gestes (valider, modifier, supprimer, approuver, refuser) ;
//   · ses heures de la période affichée (semaine ou mois), face à l'attendu ;
//   · son rythme de travail, modifiable (arrivée et jours travaillés, PUT /api/v1/hr/work-hours/schedule).
// Mouvement : le panneau glisse depuis la droite (0,28 s, courbe Owner) et repart plus vite par le même côté ; ses
// blocs arrivent en cascade, les chiffres défilent, le dessin de l'année se trace. Survoler une absence allume son
// segment ; cliquer un segment amène son absence sous les yeux et l'éclaire 1,2 s. L'éditeur du rythme s'ouvre en
// hauteur. Échap ferme, sauf pendant une saisie. Réduit : simple fondu, rien ne se trace.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion as Motion } from "framer-motion";
import { CalendarOff, Clock, Repeat, X } from "lucide-react";
import apiClient from "../../services/apiClient";
import { Collapse, Empty, Num, Reveal } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { Fill } from "../../pages/TrackingSheetFinance/statistics/parts.jsx";
import "../../pages/TrackingSheetFinance/components/DetailLayout.css";
import { DAY_LABELS, fmtH, statusFor } from "../../utils/workHoursPeriod.js";
import { yearEnd, yearLabel, yearStart } from "../../utils/workYear.js";
import { TYPES, absenceSpan, countLabel, daysWithin } from "../absences/absenceDates";
import { AbsenceActions, Face, StatusTag, TypeTag } from "./absenceBits.jsx";
import { countOf, datesLabel, dayLabel, personKey, rowKey } from "./labels.js";
import { Spark, YearGraph } from "./parts.jsx";
import ScheduleEditor from "./ScheduleEditor.jsx";

const EASE = [0.22, 1, 0.36, 1];   // courbe du style Owner
const typing = (el) => ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName);

const days = (n) => Number(Number(n).toFixed(1)).toLocaleString("fr-FR");
const TYPE_SHORT = { conge: "Congé" };

function Body({ id, person, info, rows, yearNum, today, periodTitle, mode, series, self, onChanged, onEdit }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [hot, setHot] = useState(null);       // l'absence survolée (liste ou frise)
  const [lit, setLit] = useState(null);       // l'absence qu'un clic sur la frise vient d'amener sous les yeux
  const items = useRef(new Map());
  const mine = rows.filter((r) => personKey(r) === id && (r.kind === "absence" || r.status === "pending")).sort((a, b) => b.start_date.localeCompare(a.start_date));
  const seed = mine[0];
  const who = person || (seed ? { name: seed.full_name || seed.email, email: seed.email, avatar_url: seed.avatar_url } : null);
  // Ses heures, semaine par semaine, sur l'année regardée (null tant que les semaines se lisent).
  const email = person?.email;
  const weekly = useMemo(() => (series && email
    ? series.map((w) => { const p = (w.people || []).find((x) => x.email === email); return { monday: w.week_start, hours: p?.accessible ? Number(p.total) || 0 : null }; })
    : null), [series, email]);
  useEffect(() => {
    if (lit == null) return undefined;
    const timer = window.setTimeout(() => setLit(null), 1200);
    return () => window.clearTimeout(timer);
  }, [lit]);
  if (!who) return <Empty boxed>Personne introuvable.</Empty>;
  const first = yearStart(yearNum);
  const last = yearEnd(yearNum);
  const status = person ? statusFor(person.total, person.expectedNow) : null;
  const max = person ? Math.max(mode === "week" ? 8 : 1, ...person.cells.map((c) => c.hours || 0)) : 1;
  const pick = (row) => { items.current.get(row.id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); setLit(row.id); };

  const save = async (payload) => {
    setSaving(true);
    setError(null);
    try {
      await apiClient.put("/api/v1/hr/work-hours/schedule", { email: person.email, ...payload });
      setEditing(false);
      onChanged();
    } catch (e) {
      setError(e?.data?.detail || e?.message || "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Reveal>
      <div className="fd-top">
        <div className="tt-sheet-who">
          <Face person={who} size={52} />
          <div className="ab-sheet-head">
            <h2 className="ab-sheet-title">{who.name}</h2>
            {person?.pole && <p className="ab-sheet-sub">{person.pole}{person.rhythmLabel ? ` · ${person.rhythmLabel}` : ""}</p>}
          </div>
        </div>
      </div>

      <div className="fst-facts tt-sheet-facts">
        <div className="fst-fact">
          <span className="fst-fact-label">Arrivée</span>
          <span className="fst-fact-value" data-empty={!person?.start || undefined}>{person?.start ? dayLabel(person.start, true) : "–"}</span>
        </div>
        <div className="fst-fact" title={`Moyenne par semaine en ${yearLabel(yearNum)}, sur les semaines terminées`}>
          <span className="fst-fact-label">Heures par semaine</span>
          {person?.avgYear != null ? <Num className="fst-fact-value" value={person.avgYear} format={fmtH} /> : <span className="fst-fact-value" data-empty="true">–</span>}
        </div>
        <div className="fst-fact">
          <span className="fst-fact-label">Jours off</span>
          <Num className="fst-fact-value" value={info?.total || 0} format={days} />
          {info?.total > 0 && <span className="fst-fact-note">{days(info.taken)} pris · {days(info.upcoming)} à venir</span>}
        </div>
      </div>

      <section className="tt-block">
        <div className="tt-block-head">
          <span className="fst-micro">{yearLabel(yearNum)}</span>
          {info?.byType?.length > 0 && (
            <span className="tt-types">
              {info.byType.map((t) => <TypeTag key={t.type} type={t.type}>{TYPE_SHORT[t.type] || TYPES[t.type] || t.type}<b className="fst-num">{days(t.days)} j</b></TypeTag>)}
            </span>
          )}
        </div>
        <div className="tt-block-body">
          <YearGraph series={person?.accessible === false ? [] : weekly} base={person?.base} start={person?.start} rows={info?.rows} yearNum={yearNum} today={today} hot={hot} onHot={setHot} onPick={pick} />
        </div>
      </section>

      <section className="tt-block">
        <h4 className="fd-block-title"><CalendarOff size={16} strokeWidth={1.7} />Indisponibilités{mine.length > 0 && <span className="tt-block-count fst-num">{mine.length}</span>}</h4>
        <div className="tt-block-body">
          {mine.length === 0 ? <Empty boxed>Aucune indisponibilité en {yearLabel(yearNum)}.</Empty> : mine.map((row) => {
            const inYear = row.kind === "absence" ? daysWithin(row, first, last, row.working_days) : null;
            const whole = absenceSpan(row, row.working_days).days;
            return (
              <div key={rowKey(row)} ref={(el) => { if (el) items.current.set(row.id, el); else items.current.delete(row.id); }} className="tt-abs-item"
                data-hot={hot === row.id || undefined} data-lit={lit === row.id || undefined}
                onMouseEnter={() => row.kind === "absence" && setHot(row.id)} onMouseLeave={() => setHot(null)}>
                <div className="tt-abs-top">
                  <span className="tt-abs-dates">{datesLabel(row, today)}</span>
                  <span className="tt-abs-tags"><TypeTag type={row.absence_type} />{row.status !== "approved" && <StatusTag row={row} />}</span>
                </div>
                <div className="tt-abs-count">{countOf(row)}{inYear != null && inYear !== whole ? ` · dont ${countLabel(inYear)} en ${yearLabel(yearNum)}` : ""}</div>
                {row.description && <div className="tt-abs-note">{row.description}</div>}
                <AbsenceActions row={row} self={self} onDone={onChanged} onEdit={onEdit} />
              </div>
            );
          })}
        </div>
      </section>

      {person && mode !== "year" && (
        <section className="tt-block">
          <h4 className="fd-block-title"><Clock size={16} strokeWidth={1.7} />{periodTitle}</h4>
          <div className="tt-block-body">
            {!person.accessible ? <Empty boxed>Agenda non partagé.</Empty> : (
              <>
                <Spark cells={person.cells} max={max} today={today} rows={info?.rows} labels />
                <div className="tt-sheet-total" title={person.expectedFull ? `Attendu à ce stade : ${fmtH(person.expectedNow)}` : undefined}>
                  <span><b className="fst-num">{fmtH(person.total)}</b>{person.expectedFull > 0 && <small className="fst-num">/ {fmtH(person.expectedFull)}</small>}</span>
                  {person.expectedFull > 0 && <Fill value={person.total / person.expectedFull} tone={status.level === "under" ? "red" : undefined} />}
                  {person.delta != null && <small className="fst-num" title="Écart avec la même partie de la semaine précédente">{person.delta >= 0 ? "+" : ""}{fmtH(person.delta)} vs sem. préc.</small>}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {person && (
        <section className="tt-block">
          <div className="tt-block-head">
            <h4 className="fd-block-title"><Repeat size={16} strokeWidth={1.7} />Rythme</h4>
            {person.scheduleSupported && !editing && <button type="button" className="tt-link" onClick={() => { setError(null); setEditing(true); }}>Modifier</button>}
          </div>
          <div className="tt-block-body">
            <div className="tt-days" aria-label="Jours travaillés">
              {DAY_LABELS.map((d, i) => <span key={d} className="tt-day" data-on={person.workingDays.includes(i + 1) || undefined}>{d}</span>)}
            </div>
            <Collapse open={editing}>
              <ScheduleEditor row={person} today={today} onSave={save} onCancel={() => setEditing(false)} saving={saving} error={error} />
            </Collapse>
          </div>
        </section>
      )}
    </Reveal>
  );
}

export default function PersonSheet({ personKey: id, onClose, locked, ...rest }) {
  useEffect(() => {
    if (!id) return undefined;
    const key = (e) => { if (e.key === "Escape" && !locked && !typing(document.activeElement)) onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [id, locked, onClose]);
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {id && (
          <Motion.button key="sheet-close" type="button" className="fd-close ab-sheet-close" onClick={onClose} title="Fermer (Échap)" aria-label="Fermer la fiche"
            initial={{ opacity: 0, scale: 0.7, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.7, x: 12, transition: { duration: 0.14 } }}
            transition={{ type: "spring", stiffness: 520, damping: 30, delay: 0.1 }}>
            <X size={17} strokeWidth={2} />
          </Motion.button>
        )}
        {id && (
          <Motion.aside key="sheet" className="ab-sheet tt-sheet" aria-label="Fiche de la personne"
            initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 56, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.28, ease: EASE }}>
            <div className="fd-scroll ab-sheet-scroll">
              <div className="fd-wrap fst-root fst-embed">
                <Body key={id} id={id} {...rest} />
              </div>
            </div>
          </Motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
