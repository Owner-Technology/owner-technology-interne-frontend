// Onglet « Meta Ads » du tableau de bord CEO (02/12/2026) : la page Meta Ads lue en cartes, comme la vue d'ensemble.
// Dépense et ventes d'abord, puis la courbe jour par jour, les meilleures créas, où part le budget, et le tableau détaillé.
// Les données et les calculs restent ceux de la page Meta Ads (src/pages/MetaAds) : ici, seulement la lecture.
import {
  ChevronDown, Clapperboard, GalleryHorizontal, Image as ImageIcon, Images, LineChart, Megaphone, MonitorPlay, PanelsTopLeft, PieChart, Rows3, Search,
  Smartphone, Store, Table2, Trophy, Video,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { EASE } from '../perfSales/motion.jsx';
import apiClient from '../../services/apiClient';
import { Num } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import TimeChart from '../../pages/MetaAds/TimeChart.jsx';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { scoreColor } from '../../pages/MetaAds/CreativePanel.jsx';
import { PLATFORM, POSITION } from '../../pages/MetaAds/tabs.jsx';
import { fmtCompact, fmtEur, fmtEur2, fmtInt } from '../../pages/MetaAds/theme.js';
import LeadStar from '../leadCount/LeadStar.jsx';
import { Box } from './parts.jsx';
import { daysIn, perDay } from './figures.js';

const roundEur = (n) => fmtEur(n == null ? null : Math.round(n));

function Delta({ now, before, goodWhenDown = false }) {
  if (now == null || !before) return null;
  const pct = ((now - before) / Math.abs(before)) * 100;
  if (!Number.isFinite(pct)) return null;
  if (Math.abs(pct) < 1) return <span className="cp-delta">stable</span>;
  const good = goodWhenDown ? pct < 0 : pct > 0;
  return <span className={`cp-delta ${good ? 'is-good' : 'is-bad'}`}>{pct > 0 ? '↑' : '↓'} {Math.abs(pct).toFixed(0)} %</span>;
}

// Trois niveaux dans chaque carte : le chiffre clé, puis trois ratios de même poids, puis le détail en petit en bas.
const Kpis = ({ items }) => (
  <div className="cp-kpis fst-num">
    {items.map(({ label, value, sub }) => (
      <div key={label} className="cp-kpi">
        <span className="cp-kpi-label">{label}</span>
        <span className="cp-kpi-value">{value}</span>
        {sub != null && <span className="cp-kpi-sub">{sub}</span>}
      </div>
    ))}
  </div>
);
const times = (n) => (n == null ? '–' : `${n.toFixed(1).replace('.', ',')} ×`);

function SpendCard({ ov, values, prev, label, portfolio, span }) {
  const t = ov?.totals || {};
  const leads = values?.leads ?? t.leads;      // les leads uniques ; le coût par lead reste celui de Meta
  const nDays = span ? daysIn(span.since, span.until) : (ov?.daily || []).length;
  const books = (ov?.portfolios || []).filter((p) => p.spend > 0);
  const totalBooks = books.reduce((a, p) => a + p.spend, 0) || 1;
  return (
    <Box title={`Dépense Meta de ${label}`} Icon={Megaphone} className="cp-hero">
      <div className="cp-lead">
        <div className="cp-big fst-num"><Num value={t.spend || 0} format={fmtEur2} duration={900} /></div>
        {prev?.spend ? <span className="cp-lead-sub"><Delta now={values?.spend} before={prev?.spend} goodWhenDown />par rapport aux {nDays} jours d'avant</span> : null}
      </div>
      <Kpis items={[
        { label: 'Leads', value: <>{fmtInt(leads)}<LeadStar counted={ov?.lead_count} /></>, sub: <Delta now={values?.leads} before={prev?.leads} /> },
        { label: 'Coût par lead', value: fmtEur2(t.cpl), sub: <Delta now={values?.cpl} before={prev?.cpl} goodWhenDown /> },
        { label: 'Par jour', value: nDays ? fmtEur2(t.spend / nDays) : '–', sub: nDays ? `${perDay(leads || 0, nDays)} leads par jour` : null },
      ]} />
      <div className="cp-foot">
        {portfolio === 'all' && books.length > 1 && (
          <>
            <div className="cp-stack is-thin" aria-hidden="true">
              {books.map((p, i) => <i key={p.key} style={{ flexGrow: p.spend, background: i ? '#c9c4bc' : '#2b2927' }} />)}
            </div>
            <div className="cp-legend fst-num">
              {books.map((p, i) => (
                <span key={p.key}><i style={{ background: i ? '#c9c4bc' : '#2b2927' }} />{p.label}<b>{roundEur(p.spend)}</b>{Math.round((p.spend / totalBooks) * 100)} %</span>
              ))}
            </div>
          </>
        )}
        <span className="cp-foot-line fst-num">
          {fmtInt(t.clicks)} clics · {fmtCompact(t.impressions)} impressions · {fmtCompact(t.reach)} personnes touchées{t.frequency ? `, ${t.frequency.toFixed(1).replace('.', ',')} fois chacune` : ''}
        </span>
      </div>
    </Box>
  );
}

const monthWord = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });
const MONTH_HUES = ['#3f9d4f', '#8cc47d', '#c4e0b8'];
const ofMonth = (w) => (/^[aeiouéè]/i.test(w) ? `d'${w}` : `de ${w}`);
const salesWord = (n) => (n > 1 ? 'ventes signées' : 'vente signée');

