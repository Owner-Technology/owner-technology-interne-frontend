// src/pages/TeamTime.jsx
//
// « Heures et absences » (menu Ressources humaines) : le temps de l'équipe, pensé depuis la personne.
//   · Équipe (components/teamTime/TeamView.jsx) : une ligne par personne, ses heures ET ses absences ;
//   · Absences (components/teamTime/AbsencesView.jsx) : ce qui attend une décision, le planning du mois, la liste ;
//   · la fiche d'une personne (components/teamTime/PersonSheet.jsx) s'ouvre depuis les deux vues.
// Cette page détient les données : les heures de la période (GET /api/v1/hr/work-hours, une lecture par semaine), les
// absences par année et ce qui est à valider (GET /api/v1/absence-management). L'année est l'année de travail, de
// septembre à août (utils/workYear.js) : la moyenne par semaine, les jours off et la frise suivent celle de la période
// affichée. Les vues n'affichent que ce qu'elle leur donne : un chiffre vu à
// deux endroits vient de la même lecture. Style : le kit Finance (PageKit), sans titre de page, le menu dit où l'on est.
// La vue est dans l'adresse (?vue=absences). Accès : admin, ceo, hr, comme les deux routes lues.
// Servie nue sur /work-hours (avec la barre du haut) et dans le cadre CEO sur /ceo/work-hours (`embed`).

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion as Motion } from "framer-motion";
import { Plus } from "lucide-react";
import apiClient from "../services/apiClient";
import SharedNavbar from "../components/SharedNavbar";
import { Segmented } from "./TrackingSheetFinance/components/PageKit.jsx";
import "../components/automationBoard/automation.css";
import DeclareDialog from "../components/teamTime/DeclareDialog.jsx";
import { duration, todayParis } from "../components/absences/absenceDates";
import { isReview, newestFirst } from "../components/absences/absenceOverview";
import { yearByPerson } from "../components/absences/teamYear.js";
import { MONTHS_FR, addDays, buildPeriod, fmtDay, iso, mondayOf, mondaysCovering, monthKey } from "../utils/workHoursPeriod.js";
import { workYearOf, workYearOfWeek, yearEnd, yearLabel, yearMonths, yearMondays, yearStart } from "../utils/workYear.js";
import TeamView from "../components/teamTime/TeamView.jsx";
import AbsencesView from "../components/teamTime/AbsencesView.jsx";
import PersonSheet from "../components/teamTime/PersonSheet.jsx";
import { useBodyDark } from "../components/teamTime/useBodyDark.js";
import "../components/teamTime/teamTime.css";

// Les agendas ne sont lus que depuis mai 2026 : rien à montrer avant.
const FIRST_MONTH = { y: 2026, m: 4 };
const FIRST_WEEK = "2026-05-04";
const FIRST_YEAR = workYearOfWeek(FIRST_WEEK);
const ABSENCES = "/api/v1/absence-management";
const EASE = [0.22, 1, 0.36, 1];   // courbe du style Owner

// Une semaine terminée ne change plus : on la garde en mémoire (la vue Année en relit jusqu'à 53). La semaine en cours
// n'est gardée que quelques secondes, le temps que deux lectures simultanées (période et fiche) n'en fassent qu'une.
// Tout est oublié dès qu'une absence ou un rythme change (forgetWeeks).
const weekCache = new Map();
function getWeek(monday, today) {
  const kept = weekCache.get(monday);
  const closed = addDays(monday, 7) <= today;
  if (kept && (closed || Date.now() - kept.at < 15000)) return kept.job;
  const job = apiClient.get(`/api/v1/hr/work-hours?week=${monday}`);
  weekCache.set(monday, { job, at: Date.now() });
  job.catch(() => weekCache.delete(monday));
  return job;
}
const forgetWeeks = () => weekCache.clear();
// Plusieurs semaines, six lectures à la fois au plus, rendues dans l'ordre demandé.
async function getWeeks(mondays, today) {
  const out = new Array(mondays.length);
  let next = 0;
  const worker = async () => { while (next < mondays.length) { const i = next++; out[i] = await getWeek(mondays[i], today); } };
  await Promise.all(Array.from({ length: Math.min(6, mondays.length) }, worker));
  return out;
}

