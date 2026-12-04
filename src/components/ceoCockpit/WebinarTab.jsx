// Onglet « Webinaire » de la Gestion des ads (dev 04/12/2026). Un webinaire se juge par cohorte, depuis son ouverture :
// la cohorte du mois d'abord (rentable ou pas, puis le chemin du visiteur à la vente), les ventes webinaire signées dans
// le mois ensuite, puis qui s'inscrit, la présence aux RDV et toutes les cohortes qui ont vendu dans le mois.
// Les chiffres sont ceux de la vue d'ensemble (/lead-statistics/cockpit : `webinar_audit`, `profit.webinar`, `webinar`,
// `rdv`) : un même chiffre est le même dans les deux onglets.
import { useState } from 'react';
import { CalendarCheck, Layers, Presentation, Trophy, Users } from 'lucide-react';
import { Num, Segmented } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { acquisitionColor } from '../../utils/acquisitionColors.js';
import { Box, Mini, RdvBlock } from './parts.jsx';
import { eur2, euros, monthName, pct1 } from './figures.js';
import './webinar.css';

const whole = (n) => count(Math.round(n || 0));
const decimal = (n) => String(n).replace('.', ',');
const rate = (a, b) => (a != null && b ? `${Math.round((a / b) * 1000) / 10} %`.replace('.', ',') : null);
const liveDay = (iso) => {
  if (!iso) return '';
  const day = Number(iso.slice(8, 10));
  return `${day === 1 ? '1er' : day} ${monthName(iso)}`;
};
const signed = (n) => `${n >= 0 ? '+' : ''}${euros(n)}`;
const isUnknown = (r) => r.label === 'Non précisé';

// La cohorte : le verdict depuis l'ouverture (mêmes chiffres que le détail du canal dans la vue d'ensemble), quatre
// chiffres, puis le chemin du visiteur à la vente, chaque étape rapportée à la précédente.
function CohortCard({ c, profit }) {
  const life = c.lifetime || {};
  const p = c.profile;
  const sales = profit?.net ?? life.sales;
  const steps = [
    ['Visiteurs de la landing', c.visitors],
    ['Inscrits', c.registrants],
    ['Lien du live cliqué', c.live_link_clicks],
    ['R1 pris', p?.r1],
    ['R2 pris', p?.r2],
    ['Ventes', sales],
  ];
  const top = Math.max(1, ...steps.map(([, v]) => v || 0));
  return (
    <Box title={c.label} Icon={Presentation} className="cp-wb-cohort"
      aside={(
        <div className="cp-wb-tags">
          {c.targeting?.broad && <span className="cp-pill is-broad">Broad</span>}
          {c.live && <span className="cp-pill">Live le {liveDay(c.live)}</span>}
        </div>
      )}>
      {profit && (
        <div className={`cp-wb-verdict${profit.margin_eur >= 0 ? '' : ' is-loss'}`}>
          <div className="cp-wb-verdict-main">
            <span className="cp-wb-verdict-label">{profit.margin_eur >= 0 ? 'Rentable' : 'Pas rentable'} depuis l'ouverture</span>
            <span className="cp-wb-verdict-big fst-num">{signed(profit.margin_eur)}</span>
            <span className="cp-wb-verdict-sub fst-num">{profit.ratio == null ? '–' : decimal(profit.ratio)} € d'ARR pour 1 € dépensé</span>
          </div>
          <div className="cp-wb-verdict-lines fst-num">
            <div><span>ARR signé</span><b>{euros(profit.arr_eur)}</b></div>
            <div><span>Coûts</span><b>{euros(profit.cost_eur)}</b></div>
          </div>
        </div>
      )}
      <div className="cp-hero-facts cp-wb-facts">
        <Mini label="Ventes" value={sales ?? '–'} sub={profit ? `${profit.net_month} ce mois-ci` : null} />
        <Mini label="Budget Meta" value={euros(life.spend_eur ?? c.spend_eur)} />
        <Mini label="Coût par inscrit" value={c.cost_per_registrant_eur ? eur(c.cost_per_registrant_eur, 2) : '–'} />
        <Mini label="Coût par vente" value={life.cac_eur ? euros(life.cac_eur) : '–'} />
      </div>
      <div className="cp-wb-funnel">
        {steps.map(([label, v], i) => (
          <div key={label} className={`cp-wb-step${i === steps.length - 1 ? ' is-last' : ''}`}>
            <span className="cp-wb-step-label">{label}</span>
            <span className="cp-wb-step-track"><i style={{ width: `${v ? Math.max(1.5, (v / top) * 100) : 0}%` }} /></span>
            <b className="fst-num">{v == null ? '–' : count(v)}</b>
            <span className="cp-wb-step-rate fst-num">{i > 0 ? rate(v, steps[i - 1][1]) || '' : ''}</span>
          </div>
        ))}
      </div>
      {(c.email_open_pct != null || c.unsubscribed != null) && (
        <div className="cp-wb-foot fst-num">
          {c.email_open_pct != null && <span>E-mails ouverts <b>{pct1(Math.round(c.email_open_pct * 10) / 10)}</b></span>}
          {c.unsubscribed != null && <span>Désinscrits <b>{count(c.unsubscribed)}</b></span>}
        </div>
      )}
    </Box>
  );
}