// Retour sur dépense sur 3 mois, mois en cours compris (dev 03/12/2026) : les leads arrivés ces mois-là, signés jusqu'à
// aujourd'hui, face à la dépense Meta hors webinaire des mêmes mois. Gardé une minute par le serveur.
const RETURNS = new Map();
function useAdsReturn(month) {
  const [state, setState] = useState({ month: null, data: null, error: false });
  useEffect(() => {
    if (!month) return undefined;
    let live = true;
    if (!RETURNS.has(month)) {
      RETURNS.set(month, apiClient.get(`/api/v1/lead-statistics/cockpit/ads/return?month=${month}`)
        .catch((e) => { RETURNS.delete(month); throw e; }));
      setTimeout(() => RETURNS.delete(month), 60000);
    }
    RETURNS.get(month).then((data) => live && setState({ month, data, error: false }))
      .catch(() => live && setState({ month, data: null, error: true }));
    return () => { live = false; };
  }, [month]);
  return state.month === month ? state : { month, data: null, error: false };
}

// La carte répond à une question (dev 03/12/2026) : les leads des derniers mois rapportent-ils encore ce mois-ci ? Le
// chiffre clé : les leads du mois signés dans le mois. Puis les ventes signées dans le mois sur des leads de ce mois-ci
// ou des 2 mois d'avant, rangées par mois d'arrivée (même lecture que la rentabilité de la vue d'ensemble), et le
// détail du calcul à l'ouverture.
const signedDay = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '–');

// Le calcul s'ouvre en dépliant la carte, puis chaque ligne arrive à son tour : les formules d'abord, les ventes ensuite.
const unfold = {
  hidden: { height: 0, opacity: 0 },
  shown: { height: 'auto', opacity: 1, transition: { height: { duration: 0.42, ease: EASE }, opacity: { duration: 0.2 }, staggerChildren: 0.05, delayChildren: 0.12 } },
  gone: { height: 0, opacity: 0, transition: { height: { duration: 0.32, ease: EASE }, opacity: { duration: 0.16 } } },
};
const rise = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE } },
  gone: { opacity: 0, transition: { duration: 0.1 } },
};

function Formula({ label, value, how, alt = false }) {
  return (
    <Motion.div variants={rise} className={`cp-ret-formula${alt ? ' is-alt' : ''}`}>
      <span>{label}</span><b>{value}</b><small>{how}</small>
    </Motion.div>
  );
}

