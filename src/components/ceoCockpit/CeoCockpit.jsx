// Tableau de bord du CEO (premier jet, 01/12/2026) : une page, sans onglets, avec ce qu'on demande chaque mois. Les
// ventes, les ads Meta et leur closing (leads du mois et des mois d'avant), l'entonnoir, le webinaire, les meilleurs
// vendeurs de chaque semaine et la paie des setters. Le serveur compte (/api/v1/lead-statistics/cockpit), la page montre.
// Style Owner (kit Finance) ; les canaux en étiquettes « ticket » aux couleurs des canaux d'acquisition.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, Briefcase, Crown, Gift, Globe, Handshake, Medal, Megaphone, Phone, PhoneOutgoing,
  Presentation, Trophy, Users,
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
      <span className="cp-ticket-label">{label}</span>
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

// Audit webinaire (premier jet, données d'abord) : ce que la cohorte du mois a coûté, attiré et rapporté ; les ventes
// du mois par phase et par prise de RDV ; ce que les anciennes cohortes vendent encore.
const times = (n) => (n == null ? '–' : `× ${String(n).replace('.', ',')}`);
const KV = ({ label, value }) => <div className="cp-kv"><span>{label}</span><b className="fst-num">{value}</b></div>;

// Un segment d'inscrits (secteur, effectif, CA) : combien, combien ont pris un RDV, combien ont signé.
function Segments({ title, rows, note, limit = 8 }) {
  const known = rows.filter((r) => r.label !== 'Non précisé');
  const unknown = rows.find((r) => r.label === 'Non précisé');
  const shown = known.slice(0, limit);
  const rest = known.slice(limit);
  const others = rest.length ? rest.reduce((a, r) => ({ label: `${rest.length} autres`, registrants: a.registrants + r.registrants, r1: a.r1 + r.r1, sales: a.sales + r.sales }),
    { registrants: 0, r1: 0, sales: 0 }) : null;
  const max = Math.max(1, ...known.map((r) => r.registrants));
  const line = (r, muted) => (
    <div key={r.label} className={`cp-seg-row${muted ? ' is-muted' : ''}`}>
      <span className="cp-seg-name">{r.label}</span>
      <span className="cp-seg-track"><i style={{ width: `${Math.min(100, (r.registrants / max) * 100)}%` }} /></span>
      <b className="fst-num">{r.registrants}</b>
      <span className="fst-num">{r.r1 || '–'}<small>{r.r1 ? ` ${Math.round((r.r1 / r.registrants) * 100)} %` : ''}</small></span>
      <span className={`fst-num${r.sales ? ' is-sold' : ''}`}>{r.sales || '–'}</span>
    </div>
  );
  return (
    <div className="cp-seg">
      <div className="cp-seg-row is-head"><span>{title}</span><span /><span>Inscrits</span><span>RDV pris</span><span>Ventes</span></div>
      {shown.map((r) => line(r))}
      {others && line(others, true)}
      {unknown && line(unknown, true)}
      {note && <p className="cp-seg-note">{note}</p>}
    </div>
  );
}

function FunnelStep({ label, value, rate, strong }) {
  return (
    <div className={`cp-step${strong ? ' is-strong' : ''}`}>
      <span className="cp-step-label">{label}</span>
      <span className="cp-step-value fst-num">{value ?? '–'}</span>
      {rate && <span className="cp-step-rate fst-num">{rate}</span>}
    </div>
  );
}

const ratio = (a, b) => (a != null && b ? `${String(Math.round((a / b) * 1000) / 10).replace('.', ',')} %` : null);