const PHASE_COLOR = {
  'Pré-webinaire': acquisitionColor('webinar_pre'), 'Pendant le live': acquisitionColor('webinar_live'),
  'Post-webinaire': acquisitionColor('webinar_post'), "Rappel d'un webinaire passé": acquisitionColor('webinar_recall'),
};

// Les ventes webinaire signées dans le mois, toutes cohortes : combien, de quelle cohorte, à quel moment du parcours.
function MonthCard({ month, total, parts, phases, via }) {
  const sold = parts.filter((x) => x.net);
  const max = Math.max(1, ...sold.map((x) => x.net));
  const phaseTotal = phases.reduce((t, x) => t + x.sales, 0);
  return (
    <Box title={`Ventes webinaire de ${monthName(month)}`} Icon={Trophy} tone="web">
      <div className="cp-big fst-num is-web">
        <Num value={total.net || 0} format={whole} duration={800} /><span className="cp-big-unit">{(total.net || 0) > 1 ? 'ventes' : 'vente'}</span>
      </div>
      <div className="cp-tiles cp-wb-tiles">
        <Mini label="ARR signé" value={euros(total.arr_eur)} />
        <Mini label="Coût par vente" value={total.cac_eur ? euros(total.cac_eur) : '–'} />
        <Mini label={`Dépensé en ${monthName(month)}`} value={total.ads_spend_eur == null ? '–' : eur2(total.ads_spend_eur)} />
        <Mini label="RDV de la vente posé par" value={`${via.setter} setter · ${via.link} lien`} />
      </div>
      {sold.length > 0 && (
        <div className="cp-wb-group">
          <span className="cp-wb-head">Par cohorte</span>
          {sold.map((x) => (
            <div key={x.key} className="cp-wb-row fst-num">
              <span className="cp-wb-row-name">{x.label}</span>
              <span className="cp-wb-row-track"><i style={{ width: `${(x.net / max) * 100}%` }} /></span>
              <b>{x.net}</b>
            </div>
          ))}
        </div>
      )}
      {phaseTotal > 0 && (
        <div className="cp-wb-group">
          <span className="cp-wb-head">Moment de la signature</span>
          <div className="cp-stack" aria-hidden="true">
            {phases.map((x) => <i key={x.phase} style={{ flexGrow: x.sales, background: PHASE_COLOR[x.phase] || acquisitionColor('webinar') }} />)}
          </div>
          <div className="cp-wb-legend fst-num">
            {phases.map((x) => (
              <span key={x.phase}><span className="cp-dot" style={{ background: PHASE_COLOR[x.phase] || acquisitionColor('webinar') }} />{x.phase}<b>{x.sales}</b></span>
            ))}
          </div>
        </div>
      )}
    </Box>
  );
}

const SEGMENTS = [{ key: 'sectors', label: 'Secteur' }, { key: 'sizes', label: 'Salariés' }, { key: 'revenues', label: 'CA déclaré' }];

