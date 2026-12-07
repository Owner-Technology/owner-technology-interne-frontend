// Onglet « Webinaire » de la Gestion des ads (dev 04/12/2026). Un webinaire se lit par cohorte, sur toute sa vie, pas
// mois par mois (« on va regarder dans la globalité quel mois elle a impacté le plus ») : on choisit la cohorte, pas
// le mois. En haut, la vie de la cohorte en une frise (chaque vente à sa date, de la couleur de sa phase, le live, la
// dépense Meta jour par jour, les mois et le meilleur) à côté de son verdict ; puis les quatre phases (inscrit avant,
// pendant, après le live, rappel), les mois qu'elle a portés, le chemin du visiteur à la vente, qui s'inscrit.
// Le serveur compte (/lead-statistics/cockpit/webinar) ; la marge est celle de la vue d'ensemble (`cohort_profit`).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import apiClient from '../../services/apiClient';
import { Empty, Reveal, Segmented, Tag } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { EASE } from '../perfSales/motion.jsx';
import { euros, monthName, pct1 } from './figures.js';
import './webinar.css';

const decimal = (n) => String(n).replace('.', ',');
const share = (a, b) => (a != null && b ? `${decimal(Math.round((a / b) * 1000) / 10)} %` : null);
const signed = (n) => `${n >= 0 ? '+' : '−'}${euros(Math.abs(n))}`;
const dayLabel = (iso) => (iso ? `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${monthName(iso)}` : '');
const shortDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const isUnknown = (r) => r.label === 'Non précisé';
const plural = (n, one, many) => `${count(n)} ${n > 1 ? many : one}`;

const PHASES = {
  pre: { label: 'Avant le live', short: 'Avant', color: '#d9708f' },
  live: { label: 'Pendant le live', short: 'Pendant', color: '#b93a62' },
  post: { label: 'Après le live', short: 'Après', color: '#7f2a45' },
  recall: { label: 'Rappel', short: 'Rappel', color: '#8b867e' },
};
const PHASE_ORDER = ['pre', 'live', 'post', 'recall'];

// ── Lecture ───────────────────────────────────────────────────────────────────────────────────────────
// Une cohorte lue est gardée pour la session : revenir dessus est immédiat ; elle se relit toutes les cinq minutes.
const COHORTS = new Map();
const COHORT_LIVE_MS = 5 * 60000;
function fetchCohort(key, again = false) {
  const k = key || '';
  if (again) COHORTS.delete(k);
  if (!COHORTS.has(k)) {
    const url = `/api/v1/lead-statistics/cockpit/webinar${key ? `?cohort=${key}` : ''}`;
    const p = apiClient.get(url).catch((e) => { COHORTS.delete(k); throw e; });
    COHORTS.set(k, p);
    // La dernière cohorte (lue sans clé) se garde aussi sous sa clé : y revenir depuis le sélecteur est immédiat.
    if (!key) p.then((d) => { if (d?.key && !COHORTS.has(d.key)) COHORTS.set(d.key, p); }).catch(() => {});
  }
  return COHORTS.get(k);
}
// La cohorte affichée reste à l'écran, estompée, pendant que la suivante se lit (une lecture prend une vingtaine de secondes).
function useCohort(key) {
  const [state, setState] = useState({ key: undefined, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    // `quiet` : la relecture des cinq minutes, dont l'échec garde l'écran tel quel.
    const read = (again, quiet) => fetchCohort(key, again)
      .then((data) => { if (alive) setState({ key, data, error: '' }); })
      .catch((e) => { if (alive && !quiet) setState((s) => ({ key, data: s.data, error: e?.data?.detail || 'La cohorte ne s\'est pas lue.' })); });
    read(attempt > 0, false);
    const t = setInterval(() => { if (!document.hidden) read(true, true); }, COHORT_LIVE_MS);
    return () => { alive = false; clearInterval(t); };
  }, [key, attempt]);
  // Estompé tant que la cohorte affichée n'est pas celle choisie (en lecture, ou lecture échouée).
  const stale = !!state.data && key != null && state.data.key !== key;
  return { data: state.data, error: state.key === key ? state.error : '', stale, retry: () => setAttempt((n) => n + 1) };
}

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// ── Pièces ────────────────────────────────────────────────────────────────────────────────────────────
const Card = ({ title, sub, aside, className = '', children }) => (
  <Reveal amount={0.01} className={`wb-card ${className}`}>
    {(title || aside) && (
      <header className="wb-head">
        <div>
          {title && <h3 className="wb-title">{title}</h3>}
          {sub && <p className="wb-sub">{sub}</p>}
        </div>
        {aside}
      </header>
    )}
    {children}
  </Reveal>
);

