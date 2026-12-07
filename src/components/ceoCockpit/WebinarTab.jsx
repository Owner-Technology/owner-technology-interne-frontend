// Onglet « Webinaire » de la Gestion des ads (dev 04/12/2026). Un webinaire se lit par cohorte, sur toute sa vie, pas
// mois par mois (« on va regarder dans la globalité quel mois elle a impacté le plus ») : on choisit la cohorte, pas
// le mois. En haut, le verdict (la marge, expliquée par l'ARR face aux coûts) à côté de la vie de la cohorte en une
// frise (chaque vente à sa date, de la couleur de sa phase, le live, la dépense Meta jour par jour) ; puis ce qu'elle a
// attiré (les inscrits jour par jour, leur chemin jusqu'à la vente), les pubs Meta et la landing, d'où viennent les ventes
// (qui a posé le RDV, à quel moment), les mois qu'elle a portés, qui s'inscrit. Tant que le live n'est pas passé, les
// inscrits, les pubs et la landing passent devant la rentabilité : c'est ce que regarde l'équipe qui prépare le live.
// Le serveur compte (/lead-statistics/cockpit/webinar) ; la marge est celle de la vue d'ensemble (`cohort_profit`).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import apiClient from '../../services/apiClient';
import { Empty, Reveal, Segmented, Tag } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { EASE } from '../perfSales/motion.jsx';
import { euros, monthName, pct1, shiftDay } from './figures.js';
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
// La cohorte affichée reste à l'écran, estompée, pendant que la suivante se lit. Le serveur sert ses chiffres gardés tout de
// suite ; quand il en prépare de plus frais (`refreshing`), la page les relit quelques secondes plus tard (`updating`).
const COHORT_RELOAD_MS = 15000;
function useCohort(key) {
  const [state, setState] = useState({ key: undefined, data: null, error: '', updating: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer = null;
    let tries = 0;
    // `quiet` : une relecture, dont l'échec garde l'écran tel quel.
    const read = (again, quiet) => fetchCohort(key, again)
      .then((data) => {
        if (!alive) return;
        const later = !!data?.refreshing && tries < 4;
        setState({ key, data, error: '', updating: later });
        clearTimeout(timer);
        if (later) { tries += 1; timer = setTimeout(() => read(true, true), COHORT_RELOAD_MS); }
      })
      .catch((e) => {
        if (!alive) return;
        if (quiet) setState((s) => ({ ...s, updating: false }));
        else setState((s) => ({ key, data: s.data, error: e?.data?.detail || 'La cohorte ne s\'est pas lue.', updating: false }));
      });
    read(attempt > 0, false);
    const t = setInterval(() => { if (!document.hidden) { tries = 0; read(true, true); } }, COHORT_LIVE_MS);
    return () => { alive = false; clearTimeout(timer); clearInterval(t); };
  }, [key, attempt]);
  // Estompé tant que la cohorte affichée n'est pas celle choisie (en lecture, ou lecture échouée).
  const stale = !!state.data && key != null && state.data.key !== key;
  return { data: state.data, error: state.key === key ? state.error : '', stale, updating: state.key === key && state.updating,
    retry: () => setAttempt((n) => n + 1) };
}

function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setSize({ width: Math.round(e.contentRect.width), height: Math.round(e.contentRect.height) }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size.width, size.height];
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

// Le repère du live : un trait pointillé sur son jour, coiffé de sa pastille (la même dans toutes les courbes).
const LiveMark = ({ x, top, base, width, day }) => (
  <g>
    <line x1={x} x2={x} y1={top + 18} y2={base} stroke="#1c1b19" strokeWidth="1.2" strokeDasharray="3 4" />
    <g transform={`translate(${Math.min(Math.max(x, 62), width - 62)}, ${top})`}>
      <rect x="-56" y="-12" width="112" height="24" rx="12" fill="#1c1b19" />
      <circle cx="-43" cy="0" r="3.5" fill="#ff4d7d" />
      <text x="7" y="4" textAnchor="middle" className="wb-tl-live">Live · {shortDay(day)}</text>
    </g>
  </g>
);

// ── La vie de la cohorte : une frise ───────────────────────────────────────────────────────────────────
const PAD = { l: 6, r: 6, t: 40, b: 34 };
const MIN_H = 238;

