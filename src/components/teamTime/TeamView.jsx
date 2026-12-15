// Vue « Équipe » de « Heures et absences » : une ligne par personne, qui relie ses heures à ses absences.
//   · en tête, le chiffre de la période (heures de l'équipe face à l'attendu) et ses barres : par jour (Semaine),
//     par semaine (Mois) ou par mois, de septembre à août (Année) ;
//   · puis chaque personne : son arrivée, ses heures (mêmes barres, total face à l'attendu), sa moyenne par semaine
//     sur l'année de travail, et la frise de cette année (arrivée, absences, aujourd'hui) avec ses jours off.
// La ligne ouvre la fiche. Cocher des personnes ou choisir un pôle refait le chiffre de tête.
// Mouvement (dev 08/12/2026 : « penser la page motion design ») : le chiffre défile, les barres se tracent une fois,
// les lignes arrivent en cascade (22 ms, 14 au plus), le fond de l'onglet de pôle glisse. Réduit : tout est posé.
import { useMemo, useState } from "react";
import { motion as Motion } from "framer-motion";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { Empty, Num, Reveal, Segmented } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { Fill } from "../../pages/TrackingSheetFinance/statistics/parts.jsx";
import { useDrawn } from "../perfSales/motion.jsx";
import { aggregate, fmtH, statusFor } from "../../utils/workHoursPeriod.js";
import { Face } from "./absenceBits.jsx";
import { yearLabel } from "../../utils/workYear.js";
import { arrivalLabel, dayLabel, daysShort } from "./labels.js";
import { Frise, FriseHead, Panel, Spark } from "./parts.jsx";

const SPRING = { type: "spring", stiffness: 520, damping: 40 };   // pouce d'onglet du style Owner
const MODES = [{ key: "week", label: "Semaine" }, { key: "month", label: "Mois" }, { key: "year", label: "Année" }];
const STEP = { week: ["Semaine précédente", "Semaine suivante"], month: ["Mois précédent", "Mois suivant"], year: ["Année précédente", "Année suivante"] };
const keyOf = (r) => r.email.toLowerCase();
// Sur une année, les minutes ne disent rien : heures rondes, milliers séparés.
const fmtRound = (h) => `${Math.round(h).toLocaleString("fr-FR")}h`;
const mean = (xs) => (xs.length ? xs.reduce((a, v) => a + v, 0) / xs.length : null);

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name, "fr"),
  start: (a, b) => (a.start || "9999").localeCompare(b.start || "9999"),
  total: (a, b) => (a.accessible ? a.total : -1) - (b.accessible ? b.total : -1),
  avg: (a, b) => (a.avgYear ?? -1) - (b.avgYear ?? -1),
  off: (a, b) => a.off - b.off,
};
// Premier clic : le sens le plus utile à la colonne (le nom de A à Z, les chiffres du plus grand au plus petit).
const FIRST_DIR = { name: 1, start: 1, total: -1, avg: -1, off: -1 };