const Line = ({ label, value, note }) => (
  <div className="wb-line fst-num">
    <span>{label}</span>
    <span className="wb-line-value">{note && <em>{note}</em>}<b>{value}</b></span>
  </div>
);

// Petite frise d'une phase : la ligne de vie de la cohorte, le live en losange, le moment de la phase surligné.
function PhaseGlyph({ phase }) {
  const c = PHASES[phase].color;
  const seg = { pre: [6, 40], live: [44, 52], post: [56, 82], recall: [86, 106] }[phase];
  return (
    <svg className="wb-glyph" viewBox="0 0 112 28" aria-hidden="true">
      <line x1="4" y1="16" x2="108" y2="16" stroke="#e4dfd8" strokeWidth="2" strokeLinecap="round" />
      <line x1="84" y1="10" x2="84" y2="22" stroke="#d8d2c9" strokeWidth="1.5" strokeDasharray="2 2" />
      <line x1={seg[0]} y1="16" x2={seg[1]} y2="16" stroke={c} strokeWidth="6" strokeLinecap="round" />
      <rect x="43" y="11" width="10" height="10" rx="2" transform="rotate(45 48 16)" fill={phase === 'live' ? c : '#fff'} stroke={phase === 'live' ? c : '#cfc8be'} strokeWidth="1.5" />
    </svg>
  );
}

// ── La vie de la cohorte : une frise ───────────────────────────────────────────────────────────────────
const PAD = { l: 6, r: 6, t: 40, b: 34 };
const H = 238;

