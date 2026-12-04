// Onglet « Webinaire » de la Gestion des ads (dev 04/12/2026). Un webinaire se juge par cohorte, depuis son ouverture.
// Trois cartes en haut, une idée chacune : ce que la cohorte a rapporté, le chemin du visiteur à la vente, les ventes
// webinaire du mois. En dessous : qui s'inscrit, et les cohortes qui ont vendu dans le mois.
// Style des références du tableau de bord (02/12) : grand chiffre et sous-titre gris, lignes clé / valeur à filet,
// barres hachurées, instantané en traits avec repères. Les chiffres sont ceux de la vue d'ensemble
// (/lead-statistics/cockpit : `webinar_audit`, `profit.webinar`, `webinar`) : identiques d'un onglet à l'autre.
import { useState } from 'react';
import { Presentation } from 'lucide-react';
import { Num, Reveal, Segmented } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { euros, monthName, pct1 } from './figures.js';
import './webinar.css';

const whole = (n) => count(Math.round(n || 0));
const decimal = (n) => String(n).replace('.', ',');
const share = (a, b) => (a != null && b ? `${decimal(Math.round((a / b) * 1000) / 10)} %` : null);
const signed = (n) => `${n >= 0 ? '+' : '−'}${euros(Math.abs(n))}`;
const liveDay = (iso) => (iso ? `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${monthName(iso)}` : '');
const isUnknown = (r) => r.label === 'Non précisé';

// Carte de l'onglet, sans icône : un titre, un sous-titre gris, le contenu.
const Card = ({ title, sub, aside, className = '', children }) => (
  <Reveal amount={0.01} className={`wb-card ${className}`}>
    <header className="wb-head">
      <div>
        <h3 className="wb-title">{title}</h3>
        {sub && <p className="wb-sub">{sub}</p>}
      </div>
      {aside}
    </header>
    {children}
  </Reveal>
);

const Line = ({ label, value, note }) => (
  <div className="wb-line fst-num">
    <span>{label}</span>
    <span className="wb-line-value">{note && <em>{note}</em>}<b>{value}</b></span>
  </div>
);

// Ce que la cohorte a rapporté depuis son ouverture : la marge, l'ARR pour 1 € dépensé, la jauge coûts / ARR.
function CohortCard({ c, profit }) {
  const life = c.lifetime || {};
  const gain = profit ? profit.margin_eur >= 0 : null;
  const costShare = profit?.arr_eur ? Math.min(100, (profit.cost_eur / profit.arr_eur) * 100) : null;
  return (
    <Card title={c.label} sub={`Depuis l'ouverture${c.live ? ` · live le ${liveDay(c.live)}` : ''}${c.targeting?.broad ? ' · broad' : ''}`}
      className="wb-cohort">
      {profit ? (
        <>
          <div className="wb-big fst-num">{signed(profit.margin_eur)}</div>
          <div className="wb-verdict">
            <span className={`wb-chip${gain ? ' is-gain' : ' is-loss'}`}>{gain ? 'Rentable' : 'Pas rentable'}</span>
            <span className="fst-num">{profit.ratio == null ? '–' : decimal(profit.ratio)} € d'ARR pour 1 € dépensé</span>
          </div>
          {costShare != null && (
            <div className="wb-gauge" aria-hidden="true">
              <div className="wb-gauge-bar"><i className="is-cost" style={{ width: `${costShare}%` }} /><i className="is-margin" /></div>
              <div className="wb-gauge-legend fst-num"><span>Coûts {euros(profit.cost_eur)}</span><span>ARR {euros(profit.arr_eur)}</span></div>
            </div>
          )}
        </>
      ) : <div className="wb-big fst-num">{euros(life.arr_eur)}</div>}
      <div className="wb-lines">
        <Line label="Ventes" value={profit?.net ?? life.sales ?? '–'} note={profit?.net_month ? `${profit.net_month} ce mois-ci` : null} />
        <Line label="Budget Meta" value={euros(life.spend_eur ?? c.spend_eur)} />
        <Line label="Coût par inscrit" value={c.cost_per_registrant_eur ? eur(c.cost_per_registrant_eur, 2) : '–'} />
        <Line label="Coût par vente" value={life.cac_eur ? euros(life.cac_eur) : '–'} />
      </div>
    </Card>
  );
}