function WebinarCard({ audit, month }) {
  const t = audit.total || {};
  const c = audit.current[0];
  const p = c?.profile;
  const fromCohort = c?.sales || 0;
  return (
    <Box title="Webinaire" Icon={Presentation} className="cp-webcard"
      aside={c?.targeting?.broad ? <span className="cp-pill is-broad">Ciblage broad · {c.targeting.campaign}</span> : null}>
      <div className="cp-web-top">
        <div className="cp-web-total">
          <span className="cp-closing-label">Ventes webinaire de {monthName(month)}</span>
          <span className="cp-closing-big fst-num">{t.net ?? 0}<small>{euros(t.arr_eur)}</small></span>
          <div className="cp-web-total-facts">
            <Mini label="Coût par vente" value={t.cac_eur ? euros(t.cac_eur) : '–'} sub="ads + commissions" />
            <Mini label="Marge" value={pct1(t.margin_pct)} />
          </div>
          <span className="cp-web-total-split fst-num">
            {c ? `${fromCohort} du ${dayMonth(c.key.slice(-10))}` : ''}
            {audit.older.map((o) => ` · ${o.net} du ${o.label.replace('Webinaire du ', '')}`).join('')}
          </span>
        </div>
        {c && (
          <div className="cp-web-cohort">
            <div className="cp-web-cohort-head">
              <span className="cp-web-title">{c.label}</span>
              <span className="cp-web-roi fst-num">Rentabilité <b>{times(c.roi)}</b> · coût par vente <b>{c.cac_eur ? euros(c.cac_eur) : '–'}</b></span>
            </div>
            <div className="cp-steps">
              <FunnelStep label="Visiteurs" value={c.visitors != null ? count(c.visitors) : null} />
              <FunnelStep label="Inscrits" value={c.registrants != null ? count(c.registrants) : null} rate={ratio(c.registrants, c.visitors)} />
              <FunnelStep label="Lien du live cliqué" value={c.live_link_clicks} rate={ratio(c.live_link_clicks, c.registrants)} />
              <FunnelStep label="R1 posés" value={c.r1} rate={ratio(c.r1, c.registrants)} strong />
              <FunnelStep label="R2 posés" value={c.r2} rate={ratio(c.r2, c.r1)} strong />
              <FunnelStep label="Ventes" value={c.sales} rate={ratio(c.sales, c.r2)} strong />
            </div>
            <div className="cp-web-money">
              <KV label="Budget ads" value={euros(c.spend_eur)} />
              <KV label="Coût par inscrit" value={c.cost_per_registrant_eur ? eur(c.cost_per_registrant_eur, 2) : '–'} />
              <KV label="CA de la cohorte" value={euros(c.arr_eur)} />
              <KV label="Marge" value={pct1(c.margin_pct)} />
              <KV label="Depuis l'ouverture" value={`${plural(c.lifetime.sales ?? 0, 'vente')} · ${times(c.lifetime.roi)}`} />
              <KV label="E-mails ouverts" value={pct1(c.email_open_pct)} />
            </div>
          </div>
        )}
      </div>
      {p && (
        <div className="cp-web-who">
          <Segments title="Secteur" rows={p.sectors}
            note={`Secteur trouvé au registre des entreprises pour ${p.sector_known} inscrits sur ${p.registrants}.`} />
          <div className="cp-web-col">
            <Segments title="Salariés" rows={p.sizes} />
            <Segments title="CA déclaré" rows={p.revenues} />
          </div>
          <div className="cp-web-col is-spread">
            <div className="cp-web-group"><span className="cp-web-head">Ventes du mois par phase</span>
              {audit.phases.map((x) => <KV key={x.phase} label={x.phase} value={x.sales} />)}
            </div>
            <div className="cp-web-group"><span className="cp-web-head">Qui a posé le RDV</span>
              <KV label="Un setter" value={audit.via.setter} />
              <KV label="Le lien du webinaire" value={audit.via.link} />
            </div>
            <div className="cp-web-group"><span className="cp-web-head">Suivi des inscrits</span>
              <KV label="RDV pris" value={`${p.r1} sur ${p.registrants}`} />
              <KV label="Ventes" value={`${p.sales} sur ${fromCohort}`} />
            </div>
          </div>
        </div>
      )}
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