function Timeline({ c }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const days = Math.max(1, daysBetween(c.opened, c.today) + 1);
  const step = W ? (W - PAD.l - PAD.r) / days : 0;
  const x = (iso) => PAD.l + (daysBetween(c.opened, iso) + 0.5) * step;
  const base = H - PAD.b;
  const spendMax = Math.max(1, ...c.spend_days.map((s) => s.eur));
  const spendH = 44;
  const dotsBase = base - spendH - 14;
  // L'ARR cumulé monte d'une marche à chaque vente : la courbe dit quand la cohorte a rapporté, le point dit quelle phase.
  const total = Math.max(1, c.sales.reduce((t, s) => t + (s.retracted ? 0 : s.arr_eur || 0), 0));
  const top = PAD.t + 18;
  const y = (v) => dotsBase - (v / total) * (dotsBase - top);
  let cum = 0;
  const dots = c.sales.map((s) => {
    cum += s.retracted ? 0 : s.arr_eur || 0;
    return { ...s, r: 6.5, cx: x(s.day), cy: y(cum), cum };
  });
  const steps = [`M ${x(c.opened) - step / 2} ${y(0)}`];
  dots.forEach((s) => { steps.push(`H ${s.cx}`, `V ${s.cy}`); });
  steps.push(`H ${x(c.today) + step / 2}`);
  const curve = steps.join(' ');
  const area = `${curve} V ${dotsBase} H ${x(c.opened) - step / 2} Z`;
  const months = c.by_month.map((m) => {
    const start = m.month === c.opened.slice(0, 7) ? c.opened : `${m.month}-01`;
    const endDay = new Date(Number(m.month.slice(0, 4)), Number(m.month.slice(5, 7)), 0).getDate();
    const end = `${m.month}-${String(endDay).padStart(2, '0')}` > c.today ? c.today : `${m.month}-${String(endDay).padStart(2, '0')}`;
    return { ...m, x0: x(start) - step / 2, x1: x(end) + step / 2 };
  });
  const liveX = c.live && c.live >= c.opened && c.live <= c.today ? x(c.live) : null;
  return (
    <div className="wb-timeline" ref={ref}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label="Vie de la cohorte">
          <defs>
            <pattern id="wb-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill="#fbeef2" /><line x1="0" y1="0" x2="0" y2="5" stroke="#eaa0b5" strokeWidth="2" />
            </pattern>
            <linearGradient id="wb-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e5577e" stopOpacity=".14" /><stop offset="1" stopColor="#e5577e" stopOpacity="0" />
            </linearGradient>
          </defs>
          {months.map((m, i) => (
            <g key={m.month}>
              <rect x={m.x0} y={PAD.t - 8} width={Math.max(0, m.x1 - m.x0)} height={base - PAD.t + 8} rx="14"
                fill={m.month === c.best_month ? '#fdf3f6' : i % 2 ? '#faf8f5' : '#fcfbf9'} />
              <text x={m.x1 - m.x0 < 120 ? m.x1 - 6 : m.x0 + 12} y={base + 22} textAnchor={m.x1 - m.x0 < 120 ? 'end' : 'start'} className="wb-tl-month">{capital(monthName(`${m.month}-01`))}</text>
            </g>
          ))}
          {c.spend_days.map((s) => {
            const h = Math.max(1.5, (s.eur / spendMax) * spendH);
            const on = hover?.spend && hover.day === s.day;
            return (
              <g key={s.day} onMouseEnter={() => setHover({ spend: true, day: s.day, eur: s.eur, cx: x(s.day), cy: base - h, r: 0 })}
                onMouseLeave={() => setHover(null)}>
                <rect x={x(s.day) - step / 2} y={base - spendH - 6} width={Math.max(2, step)} height={spendH + 6} fill="transparent" />
                <rect x={x(s.day) - Math.max(1, step * 0.32)} y={base - h} width={Math.max(2, step * 0.64)} height={h} rx="1.5"
                  fill={on ? '#d9708f' : 'url(#wb-hatch)'} />
              </g>
            );
          })}
          <line x1={PAD.l} x2={W - PAD.r} y1={base} y2={base} stroke="#e4dfd8" />
          <path d={area} fill="url(#wb-fade)" />
          <Motion.path d={curve} fill="none" stroke="#e5577e" strokeWidth="2" strokeLinejoin="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: EASE }} />
          {dots.length > 0 && (
            <text x={Math.min(dots[dots.length - 1].cx + 10, W - PAD.r - 4)} y={dots[dots.length - 1].cy - 12}
              textAnchor={dots[dots.length - 1].cx > W - 120 ? 'end' : 'start'} className="wb-tl-total">{euros(cum)} d'ARR</text>
          )}
          {liveX != null && (
            <g>
              <line x1={liveX} x2={liveX} y1={PAD.t - 4} y2={base} stroke="#1c1b19" strokeWidth="1.2" strokeDasharray="3 4" />
              <g transform={`translate(${Math.min(Math.max(liveX, 62), W - 62)}, ${PAD.t - 22})`}>
                <rect x="-56" y="-12" width="112" height="24" rx="12" fill="#1c1b19" />
                <circle cx="-43" cy="0" r="3.5" fill="#ff4d7d" />
                <text x="7" y="4" textAnchor="middle" className="wb-tl-live">Live · {shortDay(c.live)}</text>
              </g>
            </g>
          )}
          {dots.map((s, i) => (
            <Motion.circle key={`${s.day}-${s.client}-${i}`} cx={s.cx} cy={s.cy} r={s.r} className="wb-dot" tabIndex={0}
              aria-label={`${s.client}, ${dayLabel(s.day)}, ${PHASES[s.phase].label}`}
              fill={s.retracted ? '#fff' : PHASES[s.phase].color} stroke={s.retracted ? '#a39c92' : '#fff'} strokeWidth="2"
              initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 + i * 0.03, duration: 0.35, ease: EASE }}
              style={{ transformOrigin: `${s.cx}px ${s.cy}px` }}
              onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(s)} onBlur={() => setHover(null)} />
          ))}
        </svg>
      )}
      <AnimatePresence>
        {hover && (
          <Motion.div className="wb-tip fst-num" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }} style={{ left: Math.min(Math.max(hover.cx, 90), W - 90), top: hover.cy - hover.r - 10 }}>
            {hover.spend ? (
              <>
                <b>{euros(hover.eur)} dépensés</b>
                <span>{dayLabel(hover.day)} · Meta</span>
              </>
            ) : (
              <>
                <b>{hover.client}</b>
                <span>{dayLabel(hover.day)} · {hover.seller}</span>
                <span><i style={{ background: PHASES[hover.phase].color }} />{PHASES[hover.phase].label} · {hover.retracted ? 'rétractée' : euros(hover.arr_eur)}</span>
              </>
            )}
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LifeCard({ c }) {
  const p = c.profit;
  const life = c.economics?.lifetime || {};
  const gain = p ? p.margin_eur >= 0 : null;
  const costShare = p?.arr_eur ? Math.min(100, (p.cost_eur / p.arr_eur) * 100) : null;
  return (
    <Reveal amount={0.01} className="wb-card wb-life">
      <div className="wb-life-side">
        <div>
          <h3 className="wb-title">{c.label}</h3>
          <p className="wb-sub">Ouvert le {dayLabel(c.opened)}, {daysBetween(c.opened, c.today) + 1} jours{c.economics?.targeting?.broad ? ', ciblage broad' : ''}</p>
        </div>
        {p ? (
          <div className="wb-life-verdict">
            <div className="wb-big fst-num">{signed(p.margin_eur)}</div>
            <div className="wb-verdict">
              <Tag tone={gain ? 'green' : 'red'}>{gain ? 'Rentable' : 'Pas rentable'}</Tag>
              <span className="fst-num">{p.ratio == null ? '–' : decimal(p.ratio)} € d'ARR pour 1 €</span>
            </div>
            {costShare != null && (
              <div className="wb-gauge" aria-hidden="true">
                <div className="wb-gauge-bar"><i className="is-cost" style={{ width: `${costShare}%` }} /><i className="is-margin" /></div>
                <div className="wb-gauge-legend fst-num"><span>Coûts {euros(p.cost_eur)}</span><span>ARR {euros(p.arr_eur)}</span></div>
              </div>
            )}
          </div>
        ) : <div className="wb-big fst-num">–</div>}
        <div className="wb-lines">
          <Line label="Ventes" value={p?.net ?? life.sales ?? 0} />
          <Line label="Budget Meta" value={euros(life.spend_eur)} />
          <Line label="Coût par inscrit" value={c.economics?.cost_per_registrant_eur ? eur(c.economics.cost_per_registrant_eur, 2) : '–'} />
          <Line label="Coût par vente" value={life.cac_eur ? euros(life.cac_eur) : '–'} />
        </div>
      </div>
      <div className="wb-life-main">
        <div className="wb-legend">
          {PHASE_ORDER.map((k) => <span key={k}><i style={{ background: PHASES[k].color }} />{PHASES[k].label}</span>)}
          <span><i className="is-hatch" />Dépense Meta</span>
        </div>
        <Timeline c={c} />
      </div>
    </Reveal>
  );
}