function ReturnDetail({ r, monthLabel }) {
  const n = r.sales > 1 ? 'ventes' : 'vente';
  return (
    <Motion.div className="cp-ret-fold" variants={unfold} initial="hidden" animate="shown" exit="gone">
      <Motion.div className="cp-ret-detail fst-num" variants={{ shown: { transition: { staggerChildren: 0.05 } } }}>
        <Formula label="CA signé" value={fmtEur2(r.ca_eur)}
          how={`somme des ${fmtInt(r.sales)} ${r.sales > 1 ? 'contrats signés' : 'contrat signé'} en ${monthLabel}, ci-dessous`} />
        <Formula label="Retour sur dépense" value={r.roas_month == null ? '–' : times(r.roas_month)}
          how={`${fmtEur2(r.ca_eur)} ÷ ${fmtEur2(r.spend_month_eur)} dépensés en ${monthLabel}`} />
        <Formula alt label="Sur la dépense des 3 mois" value={r.roas_window == null ? '–' : times(r.roas_window)}
          how={`${fmtEur2(r.ca_eur)} ÷ ${fmtEur2(r.spend_window_eur)}`} />
        <Formula label="Coût par vente" value={r.cost_per_sale_month_eur == null ? '–' : roundEur(r.cost_per_sale_month_eur)}
          how={`${fmtEur2(r.spend_month_eur)} ÷ ${fmtInt(r.sales)} ${n}`} />
        {r.lines.length > 0 && (
          <Motion.ul className="cp-ret-sales" variants={{ shown: { transition: { staggerChildren: 0.035, delayChildren: 0.1 } } }}>
            <Motion.li variants={rise} className="is-head"><span>Client</span><span>Lead de</span><span>Signé le</span><span>Montant</span></Motion.li>
            {r.lines.map((x) => (
              <Motion.li variants={rise} key={`${x.client}-${x.signed_at}`}>
                <span title={x.sales_person || undefined}>{x.client || '–'}</span>
                <span>{monthWord(x.arrived)}</span>
                <span>{signedDay(x.signed_at)}</span>
                <b>{roundEur(x.amount_eur)}</b>
              </Motion.li>
            ))}
          </Motion.ul>
        )}
      </Motion.div>
    </Motion.div>
  );
}

