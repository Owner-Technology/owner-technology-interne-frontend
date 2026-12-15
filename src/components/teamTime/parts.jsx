// Briques visuelles de « Heures et absences », dans le langage des Statistiques Finance (statistics.css) :
//   · Panel : une carte sans titre (le menu dit déjà où l'on est), avec squelette, estompage et erreur comme `Card` ;
//   · Spark : les heures d'une personne, une barre par jour (ou par semaine en vue Mois) ;
//   · Frise : l'année de travail d'une personne (septembre → août) : pleine depuis son arrivée jusqu'à aujourd'hui,
//     claire pour ce qui reste à venir, une absence = un segment de la couleur de son type (hachuré tant qu'elle n'est
//     pas validée). Survoler un segment dit lequel (type, dates, jours) dans une bulle ;
//   · YearGraph (fiche) : les heures de chaque semaine de l'année, posées sur la même échelle de temps que la frise.
// Une couleur = un sens, partout sur la page : gris = heures, anthracite = aujourd'hui (ou la période en cours),
// pastel du type = absence (lilas congé, rouge maladie, jaune absence, cyan autre), rose = le repère d'aujourd'hui.
// Mouvement (dev 08/12/2026 : « quelques améliorations niveau motion design ») : à l'arrivée, la partie écoulée de la
// frise s'étire depuis l'arrivée de la personne, puis ses absences se posent l'une après l'autre (45 ms d'écart) ; les
// barres montent une fois (useDrawn), puis glissent d'une valeur à l'autre. La bulle arrive en 0,14 s, 4 px plus bas.
// Survoler une absence dans la fiche allume son segment et estompe les autres.
// Mouvement réduit : tout est posé d'emblée (useDrawn part à vrai), la bulle apparaît sans glisser.
import { useState } from "react";
import { createPortal } from "react-dom";
import { motion as Motion } from "framer-motion";
import { ITEM, useDrawn } from "../perfSales/motion.jsx";
import { addDays, fmtDay, fmtH } from "../../utils/workHoursPeriod.js";
import { yearEnd, yearLabel, yearMonths, yearStart } from "../../utils/workYear.js";
import { StatusTag, TypeTag } from "./absenceBits.jsx";
import { absenceOn, countOf, datesLabel, typeTone } from "./labels.js";

export function Panel({ state, skeleton = 220, className = "", children, ...rest }) {
  const first = Boolean(state) && !state.data && state.loading;
  const stale = Boolean(state?.data) && state.loading;
  return (
    <Motion.section variants={ITEM} className={`fst-card ${className}`} data-stale={stale || undefined} data-loading={first || undefined} aria-busy={first || stale} {...rest}>
      <span className="fst-load" aria-hidden="true" />
      {state?.error && (
        <div className="fst-error" role="alert" style={{ marginBottom: state.data ? 14 : 0 }}>
          {state.error}<button type="button" onClick={state.retry}>Réessayer</button>
        </div>
      )}
      {first ? <div className="fst-skel" aria-hidden="true" style={{ height: skeleton }} /> : (!state || state.data) && <div className="fst-body">{children}</div>}
    </Motion.section>
  );
}

// Hauteur d'une barre = heures de la case ÷ `max` (la plus grande case affichée). Jour d'absence : bloc pastel du type.
export function Spark({ cells, max, today, rows, labels = false }) {
  const drawn = useDrawn();
  return (
    <div className={`tt-spark${labels ? " has-labels" : ""}`} style={{ "--n": cells.length }}>
      {cells.map((c, i) => {
        const absence = c.vacAll ? absenceOn(rows, c.days?.[0] || c.day) : null;
        const now = c.days ? c.days.includes(today) : c.day === today;
        const empty = c.beforeStart || (c.future && !c.vacAll);
        const share = c.vacAll ? 1 : Math.min(1, (c.hours || 0) / (max || 1));
        const title = `${c.title || c.label} · ${c.beforeStart ? "avant l’arrivée" : c.vacAll ? "indisponible" : c.future ? "à venir" : fmtH(c.hours || 0)}`;
        return (
          <div key={c.key} title={title} data-now={now || undefined}>
            {labels && <b className="fst-num">{empty || c.vacAll ? "" : c.hours ? fmtH(c.hours) : "–"}</b>}
            <i className={c.vacAll ? "fst-tag" : undefined} data-tone={c.vacAll ? typeTone(absence?.absence_type) || "yellow" : undefined} data-empty={empty || undefined}
              style={{ height: empty ? 2 : `${drawn ? Math.max(share * 100, 6) : 0}%`, transitionDelay: `${i * 24}ms` }} />
            {labels && <span>{c.label}</span>}
          </div>
        );
      })}
    </div>
  );
}

