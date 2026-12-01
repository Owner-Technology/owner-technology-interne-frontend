// Tableau de bord du CEO (premier jet, 01/12/2026) : une page, sans onglets, avec ce qu'on demande chaque mois. Les
// ventes, les ads Meta et leur closing (leads du mois et des mois d'avant), l'entonnoir, le webinaire, les meilleurs
// vendeurs de chaque semaine et la paie des setters. Le serveur compte (/api/v1/lead-statistics/cockpit), la page montre.
// Style Owner (kit Finance) ; les canaux en étiquettes « ticket » aux couleurs des canaux d'acquisition.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, Briefcase, Crown, Gift, Globe, Handshake, Medal, Megaphone, Phone, PhoneOutgoing,
  Presentation, Trophy, Users, UtensilsCrossed, HardHat, Ambulance, Baby, Pill, Truck, HandHeart, Laptop, Building2, KeyRound, Store,
  Shapes,
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Avatar, Num, Page, Reveal } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur, plural } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { acquisitionColor, acquisitionFamily } from '../../utils/acquisitionColors.js';
import { parisToday } from '../../utils/parisDates.js';
import './cockpit.css';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthName = (m) => MONTHS[Number(m.slice(5, 7)) - 1];
const monthLabel = (m) => `${monthName(m)} ${m.slice(0, 4)}`;
const euros = (n) => (n == null ? '–' : eur(Math.round(n)));
const pct1 = (n) => (n == null ? '–' : `${String(n).replace('.', ',')} %`);
const whole = (n) => count(Math.round(n || 0));
const dayMonth = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// Prénom et initiale du nom (« Alexandre B. ») : deux Alexandre restent distincts.
const first = (name) => { const [a, ...rest] = (name || '').split(' '); return rest.length ? `${a} ${rest[rest.length - 1][0].toUpperCase()}.` : a; };

const CHANNEL_ICON = {
  meta_ads: Megaphone, cold_call: Phone, webinar: Presentation, setters: PhoneOutgoing, organic: Globe, partners: Handshake,
  referral: Gift, linkedin: Briefcase,
};
const CHANNEL_KEY = { setters: 'ccs', organic: 'web' };   // clés du board → palette commune
// Les setters vendent aussi dans le webinaire : leur canal à eux, c'est le cold call des setters.
const CHANNEL_LABEL = { setters: 'Cold call setter' };

function shiftMonth(m, by) {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthRange(m, today) {
  const last = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
  const to = `${m}-${String(last).padStart(2, '0')}`;
  return { from: `${m}-01`, to: to > today ? today : to };
}

function useCockpit(range) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const latest = useRef(0);
  const load = useCallback(() => {
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    apiClient.get(`/api/v1/lead-statistics/cockpit?date_from=${range.from}&date_to=${range.to}`)
      .then((data) => { if (id === latest.current) setState({ data, loading: false, error: '' }); })
      .catch((e) => { if (id === latest.current) setState((s) => ({ ...s, loading: false, error: e?.data?.detail || 'Chiffres indisponibles.' })); });
  }, [range.from, range.to]);
  useEffect(load, [load]);
  return state;
}

// Étiquette « ticket » d'un canal : le bloc du picto et le bloc du nom, de la même couleur, séparés par une encoche.
function Ticket({ channel, label, small = false }) {
  const key = CHANNEL_KEY[channel] || channel;
  const family = acquisitionFamily(key);
  const Icon = CHANNEL_ICON[channel] || Users;
  const style = { '--tk-bg': acquisitionColor(key), '--tk-ink': family.ink };
  return (
    <span className={`cp-ticket${small ? ' is-small' : ''}`} style={style}>
      <span className="cp-ticket-icon"><Icon size={small ? 13 : 15} strokeWidth={2.2} /></span>
      <span className="cp-ticket-label">{CHANNEL_LABEL[channel] || label}</span>
    </span>
  );
}

const Box = ({ title, Icon, aside, tone, className = '', children }) => (
  <Reveal className={`cp-box${tone ? ` is-${tone}` : ''} ${className}`}>
    <header className="cp-box-head">
      <span className="cp-box-title">{Icon && <span className="cp-box-icon"><Icon size={16} strokeWidth={2} /></span>}{title}</span>
      {aside}
    </header>
    {children}
  </Reveal>
);