function Timeline({ c }) {
  // La frise prend la hauteur de la carte (le verdict à sa gauche la fixe), jamais moins que MIN_H.
  const [ref, W, boxH] = useSize();
  const H = Math.max(MIN_H, boxH);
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
              <rect width="5" height="5" fill="#fbe6ec" /><line x1="0" y1="0" x2="0" y2="5" stroke="#e08aa4" strokeWidth="2" />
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
          {liveX != null && <LiveMark x={liveX} top={PAD.t - 22} base={base} width={W} day={c.live} />}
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

// Règles de lecture de l'onglet (dev 07/12/2026) : une couleur n'a qu'un sens sur toute la page. Rose plein = ce qui
// rentre (ARR, ventes) ; hachures roses = la dépense Meta, ici comme dans la frise ; vert = la marge ; gris chaud = des
// personnes ou un coût hors Meta. Toute barre part de zéro, sur la même échelle que ses voisines, sa valeur écrite au
// bout de la ligne ; tout taux dit de quoi il est la part.
const ROSE = '#b93a62';
const PEOPLE = '#8b867e';

// Barre fine posée sur une échelle commune (`max`) : `hatch` pour la dépense Meta.
const Bar = ({ value, max, color = ROSE, hatch = false }) => (
  <span className="wb-bar" aria-hidden="true">
    {value > 0 && (
      <Motion.i className={hatch ? 'is-meta' : ''} style={{ width: `${Math.max(0.8, (value / max) * 100)}%`, background: hatch ? undefined : color }}
        initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: EASE }} />
    )}
  </span>
);

const Mini = ({ label, value }) => (
  <div className="wb-mini"><span>{label}</span><b className="fst-num">{value}</b></div>
);

// La marge s'explique : l'ARR signé d'un côté, les coûts de l'autre, sur la même échelle. L'écart entre les deux
// barres est la marge (le grand chiffre) ; dessous, ce qui compose les coûts, chaque ligne avec la teinte de son segment.
const COSTS = [
  { key: 'ads', label: 'Budget Meta', hatch: true },
  { key: 'commissions', label: 'Commissions', color: '#55514b' },
  { key: 'sales_team', label: 'Équipe sales', color: '#8b867e' },
  { key: 'setters', label: 'Setters', color: '#b9b2a8' },
];
function MarginSplit({ p }) {
  const parts = COSTS.map((x) => ({ ...x, eur: p.costs?.[x.key] || 0 })).filter((x) => x.eur > 0);
  const whole = Math.max(p.arr_eur || 0, p.cost_eur || 0, 1);
  const margin = p.margin_eur > 0 ? p.margin_eur : 0;
  return (
    <div className="wb-split fst-num">
      <div className="wb-split-row">
        <div className="wb-split-top"><span>ARR signé</span><b>{euros(p.arr_eur)}</b></div>
        <Bar value={p.arr_eur} max={whole} />
      </div>
      <div className="wb-split-row">
        <div className="wb-split-top"><span>Coûts</span><b>{euros(p.cost_eur)}</b></div>
        <span className="wb-bar is-segments" aria-hidden="true">
          {parts.map((x) => <i key={x.key} className={x.hatch ? 'is-meta' : ''} style={{ flexGrow: x.eur, background: x.hatch ? undefined : x.color }} />)}
          {margin > 0 && <i className="is-margin" style={{ flexGrow: margin }} />}
        </span>
      </div>
      <div className="wb-keys">
        {parts.map((x) => (
          <div key={x.key} className="wb-key"><i className={x.hatch ? 'is-meta' : ''} style={x.hatch ? undefined : { background: x.color }} /><span>{x.label}</span><b>{euros(x.eur)}</b></div>
        ))}
        {margin > 0 && <div className="wb-key"><i className="is-margin" /><span>Marge</span><b>{signed(p.margin_eur)}</b></div>}
      </div>
    </div>
  );
}

function LifeCard({ c }) {
  const p = c.profit;
  const life = c.economics?.lifetime || {};
  const gain = p ? p.margin_eur >= 0 : null;
  // Avant le live, sans vente encore, la marge n'est que la dépense engagée : pas de verdict.
  const early = c.live > c.today && !(p?.net > 0);
  return (
    <Reveal amount={0.01} className="wb-card wb-life">
      <div className="wb-life-side">
        <div>
          <h3 className="wb-title">{c.label}</h3>
          <p className="wb-sub">Ouvert le {dayLabel(c.opened)}, {daysBetween(c.opened, c.today) + 1} jours{c.economics?.targeting?.broad ? ', ciblage broad' : ''}</p>
        </div>
        {p ? (
          <>
            <div className="wb-life-verdict">
              <div className="wb-big fst-num">{signed(p.margin_eur)}</div>
              <div className="wb-verdict">
                {early ? <Tag>Avant le live</Tag> : <Tag tone={gain ? 'green' : 'red'}>{gain ? 'Rentable' : 'Pas rentable'}</Tag>}
                <span className="fst-num">{early ? 'Dépense engagée, pas encore de vente' : `${p.ratio == null ? '–' : decimal(p.ratio)} € d'ARR pour 1 € de coût`}</span>
              </div>
            </div>
            <MarginSplit p={p} />
          </>
        ) : <div className="wb-big fst-num">–</div>}
        <div className="wb-minis is-four">
          <Mini label="Ventes" value={p?.net ?? life.sales ?? 0} />
          <Mini label="Coût par vente" value={life.cac_eur ? euros(life.cac_eur) : '–'} />
          <Mini label="MRR signé" value={p?.mrr_eur ? euros(p.mrr_eur) : '–'} />
          <Mini label="Coûts couverts en" value={p?.payback_months ? `${decimal(p.payback_months)} mois de MRR` : '–'} />
        </div>
      </div>
      <div className="wb-life-main">
        <div className="wb-legend">
          {PHASE_ORDER.map((k) => <span key={k}><i style={{ background: PHASES[k].color }} />{PHASES[k].label}</span>)}
          <span><i className="is-meta" />Dépense Meta</span>
        </div>
        <Timeline c={c} />
      </div>
    </Reveal>
  );
}

