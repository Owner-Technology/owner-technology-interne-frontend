// Onglet « Webinaire » de la Gestion des ads (dev 04/12/2026). Un webinaire se lit par cohorte, sur toute sa vie, pas
// mois par mois (« on va regarder dans la globalité quel mois elle a impacté le plus ») : on choisit la cohorte, pas
// le mois. En haut, le verdict (la marge, expliquée par l'ARR face aux coûts) à côté de la vie de la cohorte en une
// frise (chaque vente à sa date, de la couleur de sa phase, le live, la dépense Meta jour par jour) ; puis d'où viennent
// les ventes (qui a posé le RDV, à quel moment), les mois qu'elle a portés, le chemin du visiteur à la vente, qui s'inscrit.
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
                <Tag tone={gain ? 'green' : 'red'}>{gain ? 'Rentable' : 'Pas rentable'}</Tag>
                <span className="fst-num">{p.ratio == null ? '–' : decimal(p.ratio)} € d'ARR pour 1 € de coût</span>
              </div>
            </div>
            <MarginSplit p={p} />
          </>
        ) : <div className="wb-big fst-num">–</div>}
        <div className="wb-minis">
          <Mini label="Ventes" value={p?.net ?? life.sales ?? 0} />
          <Mini label="Coût par vente" value={life.cac_eur ? euros(life.cac_eur) : '–'} />
          <Mini label="Coût par inscrit" value={c.economics?.cost_per_registrant_eur ? eur(c.economics.cost_per_registrant_eur, 2) : '–'} />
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

// Du visiteur à la vente : une ligne par étape, le nombre et sa barre sur la même échelle, puis le taux de passage avec
// sa base écrite (« des inscrits », « des R1 »). Le lien du live et le R1 se lisent tous deux sur les inscrits.
function FunnelCard({ c }) {
  const e = c.economics || {};
  const sales = c.profit?.net ?? e.lifetime?.sales ?? 0;
  const steps = [
    { label: 'Visiteurs', v: e.visitors },
    { label: 'Inscrits', v: e.registrants, base: e.visitors, of: 'des visiteurs' },
    { label: 'Lien du live cliqué', v: e.live_link_clicks, base: e.registrants, of: 'des inscrits' },
    { label: 'R1 pris', v: e.profile?.r1, base: e.registrants, of: 'des inscrits' },
    { label: 'R2 pris', v: e.profile?.r2, base: e.profile?.r1, of: 'des R1' },
    { label: 'Ventes', v: sales, base: e.profile?.r2, of: 'des R2', last: true },
  ].filter((s) => s.v != null || s.last);
  const max = Math.max(1, ...steps.map((s) => s.v || 0));
  const signRate = share(sales, e.registrants);
  return (
    <Card title="Du visiteur à la vente" sub={signRate ? `${signRate} des inscrits signent` : null} className="wb-funnel">
      <div className="wb-rows fst-num">
        <div className="wb-row is-step is-head"><span /><span /><span /><span>Passage</span></div>
        {steps.map((s) => {
          // Un passage au-dessus de 100 % (visiteurs comptés en partie seulement) ne se lit pas : on ne l'affiche pas.
          const rate = s.base && s.v != null && s.v <= s.base ? share(s.v, s.base) : null;
          return (
            <div key={s.label} className={`wb-row is-step${s.last ? ' is-last' : ''}`}>
              <span className="wb-row-name">{s.label}</span>
              <b>{s.v == null ? '–' : count(s.v)}</b>
              <Bar value={s.v || 0} max={max} color={s.last ? ROSE : PEOPLE} />
              <span className="wb-rate">{rate ? <><b>{rate}</b><small>{s.of}</small></> : null}</span>
            </div>
          );
        })}
      </div>
      {(e.email_open_pct != null || e.unsubscribed != null) && (
        <div className="wb-lines">
          {e.email_open_pct != null && <Line label="E-mails ouverts" value={pct1(Math.round(e.email_open_pct * 10) / 10)} />}
          {e.unsubscribed != null && <Line label="Désinscrits" value={count(e.unsubscribed)} />}
        </div>
      )}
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
          <SourcesCard c={c} />
          <MonthsCard c={c} />
          <FunnelCard c={c} />
          {c.economics?.profile && <WhoCard p={c.economics.profile} />}
        </div>
      )}
    </>
  );
}
