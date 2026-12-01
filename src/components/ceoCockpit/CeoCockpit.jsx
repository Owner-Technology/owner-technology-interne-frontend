// Tableau de bord du CEO (premier jet, 01/12/2026) : une page, sans onglets, avec ce qu'on demande chaque mois. Les
// ventes, les ads Meta et leur closing (leads du mois et des mois d'avant), l'entonnoir, le webinaire, les meilleurs
// vendeurs de chaque semaine et la paie des setters. Le serveur compte (/api/v1/lead-statistics/cockpit), la page montre.
// Style Owner (kit Finance) ; les canaux en étiquettes « ticket » aux couleurs des canaux d'acquisition.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Briefcase, Crown, Gift, Globe, Handshake, Medal, Megaphone, Phone, PhoneOutgoing,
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

// Ventes de chaque semaine du mois (lundi au dimanche) : la carte se remplit d'un graphique, pas de vide.
function WeekBars({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.sales || 0));
  return (
    <div className="cp-weekbars">
      {weeks.map((w) => (
        <div key={w.from} className="cp-weekbar">
          <b className="fst-num">{w.sales || 0}</b>
          <span className="cp-weekbar-col"><i style={{ height: `${Math.max(4, ((w.sales || 0) / max) * 100)}%` }} /></span>
          <small className="fst-num">{dayMonth(w.from)} – {dayMonth(w.to)}</small>
          <small className="fst-num is-muted">{euros(w.revenue_eur)}</small>
        </div>
      ))}
    </div>
  );
}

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
          <i key={c.key} style={{ flexGrow: c.net, background: acquisitionColor(CHANNEL_KEY[c.key] || c.key) }} title={`${c.label} · ${c.net}`} />
        ))}
      </div>
      <div className="cp-tickets">
        {d.channels.filter((c) => c.net).map((c) => (
          <span key={c.key} className="cp-ticket-row">
            <Ticket channel={c.key} label={c.label} small />
            <b className="fst-num">{c.net}</b><small className="fst-num">{Math.round((c.net / total) * 100)} %</small>
          </span>
        ))}
      </div>
      <div className="cp-sub-title">Ventes par semaine</div>
      <WeekBars weeks={d.weeks.weeks} />
    </Box>
  );
}

function AdsCard({ ads, month }) {
  const months = ads.by_month || [];
  const max = Math.max(1, ...months.map((m) => m.sales));
  return (
    <Box title="Ads Meta" Icon={Megaphone} tone="ads" aside={<span className="cp-pill">hors webinaire</span>}>
      <div className="cp-big is-ink fst-num">{pct1(ads.closing_pct)}<span className="cp-big-unit">de closing</span></div>
      <p className="cp-line fst-num">{ads.window?.sales} ventes sur {count(ads.leads || 0)} leads, sur 3 mois</p>
      <div className="cp-tiles">
        <Mini label={`Leads de ${monthName(month)} vendus`} value={ads.this_month} />
        <Mini label={`Leads de ${monthName(ads.window.months[1])} et ${monthName(ads.window.months[2])}`} value={ads.window.sales - ads.this_month}
          sub={ads.total > ads.window.sales ? `+ ${ads.total - ads.window.sales} plus anciens` : null} />
        <Mini label="Coût par lead" value={ads.cpl_eur == null ? '–' : eur(ads.cpl_eur, 2)} />
        <Mini label="Budget" value={euros(ads.spend_eur)} />
      </div>
      <div className="cp-months">
        {months.map((m) => (
          <div key={m.month} className="cp-month-row">
            <span className="cp-month-name">{monthName(m.month)}</span>
            <span className="cp-month-track"><i style={{ width: `${(m.sales / max) * 100}%` }} data-now={m.month === month || undefined} /></span>
            <b className="fst-num">{m.sales}</b>
          </div>
        ))}
      </div>
      <p className="cp-foot fst-num">Affectation {ads.by_origin?.affectation || 0} · Pool {ads.by_origin?.pool || 0}{ads.by_origin?.other ? ` · Autre ${ads.by_origin.other}` : ''}</p>
    </Box>
  );
}