function SortHead({ id, sort, onSort, num, title, children }) {
  const on = sort.key === id;
  const Icon = on && sort.dir > 0 ? ArrowUp : ArrowDown;
  return (
    <button type="button" className={`tt-sort${num ? " is-num" : ""}`} aria-pressed={on} title={title} onClick={() => onSort(id)}>
      {children}<Icon size={11} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}

// Les heures de l'équipe, une barre par jour (par semaine en vue Mois, par mois en vue Année) ; la barre pleine est
// aujourd'hui (la semaine, le mois en cours). En vue Mois ou Année, un clic ouvre la semaine ou le mois.
function TeamBars({ cells, rows, today, onPick, pickLabel, fmt, dense }) {
  const drawn = useDrawn();
  const sums = cells.map((_, i) => rows.reduce((a, r) => a + (r.cells[i]?.hours || 0), 0));
  const max = Math.max(1, ...sums);
  return (
    <div className={`fst-bars tt-bars${dense ? " is-dense" : ""}`}>
      {cells.map((c, i) => {
        const Bar = onPick ? "button" : "div";
        return (
          <Bar key={c.key} {...(onPick ? { type: "button", onClick: () => onPick(c.key), "aria-label": pickLabel(c), disabled: c.days.length === 0 } : null)}
            className="fst-bar" data-in={c.days.includes(today) || undefined}>
            <span className="fst-bar-value fst-num">{sums[i] ? fmt(sums[i]) : ""}</span>
            <span className="fst-bar-fill" style={{ height: `${drawn ? (sums[i] / max) * 72 : 0}%`, transitionDelay: `${i * 28}ms` }} />
            <span className="fst-bar-label">{c.label}</span>
          </Bar>
        );
      })}
    </div>
  );
}

export default function TeamView({ head, hours, year, yearNum, today, away, waiting, onOpen, onAbsences }) {
  const { mode, setMode, period, loading, error, retry, shift, goToday, isCurrent, canGoBack, label, openWeek, openMonth } = hours;
  const [unchecked, setUnchecked] = useState(() => new Set());
  const [pole, setPole] = useState("");
  const [sort, setSort] = useState({ key: "total", dir: -1 });
  const onSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: FIRST_DIR[key] }));

  const rows = useMemo(() => (period?.rows || []).map((r) => ({ ...r, off: year.get(keyOf(r))?.total || 0 })), [period, year]);
  const poles = useMemo(() => {
    const count = new Map();
    rows.forEach((r) => count.set(r.pole, (count.get(r.pole) || 0) + 1));
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  }, [rows]);
  const visible = useMemo(() => {
    const list = pole ? rows.filter((r) => r.pole === pole) : [...rows];
    return list.sort((a, b) => sort.dir * SORTS[sort.key](a, b) || SORTS.name(a, b));
  }, [rows, pole, sort]);
  const counted = visible.filter((r) => r.accessible && !unchecked.has(r.email));
  const team = aggregate(counted);
  const allOn = visible.every((r) => !unchecked.has(r.email));
  const noneOn = visible.every((r) => unchecked.has(r.email));
  const toggle = (email) => setUnchecked((prev) => { const next = new Set(prev); if (next.has(email)) next.delete(email); else next.add(email); return next; });
  const toggleAll = () => setUnchecked((prev) => { const next = new Set(prev); visible.forEach((r) => { if (allOn) next.add(r.email); else next.delete(r.email); }); return next; });

  const cells = period?.cells || [];
  const week = mode === "week";
  const yearly = mode === "year";
  // Sur l'année, le total se lit face à l'attendu à ce jour (l'attendu de l'année entière ne dirait rien en décembre).
  const expectedOf = (r) => (yearly ? r.expectedNow : r.expectedFull);
  const teamExpected = yearly ? team.expectedNow : team.expected;
  const fmt = yearly ? fmtRound : fmtH;
  // « Par personne et par semaine » : sur l'année, la moyenne de la colonne « Moy. / sem. » (même chiffre, même règle).
  const perWeek = yearly ? mean(counted.map((r) => r.avgYear).filter((v) => v != null)) : team.avgWeek;
  // Une seule échelle pour toutes les barres des lignes : la plus grande case affichée (8 h au moins pour un jour).
  const sparkMax = Math.max(week ? 8 : 1, ...visible.flatMap((r) => (r.accessible ? r.cells.map((c) => c.hours || 0) : [])));
  const state = { data: period, loading, error, retry };

  return (
    <>
      {head(
        <>
          {!isCurrent && <button type="button" className="fst-btn" onClick={goToday}>Aujourd’hui</button>}
          <Segmented small options={MODES} value={mode} onChange={setMode} label="Période" />
          <div className="fst-nav">
            <button type="button" className="fst-nav-btn" onClick={() => shift(-1)} disabled={!canGoBack} aria-label={STEP[mode][0]}><ChevronLeft size={16} /></button>
            <span className="fst-nav-label fst-num">{label}</span>
            <button type="button" className="fst-nav-btn" onClick={() => shift(1)} disabled={isCurrent} aria-label={STEP[mode][1]}><ChevronRight size={16} /></button>
          </div>
        </>,
      )}

      <Reveal>
        <Panel state={state} skeleton={190}>
          <div className="tt-hero">
            <div>
              <div className="fst-hero">
                <div>
                  <Num className="fst-big" value={team.total} format={fmt} duration={1100} />
                  <span className="fst-big-unit" title={yearly ? "Heures attendues à ce jour" : undefined}>sur {fmt(teamExpected)}</span>
                </div>
              </div>
              <div className="fst-facts">
                <div className="fst-fact" title="Moyenne des personnes comptées, ramenée à une semaine">
                  <span className="fst-fact-label">Par personne et par semaine</span>
                  <Num className="fst-fact-value" value={perWeek} format={fmtH} />
                  <span className="fst-fact-note">{counted.length} {counted.length >= 2 ? "personnes" : "personne"}</span>
                </div>
                <button type="button" className="fst-fact tt-fact-btn" onClick={onAbsences} title={away.map((r) => r.full_name || r.email).join(", ") || undefined}>
                  <span className="fst-fact-label">Indisponibles aujourd’hui</span>
                  <Num className="fst-fact-value" value={away.length} />
                </button>
                {waiting > 0 && (
                  <button type="button" className="fst-fact tt-fact-btn" onClick={onAbsences}>
                    <span className="fst-fact-label">Indisponibilités à voir</span>
                    <Num className="fst-fact-value" value={waiting} />
                  </button>
                )}
              </div>
            </div>
            <TeamBars cells={cells} rows={counted} today={today} onPick={week ? null : yearly ? openMonth : openWeek}
              pickLabel={(c) => (yearly ? `Ouvrir ${c.title}` : `Ouvrir la semaine du ${c.label}`)} fmt={fmt} dense={yearly} />
          </div>
        </Panel>
      </Reveal>

      <Reveal>
        <Panel state={state} skeleton={420}>
          <div className="fst-tools">
            <div className="fst-tabs" role="group" aria-label="Pôle">
              {[["", "Tous", rows.length], ...poles.map(([name, n]) => [name, name, n])].map(([value, name, n]) => (
                <button key={name} type="button" className="fst-tab" aria-pressed={pole === value} onClick={() => setPole(value)}>
                  {pole === value && <Motion.span layoutId="tt-pole-tab" className="fst-tab-bg" transition={SPRING} />}
                  <span>{name}</span><span className="fst-tab-count fst-num">{n}</span>
                </button>
              ))}
            </div>
          </div>
          {visible.length === 0 ? <Empty boxed>Personne dans ce pôle.</Empty> : (
            <div className="tt-scroll">
              <div className="tt-list" role="table" aria-label="Heures et indisponibilités par personne">
                <div className="tt-row is-head" role="row">
                  <input type="checkbox" className="tt-check" checked={allOn} ref={(el) => { if (el) el.indeterminate = !allOn && !noneOn; }} onChange={toggleAll}
                    aria-label="Compter toutes les personnes affichées" title="Compter tout le monde dans le total" />
                  <span />
                  <SortHead id="name" sort={sort} onSort={onSort}>Personne</SortHead>
                  <SortHead id="start" sort={sort} onSort={onSort} title="Date d’arrivée">Arrivée</SortHead>
                  <div className="tt-spark-head" style={{ "--n": cells.length }}>
                    {cells.map((c) => <span key={c.key} data-now={c.days.includes(today) || undefined}>{week || yearly ? c.label.slice(0, 1).toUpperCase() : c.label.replace(/\s.*/, "")}</span>)}
                  </div>
                  <SortHead id="total" sort={sort} onSort={onSort} title={yearly ? "Heures de l’année, face aux heures attendues à ce jour (indisponibilités déduites)" : "Heures de la période, face aux heures attendues (indisponibilités déduites)"}>{week ? "Semaine" : yearly ? "Année" : "Mois"}</SortHead>
                  <SortHead id="avg" sort={sort} onSort={onSort} num title={`Moyenne par semaine en ${yearLabel(yearNum)}, sur les semaines terminées`}>Moy. / sem.</SortHead>
                  <div className="tt-year-head">
                    <FriseHead yearNum={yearNum} today={today} />
                    <SortHead id="off" sort={sort} onSort={onSort} num title={`Jours d’indisponibilité posés sur ${yearLabel(yearNum)}, pris et à venir`}>Off</SortHead>
                  </div>
                  <span />
                </div>
                {visible.map((r, i) => {
                  const y = year.get(keyOf(r));
                  const status = statusFor(r.total, r.expectedNow);
                  const open = () => onOpen(keyOf(r));
                  return (
                    <div key={r.email} className="tt-row" role="row" tabIndex={0} style={{ "--i": Math.min(i, 14) }} onClick={open}
                      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) open(); }}>
                      <input type="checkbox" className="tt-check" checked={!unchecked.has(r.email)} onChange={() => toggle(r.email)} onClick={(e) => e.stopPropagation()} disabled={!r.accessible}
                        aria-label={`Compter ${r.name} dans le total`} />
                      <Face person={r} size={30} />
                      <div className="tt-who">
                        <span className="tt-who-name">{r.name}</span>
                        <small>{r.pole}{r.workingDays.length !== 5 || r.rhythmChanged ? ` · ${r.rhythmLabel}` : ""}</small>
                      </div>
                      <span className="tt-arrival" title={r.start ? `Arrivée le ${dayLabel(r.start, true)}` : "Date d’arrivée non renseignée"}>{arrivalLabel(r.start) || "–"}</span>
                      {!r.accessible ? <span className="tt-none">Agenda non partagé</span> : r.notArrived ? (
                        <span className="tt-none">{r.start ? `Arrive le ${dayLabel(r.start)}` : "Pas encore arrivé"}</span>
                      ) : (
                        <>
                          <Spark cells={r.cells} max={sparkMax} today={today} rows={y?.rows} />
                          <div className="tt-total" title={r.expectedFull ? `Attendu à ce stade : ${fmtH(r.expectedNow)}` : undefined}>
                            <span><b className="fst-num">{fmt(r.total)}</b>{expectedOf(r) > 0 && <small className="fst-num">/ {fmt(expectedOf(r))}</small>}</span>
                            {expectedOf(r) > 0 && <Fill value={Math.min(1, r.total / expectedOf(r))} tone={status.level === "under" ? "red" : undefined} />}
                          </div>
                        </>
                      )}
                      <span className="tt-avg fst-num">{r.avgYear != null ? fmtH(r.avgYear) : "–"}</span>
                      <div className="tt-year">
                        <Frise start={r.start} rows={y?.rows} yearNum={yearNum} today={today} />
                        <b className="fst-num" data-zero={!y?.total || undefined}>{y?.total ? daysShort(y.total) : "–"}</b>
                      </div>
                      <ChevronRight size={16} className="fst-chev" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>
      </Reveal>
    </>
  );
}