// Du visiteur à la vente : une barre hachurée par étape, la vente en plein ; à droite le nombre et la part de l'étape
// d'avant.
function FunnelCard({ c, sales }) {
  const steps = [
    ['Visiteurs', c.visitors], ['Inscrits', c.registrants], ['Lien du live cliqué', c.live_link_clicks],
    ['R1 pris', c.profile?.r1], ['R2 pris', c.profile?.r2], ['Ventes', sales],
  ].filter(([, v], i) => v != null || i === 5);
  const top = Math.max(1, ...steps.map(([, v]) => v || 0));
  return (
    <Card title="Du visiteur à la vente" sub={c.label} className="wb-funnel">
      <div className="wb-steps">
        {steps.map(([label, v], i) => {
          const part = i > 0 ? share(v, steps[i - 1][1]) : null;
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
      {c.email_open_pct != null && (
        <p className="wb-note fst-num">E-mails ouverts {pct1(Math.round(c.email_open_pct * 10) / 10)}{c.unsubscribed != null ? ` · ${count(c.unsubscribed)} désinscrits` : ''}</p>
      )}
    </Card>
  );
}

// Instantané en traits : les ventes du mois réparties par moment de la signature, un repère au-dessus de chaque part.
const PHASES = [
  ['Pré-webinaire', 'Avant le live', 'is-pre'], ['Pendant le live', 'Pendant', 'is-live'],
  ['Post-webinaire', 'Après', 'is-post'], ["Rappel d'un webinaire passé", 'Rappel', 'is-recall'],
];
const TICKS = 44;

function Snapshot({ phases }) {
  const known = PHASES.map(([key, label, tone]) => ({ label, tone, n: phases.find((x) => x.phase === key)?.sales || 0 }))
    .concat(phases.filter((x) => !PHASES.some(([k]) => k === x.phase)).map((x) => ({ label: x.phase, tone: 'is-recall', n: x.sales })))
    .filter((x) => x.n);
  const total = known.reduce((t, x) => t + x.n, 0);
  if (!total) return null;
  let left = TICKS;
  const parts = known.map((x, i) => {
    const ticks = i === known.length - 1 ? left : Math.max(3, Math.round((x.n / total) * TICKS));
    left -= ticks;
    return { ...x, ticks };
  });
  return (
    <div className="wb-snap">
      {parts.map((x) => (
        <div key={x.label} className={`wb-snap-part ${x.tone}`} style={{ flexGrow: x.ticks }}>
          <span className="wb-snap-pin fst-num"><b>{x.n}</b><small>{x.label}</small></span>
          <span className="wb-snap-ticks">{Array.from({ length: x.ticks }, (_, k) => <i key={k} />)}</span>
        </div>
      ))}
    </div>
  );
}

// Les ventes webinaire signées dans le mois, toutes cohortes.
function MonthCard({ month, total, parts, phases }) {
  const sold = parts.filter((x) => x.net);
  return (
    <Card title={`Ventes de ${monthName(month)}`} sub="Toutes cohortes" className="wb-month">
      <div className="wb-big fst-num"><Num value={total.net || 0} format={whole} duration={800} /></div>
      <p className="wb-month-sub fst-num">{euros(total.arr_eur)} d'ARR{total.cac_eur ? ` · ${euros(total.cac_eur)} par vente` : ''}</p>
      <Snapshot phases={phases} />
      {sold.length > 1 && (
        <div className="wb-lines">
          {sold.map((x) => <Line key={x.key} label={x.label} value={x.net} />)}
        </div>
      )}
    </Card>
  );
}

const SEGMENTS = [{ key: 'sectors', label: 'Secteur' }, { key: 'sizes', label: 'Salariés' }, { key: 'revenues', label: 'CA' }];

// Qui s'inscrit, et quel segment prend un premier rendez-vous.
function WhoCard({ p }) {
  const [seg, setSeg] = useState('sectors');
  const rows = (p[seg] || []).filter((r) => !isUnknown(r));
  const shown = seg === 'sectors' ? rows.slice(0, 6) : rows;
  const max = Math.max(1, ...rows.map((r) => r.registrants));
  const known = rows.reduce((t, r) => t + r.registrants, 0);
  return (
    <Card title="Qui s'inscrit" sub={`${count(known)} inscrits renseignés sur ${count(p.registrants)}`} className="wb-who"
      aside={<Segmented small value={seg} onChange={setSeg} label="Découpage" options={SEGMENTS} />}>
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
    </Card>
  );
}

// Les cohortes qui ont vendu dans le mois, chacune jugée depuis son ouverture.
function CohortsCard({ month, rows }) {
  return (
    <Card title="Cohortes" sub="Marge depuis l'ouverture" className="wb-cohorts">
      <div className="wb-co-list">
        {rows.map((r) => (
          <div key={r.key} className="wb-co fst-num">
            <span className="wb-co-icon"><Presentation size={15} strokeWidth={1.9} /></span>
            <div className="wb-co-main">
              <b>{r.label}</b>
              <span>{r.net_month ? `${r.net_month} en ${monthName(month)} · ` : ''}{r.net} depuis l'ouverture · {euros(r.arr_eur)} d'ARR</span>
            </div>
            <div className="wb-co-end">
              <b className={r.margin_eur >= 0 ? 'is-gain' : 'is-loss'}>{signed(r.margin_eur)}</b>
              <span>{r.ratio == null ? '–' : `${decimal(r.ratio)} € pour 1 €`}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function WebinarTab({ d, month, stale }) {
  const audit = d.webinar_audit || {};
  const cohorts = d.profit?.webinar?.cohorts || [];
  const current = [...(audit.current || [])].sort((a, b) => String(b.live || '').localeCompare(String(a.live || '')));
  const c = current[0];
  const profit = c && cohorts.find((x) => x.key === c.key);
  const parts = d.webinar || [];
  if (!c && !parts.length) return <div className="cp-soon">Aucun webinaire en {monthName(month)}.</div>;
  return (
    <div className={`cp-grid wb-grid${stale ? ' is-stale' : ''}`}>
      {c && <CohortCard c={c} profit={profit} />}
      {c && <FunnelCard c={c} sales={profit?.net ?? c.lifetime?.sales} />}
      <MonthCard month={month} total={audit.total || {}} parts={parts} phases={audit.phases || []} />
      {c?.profile && <WhoCard p={c.profile} />}
      {cohorts.length > 0 && <CohortsCard month={month} rows={cohorts} />}
    </div>
  );
}