const Mini = ({ label, value, sub }) => (
  <div className="cp-mini">
    <span className="cp-mini-label">{label}</span>
    <span className="cp-mini-value fst-num">{value}</span>
    {sub && <span className="cp-mini-sub">{sub}</span>}
  </div>
);

function SalesHero({ d, month }) {
  const s = d.sales;
  const total = d.channels.reduce((a, c) => a + (c.net || 0), 0) || 1;
  return (
    <Box title={`Ventes de ${monthName(month)}`} Icon={Trophy} className="cp-hero">
      <div className="cp-big fst-num"><Num value={s.net ?? s.count} format={whole} duration={900} /><span className="cp-big-unit">ventes</span></div>
      <div className="cp-hero-facts">
        <Mini label="CA signé" value={euros(s.revenue_eur)} />
        <Mini label="ARR Owner" value={euros(s.arr_eur)} />
        <Mini label="Encaissé" value={euros(s.cash_eur)} />
      </div>
      <div className="cp-stack" aria-hidden="true">
        {d.channels.filter((c) => c.net).map((c) => (
          <i key={c.key} style={{ flexGrow: c.net, background: acquisitionColor(CHANNEL_KEY[c.key] || c.key) }} />
        ))}
      </div>
      <div className="cp-channels">
        {d.channels.map((c) => (
          <div key={c.key} className="cp-channel">
            <Ticket channel={c.key} label={c.label} small />
            <span className="cp-channel-n fst-num"><b>{plural(c.net || 0, 'vente')}</b><small>{c.leads ? `${count(c.leads)} leads` : ''}</small></span>
            <span className="cp-channel-share fst-num">{Math.round(((c.net || 0) / total) * 100)} %</span>
          </div>
        ))}
      </div>
    </Box>
  );
}

// Un picto par secteur (taxonomie Owner, la même que les préférences des sales).
const SECTOR_ICON = {
  restauration: UtensilsCrossed, btp: HardHat, ambulance: Ambulance, micro_creche: Baby, pharmacie: Pill, transport: Truck,
  service_personne: HandHeart, esn: Laptop, immobilier: Building2, marchand_biens: KeyRound, commerce_artisanat: Store,
};

const SECTOR_SHORT = { commerce_artisanat: 'Commerce', service_personne: 'Aide à domicile', esn: 'ESN', marchand_biens: 'Marchands' };

// Les secteurs des leads du mois : les trois qui arrivent le plus, et celui qui vend le mieux (pas toujours le même).
function AdsSectors({ s }) {
  if (!s || !s.top.length) return null;
  const BestIcon = SECTOR_ICON[s.best?.key] || Shapes;
  return (
    <div className="cp-sectors">
      <div className="cp-sector-top">
        {s.top.map((x) => {
          const Icon = SECTOR_ICON[x.key] || Shapes;
          return (
            <span key={x.key} className="cp-sector" title={`${x.leads} leads, ${pct1(x.share_pct)} des leads du mois`}>
              <span className="cp-sector-icon"><Icon size={15} strokeWidth={1.9} /></span>
              <span className="cp-sector-name">{SECTOR_SHORT[x.key] || x.label}</span>
              <b className="fst-num">{x.leads}</b>
            </span>
          );
        })}
      </div>
      {s.best && (
        <div className="cp-sector-best" title={`${s.best.sales} ventes sur ${s.best.leads} leads reçus sur la période de rentabilité ; broad sans secteur : ${pct1(s.broad?.closing_pct)}`}>
          <span className="cp-sector-icon is-best"><BestIcon size={15} strokeWidth={1.9} /></span>
          <span className="cp-sector-best-text">Le plus performant <b>{SECTOR_SHORT[s.best.key] || s.best.label}</b></span>
          <span className="cp-sector-best-n fst-num"><b>{pct1(s.best.closing_pct)}</b> · {plural(s.best.sales, 'vente')}</span>
        </div>
      )}
    </div>
  );
}

