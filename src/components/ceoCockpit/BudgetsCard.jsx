// Budgets Ads (03/12/2026) : l'équipe ads pose un plafond pour la semaine ou pour le mois ; la limite du jour en
// découle, et le plafond peut se répartir entre les campagnes lues chez la régie. Rien n'est coupé : la carte montre
// ce qui est dépensé contre ce qui est prévu, par jour, sur la période et par campagne. Le serveur compte
// (/api/v1/lead-statistics/cockpit/budgets), la carte montre.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, TrendingUp, Wallet } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { EASE } from '../perfSales/motion.jsx';
import { Num, Segmented } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, plural } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { parisToday } from '../../utils/parisDates.js';
import { Box } from './parts.jsx';
import { cpl, dayShort, dayTitle, eur2, euros, monthName, monthRange, shiftDay, shiftMonth } from './figures.js';
import { placePins } from './pinLayout.js';
import { PLATFORM_NAME, PlatformMark } from './AdsMark.jsx';

const num = (v) => (v == null ? null : Number(v));
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${euros(Math.abs(n))}`;
const typed = (s) => Number(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
const PERIOD_NAME = { week: 'de la semaine', month: 'du mois' };

// Une teinte par campagne, gardée d'une vue à l'autre (le jour, la période, le mois) ; au-delà, le gris des autres.
const HUES = ['#4f7cf0', '#1fa597', '#e0962e', '#9a7ae0', '#d0668e'];
const OTHER_HUE = '#c9c3b8';

// Dépensé contre prévu : ce qui reste tant que la période court, de combien on est dessous une fois close.
function Pill({ spend, limit, open, none = 'Pas de plafond' }) {
  if (limit == null) return <span className="cp-bud-pill is-none">{none}</span>;
  const over = spend > limit;
  return (
    <span className={`cp-bud-pill is-${over ? 'over' : 'ok'}`}>
      {over && <TrendingUp size={13} strokeWidth={2.2} />}
      {over ? `${signed(spend - limit)} au-dessus` : open ? `Reste ${euros(limit - spend)}` : `${euros(limit - spend)} en dessous`}
    </span>
  );
}

// Le jour : un grand chiffre, puis la dépense en traits, une couleur par campagne, et le repère de la limite du jour.
// Ce qui dépasse se lit comme une zone rouge derrière les traits. Les étiquettes se placent d'après leur largeur
// mesurée à l'écran (pinLayout) : aucune n'en chevauche une autre, aucun trait n'en traverse une.
const PIN_MAX = 3;       // campagnes étiquetées ; les suivantes se regroupent
const TICKS = 72;

function usePinLayout(segs, scale) {
  const box = useRef(null);
  const [layout, setLayout] = useState({ sig: '', pins: [] });
  const sig = `${scale}|${segs.map((s) => `${s.key}:${s.from}:${s.to}:${s.b ?? ''}`).join('|')}`;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const place = () => {
      const width = el.clientWidth;
      if (!width) return;
      const pins = placePins(segs.map((s, i) => ({
        from: (s.from / scale) * width, to: (s.to / scale) * width, w: el.children[i]?.offsetWidth || 0, last: segs.length > 1 && i === segs.length - 1,
      })), width).map((x) => ({ ...x, x: x.x / width }));
      setLayout((old) => (old.sig === sig && JSON.stringify(old.pins) === JSON.stringify(pins) ? old : { sig, pins }));
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return { box, pins: layout.sig === sig ? layout.pins : null };
}

function DayHero({ entry, hues, isToday, syncedAt }) {
  const spend = num(entry.spend_eur) || 0, limit = num(entry.daily_limit_eur), cplMax = num(entry.cpl_max_eur);
  const scale = Math.max(spend, limit || 0, 1);
  const spent = entry.campaigns.filter((c) => num(c.spend_eur) > 0)
    .map((c) => ({ key: c.key, label: c.name, hue: hues.get(c.key)?.hue || OTHER_HUE, v: num(c.spend_eur), b: num(c.daily_limit_eur) }))
    .sort((x, y) => y.v - x.v);
  const rest = spent.slice(PIN_MAX);
  // De la campagne la plus en dessous de sa limite à celle qui la dépasse le plus : la zone rouge, au bout de la barre,
  // tombe sur la campagne qui fait le dépassement.
  const parts = [...spent.slice(0, PIN_MAX), ...(rest.length ? [{ key: 'rest', label: plural(rest.length, 'autre campagne', 'autres campagnes'),
    hue: OTHER_HUE, v: rest.reduce((t, c) => t + c.v, 0), b: null }] : [])]
    .map((c) => ({ ...c, gap: c.b == null ? 0 : c.v - c.b })).sort((x, y) => x.gap - y.gap);
  let at = 0;
  const segs = parts.map((c) => { const s = { ...c, from: at, to: at + c.v }; at += c.v; return s; });
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const pos = ((i + 0.5) / TICKS) * scale;
    return segs.find((s) => pos >= s.from && pos < s.to)?.hue;
  });
  const { box, pins: placed } = usePinLayout(segs, scale);
  const pins = segs.map((s, i) => ({ ...s, ...(placed?.[i] || { x: s.from / scale, end: false, level: 0 }) }));
  const levels = Math.max(0, ...pins.map((x) => x.level));
  const over = limit != null && spend > limit;
  return (
    <div className="cp-bud-hero">
      <div className="cp-bud-kicker">
        <span>{isToday ? "Dépensé aujourd'hui" : 'Dépensé ce jour-là'}</span>
        {syncedAt && (Date.now() - syncedAt < LIVE_WITHIN_MS
          ? <span className="cp-bud-live"><i />En direct · {clock(syncedAt)}</span>
          : <span className="cp-bud-live is-late">Meta à {clock(syncedAt)}</span>)}
      </div>
      <div className="cp-bud-hero-num fst-num">
        <b><Num value={spend} format={eur2} duration={700} /></b>
        <Pill spend={spend} limit={limit} open={isToday} />
      </div>
      {limit != null && (
        <span className="cp-bud-hero-sub fst-num">sur <b>{euros(limit)}</b> · limite du jour · {Math.round((spend / limit) * 100)} %</span>
      )}
      <div className="cp-bud-snap" aria-hidden="true">
        <div className="cp-bud-snap-pins" ref={box} style={{ '--levels': levels, visibility: placed ? 'visible' : 'hidden' }}>
          {pins.map((s) => (
            <span key={s.key} className={`cp-bud-pin${s.end ? ' is-end' : ''}`}
              style={{ left: `${s.x * 100}%`, '--hue': s.hue, '--level': s.level }}>
              <b className="fst-num">{eur2(s.v)}</b>
              <small>{s.label}{s.b != null && <em className={s.v > s.b ? 'is-over' : ''}> · limite {euros(s.b)}</em>}</small>
            </span>
          ))}
        </div>
        <div className="cp-bud-ticks" style={{ gridTemplateColumns: `repeat(${TICKS}, minmax(0, 1fr))` }}>
          {over && <span className="cp-bud-over" style={{ left: `${(limit / scale) * 100}%` }} />}
          {ticks.map((hue, i) => <i key={i} className={hue ? '' : 'is-empty'} style={hue ? { '--hue': hue } : undefined} />)}
          {limit != null && (
            <span className={`cp-bud-mark${limit / scale > 0.7 ? ' is-end' : ''}`} style={{ left: `${(limit / scale) * 100}%` }}>
              <small className="fst-num">Limite {euros(limit)}{over && <em> · {signed(spend - limit)}</em>}</small>
            </span>
          )}
        </div>
      </div>
      <dl className="cp-bud-rows fst-num">
        <div><dt>Leads</dt><dd>{count(entry.leads || 0)}</dd></div>
        <div>
          <dt>Coût par lead</dt>
          <dd className={entry.over_cpl ? 'is-over' : ''}>{cpl(spend, entry.leads)}{cplMax != null && <small> · max {euros(cplMax)}</small>}</dd>
        </div>
      </dl>
    </div>
  );
}

// La période du plafond jusqu'au jour montré : dépensé sur le plafond, une couleur par campagne, et le repère du jour
// (là où en serait une dépense régulière).
function PeriodGauge({ p, campaigns, hues }) {
  const cap = num(p.cap_eur), spent = num(p.spend_eur);
  const scale = Math.max(cap, spent, 1);
  const pace = (cap * p.elapsed) / p.days;
  return (
    <div className="cp-cap-gauge" aria-hidden="true">
      <div className="cp-cap-gauge-bar">
        {campaigns.filter((c) => num(c.period_spend_eur) > 0).map((c) => (
          <Motion.i key={c.key} style={{ background: hues.get(c.key)?.hue || OTHER_HUE }}
            initial={false} animate={{ width: `${(num(c.period_spend_eur) / scale) * 100}%` }} transition={{ duration: 0.6, ease: EASE }} />
        ))}
      </div>
      {spent > cap && <span className="cp-cap-gauge-cap" style={{ left: `${(cap / scale) * 100}%` }} />}
      <span className={`cp-cap-gauge-day${pace / scale > 0.7 ? ' is-end' : ''}`} style={{ left: `${(pace / scale) * 100}%` }}>
        <small className="fst-num">Jour {p.elapsed} sur {p.days}</small>
      </span>
    </div>
  );
}

const CAMPS_SHOWN = 5;
const PERIOD_END = { week: 'Fin de semaine prévue', month: 'Fin de mois prévue' };

// Une campagne : dépensé, leads et coût par lead sur la période (sur le jour quand aucun plafond ne vaut), alignés en
// colonnes. Un coût par lead au-dessus du maximum, ou une dépense sans aucun lead, ressort en rouge. Si la campagne a
// sa part du plafond, une ligne dit où elle en est.
function CampaignRow({ c, hue, withPeriod, cplMax }) {
  const spend = num(withPeriod ? c.period_spend_eur : c.spend_eur) || 0, leads = withPeriod ? c.period_leads : c.leads;
  const cap = num(c.cap_eur);
  const dear = cplMax != null && (leads ? spend / leads > cplMax : spend > cplMax * 2);
  return (
    <li className="cp-cap-camp" style={{ '--hue': hue }}>
      <span className="cp-cap-camp-name"><i /><span>{c.name}</span>{c.active === false && <em>en pause</em>}</span>
      <b className="fst-num">{eur2(spend)}</b>
      <span className="fst-num">{count(leads || 0)}</span>
      <span className={`fst-num${dear ? ' is-over' : ''}`}>{leads ? eur2(spend / leads) : spend > 0 ? 'aucun lead' : '–'}</span>
      {cap != null && (
        <span className={`cp-cap-share fst-num${c.over_period ? ' is-over' : ''}`}>
          <span className="cp-cap-camp-gauge" aria-hidden="true">
            <Motion.i initial={false} animate={{ width: `${Math.min(spend / cap, 1) * 100}%` }} transition={{ duration: 0.6, ease: EASE }} />
          </span>
          {c.over_period ? `${signed(spend - cap)} au-dessus de sa part de ${euros(cap)}` : `${Math.round((spend / cap) * 100)} % de sa part de ${euros(cap)}`}
        </span>
      )}
    </li>
  );
}

function CapPanel({ entry, platform, hues, isToday, onEdit }) {
  const [all, setAll] = useState(false);
  const p = entry.period;
  const rows = entry.campaigns;
  const shown = all ? rows : rows.slice(0, CAMPS_SHOWN);
  const running = p ? p.days_left > 0 || isToday : isToday;
  const late = p && num(p.forecast_over_eur) > 0;
  return (
    <div className="cp-cap">
      <header className="cp-cap-head">
        <span className="cp-bud-plat-mark"><PlatformMark platform={platform} size={20} /></span>
        <span className="cp-cap-title">
          <b>{p ? `Plafond ${PERIOD_NAME[p.kind]}` : `Plafond ${PLATFORM_NAME[platform] || ''}`}</b>
          {p && <small className="fst-num">{dayShort(p.since)} au {dayShort(p.until)}</small>}
        </span>
        {onEdit && (p
          ? <button type="button" className="cp-bud-pen" onClick={onEdit} aria-label="Modifier le plafond"><Pencil size={14} /></button>
          : <button type="button" className="cp-bud-save" onClick={onEdit}>Poser un plafond</button>)}
      </header>
      {p && (
        <>
          <div className="cp-cap-num fst-num">
            <b><Num value={num(p.spend_eur)} format={eur2} duration={700} /></b>
            <span>sur {euros(num(p.cap_eur))}</span>
            {late && !p.over
              ? <span className="cp-bud-pill is-over"><TrendingUp size={13} strokeWidth={2.2} />Dépassement prévu : {signed(num(p.forecast_over_eur))}</span>
              : <Pill spend={num(p.spend_eur)} limit={num(p.cap_eur)} open={running} />}
          </div>
          <PeriodGauge p={p} campaigns={rows} hues={hues} />
          {(p.pace_eur != null || p.keep_eur != null) && (
            <dl className="cp-bud-rows cp-cap-outlook fst-num">
              {p.pace_eur != null && <div><dt>Rythme</dt><dd>{euros(num(p.pace_eur))}<small> par jour</small></dd></div>}
              {p.keep_eur != null && <div><dt>Pour tenir le plafond</dt><dd>{euros(num(p.keep_eur))}<small> par jour</small></dd></div>}
              {p.forecast_eur != null && (
                <div>
                  <dt>{PERIOD_END[p.kind]}</dt>
                  <dd className={late ? 'is-over' : ''}>{euros(num(p.forecast_eur))}</dd>
                </div>
              )}
            </dl>
          )}
        </>
      )}
      <ul className="cp-cap-camps">
        <li className="cp-cap-camp is-head"><span>Campagne</span><span>Dépensé</span><span>Leads</span>
          <span>Coût par lead{entry.cpl_max_eur != null && <small className="fst-num">max {euros(num(entry.cpl_max_eur))}</small>}</span>
        </li>
        {shown.map((c) => (
          <CampaignRow key={c.key} c={c} hue={hues.get(c.key)?.hue || OTHER_HUE} withPeriod={!!p} cplMax={num(entry.cpl_max_eur)} />
        ))}
      </ul>
      {rows.length > CAMPS_SHOWN && (
        <button type="button" className="cp-cap-more" onClick={() => setAll((v) => !v)}>
          {all ? 'Réduire' : `Voir les ${rows.length - CAMPS_SHOWN} autres`}
        </button>
      )}
    </div>
  );
}

// Poser le plafond : par semaine ou par mois, un montant, et la limite du jour qui en découle s'écrit aussitôt.
// La répartition par campagne est facultative ; ce qui reste à répartir se lit en bas.
const KINDS = [{ key: 'week', label: 'Par semaine' }, { key: 'month', label: 'Par mois' }];

function CapEditor({ entry, platform, today, hues, onClose, onSaved }) {
  const p = entry.period;
  const [kind, setKind] = useState(p?.kind || 'month');
  const [amount, setAmount] = useState(p ? String(num(p.cap_eur)) : '');
  const [cplMax, setCplMax] = useState(entry.cpl_max_eur == null ? '' : String(num(entry.cpl_max_eur)));
  const [caps, setCaps] = useState(() => Object.fromEntries(entry.campaigns.filter((c) => c.cap_eur != null).map((c) => [c.key, String(num(c.cap_eur))])));
  const [split, setSplit] = useState(() => entry.campaigns.some((c) => c.cap_eur != null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = kind === 'week' ? 7 : new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
  const total = typed(amount);
  const shared = split ? Object.values(caps).reduce((t, v) => t + (typed(v) > 0 ? typed(v) : 0), 0) : 0;
  const free = total - shared;
  const valid = total > 0 && free >= 0 && (cplMax === '' || typed(cplMax) > 0);
  const save = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError('');
    try {
      const campaigns = split ? Object.fromEntries(Object.entries(caps).filter(([, v]) => typed(v) > 0).map(([k, v]) => [k, typed(v)])) : {};
      await apiClient.put(`/api/v1/lead-statistics/cockpit/budgets/${platform}`, {
        period: kind, amount_eur: total, cpl_max_eur: cplMax === '' ? null : typed(cplMax), campaigns,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err?.data?.detail || 'Pas enregistré.');
    } finally { setBusy(false); }
  };
  return (
    <form className="cp-cap is-edit" onSubmit={save}>
      <header className="cp-cap-head">
        <span className="cp-bud-plat-mark"><PlatformMark platform={platform} size={20} /></span>
        <span className="cp-cap-title"><b>Plafond {PLATFORM_NAME[platform] || ''}</b></span>
        <Segmented small value={kind} onChange={setKind} label="Période du plafond" options={KINDS} />
      </header>
      <label className="cp-cap-amount">
        <input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Plafond en euros" placeholder="0" />
        <span>€ {kind === 'week' ? 'par semaine' : 'par mois'}</span>
      </label>
      <span className="cp-cap-hint fst-num">{total > 0 ? <>soit <b>{euros(total / days)}</b> par jour</> : ' '}</span>
      <label className="cp-cap-field">
        <span>Coût par lead max</span>
        <span className="cp-bud-input"><input inputMode="decimal" value={cplMax} onChange={(e) => setCplMax(e.target.value)} />€</span>
      </label>
      <button type="button" className={`cp-cap-toggle${split ? ' is-open' : ''}`} onClick={() => setSplit((v) => !v)} aria-expanded={split}>
        Répartir par campagne<ChevronDown size={15} />
      </button>
      <AnimatePresence initial={false}>
        {split && (
          <Motion.div className="cp-cap-split" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE }}>
            {entry.campaigns.map((c) => (
              <label key={c.key} className="cp-cap-field" style={{ '--hue': hues.get(c.key)?.hue || OTHER_HUE }}>
                <span className="cp-cap-camp-name"><i /><span>{c.name}</span></span>
                <span className="cp-bud-input">
                  <input inputMode="decimal" value={caps[c.key] ?? ''} placeholder="libre"
                    onChange={(e) => setCaps({ ...caps, [c.key]: e.target.value })} />€
                </span>
              </label>
            ))}
            <span className={`cp-cap-left fst-num${free < 0 ? ' is-over' : ''}`}>
              <span>{free < 0 ? 'Dépasse le plafond de' : 'Reste à répartir'}</span><b>{euros(Math.abs(free))}</b>
            </span>
          </Motion.div>
        )}
      </AnimatePresence>
      {error && <span className="cp-bud-error">{error}</span>}
      <span className="cp-bud-form-actions">
        <button type="button" className="cp-bud-cancel" onClick={onClose}>Annuler</button>
        <button type="submit" className="cp-bud-save" disabled={busy || !valid}>{busy ? '…' : 'Enregistrer'}</button>
      </span>
    </form>
  );
}

// Le mois en ruban : un jour par case. Au-dessus de la limite du jour, la case rougit et dit de combien ; dessous, elle
// dit la part dépensée. Un point par campagne (sa teinte, rouge si elle a dépassé la sienne). Survol : le détail.
const wholeNum = (n) => count(Math.round(Math.abs(n)));
const DOTS = 4;

function DayTip({ d, h, hues, align }) {
  const spend = num(h.spend_eur) || 0, limit = num(h.daily_limit_eur);
  return (
    <Motion.span className={`cp-bud-tip is-${align}`} role="tooltip"
      initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.98 }}
      transition={{ duration: 0.18, ease: EASE }}>
      <b className="cp-bud-tip-head">{dayShort(d)}<span className="fst-num">{eur2(spend)}{limit != null && <> / {euros(limit)}</>}</span></b>
      {h.campaigns.filter((c) => num(c.spend_eur) > 0).map((c) => (
        <span key={c.key} className={`cp-bud-tip-row${c.over_day ? ' is-over' : ''}`}>
          <i style={{ background: hues.get(c.key)?.hue || OTHER_HUE }} />{c.name}
          <span className="fst-num">{eur2(num(c.spend_eur))}{c.daily_limit_eur != null && <> / {euros(num(c.daily_limit_eur))}</>}</span>
        </span>
      ))}
    </Motion.span>
  );
}

function MonthRibbon({ history, hues, month, day, today, onPick, onMonth, canNext }) {
  const [hover, setHover] = useState(null);
  const byDay = new Map(history.map((h) => [h.day, h]));
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const days = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const closed = history.filter((h) => h.day < today && h.daily_limit_eur != null);
  const over = closed.filter((h) => h.over_day);
  const overSum = over.reduce((t, h) => t + num(h.over_eur), 0);
  return (
    <div className="cp-bud-month">
      <div className="cp-bud-month-head">
        <span className="cp-bud-month-title">
          <button type="button" className="cp-bud-mnav" onClick={() => onMonth(-1)} aria-label="Mois précédent"><ChevronLeft size={14} /></button>
          <b>{monthName(month)[0].toUpperCase()}{monthName(month).slice(1)} {month.slice(0, 4)}</b>
          <button type="button" className="cp-bud-mnav" onClick={() => onMonth(1)} disabled={!canNext} aria-label="Mois suivant"><ChevronRight size={14} /></button>
          {closed.length > 0 && (over.length
            ? <em className="fst-num"> · {plural(over.length, 'jour')} sur {closed.length} au-dessus, +{euros(overSum)} en tout</em>
            : <span className="fst-num"> · aucun jour au-dessus sur {closed.length}</span>)}
        </span>
        <span className="cp-bud-legend">
          {[...hues].slice(0, HUES.length).map(([key, v]) => <span key={key}><i style={{ background: v.hue }} />{v.label}</span>)}
          <span><i className="is-over" />au-dessus</span>
        </span>
      </div>
      <div className="cp-bud-cal" style={{ '--days': last }} onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => {
          const h = byDay.get(d);
          const spend = num(h?.spend_eur) || 0, limit = num(h?.daily_limit_eur);
          const state = d > today ? 'future' : !h || limit == null ? 'none' : spend > limit ? 'over' : d === today ? 'live' : 'ok';
          const value = !h ? null : limit == null ? (spend ? wholeNum(spend) : null)
            : state === 'over' ? `+${wholeNum(spend - limit)}` : `${Math.round((spend / limit) * 100)} %`;
          const label = h ? `${dayShort(d)} : ${eur2(spend)}${limit != null ? ` pour une limite de ${euros(limit)}` : ''}` : dayShort(d);
          return (
            <Motion.button key={d} type="button" className={`cp-bud-day is-${state}${d === day ? ' is-on' : ''}`}
              disabled={!h || d > today} onClick={() => onPick(d)} aria-label={label} aria-pressed={d === day}
              onMouseEnter={() => setHover(h ? d : null)} onFocus={() => setHover(h ? d : null)} onBlur={() => setHover(null)}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.014, duration: 0.35, ease: EASE }}>
              {d === day && <Motion.span layoutId="cp-bud-day-on" className="cp-bud-day-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
              <small className="fst-num">{Number(d.slice(8, 10))}</small>
              <b className="fst-num">{value || ''}</b>
              <span className="cp-bud-day-dots">
                {(h?.campaigns || []).filter((c) => num(c.spend_eur) > 0).slice(0, DOTS).map((c) => (
                  <i key={c.key} className={c.over_day ? 'is-over' : ''} style={{ '--hue': hues.get(c.key)?.hue || OTHER_HUE }} />
                ))}
              </span>
              <AnimatePresence>
                {hover === d && h && <DayTip d={d} h={h} hues={hues} align={i < 3 ? 'start' : i > last - 4 ? 'end' : 'mid'} />}
              </AnimatePresence>
            </Motion.button>
          );
        })}
      </div>
    </div>
  );
}

// Un mois se lit en une fois et reste gardé pour la session (un jour passé ne bouge plus) ; passer d'un jour à l'autre
// ne relit rien. Seul le jour en cours se relit, chaque minute tant que la page est visible, et dès qu'on y revient.
// Le mois d'avant se lit en avance pour s'ouvrir aussitôt.
const MONTHS_READ = new Map();
const LIVE_MS = 60000;
const LIVE_WITHIN_MS = 5 * 60000;   // au-delà, la dépense du jour n'est plus dite « en direct »
const budgetsUrl = (since, until) => `/api/v1/lead-statistics/cockpit/budgets?since=${since}&until=${until}`;

function fetchMonth(month, today) {
  const { from, to } = monthRange(month, today);
  const key = `${month}|${to}`;
  if (!MONTHS_READ.has(key)) {
    MONTHS_READ.set(key, apiClient.get(budgetsUrl(from, to)).catch((e) => { MONTHS_READ.delete(key); throw e; }));
  }
  return MONTHS_READ.get(key);
}

function useBudgetMonth(month, today) {
  const [state, setState] = useState({ month: null, data: null, error: '' });
  const { from, to } = monthRange(month, today);
  const live = from <= today && today <= to;
  const key = `${month}|${to}`;
  const loadToday = useCallback(() => apiClient.get(budgetsUrl(today, today)).then((res) => {
    const entry = res?.history?.[0];
    if (!entry) return;
    setState((s) => {
      if (s.month !== month || !s.data) return s;
      const history = s.data.history.some((h) => h.day === today)
        ? s.data.history.map((h) => (h.day === today ? entry : h)) : [...s.data.history, entry];
      const data = { ...s.data, history, synced_at: res.synced_at };
      MONTHS_READ.set(key, Promise.resolve(data));
      return { ...s, data };
    });
  }).catch(() => {}), [month, today, key]);
  const reload = useCallback(() => {
    MONTHS_READ.delete(key);
    return fetchMonth(month, today).then((data) => setState({ month, data, error: '' }));
  }, [key, month, today]);
  useEffect(() => {
    let gone = false;
    fetchMonth(month, today)
      .then((data) => {
        if (gone) return;
        setState({ month, data, error: '' });
        if (live) loadToday();
        setTimeout(() => { fetchMonth(shiftMonth(month, -1), today).catch(() => {}); }, 1500);
      })
      .catch(() => { if (!gone) setState((s) => ({ ...s, error: 'Budgets indisponibles.' })); });
    if (!live) return () => { gone = true; };
    const t = setInterval(() => { if (!document.hidden) loadToday(); }, LIVE_MS);
    const back = () => { if (!document.hidden) loadToday(); };
    document.addEventListener('visibilitychange', back);
    return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [month, today, live, loadToday]);
  return { ...state, fresh: state.month === month, live, reload };
}

const lastOfMonth = (m, today) => monthRange(m, today).to;
const clock = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

export default function BudgetsCard({ month: pageMonth }) {
  const today = parisToday();
  const [month, setMonth] = useState(pageMonth);
  const [day, setDay] = useState(() => lastOfMonth(pageMonth, today));
  const [editing, setEditing] = useState(false);
  useEffect(() => { setMonth(pageMonth); setDay(lastOfMonth(pageMonth, today)); setEditing(false); }, [pageMonth]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, error, fresh, reload } = useBudgetMonth(month, today);
  const goTo = useCallback((d) => {
    if (d > today) return;
    if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7));
    setDay(d);
    setEditing(false);
  }, [month, today]);
  const goMonth = (by) => {
    const m = shiftMonth(month, by);
    if (`${m}-01` > today) return;
    setMonth(m);
    setDay(lastOfMonth(m, today));
    setEditing(false);
  };
  const platform = data?.platform || 'meta';
  const history = useMemo(() => data?.history || [], [data]);
  const entry = (fresh && history.find((h) => h.day === day)) || history[history.length - 1];
  const shown = entry?.day || day;
  const isToday = shown === today;
  const current = history.find((h) => h.day === today);
  // Le plafond se pose pour la période en cours : le crayon s'offre quand le jour montré en fait partie.
  const editable = !!current && (entry?.period ? entry.period.until >= today : isToday);
  // Les campagnes du mois, de la plus dépensière à la moins : les premières ont leur teinte, les autres le gris.
  const hues = useMemo(() => {
    const sums = new Map();
    for (const h of history) for (const c of h.campaigns) {
      const seen = sums.get(c.key) || { label: c.name, spend: 0 };
      sums.set(c.key, { label: c.name, spend: seen.spend + (num(c.spend_eur) || 0) });
    }
    return new Map([...sums].sort((x, y) => y[1].spend - x[1].spend)
      .map(([key, v], i) => [key, { hue: HUES[i] || OTHER_HUE, label: v.label }]));
  }, [history]);
  const dataMonth = fresh ? month : (data?.since || month).slice(0, 7);
  return (
    <Box title="Budgets Ads" Icon={Wallet} className="cp-bud-box"
      aside={(
        <div className="cp-bud-nav">
          {!isToday && (
            <button type="button" className="cp-bud-today" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }}>Aujourd'hui</button>
          )}
          <div className="cp-day-nav is-inline">
            <button type="button" className="cp-round" disabled={day <= '2026-01-01'} onClick={() => goTo(shiftDay(day, -1))} aria-label="Jour précédent"><ChevronLeft size={15} /></button>
            <span className="fst-num">{dayTitle(day, today)}</span>
            <button type="button" className="cp-round" disabled={day >= today} onClick={() => goTo(shiftDay(day, 1))} aria-label="Jour suivant"><ChevronRight size={15} /></button>
          </div>
        </div>
      )}>
      {!entry ? <div className={`cp-loading${error ? ' is-still' : ''}`}>{error || 'Lecture des budgets…'}</div> : (
        <div className={`cp-bud-body${fresh ? '' : ' is-stale'}`}>
          <div className="cp-bud-main">
            <DayHero entry={entry} hues={hues} isToday={isToday} syncedAt={isToday && data?.synced_at ? new Date(data.synced_at) : null} />
            {editing && current
              ? <CapEditor entry={current} platform={platform} today={today} hues={hues} onClose={() => setEditing(false)} onSaved={reload} />
              : <CapPanel entry={entry} platform={platform} hues={hues} isToday={isToday} onEdit={editable ? () => setEditing(true) : null} />}
          </div>
          <MonthRibbon key={dataMonth} history={history} hues={hues} month={dataMonth} day={shown} today={today} onPick={goTo}
            onMonth={goMonth} canNext={`${shiftMonth(dataMonth, 1)}-01` <= today} />
        </div>
      )}
    </Box>
  );
}