// D'où viennent les ventes : qui a posé le RDV (deux grands chiffres, la part de chacun sur une barre), puis à quel
// moment, chaque moment coupé en deux : les ventes d'un RDV posé par un setter, celles d'un RDV pris par le lien (dev
// 07/12/2026). Une ligne par phase, dans l'ordre du temps, barres sur la même échelle ; la teinte dit qui a posé le RDV,
// la même en haut et en bas, et la pastille de la ligne reprend la teinte de la phase dans la frise.
const VIA = [
  { key: 'setter', label: 'RDV posé par un setter', short: 'Setter', color: '#2b2927' },
  { key: 'link', label: 'RDV pris par le lien du webinaire', short: 'Lien', color: '#b9b2a8' },
];
function SourcesCard({ c }) {
  const kept = c.sales.filter((s) => !s.retracted);
  const total = c.phases.reduce((t, x) => t + x.sales, 0);
  const via = VIA.map((v) => ({ ...v, n: c.via?.[v.key] || 0, arr: kept.reduce((t, s) => t + (s.via === v.key ? s.arr_eur || 0 : 0), 0) }));
  const viaTotal = via.reduce((t, v) => t + v.n, 0);
  const rows = PHASE_ORDER.map((k) => {
    const mine = kept.filter((s) => s.phase === k);
    return { key: k, sales: mine.length, arr: mine.reduce((t, s) => t + (s.arr_eur || 0), 0),
      setter: mine.filter((s) => s.via === 'setter').length, link: mine.filter((s) => s.via === 'link').length };
  });
  const max = Math.max(1, ...rows.map((x) => x.sales));
  return (
    <Card title={`D'où viennent les ${plural(total, 'vente', 'ventes')}`} className="wb-sources">
      {total === 0 ? <Empty>Aucune vente signée pour cette cohorte.</Empty> : (
        <>
          <section className="wb-block">
            <h4 className="wb-micro">Qui a posé le RDV</h4>
            <div className="wb-via">
              {via.map((v) => (
                <div key={v.key} className="wb-via-item">
                  <span className="wb-via-n fst-num">{v.n}</span>
                  <span className="wb-via-label"><i style={{ background: v.color }} />{v.label}</span>
                  <span className="wb-via-sub fst-num">{share(v.n, viaTotal) || '0 %'} des ventes, {euros(v.arr)} d'ARR</span>
                </div>
              ))}
            </div>
            <span className="wb-bar is-segments is-whole" aria-hidden="true">
              {via.filter((v) => v.n > 0).map((v) => <i key={v.key} style={{ flexGrow: v.n, background: v.color }} />)}
            </span>
          </section>
          <section className="wb-block">
            <h4 className="wb-micro">À quel moment</h4>
            <div className="wb-rows fst-num">
              <div className="wb-row is-phase is-head">
                <span /><span />
                {VIA.map((v) => <span key={v.key} className="wb-col-key"><i style={{ background: v.color }} />{v.short}</span>)}
                <span>Ventes</span><span>ARR</span><span>Part</span>
              </div>
              {rows.map((x) => (
                <div key={x.key} className="wb-row is-phase">
                  <span className="wb-row-name"><i style={{ background: PHASES[x.key].color }} />{PHASES[x.key].label}</span>
                  <span className="wb-bar" aria-hidden="true">
                    {x.sales > 0 && (
                      <Motion.span className="wb-bar is-segments" style={{ width: `${(x.sales / max) * 100}%` }}
                        initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: EASE }}>
                        {VIA.filter((v) => x[v.key] > 0).map((v) => <i key={v.key} style={{ flexGrow: x[v.key], background: v.color }} />)}
                      </Motion.span>
                    )}
                  </span>
                  {VIA.map((v) => (x[v.key] ? <b key={v.key}>{x[v.key]}</b> : <span key={v.key}>–</span>))}
                  <b>{x.sales}</b>
                  <span>{x.sales ? euros(x.arr) : '–'}</span>
                  <span>{x.sales ? share(x.sales, total) : '–'}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </Card>
  );
}

// Les mois que la cohorte a portés : pour chaque mois, ce qui est rentré (ARR) face à ce qui est sorti (dépense Meta),
// sur la même échelle en euros. On voit le mois qui a le plus rapporté, et les ventes qui tombent après la dépense.
function MonthsCard({ c }) {
  const max = Math.max(1, ...c.by_month.map((m) => Math.max(m.arr_eur || 0, m.spend_eur || 0)));
  return (
    <Card title="Les mois qu'elle a portés" sub="ARR signé et dépense Meta, mois par mois" className="wb-months">
      <div className="wb-mlist fst-num">
        {c.by_month.map((m) => (
          <div key={m.month} className="wb-month">
            <div className="wb-month-top">
              <span className="wb-month-name">{capital(monthName(`${m.month}-01`))}{m.month === c.best_month && c.by_month.length > 1 && <Tag>Meilleur mois</Tag>}</span>
              <b>{plural(m.sales, 'vente', 'ventes')}</b>
            </div>
            <div className="wb-row is-money"><span>ARR signé</span><Bar value={m.arr_eur} max={max} /><b>{euros(m.arr_eur)}</b></div>
            <div className="wb-row is-money"><span>Dépense Meta</span><Bar value={m.spend_eur} max={max} hatch /><b>{euros(m.spend_eur)}</b></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ── Ce que la cohorte a attiré ──────────────────────────────────────────────────────────────────────────
// Les jours d'une cohorte, de son ouverture au live (ou au dernier jour qui compte encore), un par colonne.
const SOURCES = [
  { key: 'meta', label: 'Formulaire Meta', color: '#8b867e' },
  { key: 'landing', label: 'Landing', color: '#cfc8be' },
];
const NICE = [4, 10, 20, 40, 50, 100, 200, 400, 500, 1000, 2000, 5000];
const niceMax = (v) => NICE.find((x) => x >= v) || Math.ceil(v / 5000) * 5000;
function cohortDays(c, field) {
  const rows = c.audience?.by_day || [];
  const byDay = new Map(rows.map((d) => [d.day, d]));
  const lastActive = rows.reduce((m, d) => (d[field] > 0 && d.day > m ? d.day : m), c.opened);
  const last = c.live && c.live > lastActive ? c.live : lastActive;
  const n = daysBetween(c.opened, last) + 1;
  return Array.from({ length: n }, (_, i) => {
    const day = shiftDay(c.opened, i);
    return byDay.get(day) || { day, registrants: 0, meta: 0, landing: 0, visitors: 0 };
  });
}
// Colonne à tête arrondie, posée sur la ligne de base.
const column = (x, w, yTop, yBottom, r) => {
  const k = Math.min(r, w / 2, Math.max(0, yBottom - yTop));
  return `M ${x} ${yBottom} V ${yTop + k} Q ${x} ${yTop} ${x + k} ${yTop} H ${x + w - k} Q ${x + w} ${yTop} ${x + w} ${yTop + k} V ${yBottom} Z`;
};

// Les inscrits jour par jour : une colonne par jour, de zéro, sur une seule échelle écrite à gauche ; la teinte dit par
// où l'inscrit est arrivé (formulaire Meta ou landing). Le live est repéré, le meilleur jour porte son chiffre.
const DAYS_H = 268;
const DAYS_PAD = { l: 34, r: 8, t: 44, b: 30 };
function DaysChart({ c }) {
  const [ref, W] = useSize();
  const [hover, setHover] = useState(null);
  const days = cohortDays(c, 'registrants');
  const spend = new Map(c.spend_days.map((x) => [x.day, x.eur]));
  const top = niceMax(Math.max(1, ...days.map((d) => d.registrants)));
  const P = DAYS_PAD;
  const base = DAYS_H - P.b;
  const step = W ? (W - P.l - P.r) / days.length : 0;
  const bw = Math.max(2, Math.min(28, step - 2));
  const x = (i) => P.l + i * step + (step - bw) / 2;
  const y = (v) => base - (v / top) * (base - P.t);
  const best = days.reduce((m, d) => (d.registrants > (m?.registrants || 0) ? d : m), null);
  const liveAt = days.findIndex((d) => d.day === c.live);
  const every = Math.max(1, Math.ceil(days.length / Math.max(1, Math.floor((W - P.l - P.r) / 74))));
  return (
    <div className="wb-chart" ref={ref} style={{ height: DAYS_H }}>
      {W > 0 && (
        <svg width={W} height={DAYS_H} role="img" aria-label={`Inscrits jour par jour, ${count(c.audience.registrants)} en tout`}>
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke={v ? '#f0ece6' : '#e4dfd8'} />
              <text x={P.l - 8} y={y(v) + 4} textAnchor="end" className="wb-ax">{count(v)}</text>
            </g>
          ))}
          {days.map((d, i) => {
            const on = hover?.day === d.day;
            const yMeta = y(d.meta);
            const yAll = y(d.registrants);
            const future = d.day > c.today;
            return (
              <g key={d.day} onMouseEnter={() => !future && setHover({ ...d, cx: x(i) + bw / 2, cy: yAll })} onMouseLeave={() => setHover(null)}>
                <rect x={P.l + i * step} y={P.t} width={step} height={base - P.t} fill={on ? '#f7f5f2' : 'transparent'} />
                {d.meta > 0 && <path d={column(x(i), bw, yMeta, base, d.landing > 0 ? 0 : 3)} fill={SOURCES[0].color} />}
                {d.landing > 0 && <path d={column(x(i), bw, yAll, Math.max(yAll, yMeta - (d.meta > 0 ? 2 : 0)), 3)} fill={SOURCES[1].color} />}
                {i % every === 0 && <text x={x(i) + bw / 2} y={base + 19} textAnchor="middle" className="wb-ax">{shortDay(d.day)}</text>}
              </g>
            );
          })}
          {best?.registrants > 0 && !hover && (
            <text x={x(days.indexOf(best)) + bw / 2} y={y(best.registrants) - 7} textAnchor="middle" className="wb-tl-total">{count(best.registrants)}</text>
          )}
          {liveAt >= 0 && <LiveMark x={x(liveAt) + bw / 2} top={14} base={base} width={W} day={c.live} />}
        </svg>
      )}
      <AnimatePresence>
        {hover && (
          <Motion.div className="wb-tip fst-num" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }} style={{ left: Math.min(Math.max(hover.cx, 110), W - 110), top: hover.cy - 10 }}>
            <b>{plural(hover.registrants, 'inscrit', 'inscrits')}</b>
            <span>{dayLabel(hover.day)}</span>
            {SOURCES.filter((x) => hover[x.key] > 0).map((x) => <span key={x.key}><i style={{ background: x.color }} />{x.label} · {count(hover[x.key])}</span>)}
            {spend.get(hover.day) > 0 && (
              <span>{euros(spend.get(hover.day))} dépensés sur Meta{hover.registrants > 0 ? `, ${eur(spend.get(hover.day) / hover.registrants, 2)} par inscrit` : ''}</span>
            )}
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Les inscrits : le grand chiffre, par où ils sont arrivés, puis leur chemin jusqu'à la vente (chaque étape sur l'échelle
// des inscrits, son taux avec sa base écrite) ; à droite, les inscriptions jour par jour.
function AudienceCard({ c }) {
  const a = c.audience;
  const e = c.economics || {};
  if (!a || a.registrants == null) {
    return <Card title="Les inscrits" className="wb-wide"><Empty>La landing n'a pas répondu : les inscrits ne se lisent pas pour l'instant.</Empty></Card>;
  }
  const ahead = c.live && c.live > c.today ? daysBetween(c.today, c.live) : null;
  const sales = c.profit?.net ?? e.lifetime?.sales ?? 0;
  const steps = [
    { label: 'Lien du live cliqué', v: a.live_link_clicks, base: a.registrants, of: 'des inscrits' },
    { label: 'Présents au live (Zoom)', v: a.attendees, base: a.registrants, of: 'des inscrits' },
    { label: 'R1 pris', v: e.profile?.r1, base: a.registrants, of: 'des inscrits' },
    { label: 'R2 pris', v: e.profile?.r2, base: e.profile?.r1, of: 'des R1' },
    { label: 'Ventes', v: sales, base: e.profile?.r2, of: 'des R2', last: true },
  ].filter((x) => x.v != null && (ahead == null || x.v > 0));
  const from = [a.meta_form > 0 && `${count(a.meta_form)} par le formulaire Meta`, a.landing > 0 && `${count(a.landing)} par la landing`].filter(Boolean).join(', ');
  return (
    <Reveal amount={0.01} className="wb-card wb-life">
      <div className="wb-life-side">
        <div>
          <h3 className="wb-title">Les inscrits</h3>
          <p className="wb-sub">{ahead == null ? `Du ${dayLabel(c.opened)} au live du ${dayLabel(c.live)}` : `Ouverte le ${dayLabel(c.opened)}, live le ${dayLabel(c.live)}`}</p>
        </div>
        <div className="wb-life-verdict">
          <div className="wb-big fst-num">{count(a.registrants)}</div>
          <div className="wb-verdict">
            {ahead != null && <Tag>{ahead === 0 ? "Live aujourd'hui" : `Live dans ${plural(ahead, 'jour', 'jours')}`}</Tag>}
            {from && <span className="fst-num">{from}</span>}
          </div>
        </div>
        {steps.length > 0 && (
          <div className="wb-split fst-num">
            {steps.map((x) => {
              // Un passage au-dessus de 100 % ne se lit pas : on ne l'affiche pas.
              const rate = x.base && x.v <= x.base ? share(x.v, x.base) : null;
              return (
                <div key={x.label} className="wb-split-row">
                  <div className="wb-split-top">
                    <span>{x.label}</span>
                    <span className="wb-step-value">{rate && <small>{rate} {x.of}</small>}<b>{count(x.v)}</b></span>
                  </div>
                  <Bar value={x.v} max={a.registrants} color={x.last ? ROSE : PEOPLE} />
                </div>
              );
            })}
          </div>
        )}
        <div className="wb-minis">
          <Mini label="Coût par inscrit" value={e.cost_per_registrant_eur ? eur(e.cost_per_registrant_eur, 2) : '–'} />
          <Mini label="E-mails ouverts" value={e.email_open_pct != null ? pct1(Math.round(e.email_open_pct * 10) / 10) : '–'} />
          <Mini label="Désinscrits" value={e.unsubscribed != null ? count(e.unsubscribed) : '–'} />
        </div>
      </div>
      <div className="wb-life-main">
        <div className="wb-legend">
          <span className="wb-legend-title">Inscrits par jour</span>
          {SOURCES.map((x) => <span key={x.key}><i style={{ background: x.color }} />{x.label}</span>)}
        </div>
        <DaysChart c={c} />
      </div>
    </Reveal>
  );
}

// Les pubs Meta de la cohorte, créa par créa : les inscrits qu'elle amène (gris, des personnes) face à ce qu'elle a
// dépensé (hachures, la dépense Meta), chaque mesure sur sa propre échelle, puis le coût d'un inscrit. La somme des
// dépenses est le budget Meta de la cohorte.
const ADS_SHOWN = 6;
function MetaCard({ c }) {
  const m = c.meta;
  if (!m?.ads?.length) return <Card title="Les pubs Meta" className="wb-meta"><Empty>Aucune pub Meta sur cette cohorte.</Empty></Card>;
  const shown = m.ads.slice(0, ADS_SHOWN);
  const rest = m.ads.slice(ADS_SHOWN);
  const maxN = Math.max(1, ...shown.map((x) => x.registrants));
  const maxS = Math.max(1, ...shown.map((x) => x.spend_eur));
  const best = shown.filter((x) => x.registrants >= BEST_MIN && x.cost_per_registrant_eur)
    .reduce((b, x) => (!b || x.cost_per_registrant_eur < b.cost_per_registrant_eur ? x : b), null);
  return (
    <Card title="Les pubs Meta" className="wb-meta"
      sub={best ? `${best.ad} amène l'inscrit le moins cher : ${eur(best.cost_per_registrant_eur, 2)}` : `${plural(m.ads.length, 'pub', 'pubs')} sur cette cohorte`}>
      <div className="wb-minis is-top is-four-wide">
        <Mini label="Dépense" value={euros(m.spend_eur)} />
        <Mini label="Impressions" value={count(m.impressions)} />
        <Mini label="Clics" value={count(m.clicks)} />
        <Mini label="Taux de clic" value={pct1(m.ctr_pct)} />
      </div>
      <div className="wb-rows fst-num">
        <div className="wb-row is-ad is-head"><span /><span>Inscrits</span><span>Dépense</span><span>Coût par inscrit</span></div>
        {shown.map((x) => (
          <div key={`${x.campaign}-${x.ad}`} className="wb-row is-ad">
            <span className="wb-row-name" title={`${x.ad}, ${x.campaign}`}>{x.ad}</span>
            <b>{count(x.registrants)}</b>
            <Bar value={x.registrants} max={maxN} color={PEOPLE} />
            <b>{euros(x.spend_eur)}</b>
            <Bar value={x.spend_eur} max={maxS} hatch />
            <b>{x.cost_per_registrant_eur ? eur(x.cost_per_registrant_eur, 2) : '–'}</b>
          </div>
        ))}
        {rest.length > 0 && (
          <div className="wb-row is-ad is-rest">
            <span className="wb-row-name">{plural(rest.length, 'autre pub', 'autres pubs')}</span>
            <b>{count(rest.reduce((t, x) => t + x.registrants, 0))}</b><span />
            <b>{euros(rest.reduce((t, x) => t + x.spend_eur, 0))}</b><span /><span />
          </div>
        )}
      </div>
      {m.without_ad > 0 && <p className="wb-foot fst-num">{plural(m.without_ad, 'inscrit', 'inscrits')} sans pub rattachée</p>}
    </Card>
  );
}

// La landing : ses visiteurs jour par jour (une aire, de zéro, son plus haut jour chiffré), puis ce qu'elle en fait.
// Elle ne convertit que ses propres inscrits : ceux du formulaire Meta ne l'ont pas vue.
const SPARK_H = 118;
function VisitorsChart({ c }) {
  const [ref, W] = useSize();
  const [hover, setHover] = useState(null);
  const days = cohortDays(c, 'visitors');
  const top = Math.max(1, ...days.map((d) => d.visitors));
  const P = { l: 2, r: 2, t: 22, b: 22 };
  const base = SPARK_H - P.b;
  const step = W && days.length > 1 ? (W - P.l - P.r) / (days.length - 1) : 0;
  const x = (i) => P.l + i * step;
  const y = (v) => base - (v / top) * (base - P.t);
  const shownDays = days.filter((d) => d.day <= c.today);
  const line = shownDays.map((d, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(d.visitors)}`).join(' ');
  const best = shownDays.reduce((m, d) => (d.visitors > (m?.visitors || 0) ? d : m), null);
  const bestAt = best ? days.indexOf(best) : -1;
  const liveAt = days.findIndex((d) => d.day === c.live);
  const pick = (ev) => {
    const box = ev.currentTarget.getBoundingClientRect();
    const i = Math.min(shownDays.length - 1, Math.max(0, Math.round((ev.clientX - box.left - P.l) / (step || 1))));
    setHover({ ...shownDays[i], cx: x(i), cy: y(shownDays[i].visitors) });
  };
  return (
    <div className="wb-chart" ref={ref} style={{ height: SPARK_H }}>
      {W > 0 && shownDays.length > 1 && (
        <svg width={W} height={SPARK_H} role="img" aria-label="Visiteurs de la landing jour par jour" onMouseMove={pick} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id="wb-visit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={PEOPLE} stopOpacity=".2" /><stop offset="1" stopColor={PEOPLE} stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={P.l} x2={W - P.r} y1={base} y2={base} stroke="#e4dfd8" />
          <path d={`${line} V ${base} H ${x(0)} Z`} fill="url(#wb-visit)" />
          <Motion.path d={line} fill="none" stroke={PEOPLE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: EASE }} />
          {liveAt >= 0 && <line x1={x(liveAt)} x2={x(liveAt)} y1={P.t - 6} y2={base} stroke="#1c1b19" strokeWidth="1.2" strokeDasharray="3 4" />}
          {liveAt >= 0 && <text x={Math.min(Math.max(x(liveAt), 16), W - 16)} y={base + 16} textAnchor="middle" className="wb-ax is-ink">Live</text>}
          {bestAt >= 0 && !hover && (
            <g>
              <circle cx={x(bestAt)} cy={y(best.visitors)} r="4" fill={PEOPLE} stroke="#fff" strokeWidth="2" />
              <text x={Math.min(Math.max(x(bestAt), 40), W - 40)} y={y(best.visitors) - 9} textAnchor="middle" className="wb-tl-total">{count(best.visitors)}</text>
            </g>
          )}
          {hover && <circle cx={hover.cx} cy={hover.cy} r="4" fill={PEOPLE} stroke="#fff" strokeWidth="2" />}
          <text x={P.l} y={base + 16} className="wb-ax">{shortDay(days[0].day)}</text>
          {liveAt < days.length - 3 && <text x={W - P.r} y={base + 16} textAnchor="end" className="wb-ax">{shortDay(days[days.length - 1].day)}</text>}
        </svg>
      )}
      <AnimatePresence>
        {hover && (
          <Motion.div className="wb-tip fst-num" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }} style={{ left: Math.min(Math.max(hover.cx, 70), W - 70), top: hover.cy - 10 }}>
            <b>{plural(hover.visitors, 'visiteur', 'visiteurs')}</b>
            <span>{dayLabel(hover.day)}{hover.landing > 0 ? ` · ${plural(hover.landing, 'inscrit', 'inscrits')}` : ''}</span>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const minutes = (sec) => (sec == null ? '–' : sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, '0')}`);
function LandingCard({ c }) {
  const g = c.audience?.page;
  if (!g || g.visitors == null) return <Card title="La landing" className="wb-landing"><Empty>La landing n'a pas répondu.</Empty></Card>;
  return (
    <Card title="La landing" className="wb-landing"
      sub={g.conversion_pct != null ? `${pct1(g.conversion_pct)} de ses visiteurs s'inscrivent` : `${plural(g.visitors, 'visiteur', 'visiteurs')}`}>
      <section className="wb-block">
        <h4 className="wb-micro">Visiteurs par jour</h4>
        <VisitorsChart c={c} />
      </section>
      <div className="wb-lines">
        <Line label="Visiteurs" value={count(g.visitors)} />
        <Line label="Inscrits par la landing" value={g.registrants == null ? '–' : count(g.registrants)} note={g.conversion_pct != null ? `${pct1(g.conversion_pct)} des visiteurs` : null} />
        <Line label="Temps moyen sur la page" value={minutes(g.visit_seconds)} />
        <Line label="Repartent sans rien faire" value={g.bounce_pct == null ? '–' : pct1(g.bounce_pct)} />
      </div>
    </Card>
  );
}

const SEGMENTS = [{ key: 'sectors', label: 'Secteur' }, { key: 'sizes', label: 'Salariés' }, { key: 'revenues', label: 'CA' }];
// Un taux ne se compare que sur assez d'inscrits : en dessous, le segment ne peut pas être « le meilleur ».
const BEST_MIN = 10;
const segmentName = (seg, label) => (seg !== 'sizes' ? label : label.includes('+') ? `${label.replace(/\s*et\s*\+/, '')} salariés et plus` : `${label.replace('-', ' à ')} salariés`);

// Qui s'inscrit : deux mesures côte à côte, chacune sur sa propre échelle. Le volume (inscrits) en gris, le taux de
// prise de R1 à côté ; le segment qui prend le plus de R1 est en rose et dit dans la phrase du haut.
function WhoCard({ p }) {
  const [seg, setSeg] = useState(() => (SEGMENTS.find((x) => (p[x.key] || []).some((r) => !isUnknown(r))) || SEGMENTS[0]).key);
  const rows = (p[seg] || []).filter((r) => !isUnknown(r));
  const shown = seg === 'sectors' ? rows.slice(0, 6) : rows;
  const max = Math.max(1, ...shown.map((r) => r.registrants));
  const maxRate = Math.max(1, ...shown.map((r) => (r.r1 ? r.r1_pct : 0)));
  const known = rows.reduce((t, r) => t + r.registrants, 0);
  const best = shown.filter((r) => r.registrants >= BEST_MIN && r.r1).reduce((a, r) => (!a || r.r1_pct > a.r1_pct ? r : a), null);
  return (
    <Card title="Qui s'inscrit" className="wb-who"
      sub={best ? `Les ${segmentName(seg, best.label)} prennent le plus de R1 : ${pct1(best.r1_pct)}` : `${plural(known, 'inscrit renseigné', 'inscrits renseignés')} sur ${count(p.registrants)}`}
      aside={<Segmented small value={seg} onChange={setSeg} label="Découpage" options={SEGMENTS} />}>
      {shown.length === 0 ? <Empty>Aucun inscrit renseigné pour ce découpage.</Empty> : (
        <div className="wb-rows fst-num">
          <div className="wb-row is-who is-head"><span /><span>Inscrits</span><span>Prennent un R1</span></div>
          {shown.map((r) => (
            <div key={r.label} className="wb-row is-who">
              <span className="wb-row-name" title={segmentName(seg, r.label)}>{segmentName(seg, r.label)}</span>
              <b>{count(r.registrants)}</b>
              <Bar value={r.registrants} max={max} color={PEOPLE} />
              <span className="wb-rate"><b>{r.r1 ? pct1(r.r1_pct) : '–'}</b><small>{r.r1 ? `${count(r.r1)} R1` : ''}</small></span>
              <Bar value={r.r1 ? r.r1_pct : 0} max={maxRate} color={best && r.label === best.label ? ROSE : PEOPLE} />
            </div>
          ))}
        </div>
      )}
      {best && shown.length > 0 && <p className="wb-foot fst-num">{plural(known, 'inscrit renseigné', 'inscrits renseignés')} sur {count(p.registrants)}</p>}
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
      <div className="wb-card wb-sources"><i className="wb-skel" style={{ width: '40%', height: 16 }} /><i className="wb-skel" style={{ height: 150, borderRadius: 16 }} /></div>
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
  const { data: c, error, stale, updating, retry } = useCohort(cohort);
  useEffect(() => { if (c?.cohorts) onCohorts?.(c.cohorts, c.key, updating); }, [c, updating, onCohorts]);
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
        <div className={`cp-grid wb-grid${stale ? ' is-stale' : ''}${c.live > c.today ? ' is-ahead' : ''}`} aria-busy={stale || undefined}>
          <LifeCard c={c} />
          <AudienceCard c={c} />
          <MetaCard c={c} />
          <LandingCard c={c} />
          <SourcesCard c={c} />
          <MonthsCard c={c} />
          {c.economics?.profile && <WhoCard p={c.economics.profile} />}
        </div>
      )}
    </>
  );
}
