// Onglet « Meta Ads » du tableau de bord CEO (02/12/2026) : la page Meta Ads lue en cartes, comme la vue d'ensemble.
// Dépense et ventes d'abord, puis la courbe jour par jour, les meilleures créas, où part le budget, et le tableau détaillé.
// Les données et les calculs restent ceux de la page Meta Ads (src/pages/MetaAds) : ici, seulement la lecture.
import {
  Clapperboard, GalleryHorizontal, Image as ImageIcon, Images, LineChart, Megaphone, MonitorPlay, PanelsTopLeft, PieChart, Rows3, Search,
  Smartphone, Store, Table2, Trophy, Video,
} from 'lucide-react';
import { Num } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import TimeChart from '../../pages/MetaAds/TimeChart.jsx';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { scoreColor } from '../../pages/MetaAds/CreativePanel.jsx';
import { PLATFORM, POSITION } from '../../pages/MetaAds/tabs.jsx';
import { fmtCompact, fmtEur, fmtEur2, fmtInt } from '../../pages/MetaAds/theme.js';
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
        { label: 'Leads', value: fmtInt(t.leads), sub: <Delta now={values?.leads} before={prev?.leads} /> },
        { label: 'Coût par lead', value: fmtEur2(t.cpl), sub: <Delta now={values?.cpl} before={prev?.cpl} goodWhenDown /> },
        { label: 'Par jour', value: nDays ? fmtEur2(t.spend / nDays) : '–', sub: nDays ? `${perDay(t.leads || 0, nDays)} leads par jour` : null },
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

// Mêmes ventes que la vue d'ensemble : signées dans le mois (date de signature), hors webinaire. Les ventes déclarées
// créa par créa restent dans le détail (onglet Ventes). La rentabilité suit la cohorte : la dépense du mois face aux
// ventes des leads reçus ce mois-là, signées jusqu'à aujourd'hui, jamais face aux ventes de leads plus anciens.
function SalesCard({ ov, crm, label }) {
  const d = crm?.d;
  const month = crm?.month;
  const channels = d?.channels || [];
  const metaNet = channels.find((c) => c.key === 'meta_ads')?.net || 0;
  const total = channels.filter((c) => c.key !== 'webinar').reduce((a, c) => a + (c.net || 0), 0);
  const lines = d?.ads?.lines || [];
  const fresh = lines.filter((l) => l.arrived === month).length;
  const olderMonths = [...new Set(lines.filter((l) => l.arrived !== month).map((l) => l.arrived))];
  const parts = [
    ['fresh', `Leads de ${month ? monthWord(month) : ''}`, '#3f9d4f', fresh],
    ['older', olderMonths.length === 1 ? `Leads de ${monthWord(olderMonths[0])}` : "Leads d'avant", '#b9d9ae', lines.length - fresh],
  ];
  const cohort = (crm?.cohort?.ads?.lines || []).filter((l) => l.arrived === month);
  const ca = cohort.reduce((a, l) => a + (l.amount_eur || 0), 0);
  const spend = ov?.totals?.spend;
  return (
    <Box title="Ventes Meta" Icon={Trophy} tone="ads">
      {!d ? <div className="cp-loading">Lecture des ventes…</div> : (
        <>
          <div className="cp-lead">
            <div className="cp-big is-ink fst-num"><Num value={metaNet} format={(n) => fmtInt(n)} duration={900} /><span className="cp-big-unit">{metaNet > 1 ? 'ventes signées' : 'vente signée'}</span></div>
            <span className="cp-lead-sub fst-num">sur {fmtInt(total)} ventes de {label}, hors webinaire</span>
          </div>
          <div className="cp-kpis-block">
            <span className="cp-kpis-head fst-num">
              Leads de {monthWord(month)} : {crm?.cohort ? `${fmtInt(cohort.length)} ${cohort.length > 1 ? 'ventes signées' : 'vente signée'} à ce jour` : 'lecture…'}
            </span>
            <Kpis items={[
              { label: 'Coût par vente', value: cohort.length && spend ? roundEur(spend / cohort.length) : '–' },
              { label: 'CA signé', value: crm?.cohort ? roundEur(ca) : '–' },
              { label: 'Retour sur dépense', value: spend && crm?.cohort ? times(ca / spend) : '–' },
            ]} />
          </div>
          <div className="cp-foot">
            {lines.length > 0 && (
              <div className="cp-stack is-thin" aria-hidden="true">
                {parts.filter((p) => p[3]).map(([k, , color, n]) => <i key={k} style={{ flexGrow: n, background: color }} />)}
              </div>
            )}
            <div className="cp-legend fst-num">
              {parts.map(([k, name, color, n]) => <span key={k}><i style={{ background: color }} />{name}<b>{fmtInt(n)}</b></span>)}
            </div>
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
              <span className="cp-crea-score" style={{ color: scoreColor(r.score, T) }}>{r.score ?? '–'}</span>
              <span>{fmtInt(r.crm_leads ?? r.leads_meta)}</span>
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
        <SalesCard ov={ov} crm={crm} label={label} />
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