const DAY = 86400000;
const utc = (day) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
const MONTH_NAMES = ["sept", "oct", "nov", "déc", "janv", "févr", "mars", "avr", "mai", "juin", "juil", "août"];

// L'échelle de temps d'une année de travail : un jour → sa place, en fraction de la largeur.
function yearScale(yearNum) {
  const first = utc(yearStart(yearNum));
  const total = (utc(yearEnd(yearNum)) - first) / DAY + 1;
  const at = (day) => Math.max(0, Math.min(total, (utc(day) - first) / DAY));
  return { total, at, pct: (days) => `${(days / total) * 100}%` };
}

// Bulle d'information, ancrée au-dessus de ce qu'on survole. Posée dans la page (pas dans la ligne) pour ne jamais être rognée.
function useTip() {
  const [tip, setTip] = useState(null);
  const show = (content) => (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setTip({ content, host: e.currentTarget.closest(".tt-shell") || document.body, x: Math.max(130, Math.min(window.innerWidth - 130, box.left + box.width / 2)), y: box.top - 9 });
  };
  const node = tip && createPortal(<div className="tt-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.content}</div>, tip.host);
  return { show, hide: () => setTip(null), node };
}

const AbsenceTip = ({ row, today }) => (
  <>
    <span className="tt-tip-tags"><TypeTag type={row.absence_type} />{row.status !== "approved" && <StatusTag row={row} />}</span>
    <b>{datesLabel(row, today)}</b>
    <small>{countOf(row)}</small>
  </>
);

// L'année d'une personne. `hot` (fiche) : l'absence survolée dans la liste, dont le segment s'allume.
export function Frise({ start, rows, yearNum, today, months = false, onPick, hot = null, onHot }) {
  const drawn = useDrawn();
  const tip = useTip();
  const { total, at, pct } = yearScale(yearNum);
  const inYear = today >= yearStart(yearNum) && today <= yearEnd(yearNum);
  const from = start ? at(start) : 0;
  const elapsed = today < yearStart(yearNum) ? 0 : inYear ? at(today) + 1 : total;
  const monthNow = inYear ? yearMonths(yearNum).indexOf(today.slice(0, 7)) : -1;
  const over = (row) => (e) => { tip.show(<AbsenceTip row={row} today={today} />)(e); onHot?.(row.id); };
  const out = () => { tip.hide(); onHot?.(null); };
  return (
    <div className={`tt-frise${months ? " has-months" : ""}`} data-dim={hot != null || undefined}>
      <div className="tt-frise-track" style={{ left: pct(from) }} />
      <div className="tt-frise-done" style={{ left: pct(from), width: pct(Math.max(0, elapsed - from)), transform: drawn ? "none" : "scaleX(0)" }} />
      {(rows || []).map((row, i) => {
        const a = at(row.start_date);
        const b = Math.min(at(row.end_date) + 1, total);
        const Seg = onPick ? "button" : "i";
        return (
          <Seg key={row.id} {...(onPick ? { type: "button", onClick: () => onPick(row), onFocus: over(row), onBlur: out, "aria-label": `${datesLabel(row, today)} · ${countOf(row)}` } : null)}
            className="tt-frise-seg" data-tone={typeTone(row.absence_type) || "yellow"} data-status={row.status} data-hot={hot === row.id || undefined}
            onMouseEnter={over(row)} onMouseLeave={out}
            style={{ left: pct(a), width: pct(b - a), transform: drawn ? "none" : "scaleX(0)", transitionDelay: drawn ? "0ms" : `${260 + Math.min(i, 12) * 45}ms` }} />
        );
      })}
      {inYear && (
        <span className="tt-frise-now" style={{ left: pct(at(today) + 0.5), opacity: drawn ? 1 : 0 }} onMouseEnter={months ? undefined : tip.show(<b>Aujourd’hui</b>)} onMouseLeave={tip.hide}>
          {months && <em>{fmtDay(today)}</em>}
        </span>
      )}
      {months && (
        <div className="tt-frise-months" aria-hidden="true">
          {MONTH_NAMES.map((m, i) => <span key={m} data-now={i === monthNow || undefined}>{m}</span>)}
        </div>
      )}
      {tip.node}
    </div>
  );
}

// En-tête de la colonne « année » du tableau : l'initiale de chaque mois, de septembre à août ; le mois en cours en encre.
export function FriseHead({ yearNum, today }) {
  const monthNow = yearMonths(yearNum).indexOf(today.slice(0, 7));
  return (
    <div className="tt-frise-months" aria-hidden="true" title={yearLabel(yearNum)}>
      {MONTH_NAMES.map((m, i) => <span key={m} data-now={i === monthNow || undefined}>{m[0].toUpperCase()}</span>)}
    </div>
  );
}

// Fiche : l'année d'une personne en un dessin. En haut, ses heures semaine par semaine (une barre = une semaine,
// anthracite = la semaine en cours, pointillé = sa base hebdomadaire) ; dessous, sur la même échelle de temps, la frise
// de ses absences. `series` : [{ monday, hours | null }] pour les semaines relevées ; null tant qu'elles se chargent.
const GW = 600;
const GH = 84;
export function YearGraph({ series, base, start, rows, yearNum, today, hot, onHot, onPick }) {
  const drawn = useDrawn();
  const tip = useTip();
  const { total, at } = yearScale(yearNum);
  const x = (days) => (days / total) * GW;
  const known = (series || []).filter((w) => w.hours != null);
  const top = Math.max(base || 0, ...known.map((w) => w.hours), 1) * 1.08;
  const y = (hours) => GH - (hours / top) * GH;
  const slot = x(7);
  const from = start && start > yearStart(yearNum) ? x(at(start)) : 0;
  const until = today > yearEnd(yearNum) ? GW : x(at(today) + 1);
  return (
    <div className="tt-yg">
      <div className="tt-yg-plot">
        {!series && <div className="fst-skel tt-yg-skel" aria-hidden="true" />}
        <svg className="tt-yg-svg" viewBox={`0 0 ${GW} ${GH}`} preserveAspectRatio="none" role="img"
          aria-label={`Heures par semaine en ${yearLabel(yearNum)}`}>
          {series && base > 0 && until > from && <line className="tt-yg-base" x1={from} x2={until} y1={y(base)} y2={y(base)} vectorEffect="non-scaling-stroke" />}
        {known.map((w, i) => {
          const left = Math.max(0, x(at(w.monday)));
          const right = Math.min(GW, x(at(addDays(w.monday, 6)) + 1));
          const height = Math.max(w.hours > 0 ? 2 : 0, GH - y(w.hours));
          const now = today >= w.monday && today <= addDays(w.monday, 6);
          return (
            <rect key={w.monday} className="tt-yg-bar" data-now={now || undefined} x={left + slot * 0.14} width={Math.max(1, right - left - slot * 0.28)} y={GH - height} height={height} rx="2"
              style={{ transform: drawn ? "none" : "scaleY(0)", transitionDelay: `${Math.min(i, 30) * 14}ms` }}
              onMouseEnter={tip.show(<><b>{fmtH(w.hours)}</b><small>Semaine du {fmtDay(w.monday)}</small></>)} onMouseLeave={tip.hide} />
          );
        })}
        </svg>
        {series && base > 0 && until > from && <span className="tt-yg-base-label fst-num" style={{ top: `${(y(base) / GH) * 100}%`, left: `${(until / GW) * 100}%` }} title="Base par semaine">{fmtH(base)}</span>}
      </div>
      <Frise start={start} rows={rows} yearNum={yearNum} today={today} months hot={hot} onHot={onHot} onPick={onPick} />
      {tip.node}
    </div>
  );
}