function FunnelCard({ f }) {
  const steps = [['Leads', f.leads], ['R1', f.r1], ['R2', f.r2], ['Ventes', f.sales]];
  const top = Math.max(1, f.leads || 1);
  return (
    <Box title="Entonnoir" Icon={ArrowUpRight}>
      <div className="cp-funnel">
        {steps.map(([label, n], i) => {
          const before = i ? steps[i - 1][1] : null;
          return (
            <div key={label} className="cp-funnel-step">
              {before ? <span className="cp-funnel-rate fst-num">{pct1(Math.round(((n || 0) / before) * 1000) / 10)} passent</span> : null}
              <div className="cp-funnel-row">
                <span className="cp-funnel-label">{label}</span>
                <span className="cp-funnel-track"><i style={{ width: `${Math.max(2, ((n || 0) / top) * 100)}%` }} data-last={i === steps.length - 1 || undefined} /></span>
                <b className="fst-num">{count(n || 0)}</b>
              </div>
            </div>
          );
        })}
      </div>
      <div className="cp-ring-line">
        <Mini label="Closing des R2" value={pct1(f.r2_closing)} sub={`${f.sales} ventes pour ${f.r2} R2`} />
      </div>
    </Box>
  );
}

function ChannelsCard({ rows }) {
  const max = Math.max(1, ...rows.map((c) => c.net || 0));
  return (
    <Box title="Canaux" Icon={Handshake}>
      <div className="cp-channels">
        {rows.map((c) => (
          <div key={c.key} className="cp-channel">
            <Ticket channel={c.key} label={c.label} small />
            <span className="cp-channel-track"><i style={{ width: `${((c.net || 0) / max) * 100}%`, background: acquisitionColor(CHANNEL_KEY[c.key] || c.key) }} /></span>
            <span className="cp-channel-n fst-num"><b>{c.net || 0}</b><small>{c.leads ? `${count(c.leads)} leads` : ''}</small></span>
          </div>
        ))}
      </div>
    </Box>
  );
}

function WebinarCard({ rows }) {
  const shown = rows.filter((w) => w.net || w.leads);
  const sum = (k) => shown.reduce((a, w) => a + (w[k] || 0), 0);
  const spend = sum('ads_spend_eur');
  return (
    <Box title="Webinaire" Icon={Presentation}>
      <div className="cp-list">
        {shown.map((w) => (
          <div key={w.key} className="cp-list-row">
            <div className="cp-list-main">
              <b>{w.label}</b>
              <small className="fst-num">{w.leads ? `${count(w.leads)} inscrits · ` : ''}{w.r1 || 0} R1</small>
            </div>
            <div className="cp-list-side fst-num">
              <b>{plural(w.net || 0, 'vente')}</b>
              <small>{euros(w.arr_eur)}{w.cac_eur ? ` · ${euros(w.cac_eur)} / vente` : ''}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="cp-total-tiles">
        <Mini label="Ventes webinaire" value={sum('net')} />
        <Mini label="CA" value={euros(sum('arr_eur'))} />
        <Mini label="Coût par vente" value={sum('net') ? euros(spend / sum('net')) : '–'} />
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
      <div className="cp-sellers" style={{ gridTemplateRows: `repeat(${Math.ceil(Math.min(10, people.length) / 2)}, auto)` }}>
        {people.slice(0, 10).map((p, i) => (
          <div key={p.name} className="cp-seller">
            <span className="cp-rank fst-num">{i + 1}</span>
            <span className="cp-who"><Avatar name={p.name} size={24} />{p.name}</span>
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
          <FunnelCard f={d.funnel} />
          <ChannelsCard rows={d.channels} />
          <WebinarCard rows={d.webinar} />
          <WeeksCard weeks={d.weeks} />
          <SettersCard s={d.setters} />
          <SellersCard people={d.sales.people} />
        </div>
      )}
    </Page>
  );
}
