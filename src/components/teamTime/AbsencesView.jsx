// Vue « Indisponibilités » de « Heures et indisponibilités » : le mois, vu par personne.
//   · en tête, les jours off du mois et les douze mois de l'année de travail (septembre → août) en barres (un clic ouvre le mois) ;
//   · ce que la direction/RH n'a pas encore vu (« Vu » = accusé de réception, sans validation depuis le 15/12/2026) ;
//   · le planning : une ligne par personne, une barre continue par absence, de la couleur de son type
//     (liseré en pointillés tant qu'elle n'est pas vue) ; un clic sur un jour filtre la liste ;
//   · la liste du mois ou l'historique d'une année, avec les gestes.
// Le nom d'une personne ouvre sa fiche. Un nombre de jours écrit pour UNE absence est toujours l'absence entière
// (absenceSpan) ; la part d'un mois porte le nom du mois.
// Mouvement : chiffre qui défile, barres tracées une fois, lignes en cascade ; changer de mois estompe sans vider.
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Empty, Num, Reveal, Segmented } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { useDrawn } from "../perfSales/motion.jsx";
import { STATUSES, absenceSpan, countLabel, dateObject, daysWithin, nextDay } from "../absences/absenceDates";
import { countDays, isPast, monthBars, monthEnd, monthLabel, newestFirst, shiftMonth } from "../absences/absenceOverview";
import { AbsenceActions, Face, StatusTag, TypeTag } from "./absenceBits.jsx";
import { workYearOf, yearLabel, yearMonths } from "../../utils/workYear.js";
import { capital, countOf, datesLabel, personKey, rowKey, typeTone } from "./labels.js";
import { Panel } from "./parts.jsx";

const shortMonth = (month) => dateObject(month + "-01").toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }).replace(".", "");
const longDay = (day) => capital(dateObject(day).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));
const isoDow = (day) => dateObject(day).getUTCDay() || 7;
const DOW = ["L", "M", "M", "J", "V", "S", "D"];
// Première année de travail lisible dans l'historique : 2024–2025 (les absences de 2025 y sont).
const FIRST_YEAR = 2024;
const declaredLabel = (value) => new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const personOf = (row) => ({ name: row.full_name || row.email, email: row.email, avatar_url: row.avatar_url });

// Jours off de chaque mois de l'année de travail, de septembre à août ; la barre pleine est le mois affiché, un clic l'ouvre.
function YearBars({ rows, year, month, onPick }) {
  const drawn = useDrawn();
  const months = useMemo(() => yearMonths(year).map((key) => ({ key, days: countDays(rows, key + "-01", monthEnd(key)) })), [rows, year]);
  const max = Math.max(1, ...months.map((m) => m.days));
  return (
    <div className="fst-bars tt-bars">
      {months.map((m, i) => (
        <button key={m.key} type="button" className="fst-bar" data-in={m.key === month || undefined} onClick={() => onPick(m.key)} aria-label={`${monthLabel(m.key)} : ${countLabel(m.days)}`}>
          <span className="fst-bar-value fst-num">{m.days ? m.days.toLocaleString("fr-FR") : ""}</span>
          <span className="fst-bar-fill" style={{ height: `${drawn ? (m.days / max) * 72 : 0}%`, transitionDelay: `${i * 28}ms` }} />
          <span className="fst-bar-label">{shortMonth(m.key)}</span>
        </button>
      ))}
    </div>
  );
}

function Who({ row, pole, sub, onOpen }) {
  return (
    <button type="button" className="tt-who-btn" onClick={(e) => { e.stopPropagation(); onOpen(personKey(row)); }} title="Ouvrir la fiche">
      <Face person={personOf(row)} size={28} />
      <span className="tt-who">
        <span className="tt-who-name">{row.full_name || row.email}</span>
        {(sub || pole) && <small>{sub || pole}</small>}
      </span>
    </button>
  );
}