export default function TeamTime({ embed = false }) {
  const navigate = useNavigate();
  const dark = useBodyDark();
  const self = apiClient.getUser();
  const allowed = ["admin", "ceo", "hr"].includes(self?.role);
  useEffect(() => { if (!allowed) navigate("/"); }, [allowed, navigate]);

  const [params, setParams] = useSearchParams();
  const view = params.get("vue") === "absences" ? "absences" : "equipe";
  const show = useCallback((key) => setParams(key === "absences" ? { vue: "absences" } : {}, { replace: true }), [setParams]);

  const today = todayParis();
  const curYear = workYearOf(today);
  const thisWeek = iso(mondayOf(new Date()));
  const [openKey, setOpenKey] = useState(null);

  /* Heures : la période affichée dans la vue Équipe (et dans la fiche). L'écran reste pendant qu'on relit. */
  const [mode, setMode] = useState("week");
  const [week, setWeek] = useState(() => iso(mondayOf(new Date())));
  const [month, setMonth] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });
  const [yearSel, setYearSel] = useState(curYear);
  // L'année de travail de ce qu'on regarde : celle de la semaine, du mois, ou l'année choisie.
  const viewYear = mode === "year" ? yearSel : mode === "week" ? workYearOfWeek(week) : workYearOf(`${monthKey(month.y, month.m)}-01`);
  const [period, setPeriod] = useState(null);
  const [hoursLoading, setHoursLoading] = useState(true);
  const [hoursError, setHoursError] = useState("");
  const [hoursTick, setHoursTick] = useState(0);
  useEffect(() => {
    if (!allowed) return undefined;
    let alive = true;
    setHoursLoading(true);
    setHoursError("");
    const get = (w) => getWeek(w, today);
    const job = mode === "week"
      ? Promise.all([get(week), get(addDays(week, -7)).catch(() => null)]).then(([w, prev]) => buildPeriod({ mode: "week", weeks: [w], prevWeek: prev }))
      : mode === "month"
        ? Promise.all(mondaysCovering(month.y, month.m).map(get)).then((weeks) => buildPeriod({ mode: "month", weeks, y: month.y, m: month.m }))
        : getWeeks(yearMondays(yearSel, { since: FIRST_WEEK, until: thisWeek }), today)
          .then((weeks) => buildPeriod({ mode: "year", weeks, from: yearStart(yearSel), to: yearEnd(yearSel), months: yearMonths(yearSel) }));
    job
      .then((p) => { if (alive) setPeriod(p); })
      .catch((e) => { if (alive) setHoursError(e?.data?.detail || e?.message || "Impossible de charger les heures."); })
      .finally(() => { if (alive) setHoursLoading(false); });
    return () => { alive = false; };
  }, [allowed, mode, week, month.y, month.m, yearSel, today, thisWeek, hoursTick]);

  // Les semaines de l'année regardée, pour le dessin de l'année dans la fiche : lues quand une fiche s'ouvre.
  const [yearWeeks, setYearWeeks] = useState(null);
  useEffect(() => {
    if (!allowed || !openKey) return undefined;
    let alive = true;
    getWeeks(yearMondays(viewYear, { since: FIRST_WEEK, until: thisWeek }), today)
      .then((weeks) => { if (alive) setYearWeeks({ y: viewYear, weeks }); })
      .catch(() => { if (alive) setYearWeeks({ y: viewYear, weeks: [] }); });
    return () => { alive = false; };
  }, [allowed, openKey, viewYear, today, thisWeek, hoursTick]);

  const hours = {
    mode, setMode, period, loading: hoursLoading, error: hoursError, retry: () => setHoursTick((t) => t + 1),
    isCurrent: mode === "week" ? week >= thisWeek : mode === "month" ? monthKey(month.y, month.m) >= today.slice(0, 7) : yearSel >= curYear,
    canGoBack: mode === "week" ? week > FIRST_WEEK : mode === "month" ? monthKey(month.y, month.m) > monthKey(FIRST_MONTH.y, FIRST_MONTH.m) : yearSel > FIRST_YEAR,
    shift: (dir) => {
      if (mode === "week") setWeek((w) => addDays(w, dir * 7));
      else if (mode === "month") setMonth(({ y, m }) => { const d = new Date(y, m + dir, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
      else setYearSel((y) => y + dir);
    },
    openWeek: (monday) => { setWeek(monday); setMode("week"); },
    openMonth: (key) => { setMonth({ y: Number(key.slice(0, 4)), m: Number(key.slice(5, 7)) - 1 }); setMode("month"); },
    goToday: () => { const n = new Date(); setWeek(iso(mondayOf(n))); setMonth({ y: n.getFullYear(), m: n.getMonth() }); setYearSel(curYear); },
    label: mode === "week"
      ? `${fmtDay(week)} – ${fmtDay(addDays(week, 6))}`
      : mode === "month" ? `${MONTHS_FR[month.m][0].toUpperCase()}${MONTHS_FR[month.m].slice(1)} ${month.y}` : yearLabel(yearSel),
    // Le même, en titre de bloc dans la fiche.
    title: mode === "week" ? `Semaine du ${fmtDay(week)}` : mode === "month" ? `${MONTHS_FR[month.m][0].toUpperCase()}${MONTHS_FR[month.m].slice(1)} ${month.y}` : yearLabel(yearSel),
  };

  /* Absences : une lecture par année de travail demandée (l'année en cours toujours), plus ce qui attend une décision. */
  const [wanted, setWanted] = useState(() => [curYear]);
  const [years, setYears] = useState({});
  const [review, setReview] = useState(null);
  const [absError, setAbsError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((r) => r + 1), []);
  const needYear = useCallback((y) => setWanted((list) => (list.includes(y) ? list : [...list, y])), []);
  const wantedKey = wanted.join(",");
  useEffect(() => {
    if (!allowed) return undefined;
    let alive = true;
    setAbsError("");
    Promise.all([
      apiClient.get(`${ABSENCES}?start=${today}&end=${today}&review_only=true`),
      ...wantedKey.split(",").map((y) => apiClient.get(`${ABSENCES}?start=${yearStart(y)}&end=${yearEnd(y)}`).then((rows) => [y, rows])),
    ])
      .then(([waiting, ...byYear]) => {
        if (!alive) return;
        setReview(waiting.filter(isReview).sort(newestFirst));
        setYears((prev) => ({ ...prev, ...Object.fromEntries(byYear) }));
      })
      .catch((e) => { if (alive) setAbsError(e?.message || "Impossible de charger les indisponibilités."); });
    return () => { alive = false; };
  }, [allowed, today, wantedKey, revision]);
  useEffect(() => {
    const update = () => { if (!document.hidden) setRevision((r) => r + 1); };
    window.addEventListener("focus", update);
    const timer = window.setInterval(update, 60000);
    return () => { window.removeEventListener("focus", update); window.clearInterval(timer); };
  }, []);

  // L'année regardée ; pendant qu'elle se lit, l'écran garde la dernière lue.
  useEffect(() => { needYear(viewYear); }, [needYear, viewYear]);
  const [heldYear, setHeldYear] = useState(curYear);
  useEffect(() => { if (years[viewYear]) setHeldYear(viewYear); }, [years, viewYear]);
  const yearNum = years[viewYear] ? viewYear : heldYear;
  const yearRows = years[yearNum];
  const year = useMemo(() => yearByPerson(yearRows || [], yearStart(yearNum), yearEnd(yearNum), today), [yearRows, yearNum, today]);
  // Absent aujourd'hui : seulement si c'est un jour que la personne travaille.
  const nowRows = years[curYear];
  const away = useMemo(() => [...new Map((nowRows || [])
    .filter((r) => r.kind === "absence" && r.start_date <= today && r.end_date >= today && duration({ start_date: today, end_date: today, period: r.period }, r.working_days) > 0)
    .map((r) => [r.user_id, r])).values()], [nowRows, today]);
  // L'annuaire : les personnes de la vue Équipe, par e-mail. Leur pôle vaut aussi dans la vue Absences.
  const people = useMemo(() => new Map((period?.rows || []).map((r) => [r.email.toLowerCase(), r])), [period]);

  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const changed = useCallback(() => { forgetWeeks(); refresh(); setHoursTick((t) => t + 1); }, [refresh]);

  if (!allowed) return null;

  const waiting = review?.length || 0;
  const views = [
    { key: "equipe", label: "Équipe" },
    { key: "absences", label: <>Indisponibilités{waiting > 0 && <span className="tt-seg-count" title={`${waiting} à voir`}>{waiting}</span>}</> },
  ];
  const head = (controls) => (
    <header className="fst-head tt-head">
      <Segmented options={views} value={view} onChange={show} label="Vue" />
      <div className="fst-period">
        {controls}
        <button type="button" className="fst-btn is-dark" onClick={() => setDialog(true)}><Plus size={15} />Déclarer une indisponibilité</button>
      </div>
    </header>
  );
  const abs = { years, needYear, review: review || [], away, error: absError, refresh: changed, retry: refresh };

  return (
    <div className="ab-root tt-shell" style={embed ? undefined : { height: "100vh", background: dark ? "#141414" : "#f4f2ef" }}>
      {!embed && <SharedNavbar />}
      <MotionConfig reducedMotion="user">
        <div className="fst-root tt-root">
          {/* Changer de vue : l'ancienne s'efface vite, la nouvelle monte de 8 px (0,28 s). Réduit : simple fondu. */}
          <AnimatePresence mode="wait" initial={false}>
            <Motion.div key={view} className="fst-wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.28, ease: EASE }}>
              {view === "absences"
                ? <AbsencesView head={head} abs={abs} people={people} today={today} self={self} onOpen={setOpenKey} onEdit={setEditing} />
                : <TeamView head={head} hours={hours} year={year} yearNum={yearNum} today={today} away={away} waiting={waiting} onOpen={setOpenKey} onAbsences={() => show("absences")} />}
            </Motion.div>
          </AnimatePresence>
        </div>
        <PersonSheet personKey={openKey} onClose={() => setOpenKey(null)} person={openKey ? people.get(openKey) : null} info={openKey ? year.get(openKey) : null}
          rows={yearRows || []} yearNum={yearNum} today={today} period={period} periodTitle={hours.title} mode={mode} self={self}
          series={yearWeeks?.y === yearNum ? yearWeeks.weeks : null}
          onChanged={changed} onEdit={setEditing} locked={!!dialog || !!editing} />
      </MotionConfig>
      <DeclareDialog open={dialog || Boolean(editing)} initial={editing} people={people}
        onClose={() => { setDialog(false); setEditing(null); }} onSaved={() => { setDialog(false); setEditing(null); changed(); }} />
    </div>
  );
}