function AdsCard({ ads, month }) {
  const months = ads.by_month || [];
  const max = Math.max(1, ...months.map((m) => m.sales));
  const intake = ads.intake || {};
  const reasons = [
    intake.small_revenue ? `${intake.small_revenue} CA sous 100 000 €` : null,
    intake.duplicate ? plural(intake.duplicate, 'doublon') : null,
    intake.other ? `${intake.other} autres` : null,
  ].filter(Boolean).join(' · ');
  const last = ads.window?.months?.[ads.window.months.length - 1];
  return (
    <Box title="Ads Meta" Icon={Megaphone} tone="ads" aside={<span className="cp-pill">hors webinaire</span>}>
      <div className="cp-big is-ink fst-num"><Num value={ads.leads} format={whole} duration={900} /><span className="cp-big-unit">leads reçus en {monthName(month)}</span></div>
      <div className="cp-split" aria-hidden="true">
        <i style={{ flexGrow: intake.assigned || 0 }} />
        <i className="is-off" style={{ flexGrow: intake.not_assigned || 0 }} />
      </div>
      <div className="cp-tiles">
        <Mini label="Affectés à un sales" value={count(intake.assigned || 0)} />
        <Mini label="Non affectés" value={count(intake.not_assigned || 0)} sub={reasons} />
        <Mini label="Coût par lead" value={ads.cpl_eur == null ? '–' : eur(ads.cpl_eur, 2)} />
        <Mini label="Budget" value={euros(ads.spend_eur)} />
      </div>
      <AdsSectors s={ads.sectors} />
      <div className="cp-ads-return">
        <div className="cp-ads-return-head">
          <span>Rentabilité, leads de {monthName(last)} à {monthName(month)}</span>
          <b className="fst-num">{plural(ads.window?.sales || 0, 'vente')} · {pct1(ads.closing_pct)}</b>
        </div>
        {months.map((m) => (
          <div key={m.month} className="cp-month-row">
            <span className="cp-month-name">{monthName(m.month)}</span>
            <span className="cp-month-track"><i style={{ width: `${(m.sales / max) * 100}%` }} data-now={m.month === month || undefined} /></span>
            <b className="fst-num">{m.sales}</b>
          </div>
        ))}
      </div>
    </Box>
  );
}

// Présence aux RDV du mois (R1 et R2 dont la date tombe dans le mois), tous canaux ou un canal choisi.
const RDV_PARTS = [
  ['held', 'Honorés', '#4cc96f'], ['no_show', 'Absents', '#f0a3a0'], ['cancelled', 'Annulés', '#d8d3cb'],
  ['to_reschedule', 'À reprogrammer', '#e8e2d8'], ['to_qualify', 'À qualifier', '#f3dc8c'], ['upcoming', 'À venir', '#c7bce4'],
];

function RdvBlock({ title, b }) {
  const parts = RDV_PARTS.filter(([k]) => b[k]);
  return (
    <div className="cp-rdv">
      <span className="cp-rdv-title">{title}</span>
      <div className="cp-rdv-big fst-num">{pct1(b.presence_pct)}<span className="cp-big-unit">de présence</span></div>
      <div className="cp-rdv-bar" aria-hidden="true">
        {parts.map(([k, , color]) => <i key={k} style={{ flexGrow: b[k], background: color }} />)}
      </div>
      <div className="cp-rdv-legend">
        {parts.map(([k, label, color]) => (
          <span key={k}><span className="cp-dot" style={{ background: color }} />{label}<b className="fst-num">{b[k]}</b></span>
        ))}
      </div>
    </div>
  );
}

