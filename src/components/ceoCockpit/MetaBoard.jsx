// Onglet « Meta Ads » du tableau de bord CEO (02/12/2026) : la page Meta Ads lue en cartes, comme la vue d'ensemble.
// Dépense et ventes d'abord, puis la courbe jour par jour, les meilleures créas, où part le budget, et le tableau détaillé.
// Les données et les calculs restent ceux de la page Meta Ads (src/pages/MetaAds) : ici, seulement la lecture.
import { Images, LineChart, Megaphone, PieChart, Table2, Trophy } from 'lucide-react';
import { Num } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import TimeChart from '../../pages/MetaAds/TimeChart.jsx';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { scoreColor } from '../../pages/MetaAds/CreativePanel.jsx';
import { FORMAT, PLATFORM, POSITION } from '../../pages/MetaAds/tabs.jsx';
import { fmtCompact, fmtEur, fmtEur2, fmtInt, fmtRoas } from '../../pages/MetaAds/theme.js';
import { Box, Mini } from './parts.jsx';

const roundEur = (n) => fmtEur(n == null ? null : Math.round(n));

function Delta({ now, before, goodWhenDown = false }) {
  if (now == null || !before) return null;
  const pct = ((now - before) / Math.abs(before)) * 100;
  if (!Number.isFinite(pct)) return null;
  if (Math.abs(pct) < 1) return <span className="cp-delta">stable</span>;
  const good = goodWhenDown ? pct < 0 : pct > 0;
  return <span className={`cp-delta ${good ? 'is-good' : 'is-bad'}`}>{pct > 0 ? '↑' : '↓'} {Math.abs(pct).toFixed(0)} %</span>;
}

function SpendCard({ ov, values, prev, label, portfolio }) {
  const t = ov?.totals || {};
  const nDays = (ov?.daily || []).length;
  const books = (ov?.portfolios || []).filter((p) => p.spend > 0);
  const totalBooks = books.reduce((a, p) => a + p.spend, 0) || 1;
  return (
    <Box title={`Dépense Meta de ${label}`} Icon={Megaphone} className="cp-hero">
      <div className="cp-big fst-num">
        <Num value={t.spend || 0} format={roundEur} duration={900} />
        <Delta now={values?.spend} before={prev?.spend} goodWhenDown />
        {nDays > 0 && (
          <span className="cp-per-day is-plain">par jour<b>{roundEur(t.spend / nDays)}</b><small>{fmtInt(Math.round((t.leads || 0) / nDays))} leads / jour</small></span>
        )}
      </div>
      <div className="cp-hero-facts">
        <Mini label="Leads" value={fmtInt(t.leads)} sub={<Delta now={values?.leads} before={prev?.leads} />} />
        <Mini label="Coût par lead" value={fmtEur2(t.cpl)} sub={<Delta now={values?.cpl} before={prev?.cpl} goodWhenDown />} />
        <Mini label="Clics" value={fmtInt(t.clicks)} sub={`${fmtCompact(t.impressions)} impressions`} />
        <Mini label="Portée" value={fmtCompact(t.reach)} sub={t.frequency ? `vue ${String(t.frequency.toFixed(1)).replace('.', ',')} fois` : null} />
      </div>
      {portfolio === 'all' && books.length > 1 && (
        <div className="cp-meta-books">
          <div className="cp-stack" aria-hidden="true">
            {books.map((p, i) => <i key={p.key} style={{ flexGrow: p.spend, background: i ? '#c9c4bc' : '#2b2927' }} />)}
          </div>
          <div className="cp-meta-legend fst-num">
            {books.map((p, i) => (
              <span key={p.key}><i style={{ background: i ? '#c9c4bc' : '#2b2927' }} />{p.label}<b>{roundEur(p.spend)}</b><small>{Math.round((p.spend / totalBooks) * 100)} %</small></span>
            ))}
          </div>
        </div>
      )}
    </Box>
  );
}

// Sans le webinaire : il a sa propre partie (ses ventes sont retirées en amont, voir withoutWebinar).
const ORIGINS = [['meta', 'Via une créa'], ['hors_meta', 'Hors Meta'], ['sans_client', 'Sans client']];