function SalesCard({ month }) {
  const { data: r, error } = useAdsReturn(month);
  const [open, setOpen] = useState(false);
  const rows = r?.by_month || [];
  const own = rows.find((x) => x.month === month)?.sales || 0;
  const label = month ? monthWord(month) : '';
  const span = rows.length ? `${monthWord(rows[rows.length - 1].month)} à ${monthWord(rows[0].month)}` : '';
  return (
    <Box title="Ventes Meta" Icon={Trophy} tone="ads">
      {!r ? <div className={`cp-loading${error ? ' is-still' : ''}`}>{error ? 'Ventes indisponibles pour le moment.' : 'Lecture des ventes…'}</div> : (
        <>
          <div className="cp-lead">
            <div className="cp-big is-ink fst-num"><Num value={own} format={(n) => fmtInt(n)} duration={900} /><span className="cp-big-unit">{salesWord(own)}</span></div>
            <span className="cp-lead-sub fst-num">leads {ofMonth(label)} signés en {label} · hors webinaire</span>
          </div>
          <div className="cp-kpis-block">
            <span className="cp-kpis-head fst-num">Signées en {label}, leads {ofMonth(span)} : {fmtInt(r.sales)} {r.sales > 1 ? 'ventes' : 'vente'}</span>
            <button type="button" className="cp-ret-open" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              <Kpis items={[
                { label: 'Coût par vente', value: r.cost_per_sale_month_eur == null ? '–' : roundEur(r.cost_per_sale_month_eur) },
                { label: 'CA signé', value: roundEur(r.ca_eur) },
                { label: 'Retour sur dépense', value: r.roas_month == null ? '–' : times(r.roas_month) },
              ]} />
              <span className="cp-ret-toggle">{open ? 'Masquer le calcul' : 'Voir le calcul'}<ChevronDown size={13} /></span>
            </button>
            <AnimatePresence initial={false}>{open && <ReturnDetail key="calc" r={r} monthLabel={label} />}</AnimatePresence>
          </div>
          <div className="cp-ret-table fst-num">
            <div className="is-head"><span>Mois du lead</span><span>Leads reçus</span><span>Signés en {label}</span></div>
            {rows.map((x, i) => (
              <div key={x.month}>
                <span><i style={{ background: MONTH_HUES[i] }} />{monthWord(x.month)[0].toUpperCase()}{monthWord(x.month).slice(1)}</span>
                <span>{x.leads == null ? '–' : fmtInt(x.leads)}<LeadStar counted={x.lead_count} /></span>
                <b>{fmtInt(x.sales)}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </Box>
  );
}

function CurveCard({ T, metrics, selected, onToggle, days, loading, error }) {
  return (
    <Box title="Jour par jour" Icon={LineChart} className="cp-meta-full"
      aside={(
        <div className="cp-meta-pills">
          {metrics.map((m) => {
            const on = selected.includes(m.key);
            return (
              <button key={m.key} type="button" className={`cp-meta-pill${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onToggle(m.key)}
                style={on ? { background: m.color, borderColor: m.color } : undefined}>
                <i style={{ background: on ? '#fff' : m.color }} />{m.label}
              </button>
            );
          })}
        </div>
      )}>
      {error ? <div className="cp-error">{error}</div>
        : loading ? <div className="cp-loading">Lecture de Meta…</div>
          : <TimeChart T={T} days={days} metrics={metrics} selected={selected} />}
    </Box>
  );
}

// RDV posés grâce à la créa sur la période, et combien ont eu lieu.
const Rdv = ({ placed, held }) => (
  <span className={`cp-crea-rdv${placed ? '' : ' is-none'}`}>{fmtInt(placed || 0)}{placed ? <small>{fmtInt(held || 0)} tenus</small> : null}</span>
);

function TopCreas({ T, rows, loading, onOpen, onSeeAll }) {
  const top = (rows || []).filter((r) => (r.spend || 0) > 0).slice(0, 5);
  return (
    <Box title="Meilleures créas" Icon={Images} className="cp-hero"
      aside={<button type="button" className="cp-pill cp-link" onClick={onSeeAll}>Toutes les créas</button>}>
      {loading && !top.length ? <div className="cp-loading">Lecture des créas…</div> : (
        <div className="cp-creas fst-num">
          <div className="cp-crea is-head"><span>Créa</span><span>Score</span><span>Leads</span><span>Coût / lead</span><span>R1</span><span>R2</span><span>Ventes</span></div>
          {top.map((r) => (
            <button key={r.name} type="button" className="cp-crea" onClick={() => onOpen(r)}>
              <span className="cp-crea-name">
                <CreativeThumb creative={r.creative} name={r.name} size={38} radius={12} T={T} />
                <span><b title={r.name}>{r.name}</b><small>{r.campaign_name}</small></span>
              </span>
              <span className="cp-crea-score" style={{ color: scoreColor(r.score, T) }}>{r.score == null ? '–' : Math.round(r.score)}</span>
              {/* Leads Meta, comme le tableau Détail et le coût par lead de la même ligne (dépense / leads Meta). */}
              <span>{fmtInt(r.leads_meta ?? r.crm_leads)}</span>
              <span>{fmtEur2(r.cpl)}</span>
              <Rdv placed={r.r1_pose} held={r.r1_fait} />
              <Rdv placed={r.r2_pose} held={r.r2_fait} />
              <span className={r.ventes ? 'is-sale' : 'is-none'}>{fmtInt(r.ventes || 0)}</span>
            </button>
          ))}
          {!top.length && <div className="cp-loading is-still">Aucune créa sur cette période.</div>}
        </div>
      )}
    </Box>
  );
}

// Formats : la vidéo et la photo. Meta classe une partie des visuels statiques en « autre » : c'est de la photo aussi.
const FORMAT_VIEW = { video: ['Vidéo', Video], image: ['Photo', ImageIcon], other: ['Photo', ImageIcon], carousel: ['Carrousel', GalleryHorizontal] };
const PLACE_ICON = { Reels: Clapperboard, Stories: Smartphone, Fil: Rows3, 'Vidéo in-stream': MonitorPlay, Recherche: Search, Marketplace: Store };

function BudgetRow({ name, glyph, spend, leads, share }) {
  const Glyph = glyph;
  return (
    <div className="cp-meta-row">
      <span className="cp-meta-row-name"><span className="cp-meta-ico"><Glyph size={14} strokeWidth={2} /></span>{name}</span>
      <span className="cp-meta-track"><i style={{ width: `${Math.round(share * 100)}%` }} /></span>
      <b>{Math.round(share * 100)} %<small>{leads ? `${fmtEur(Math.round(spend / leads))} / lead` : roundEur(spend)}</small></b>
    </div>
  );
}
function BudgetCard({ ov }) {
  const byFormat = {};
  (ov?.formats || []).forEach((f) => {
    const [name, Icon] = FORMAT_VIEW[f.format] || [f.format, ImageIcon];
    byFormat[name] = byFormat[name] || { name, Icon, spend: 0, leads: 0, share: 0 };
    byFormat[name].spend += f.spend || 0;
    byFormat[name].leads += f.leads || 0;
    byFormat[name].share += f.share_spend || 0;
  });
  const formats = Object.values(byFormat).filter((f) => f.spend > 0).sort((a, b) => b.spend - a.spend);
  const total = (ov?.placements || []).reduce((a, p) => a + (p.spend || 0), 0) || 1;
  const merged = {};
  (ov?.placements || []).forEach((p) => {
    const where = POSITION[p.position] || String(p.position || '').replace(/_/g, ' ');
    const key = `${PLATFORM[p.platform] || p.platform} · ${where}`;
    merged[key] = merged[key] || { name: key, Icon: PLACE_ICON[where] || PanelsTopLeft, spend: 0, leads: 0 };
    merged[key].spend += p.spend || 0;
    merged[key].leads += p.leads || 0;
  });
  const places = Object.values(merged).sort((a, b) => b.spend - a.spend).slice(0, 4);

  return (
    <Box title="Où part le budget" Icon={PieChart} className="cp-meta-side">
      <div className="cp-meta-group">
        <span className="cp-meta-group-title">Formats</span>
        <div className="cp-meta-rows fst-num">
          {formats.map((f) => <BudgetRow key={f.name} name={f.name} glyph={f.Icon} spend={f.spend} leads={f.leads} share={f.share} />)}
        </div>
      </div>
      <div className="cp-meta-group">
        <span className="cp-meta-group-title">Emplacements</span>
        <div className="cp-meta-rows fst-num">
          {places.map((p) => <BudgetRow key={p.name} name={p.name} glyph={p.Icon} spend={p.spend} leads={p.leads} share={p.spend / total} />)}
        </div>
      </div>
    </Box>
  );
}

export default function MetaBoard({ T, label, portfolio, ov, loading, error, values, prev, metrics, selected, onToggle, days, leaderboard, onOpen, onSeeAll, bar, detail, crm, span }) {
  return (
    <div className="cp-meta">
      {bar}
      <div className={`cp-grid${loading ? ' is-stale' : ''}`}>
        <SpendCard ov={ov} values={values} prev={prev} label={label} portfolio={portfolio} span={span} />
        <SalesCard month={crm?.month} />
        <CurveCard T={T} metrics={metrics} selected={selected} onToggle={onToggle} days={days} loading={loading && !ov} error={error} />
        <TopCreas T={T} rows={leaderboard.data?.rows} loading={leaderboard.loading} onOpen={onOpen} onSeeAll={onSeeAll} />
        <BudgetCard ov={ov} />
        <Box title="Détail" Icon={Table2} className="cp-meta-full cp-meta-card is-table" aside={null}>
          <div id="cp-meta-detail">{detail}</div>
        </Box>
      </div>
    </div>
  );
}