// Qui s'inscrit à la cohorte, et quel segment prend rendez-vous.
function WhoCard({ p }) {
  const [seg, setSeg] = useState('sectors');
  const rows = p[seg] || [];
  const known = rows.filter((r) => !isUnknown(r));
  const shown = [...(seg === 'sectors' ? known.slice(0, 10) : known), ...rows.filter(isUnknown)];
  const max = Math.max(1, ...known.map((r) => r.registrants));
  return (
    <Box title="Qui s'inscrit" Icon={Users} className="cp-wb-who"
      aside={<Segmented small value={seg} onChange={setSeg} label="Découpage" options={SEGMENTS} />}>
      <div className="cp-wb-seg" title={seg === 'sectors' ? `Secteur trouvé au registre des entreprises pour ${p.sector_known} inscrits sur ${p.registrants}` : undefined}>
        <div className="cp-wb-seg-row is-head"><span /><span /><span>Inscrits</span><span>R1 pris</span><span>R2 pris</span></div>
        {shown.map((r) => (
          <div key={r.label} className={`cp-wb-seg-row fst-num${isUnknown(r) ? ' is-muted' : ''}`}>
            <span className="cp-wb-seg-name">{r.label}</span>
            <span className="cp-wb-seg-track"><i style={{ width: `${Math.min(100, (r.registrants / max) * 100)}%` }} /></span>
            <b>{r.registrants}</b>
            <span>{r.r1 || '–'}{r.r1 ? <small> · {pct1(r.r1_pct)}</small> : null}</span>
            <span>{r.r2 || '–'}</span>
          </div>
        ))}
      </div>
    </Box>
  );
}

// Présence aux RDV du canal webinaire (R1 et R2 dont la date tombe dans le mois), et le closing des R2 honorés.
function PresenceWebinar({ row }) {
  const closing = row.r2?.held ? Math.round(((row.sales || 0) / row.r2.held) * 1000) / 10 : null;
  return (
    <Box title="Présence aux RDV" Icon={CalendarCheck} className="cp-wb-presence">
      <div className="cp-closing">
        <div className="cp-closing-main">
          <span className="cp-closing-label">Closing des R2 honorés</span>
          <span className="cp-closing-big fst-num">{pct1(closing)}</span>
        </div>
        <div className="cp-closing-facts">
          <Mini label="Ventes" value={row.sales ?? '–'} />
          <Mini label="R2 honorés" value={row.r2.held} />
        </div>
      </div>
      <div className="cp-rdv-pair">
        <RdvBlock title={`R1 · ${count(row.r1.total)} RDV`} b={row.r1} />
        <RdvBlock title={`R2 · ${count(row.r2.total)} RDV`} b={row.r2} />
      </div>
    </Box>
  );
}

// Toutes les cohortes qui ont vendu ou dépensé dans le mois, chacune jugée depuis son ouverture.
function CohortsCard({ month, rows }) {
  return (
    <Box title="Cohortes" Icon={Layers} className="cp-wb-cohorts">
      <div className="cp-wb-table" role="table">
        <div className="cp-wb-tr is-head" role="row">
          <span>Cohorte</span><span>Ventes en {monthName(month)}</span><span>Depuis l'ouverture</span><span>ARR</span>
          <span>Budget Meta</span><span>Coûts</span><span>Marge</span><span>ARR pour 1 €</span>
        </div>
        {rows.map((r) => (
          <div key={r.key} className="cp-wb-tr fst-num" role="row">
            <span className="cp-wb-td-name">{r.label}</span>
            <span>{r.net_month ?? 0}</span>
            <span>{r.net}</span>
            <span>{euros(r.arr_eur)}</span>
            <span>{r.costs?.ads == null ? '–' : euros(r.costs.ads)}</span>
            <span>{euros(r.cost_eur)}</span>
            <b className={r.margin_eur >= 0 ? 'is-gain' : 'is-loss'}>{signed(r.margin_eur)}</b>
            <span>{r.ratio == null ? '–' : `${decimal(r.ratio)} €`}</span>
          </div>
        ))}
      </div>
    </Box>
  );
}

export default function WebinarTab({ d, month, stale }) {
  const audit = d.webinar_audit || {};
  const cohorts = d.profit?.webinar?.cohorts || [];
  const current = [...(audit.current || [])].sort((a, b) => String(b.live || '').localeCompare(String(a.live || '')));
  const c = current[0];
  const total = audit.total || {};
  const parts = d.webinar || [];
  const rdv = (d.rdv?.channels || []).find((x) => x.key === 'webinar');
  if (!c && !parts.length) return <div className="cp-soon">Aucun webinaire en {monthName(month)}.</div>;
  return (
    <div className={`cp-grid${stale ? ' is-stale' : ''}`}>
      {c && <CohortCard c={c} profit={cohorts.find((x) => x.key === c.key)} />}
      <MonthCard month={month} total={total} parts={parts} phases={audit.phases || []} via={audit.via || { setter: 0, link: 0 }} />
      {c?.profile && <WhoCard p={c.profile} />}
      {rdv && <PresenceWebinar row={rdv} />}
      {cohorts.length > 0 && <CohortsCard month={month} rows={cohorts} />}
    </div>
  );
}