export default function AbsencesView({ head, abs, people, today, self, onOpen, onEdit }) {
  const { years, needYear, review, away, error, retry, refresh } = abs;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [scope, setScope] = useState("month");
  const [pastYear, setPastYear] = useState(() => workYearOf(today));
  const [search, setSearch] = useState("");
  const [pole, setPole] = useState("");
  const [status, setStatus] = useState("");
  const [day, setDay] = useState("");
  const [limit, setLimit] = useState(20);

  // L'année de travail (septembre → août) du mois affiché.
  const year = workYearOf(month + "-01");
  useEffect(() => { needYear(year); }, [needYear, year]);
  useEffect(() => { if (scope === "history") needYear(pastYear); }, [needYear, scope, pastYear]);
  // Pendant qu'une année se charge, l'écran garde la dernière lue.
  const [held, setHeld] = useState(null);
  useEffect(() => { if (years[year]) setHeld({ year, rows: years[year] }); }, [years, year]);
  const loaded = years[year] ? { year, rows: years[year] } : held;
  const state = { data: loaded, loading: !years[year], error, retry };

  const first = month + "-01";
  const last = monthEnd(month);
  const days = useMemo(() => { const list = []; for (let d = first; d <= last; d = nextDay(d)) list.push(d); return list; }, [first, last]);
  const poleOf = (row) => people.get(personKey(row))?.pole || "";
  const needle = search.trim().toLocaleLowerCase("fr");
  const matches = (r) => (!pole || poleOf(r) === pole) && (!needle || `${r.full_name} ${r.email}`.toLocaleLowerCase("fr").includes(needle));

  const yearRows = loaded?.rows || [];
  const monthRows = yearRows.filter((r) => r.start_date <= last && r.end_date >= first);
  const planned = monthRows.filter((r) => r.kind === "absence").filter(matches);
  const persons = [...new Map(planned.map((r) => [r.user_id, r])).values()].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "fr"));
  const poleNames = [...new Set(monthRows.map(poleOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const monthDays = countDays(monthRows, first, last);
  const monthPeople = new Set(monthRows.filter((r) => r.kind === "absence").map((r) => r.user_id)).size;

  const history = scope === "history";
  const source = history ? (years[pastYear] || []).filter((r) => isPast(r, today)) : monthRows;
  const listed = source
    .filter(matches)
    .filter((r) => (!status || r.status === status) && (history || !day || (r.start_date <= day && r.end_date >= day)))
    .sort(history ? (a, b) => b.end_date.localeCompare(a.end_date) || newestFirst(a, b) : (a, b) => a.start_date.localeCompare(b.start_date) || newestFirst(a, b));

  const openMonth = (next) => { setMonth(next); setDay(""); setLimit(20); setScope("month"); };
  const changeScope = (next) => { setScope(next); setDay(""); setStatus(""); setLimit(20); };
  const current = month === today.slice(0, 7);
  const scopes = [{ key: "month", label: capital(monthLabel(month)) }, { key: "history", label: "Historique" }];

  return (
    <>
      {head(
        <>
          {!current && <button type="button" className="fst-btn" onClick={() => openMonth(today.slice(0, 7))}>Aujourd’hui</button>}
          <div className="fst-nav">
            <button type="button" className="fst-nav-btn" onClick={() => openMonth(shiftMonth(month, -1))} aria-label="Mois précédent"><ChevronLeft size={16} /></button>
            <span className="fst-nav-label">{capital(monthLabel(month))}</span>
            <button type="button" className="fst-nav-btn" onClick={() => openMonth(shiftMonth(month, 1))} aria-label="Mois suivant"><ChevronRight size={16} /></button>
          </div>
        </>,
      )}

      <Reveal>
        <Panel state={state} skeleton={190}>
          <div className="tt-hero">
            <div>
              <div className="fst-hero">
                <div>
                  <Num className="fst-big" value={monthDays} format={(n) => Number(n.toFixed(1)).toLocaleString("fr-FR")} duration={1100} />
                  <span className="fst-big-unit">{monthDays >= 2 ? "jours off" : "jour off"} en {monthLabel(month).replace(/ \d+$/, "")}</span>
                </div>
              </div>
              <div className="fst-facts">
                <div className="fst-fact">
                  <span className="fst-fact-label">Personnes</span>
                  <Num className="fst-fact-value" value={monthPeople} />
                </div>
                <div className="fst-fact">
                  <span className="fst-fact-label">Indisponibles aujourd’hui</span>
                  {away.length === 0 ? <span className="fst-fact-value">0</span> : (
                    <span className="tt-faces">
                      {away.slice(0, 5).map((r) => (
                        <button key={r.user_id} type="button" onClick={() => onOpen(personKey(r))} title={`${r.full_name || r.email} · ${countOf(r)}`}><Face person={personOf(r)} size={28} /></button>
                      ))}
                      {away.length > 5 && <small className="fst-num">+{away.length - 5}</small>}
                    </span>
                  )}
                </div>
                {review.length > 0 && (
                  <div className="fst-fact">
                    <span className="fst-fact-label">À voir</span>
                    <Num className="fst-fact-value" value={review.length} />
                  </div>
                )}
              </div>
            </div>
            <YearBars rows={yearRows} year={loaded?.year || year} month={month} onPick={openMonth} />
          </div>
        </Panel>
      </Reveal>

      {review.length > 0 && (
        <Reveal>
          <Panel>
            <div className="fst-micro tt-panel-label">À voir<span className="fst-num">{review.length}</span></div>
            <div className="tt-alist">
              {review.map((row, i) => (
                <div key={rowKey(row)} className="tt-arow" style={{ "--i": Math.min(i, 14) }}>
                  <Who row={row} pole={poleOf(row)} onOpen={onOpen} />
                  <div className="tt-adates"><span>{datesLabel(row, today)}</span><small>{countOf(row)}</small></div>
                  <span className="tt-atags"><TypeTag type={row.absence_type} />{row.created_at && <small>le {declaredLabel(row.created_at)}</small>}</span>
                  <span className="tt-aacts"><AbsenceActions row={row} self={self} onDone={refresh} onEdit={onEdit} /></span>
                </div>
              ))}
            </div>
          </Panel>
        </Reveal>
      )}

      <Reveal>
        <Panel state={state} skeleton={320}>
          {(monthRows.length > 0 || needle) && <div className="fst-tools">
            {poleNames.length > 1 && (
              <select className="fst-select" value={pole} onChange={(e) => setPole(e.target.value)} aria-label="Pôle">
                <option value="">Tous les pôles</option>
                {poleNames.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            )}
            <label className="fst-search">
              <Search size={15} />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher" aria-label="Rechercher une personne" />
            </label>
          </div>}
          {persons.length === 0 ? <Empty boxed>{needle || pole ? "Aucune indisponibilité pour ce filtre." : `Aucune indisponibilité en ${monthLabel(month)}.`}</Empty> : (
            <div className="tt-plan" style={{ "--days": days.length }}>
              <div className="tt-plan-row tt-plan-head">
                <span className="tt-plan-name" />
                {days.map((d, i) => (
                  <button key={d} type="button" className={`tt-plan-day${isoDow(d) >= 6 ? " is-weekend" : ""}${d === today ? " is-today" : ""}`} style={{ gridColumn: i + 2 }}
                    aria-pressed={day === d} aria-label={longDay(d)} onClick={() => { setDay(day === d ? "" : d); setScope("month"); }}>
                    {DOW[isoDow(d) - 1]}<b>{i + 1}</b>
                  </button>
                ))}
              </div>
              {persons.map((p, i) => {
                const own = planned.filter((r) => r.user_id === p.user_id);
                const part = own.reduce((a, r) => a + daysWithin(r, first, last, r.working_days), 0);
                return (
                  <div key={p.user_id} className="tt-plan-row" style={{ "--i": Math.min(i, 14) }}>
                    <span className="tt-plan-name"><Who row={p} sub={`${countLabel(part)} en ${shortMonth(month)}.`} onOpen={onOpen} /></span>
                    {days.map((d, j) => <span key={d} className={`tt-plan-day${isoDow(d) >= 6 ? " is-weekend" : ""}${d === day ? " is-picked" : ""}`} style={{ gridColumn: j + 2 }} />)}
                    {monthBars(own, first, last).map((bar) => {
                      const half = bar.row.period === "am" || bar.row.period === "pm" ? bar.row.period : undefined;
                      const whole = absenceSpan(bar.row, bar.row.working_days).days;
                      return (
                        <button key={bar.row.id} type="button" className="fst-tag tt-bar" data-tone={typeTone(bar.row.absence_type) || "yellow"} data-status={bar.row.status}
                          data-before={bar.before || undefined} data-after={bar.after || undefined} data-half={half}
                          style={{ gridColumn: `${bar.from + 1} / ${bar.to + 2}` }} title={`${datesLabel(bar.row, today)} · ${countOf(bar.row)}`}
                          onClick={() => onOpen(personKey(bar.row))}>
                          {!half && bar.to - bar.from >= 2 ? countLabel(whole) : ""}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </Reveal>

      <Reveal>
        <Panel state={history ? { data: years[pastYear], loading: !years[pastYear], error, retry } : state} skeleton={260}>
          <div className="fst-tools">
            <Segmented small options={scopes} value={scope} onChange={changeScope} label="Liste" />
            {history && (
              <div className="fst-nav">
                <button type="button" className="fst-nav-btn" onClick={() => { setPastYear(pastYear - 1); setLimit(20); }} disabled={pastYear <= FIRST_YEAR} aria-label="Année précédente"><ChevronLeft size={16} /></button>
                <span className="fst-nav-label fst-num" style={{ minWidth: 92 }}>{yearLabel(pastYear)}</span>
                <button type="button" className="fst-nav-btn" onClick={() => { setPastYear(pastYear + 1); setLimit(20); }} disabled={pastYear >= workYearOf(today)} aria-label="Année suivante"><ChevronRight size={16} /></button>
              </div>
            )}
            {day && !history && <button type="button" className="fst-chip" onClick={() => setDay("")} title="Voir tout le mois">{longDay(day)}<X size={13} /></button>}
            <select className="fst-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut" style={{ marginLeft: "auto" }}>
              <option value="">Tous les statuts</option>
              {["declared", "approved", "pending", "rejected"].map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}
            </select>
          </div>
          {listed.length === 0 ? <Empty boxed>{history ? `Aucune indisponibilité passée en ${yearLabel(pastYear)}.` : day ? `Aucune indisponibilité le ${longDay(day).toLowerCase()}.` : "Aucune indisponibilité à afficher."}</Empty> : (
            <div className="tt-alist">
              {listed.slice(0, limit).map((row, i) => (
                <div key={rowKey(row)} className="tt-arow" style={{ "--i": Math.min(i, 14) }}>
                  <Who row={row} pole={poleOf(row)} onOpen={onOpen} />
                  <div className="tt-adates"><span>{datesLabel(row, today)}</span><small>{countOf(row)}</small></div>
                  <span className="tt-atags"><TypeTag type={row.absence_type} />{row.status !== "approved" && <StatusTag row={row} />}</span>
                  <span className="tt-aacts"><AbsenceActions row={row} self={self} onDone={refresh} onEdit={onEdit} /></span>
                </div>
              ))}
            </div>
          )}
          {listed.length > limit && <div className="tt-more"><button type="button" className="fst-btn is-small" onClick={() => setLimit(limit + 20)}>Afficher la suite</button></div>}
        </Panel>
      </Reveal>
    </>
  );
}