// Les quatre phases : où la vente a pris naissance, chacune avec sa petite frise.
function PhasesCard({ c }) {
  const total = c.phases.reduce((t, x) => t + x.sales, 0);
  const top = c.phases.reduce((a, x) => (x.sales > (a?.sales || 0) ? x : a), null);
  return (
    <Card title="Quand la vente est née" sub={top ? `${PHASES[top.key].label} : ${share(top.sales, total)} des ventes` : 'Aucune vente'}
      className="wb-phases">
      <div className="wb-phase-grid">
        {PHASE_ORDER.map((k) => {
          const x = c.phases.find((p) => p.key === k) || { sales: 0, arr_eur: 0 };
          return (
            <div key={k} className={`wb-phase${top?.key === k ? ' is-top' : ''}`}>
              <PhaseGlyph phase={k} />
              <span className="wb-phase-label">{PHASES[k].label}</span>
              <span className="wb-phase-n fst-num">{x.sales}</span>
              <span className="wb-phase-sub fst-num">{x.sales ? `${euros(x.arr_eur)} · ${share(x.sales, total)}` : '—'}</span>
            </div>
          );
        })}
      </div>
      <div className="wb-lines">
        <Line label="Ventes avec un RDV posé par un setter" value={c.via.setter} />
        <Line label="Ventes avec un RDV pris par le lien du webinaire" value={c.via.link} />
      </div>
    </Card>
  );
}