function PresenceCard({ rdv }) {
  const [pick, setPick] = useState('all');
  const row = pick === 'all' ? { ...rdv.total, label: 'Tous les canaux' } : rdv.channels.find((c) => c.key === pick) || rdv.total;
  const closing = row.r2?.held ? Math.round(((row.sales || 0) / row.r2.held) * 1000) / 10 : null;
  return (
    <Box title="Présence aux RDV" Icon={CalendarCheck} className="cp-presence">
      <div className="cp-filter" role="group" aria-label="Canal">
        <button type="button" className="cp-chip" aria-pressed={pick === 'all'} onClick={() => setPick('all')}>Tous</button>
        {rdv.channels.map((c) => (
          <button key={c.key} type="button" className="cp-chip is-ticket" aria-pressed={pick === c.key} onClick={() => setPick(c.key)}>
            <Ticket channel={c.key} label={c.label} small />
          </button>
        ))}
      </div>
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

// Webinaire (01/12) : peu de chiffres à l'écran, les bons. Le mois en un bloc, la cohorte en un entonnoir, qui
// s'inscrit en trois secteurs ; le reste dans « Détail », un tableau à la fois.
const times = (n) => (n == null ? '–' : `× ${String(n).replace('.', ',')}`);
const KV = ({ label, value }) => <div className="cp-kv"><span>{label}</span><b className="fst-num">{value}</b></div>;
const share = (a, b) => (a != null && b ? `${Math.round((a / b) * 100)} %` : null);

function SegmentTable({ rows }) {
  const known = rows.filter((r) => r.label !== 'Non précisé');
  const unknown = rows.find((r) => r.label === 'Non précisé');
  const max = Math.max(1, ...known.map((r) => r.registrants));
  return (
    <div className="cp-seg">
      <div className="cp-seg-row is-head"><span /><span /><span>Inscrits</span><span>RDV pris</span><span>Ventes</span></div>
      {[...known, ...(unknown ? [unknown] : [])].map((r) => (
        <div key={r.label} className={`cp-seg-row${r === unknown ? ' is-muted' : ''}`}>
          <span className="cp-seg-name">{r.label}</span>
          <span className="cp-seg-track"><i style={{ width: `${Math.min(100, (r.registrants / max) * 100)}%` }} /></span>
          <b className="fst-num">{r.registrants}</b>
          <span className="fst-num">{r.r1 || '–'}<small>{r.r1 ? ` · ${share(r.r1, r.registrants)}` : ''}</small></span>
          <span className={`fst-num${r.sales ? ' is-sold' : ''}`}>{r.sales || '–'}</span>
        </div>
      ))}
    </div>
  );
}

const DETAIL_TABS = [['sectors', 'Secteurs'], ['sizes', 'Salariés'], ['revenues', 'CA déclaré'], ['money', 'Coûts'], ['phases', 'Phases']];

function WebinarCard({ audit, month }) {
  const [tab, setTab] = useState(null);
  const t = audit.total || {};
  const c = audit.current[0];
  const p = c?.profile;
  const top = (p?.sectors || []).filter((r) => r.label !== 'Non précisé').slice(0, 3);
  const topMax = Math.max(1, ...top.map((r) => r.registrants));
  const mainSize = (p?.sizes || []).filter((r) => r.label !== 'Non précisé').sort((x, y) => y.registrants - x.registrants)[0];
  const mainRevenue = (p?.revenues || []).filter((r) => r.label !== 'Non précisé').sort((x, y) => y.registrants - x.registrants)[0];
  return (
    <Box title="Webinaire" Icon={Presentation} className="cp-webcard"
      aside={c?.targeting?.broad ? <span className="cp-pill is-broad">Broad</span> : null}>
      <div className="cp-web-main">
        <div className="cp-web-total">
          <span className="cp-closing-label">Ventes webinaire de {monthName(month)}</span>
          <span className="cp-closing-big fst-num">{t.net ?? 0}</span>
          <span className="cp-web-total-sub fst-num">{euros(t.arr_eur)} · {t.cac_eur ? euros(t.cac_eur) : '–'} par vente</span>
        </div>
        {c && (
          <div className="cp-web-cohort">
            <div className="cp-web-cohort-head">
              <span className="cp-web-title">{c.label}</span>
              <span className="cp-web-roi fst-num">Rentabilité <b>{times(c.roi)}</b></span>
            </div>
            <div className="cp-steps">
              {[['Inscrits', c.registrants, null], ['R1 posés', c.r1, share(c.r1, c.registrants)],
                ['R2 posés', c.r2, share(c.r2, c.r1)], ['Ventes', c.sales, share(c.sales, c.r2)]].map(([label, v, rate], i) => (
                <div key={label} className={`cp-step${i === 3 ? ' is-last' : ''}`}>
                  <span className="cp-step-label">{label}</span>
                  <span className="cp-step-value fst-num">{v ?? '–'}</span>
                  <span className="cp-step-rate fst-num">{rate || '\u00a0'}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {p && (
          <div className="cp-web-who">
            <span className="cp-web-head">Qui s'inscrit</span>
            {top.map((r) => (
              <div key={r.label} className="cp-who-row">
                <span className="cp-seg-name">{r.label}</span>
                <span className="cp-seg-track"><i style={{ width: `${(r.registrants / topMax) * 100}%` }} /></span>
                <b className="fst-num">{r.registrants}</b>
              </div>
            ))}
            <span className="cp-who-foot">Surtout {mainSize?.label} salariés · CA {mainRevenue?.label}</span>
          </div>
        )}
      </div>
      <div className="cp-detail">
        <div className="cp-filter" role="tablist" aria-label="Détail du webinaire">
          <span className="cp-detail-label">Détail</span>
          {DETAIL_TABS.filter(([k]) => p || ['money', 'phases'].includes(k)).map(([k, label]) => (
            <button key={k} type="button" className="cp-chip" aria-pressed={tab === k} onClick={() => setTab(tab === k ? null : k)}>{label}</button>
          ))}
        </div>
        {tab && p && ['sectors', 'sizes', 'revenues'].includes(tab) && <SegmentTable rows={p[tab]} />}
        {tab === 'sectors' && p && <p className="cp-seg-note">Secteur trouvé au registre des entreprises pour {p.sector_known} inscrits sur {p.registrants}.</p>}
        {tab === 'money' && c && (
          <div className="cp-detail-kv">
            <KV label="Budget ads" value={euros(c.spend_eur)} />
            <KV label="Coût par inscrit" value={c.cost_per_registrant_eur ? eur(c.cost_per_registrant_eur, 2) : '–'} />
            <KV label="Coût par vente (ads + commissions)" value={c.cac_eur ? euros(c.cac_eur) : '–'} />
            <KV label="CA de la cohorte · marge" value={`${euros(c.arr_eur)} · ${pct1(c.margin_pct)}`} />
            <KV label="Depuis l'ouverture" value={`${plural(c.lifetime.sales ?? 0, 'vente')} · ${times(c.lifetime.roi)}`} />
            <KV label="Visiteurs · inscrits" value={`${count(c.visitors || 0)} · ${pct1(c.landing_conversion_pct)}`} />
            <KV label="Lien du live cliqué" value={c.live_link_clicks != null ? `${count(c.live_link_clicks)} · ${pct1(c.live_link_pct)}` : '–'} />
            <KV label="E-mails ouverts" value={pct1(c.email_open_pct)} />
          </div>
        )}
        {tab === 'phases' && (
          <div className="cp-detail-kv">
            {audit.phases.map((x) => <KV key={x.phase} label={x.phase} value={x.sales} />)}
            <KV label="RDV posé par un setter · par le lien" value={`${audit.via.setter} · ${audit.via.link}`} />
            {audit.older.map((o) => <KV key={o.key} label={`${o.label}, ventes du mois`} value={`${o.net} · ${euros(o.arr_eur)}`} />)}
          </div>
        )}
      </div>
    </Box>
  );
}

function WeeksCard({ weeks }) {
  return (
    <Box title="Meilleurs vendeurs de la semaine" Icon={Crown} className="cp-wide">
      <div className="cp-weeks">
        {weeks.weeks.map((w) => (
          <div key={w.from} className="cp-week">
            <span className="cp-week-dates fst-num">{dayMonth(w.from)} – {dayMonth(w.to)}<small>{plural(w.sales || 0, 'vente')}</small></span>
            <div className="cp-week-seats">
              {w.first.map((p) => <span key={p.name} className="cp-seat is-first"><Medal size={13} />{first(p.name)}<b className="fst-num">{p.sales}</b><em className="fst-num">{euros(w.prizes[p.name])}</em></span>)}
              {w.first.length === 1 && w.second.map((p) => <span key={p.name} className="cp-seat"><span className="cp-seat-two">2</span>{first(p.name)}<b className="fst-num">{p.sales}</b>{w.prizes[p.name] ? <em className="fst-num">{euros(w.prizes[p.name])}</em> : null}</span>)}
            </div>
          </div>
        ))}
      </div>
      <div className="cp-prizes">
        <span className="cp-prize is-total">Primes du mois<b className="fst-num">{euros(weeks.prizes.reduce((a, p) => a + p.amount, 0))}</b></span>
        {weeks.prizes.map((p) => (
          <span key={p.name} className="cp-prize"><Avatar name={p.name} size={22} />{first(p.name)}<b className="fst-num">{euros(p.amount)}</b></span>
        ))}
      </div>
    </Box>
  );
}

function SettersCard({ s }) {
  const people = s.people.filter((p) => p.held || p.sales);
  const total = people.reduce((a, p) => a + p.prize_eur, 0);
  return (
    <Box title="Paie des setters" Icon={PhoneOutgoing} aside={<span className="cp-pill fst-num">{euros(total)}</span>}>
      <div className="cp-table">
        <div className="cp-tr is-head"><span>Setter</span><span>RDV honorés</span><span>Prime RDV</span><span>Ventes</span></div>
        {people.map((p) => (
          <div key={p.name} className="cp-tr">
            <span className="cp-who"><Avatar name={p.name} size={24} />{first(p.name)}</span>
            <span className="fst-num">{p.held}</span>
            <b className="fst-num">{euros(p.prize_eur)}</b>
            <span className="fst-num">{p.sales || '–'}</span>
          </div>
        ))}
      </div>
      <div className="cp-total-tiles">
        <Mini label="RDV honorés" value={people.reduce((a, p) => a + p.held, 0)} />
        <Mini label="Primes RDV" value={euros(total)} />
        <Mini label="Ventes passées" value={s.setting_sales ?? '–'} />
      </div>
    </Box>
  );
}

function SellersCard({ people }) {
  const max = Math.max(1, ...people.map((p) => p.sales));
  return (
    <Box title="Classement du mois" Icon={Trophy}>
      <div className="cp-sellers">
        {people.slice(0, 10).map((p, i) => (
          <div key={p.name} className="cp-seller">
            <span className="cp-rank fst-num">{i + 1}</span>
            <span className="cp-who"><Avatar name={p.name} size={24} />{first(p.name)}</span>
            <span className="cp-seller-track"><i style={{ width: `${(p.sales / max) * 100}%` }} /></span>
            <b className="fst-num">{p.sales}</b>
            <small className="fst-num">{euros(p.revenue_eur)}</small>
          </div>
        ))}
      </div>
    </Box>
  );
}

export default function CeoCockpit() {
  const today = parisToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const range = useMemo(() => monthRange(month, today), [month, today]);
  const { data: d, loading, error } = useCockpit(range);
  const isCurrent = month === today.slice(0, 7);

  return (
    <Page title="Tableau de bord"
      actions={(
        <div className="cp-month-pick">
          <button type="button" className="cp-round" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Mois précédent"><ChevronLeft size={16} /></button>
          <span className="cp-month-now">{monthLabel(month)}{isCurrent ? ' · en cours' : ''}</span>
          <button type="button" className="cp-round" disabled={isCurrent} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Mois suivant"><ChevronRight size={16} /></button>
        </div>
      )}>
      {error && <div className="cp-error">{error}</div>}
      {!d && loading && <div className="cp-loading">Chargement des chiffres de {monthLabel(month)}…</div>}
      {d && (
        <div className={`cp-grid${loading ? ' is-stale' : ''}`}>
          <SalesHero d={d} month={month} />
          <AdsCard ads={d.ads} month={month} />
          <PresenceCard rdv={d.rdv} />
          <SettersCard s={d.setters} />
          <WebinarCard audit={d.webinar_audit} month={month} />
          <WeeksCard weeks={d.weeks} />
          <SellersCard people={d.sales.people} />
        </div>
      )}
    </Page>
  );
}