function SalesCard({ ov, values, label }) {
  const s = ov?.sales || {};
  const spend = ov?.totals?.spend;
  const max = Math.max(1, ...ORIGINS.map(([k]) => s[k] || 0));
  return (
    <Box title="Ventes rattachées aux créas" Icon={Trophy} tone="ads">
      <div className="cp-big is-ink fst-num"><Num value={s.meta || 0} format={(n) => fmtInt(n)} duration={900} /><span className="cp-big-unit">sur {fmtInt(s.total)} ventes hors webinaire de {label}</span></div>
      <div className="cp-tiles">
        <Mini label="CA rattaché" value={roundEur(s.ca_attributed)} />
        <Mini label="Coût par vente" value={s.meta ? roundEur(spend / s.meta) : '–'} />
        <Mini label="Retour sur dépense" value={fmtRoas(values?.roas)} />
      </div>
      <div className="cp-meta-rows fst-num">
        {ORIGINS.filter(([k]) => k !== 'sans_client' || s[k]).map(([k, name]) => (
          <div key={k} className="cp-meta-row">
            <span>{name}</span>
            <span className="cp-meta-track"><i style={{ width: `${((s[k] || 0) / max) * 100}%` }} data-on={k === 'meta' || undefined} /></span>
            <b>{fmtInt(s[k] || 0)}</b>
          </div>
        ))}
      </div>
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

function TopCreas({ T, rows, loading, onOpen, onSeeAll }) {
  const top = (rows || []).filter((r) => (r.spend || 0) > 0).slice(0, 5);
  return (
    <Box title="Meilleures créas" Icon={Images} className="cp-hero"
      aside={<button type="button" className="cp-pill cp-link" onClick={onSeeAll}>Toutes les créas</button>}>
      {loading && !top.length ? <div className="cp-loading">Lecture des créas…</div> : (
        <div className="cp-creas fst-num">
          <div className="cp-crea is-head"><span>Créa</span><span>Score</span><span>Leads</span><span>Coût / lead</span><span>Ventes</span></div>
          {top.map((r) => (
            <button key={r.name} type="button" className="cp-crea" onClick={() => onOpen(r)}>
              <span className="cp-crea-name">
                <CreativeThumb creative={r.creative} name={r.name} size={38} radius={12} T={T} />
                <span><b title={r.name}>{r.name}</b><small>{r.campaign_name}</small></span>
              </span>
              <span className="cp-crea-score" style={{ color: scoreColor(r.score, T) }}>{r.score ?? '–'}</span>
              <span>{fmtInt(r.crm_leads ?? r.leads_meta)}</span>
              <span>{fmtEur2(r.cpl)}</span>
              <span className={r.ventes ? 'is-sale' : 'is-none'}>{fmtInt(r.ventes || 0)}</span>
            </button>
          ))}
          {!top.length && <div className="cp-loading">Aucune créa sur cette période.</div>}
        </div>
      )}
    </Box>
  );
}

function BudgetCard({ ov }) {
  const formats = (ov?.formats || []).filter((f) => f.spend > 0).sort((a, b) => b.spend - a.spend);
  const total = (ov?.placements || []).reduce((a, p) => a + (p.spend || 0), 0) || 1;
  const merged = {};
  (ov?.placements || []).forEach((p) => {
    const key = `${PLATFORM[p.platform] || p.platform} · ${POSITION[p.position] || String(p.position || '').replace(/_/g, ' ')}`;
    merged[key] = merged[key] || { name: key, spend: 0, leads: 0 };
    merged[key].spend += p.spend || 0;
    merged[key].leads += p.leads || 0;
  });
  const places = Object.values(merged).sort((a, b) => b.spend - a.spend).slice(0, 4);
  const Row = ({ name, spend, leads, share }) => (
    <div className="cp-meta-row">
      <span>{name}</span>
      <span className="cp-meta-track"><i style={{ width: `${Math.round(share * 100)}%` }} /></span>
      <b>{Math.round(share * 100)} %<small>{leads ? `${fmtEur(Math.round(spend / leads))} / lead` : roundEur(spend)}</small></b>
    </div>
  );
  return (
    <Box title="Où part le budget" Icon={PieChart} className="cp-meta-side">
      <div className="cp-meta-group">
        <span className="cp-meta-group-title">Formats</span>
        <div className="cp-meta-rows fst-num">
          {formats.map((f) => <Row key={f.format} name={FORMAT[f.format] || f.format} spend={f.spend} leads={f.leads} share={f.share_spend || 0} />)}
        </div>
      </div>
      <div className="cp-meta-group">
        <span className="cp-meta-group-title">Emplacements</span>
        <div className="cp-meta-rows fst-num">
          {places.map((p) => <Row key={p.name} name={p.name} spend={p.spend} leads={p.leads} share={p.spend / total} />)}
        </div>
      </div>
    </Box>
  );
}

export default function MetaBoard({ T, label, portfolio, ov, loading, error, values, prev, metrics, selected, onToggle, days, leaderboard, onOpen, onSeeAll, bar, detail }) {
  return (
    <div className="cp-meta">
      {bar}
      <div className={`cp-grid${loading ? ' is-stale' : ''}`}>
        <SpendCard ov={ov} values={values} prev={prev} label={label} portfolio={portfolio} />
        <SalesCard ov={ov} values={values} label={label} />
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