// Les mois que la cohorte a portés : ventes en barres pleines, dépense Meta dessous ; le meilleur mois en avant.
function MonthsCard({ c }) {
  const max = Math.max(1, ...c.by_month.map((m) => m.sales));
  return (
    <Card title="Les mois qu'elle a portés" sub={c.best_month ? `Meilleur mois : ${monthName(`${c.best_month}-01`)}` : 'Pas encore de vente'}
      className="wb-months">
      <div className="wb-mbars">
        {c.by_month.map((m) => (
          <div key={m.month} className={`wb-mbar${m.month === c.best_month ? ' is-best' : ''}`}>
            <span className="wb-mbar-n fst-num">{m.sales}</span>
            <div className="wb-mbar-col"><Motion.i initial={{ height: 0 }} animate={{ height: m.sales ? `${Math.max(3, (m.sales / max) * 100)}%` : 0 }}
              transition={{ duration: 0.7, ease: EASE }} /></div>
            <span className="wb-mbar-name">{capital(monthName(`${m.month}-01`))}</span>
            <span className="wb-mbar-sub fst-num">{euros(m.arr_eur)} d'ARR</span>
            <span className="wb-mbar-sub fst-num">{euros(m.spend_eur)} dépensés</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function FunnelCard({ c }) {
  const e = c.economics || {};
  const steps = [
    ['Visiteurs', e.visitors], ['Inscrits', e.registrants], ['Lien du live cliqué', e.live_link_clicks],
    ['R1 pris', e.profile?.r1], ['R2 pris', e.profile?.r2], ['Ventes', c.profit?.net ?? e.lifetime?.sales],
  ].filter(([, v], i) => v != null || i === 5);
  const top = Math.max(1, ...steps.map(([, v]) => v || 0));
  return (
    <Card title="Du visiteur à la vente" sub={e.email_open_pct != null ? `E-mails ouverts ${pct1(Math.round(e.email_open_pct * 10) / 10)}${e.unsubscribed != null ? ` · ${count(e.unsubscribed)} désinscrits` : ''}` : null}
      className="wb-funnel">
      <div className="wb-steps">
        {steps.map(([label, v], i) => {
          // Un passage au-dessus de 100 % (visiteurs comptés en partie seulement) ne se lit pas : on ne l'affiche pas.
          const part = i > 0 && v != null && steps[i - 1][1] && v <= steps[i - 1][1] ? share(v, steps[i - 1][1]) : null;
          return (
            <div key={label} className={`wb-step${i === steps.length - 1 ? ' is-last' : ''}`}>
              <div className="wb-step-top fst-num">
                <span>{label}</span>
                <span>{part && <em>{part}</em>}<b>{v == null ? '–' : count(v)}</b></span>
              </div>
              <div className="wb-step-bar"><i style={{ width: `${v ? Math.max(1.2, (v / top) * 100) : 0}%` }} /></div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const SEGMENTS = [{ key: 'sectors', label: 'Secteur' }, { key: 'sizes', label: 'Salariés' }, { key: 'revenues', label: 'CA' }];

function WhoCard({ p }) {
  const [seg, setSeg] = useState(() => (SEGMENTS.find((x) => (p[x.key] || []).some((r) => !isUnknown(r))) || SEGMENTS[0]).key);
  const rows = (p[seg] || []).filter((r) => !isUnknown(r));
  const shown = seg === 'sectors' ? rows.slice(0, 6) : rows;
  const max = Math.max(1, ...rows.map((r) => r.registrants));
  const known = rows.reduce((t, r) => t + r.registrants, 0);
  return (
    <Card title="Qui s'inscrit" sub={`${plural(known, 'inscrit renseigné', 'inscrits renseignés')} sur ${count(p.registrants)}`} className="wb-who"
      aside={<Segmented small value={seg} onChange={setSeg} label="Découpage" options={SEGMENTS} />}>
      {shown.length === 0 ? <Empty>Aucun inscrit renseigné pour ce découpage.</Empty> : (
      <div className="wb-who-list">
        <div className="wb-who-row is-head"><span /><span>Inscrits</span><span>Prennent un R1</span></div>
        {shown.map((r) => (
          <div key={r.label} className="wb-who-row fst-num">
            <div className="wb-who-name">
              <span>{r.label}</span>
              <div className="wb-step-bar is-thin"><i style={{ width: `${(r.registrants / max) * 100}%` }} /></div>
            </div>
            <b>{r.registrants}</b>
            <span>{r.r1 ? pct1(r.r1_pct) : '–'}</span>
          </div>
        ))}
      </div>
      )}
    </Card>
  );
}

// Chargement : la forme de la page à venir (verdict, frise, deux cartes), parcourue par un reflet.
function Loading() {
  return (
    <div className="cp-grid wb-grid" role="status" aria-live="polite" aria-label="Lecture de la cohorte">
      <div className="wb-card wb-life">
        <div className="wb-life-side">
          <i className="wb-skel" style={{ width: '55%', height: 16 }} />
          <i className="wb-skel" style={{ width: '70%', height: 52 }} />
          <i className="wb-skel" style={{ height: 10 }} />
          <div className="wb-skel-lines">{[0, 1, 2, 3].map((n) => <i key={n} className="wb-skel" style={{ height: 12 }} />)}</div>
        </div>
        <div className="wb-life-main"><i className="wb-skel" style={{ flex: 1, minHeight: 250, borderRadius: 16 }} /></div>
      </div>
      <div className="wb-card wb-phases"><i className="wb-skel" style={{ width: '40%', height: 16 }} /><i className="wb-skel" style={{ height: 150, borderRadius: 16 }} /></div>
      <div className="wb-card wb-months"><i className="wb-skel" style={{ width: '50%', height: 16 }} /><i className="wb-skel" style={{ height: 150, borderRadius: 16 }} /></div>
    </div>
  );
}

// Le sélecteur de cohorte vit dans l'en-tête de la page, à la place du mois (`CohortPick`) ; `cohort` vaut null pour la
// dernière cohorte, et l'onglet remonte la liste lue par `onCohorts`.
export function CohortPick({ cohorts, value, onChange }) {
  if (!cohorts?.length) return null;
  return (
    <Segmented small value={value} onChange={onChange} label="Cohorte"
      options={cohorts.map((x) => ({ key: x.key, label: x.label.replace('Webinaire du ', ''), title: x.label }))} />
  );
}

export default function WebinarTab({ cohort = null, onCohorts }) {
  const { data: c, error, stale, retry } = useCohort(cohort);
  useEffect(() => { if (c?.cohorts) onCohorts?.(c.cohorts, c.key); }, [c, onCohorts]);
  return (
    <>
      {error && (
        <div className="wb-error" role="alert">
          <span>{error}</span>
          <button type="button" className="wb-retry" onClick={retry}>Réessayer</button>
        </div>
      )}
      {!c && !error && <Loading />}
      {c && (
        <div className={`cp-grid wb-grid${stale ? ' is-stale' : ''}`} aria-busy={stale || undefined}>
          <LifeCard c={c} />
          <PhasesCard c={c} />
          <MonthsCard c={c} />
          <FunnelCard c={c} />
          {c.economics?.profile && <WhoCard p={c.economics.profile} />}
        </div>
      )}
    </>
  );
}
