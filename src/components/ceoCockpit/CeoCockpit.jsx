// Tableau de bord du CEO (premier jet, 01/12/2026) : une page, sans onglets, avec ce qu'on demande chaque mois. Les
// ventes, les ads Meta et leur closing (leads du mois et des mois d'avant), la présence aux RDV et la paie des
// setters. Le serveur compte (/api/v1/lead-statistics/cockpit), la page montre.
// Style Owner (kit Finance) ; les canaux en étiquettes « ticket » aux couleurs des canaux d'acquisition.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
  ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, Briefcase, Gift, Globe, Handshake, Megaphone, Phone, PhoneOutgoing,
  Presentation, Trophy, Users, UtensilsCrossed, HardHat, Ambulance, Baby, Pill, Truck, HandHeart, Laptop, Building2, KeyRound, Store,
  Shapes,
  TrendingUp, TrendingDown, ChevronRight as Chevron, X, Pencil, Wallet,
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { EASE } from '../perfSales/motion.jsx';
import { Num, Page, Segmented } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { count, eur, plural } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { acquisitionColor, acquisitionFamily } from '../../utils/acquisitionColors.js';
import { parisToday } from '../../utils/parisDates.js';
import { Box, Mini } from './parts.jsx';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { cockpitTheme } from '../../pages/MetaAds/theme.js';
import AdSwitch from './AdSwitch.jsx';
import './cockpit.css';

// La page Meta Ads, chargée seulement à l'ouverture de son onglet.
const MetaAds = lazy(() => import('../../pages/MetaAds/index.jsx'));

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthName = (m) => MONTHS[Number(m.slice(5, 7)) - 1];
const monthLabel = (m) => `${monthName(m)} ${m.slice(0, 4)}`;
const euros = (n) => (n == null ? '–' : eur(Math.round(n)));
const pct1 = (n) => (n == null ? '–' : `${String(n).replace('.', ',')} %`);
const whole = (n) => count(Math.round(n || 0));
const decimal = (n) => String(n).replace('.', ',');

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

// Chiffres par mois, gardés pour la session : revenir sur un mois déjà vu est immédiat, et l'écran ne montre jamais les
// chiffres d'un autre mois que celui choisi (un échec n'affiche pas l'ancien mois sous le nouveau titre).
const COCKPIT_CACHE = new Map();
function fetchCockpit(range) {
  const key = `${range.from}|${range.to}`;
  if (!COCKPIT_CACHE.has(key)) {
    const url = `/api/v1/lead-statistics/cockpit?date_from=${range.from}&date_to=${range.to}`;
    const p = apiClient.get(url).catch(() => apiClient.get(url)) // un second essai avant d'afficher une erreur
      .catch((e) => { COCKPIT_CACHE.delete(key); throw e; });
    COCKPIT_CACHE.set(key, p);
  }
  return COCKPIT_CACHE.get(key);
}

function useCockpit(range) {
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const key = `${range.from}|${range.to}`;
  useEffect(() => {
    let alive = true;
    fetchCockpit(range)
      .then((data) => { if (alive) setState({ key, data, error: '' }); })
      .catch((e) => { if (alive) setState({ key, data: null, error: e?.data?.detail || 'Chiffres indisponibles.' }); });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = state.key === key;
  return { data: current ? state.data : null, loading: !current, error: current ? state.error : '' };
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


// Rentable ou pas : seulement les canaux payants (Ads Meta, webinaires) ; les autres sont de l'organique.
function profitText(p) {
  if (!p) return null;
  return p.margin_eur >= 0 ? 'Rentable' : 'Pas rentable';
}

function ChannelTip({ c, p }) {
  return (
    <span className="cp-tip" role="presentation">
      {p ? (
        <>
          <b>{profitText(p)}</b> · {p.ratio == null ? '–' : decimal(p.ratio)} € d'ARR pour 1 € dépensé<br />
          <span>{euros(p.arr_eur)} d'ARR · {euros(p.cost_eur)} de coûts</span>
        </>
      ) : (
        <>
          <b>{plural(c.net || 0, 'vente')}</b> · {euros(c.arr_eur)} d'ARR<br />
          <span>{c.leads ? `${count(c.leads)} leads · ` : ''}cliquer pour le détail</span>
        </>
      )}
    </span>
  );
}

function SalesHero({ d, month, onOpen }) {
  const s = d.sales;
  const total = d.channels.reduce((a, c) => a + (c.net || 0), 0) || 1;
  const profit = d.profit || {};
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
        {d.channels.map((c) => {
          const p = profit[c.key];
          return (
            <button key={c.key} type="button" className="cp-channel is-link" onClick={() => onOpen(c.key)}>
              <ChannelTip c={c} p={p} />
              <span className="cp-channel-name">
                <Ticket channel={c.key} label={c.label} small />
                {p && <span className={`cp-profit-pill${p.margin_eur >= 0 ? '' : ' is-loss'}`}>{profitText(p)}</span>}
              </span>
              <span className="cp-channel-n fst-num"><b>{plural(c.net || 0, 'vente')}</b><small>{c.leads ? `${count(c.leads)} leads` : ''}</small></span>
              <span className="cp-channel-share fst-num">{Math.round(((c.net || 0) / total) * 100)} %</span>
              <Chevron className="cp-channel-go" size={15} />
            </button>
          );
        })}
      </div>
    </Box>
  );
}

const COST_ROWS = [
  ['ads', 'Pub Meta'],
  ['commissions', 'Variable des ventes'],
  ['sales_team', 'Fixes et primes des sales'],
  ['setters', 'Primes des setters'],
];

function ProfitBlock({ p }) {
  const largest = Math.max(1, ...COST_ROWS.map(([k]) => p.costs[k] || 0));
  const note = {
    sales_team: p.team_per_sale != null
      ? `${plural(p.net, 'vente')} × ${euros(p.team_per_sale)} en moyenne`
      : `${decimal(p.sales_share_pct)} % des ventes du mois`,
    commissions: 'commission du sales et part du head',
  };
  return (
    <section className="cp-drawer-profit">
      <div className={`cp-profit-hero${p.margin_eur >= 0 ? '' : ' is-loss'}`}>
        <span className="cp-profit-label">{profitText(p)}{p.cohorts ? ` · ${p.cohorts.length > 1 ? 'cohortes du mois' : p.cohorts[0].label}, depuis l'ouverture` : ''}</span>
        <span className="cp-profit-margin fst-num">{p.margin_eur >= 0 ? '+' : ''}{euros(p.margin_eur)}</span>
        <span className="cp-profit-sub fst-num">{p.ratio == null ? '–' : decimal(p.ratio)} € d'ARR pour 1 € dépensé</span>
      </div>
      <div className="cp-profit-lines fst-num">
        <div className="cp-profit-line is-total"><span>ARR Owner signé</span><b>{euros(p.arr_eur)}</b></div>
        {COST_ROWS.filter(([k]) => p.costs[k] != null).map(([k, label]) => (
          <div key={k} className="cp-profit-line">
            <span>{label}{note[k] && <small>{note[k]}</small>}</span>
            <div className="cp-profit-bar"><i style={{ width: `${((p.costs[k] || 0) / largest) * 100}%` }} /></div>
            <b>{euros(p.costs[k])}</b>
          </div>
        ))}
        <div className="cp-profit-line is-total"><span>{p.cohorts ? 'Coûts' : 'Coûts du mois'}</span><b>{euros(p.cost_eur)}</b></div>
      </div>
      {p.cohorts && p.cohorts.length > 1 && (
        <div className="cp-cohorts fst-num">
          {p.cohorts.map((x) => (
            <div key={x.key} className="cp-cohort">
              <span>{x.label}<small>{plural(x.net, 'vente')} · {euros(x.arr_eur)} d'ARR</small></span>
              <b className={x.margin_eur >= 0 ? '' : 'is-loss'}>{x.margin_eur >= 0 ? '+' : ''}{euros(x.margin_eur)}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ChannelDrawer({ d, channel, month, onClose }) {
  useEffect(() => {
    if (!channel) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [channel, onClose]);
  const c = d.channels.find((x) => x.key === channel);
  const p = (d.profit || {})[channel];
  const rows = (d.channel_sales || {})[channel] || [];
  return createPortal(
    <AnimatePresence>
      {c && (
        <>
          <Motion.div key="scrim" className="cp-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <Motion.aside key="drawer" className="cp-drawer" role="dialog" aria-label={`Ventes ${c.label}`}
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.34, ease: EASE }}>
            <header className="cp-drawer-head">
              <div>
                <Ticket channel={c.key} label={c.label} />
                <p className="cp-drawer-sub fst-num">{plural(c.net || 0, 'vente')} en {monthName(month)} · {euros(c.arr_eur)} d'ARR</p>
              </div>
              <button type="button" className="cp-close" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
            </header>
            <div className="cp-drawer-body">
              {p && <ProfitBlock p={p} />}
              <span className="cp-drawer-eyebrow">Ventes signées</span>
              {rows.map((r) => (
                <div key={`${r.signed_at}-${r.client}`} className={`cp-sale${r.retracted ? ' is-retracted' : ''}`}>
                  <div className="cp-sale-main">
                    <b>{r.client}</b>
                    <span>{r.sales_person} · {dayLabel(r.signed_at)}{r.headcount ? ` · ${r.headcount} salariés` : ''}{r.part_label ? ` · ${r.part_label}` : ''}</span>
                    {(r.retracted || r.finance_status) && <span className="cp-sale-state">{r.retracted ? 'Rétractée' : r.finance_status}</span>}
                  </div>
                  <div className="cp-sale-amount fst-num">
                    <b>{euros(r.arr_eur)}</b>
                    <span>{euros(r.commission_eur)} de variable</span>
                  </div>
                </div>
              ))}
              {!rows.length && <div className="cp-drawer-empty">Aucune vente signée.</div>}
            </div>
          </Motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.querySelector('.fst-root') || document.body,   // dans la page : sa police et ses couleurs
  );
}

const dayLabel = (iso) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })}`;
};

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

// Leads par jour : tous les jours comptent, du lundi au dimanche (les ads tournent le week-end) ; sur le mois en cours,
// jusqu'à aujourd'hui inclus.
function daysIn(range) {
  return Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86400000) + 1;
}

function Trend({ t }) {
  if (!t || t.direction === 'flat') return null;
  const Icon = t.direction === 'up' ? TrendingUp : TrendingDown;
  return (
    <span className={`cp-trend is-${t.direction}`}
      title={`7 derniers jours : ${decimal(t.recent_per_day)} par jour, contre ${decimal(t.previous_per_day)} les 7 jours d'avant`}>
      <Icon size={20} strokeWidth={2.2} />
    </span>
  );
}

// La carte « Ads Meta » sur un jour, et le détail de la dépense (dev 02/12/2026) : lecture légère, gardée pour la session.
const ADS_SPAN_CACHE = new Map();
function useAdsSpan(from, to) {
  const key = from ? `${from}|${to}` : '';
  const [state, setState] = useState({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    if (!ADS_SPAN_CACHE.has(key)) {
      const url = `/api/v1/lead-statistics/cockpit/ads?date_from=${from}&date_to=${to}`;
      ADS_SPAN_CACHE.set(key, apiClient.get(url).catch((e) => { ADS_SPAN_CACHE.delete(key); throw e; }));
    }
    ADS_SPAN_CACHE.get(key)
      .then((data) => { if (alive) setState({ key, data, error: '' }); })
      .catch(() => { if (alive) setState({ key, data: null, error: 'Chiffres indisponibles.' }); });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? state : { key, data: null, error: '' };
}
const shiftDay = (d, by) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + by);
  return x.toISOString().slice(0, 10);
};
const dayName = (day, today) => (day === today ? "Aujourd'hui" : day === shiftDay(today, -1) ? 'Hier'
  : `${Number(day.slice(8, 10))} ${monthName(day)}`);

const eur2 = (n) => (n == null ? '–' : eur(n, 2));

// Dépense Meta de la période, lisible d'un coup d'œil : combien, où est allé l'argent, puis pub par pub comme le
// Gestionnaire de publicités (campagne, ensemble de publicités, publicité), avec le visuel de chaque pub.
const SMALL_AD_EUR = 1;
const SPEND_COLORS = ['#3f9d4f', '#93c98a', '#c9e4c1', '#e3d3a8', '#d8d3cb'];
const THUMB_T = cockpitTheme();
const cpl = (spend, leads) => (leads ? eur2(spend / leads) : '–');

const shortDate = (iso) => `${Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))} ${monthName(iso)}`;

// Pub à couper : son formulaire inscrit encore à un webinaire dont le live est passé.
function CutAlert({ c }) {
  return (
    <div className="cp-cut fst-num">
      <span className="cp-cut-tag">À couper</span>
      <div className="cp-cut-main">
        <b>{c.ad}</b>
        <span>
          Inscrit encore au webinaire du {shortDate(c.webinar_date)}, passé.
          Depuis : {plural(c.signups, 'inscrit')}{c.without_record ? `, dont ${c.without_record} sans fiche au CRM` : ''}, {eur2(c.spend_since_eur)} dépensés.
        </span>
      </div>
    </div>
  );
}

function SpendAd({ x, max, cut, where }) {
  return (
    <div className="cp-spend-ad fst-num">
      <CreativeThumb creative={x.creative} name={x.ad} size={34} radius={9} T={THUMB_T} />
      <span className="cp-spend-ad-main">
        <span className="cp-spend-ad-name">{x.ad}{cut ? <em className="cp-spend-tag is-cut">à couper</em> : x.webinar && <em className="cp-spend-tag">webinaire</em>}</span>
        <span className="cp-spend-ad-bar"><i style={{ width: `${max ? Math.max(2, (x.spend_eur / max) * 100) : 0}%` }} /></span>
      </span>
      <span className={`cp-spend-leads${x.leads ? '' : ' is-none'}`}>{x.leads ? plural(x.leads, 'lead') : '0 lead'}</span>
      <span className="cp-spend-cpl">{cpl(x.spend_eur, x.leads)}</span>
      <b className="cp-spend-eur">{eur2(x.spend_eur)}</b>
      <AdSwitch id={x.ad_id} status={x.status} name={x.ad} where={where} />
    </div>
  );
}

function SpendDrawer({ open, title, state, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const d = state.data;
  const camps = d?.spend_detail || [];
  const total = d?.spend_total_eur || 0;
  const leads = camps.reduce((t, c) => t + c.leads, 0);
  const adsCount = camps.reduce((t, c) => t + c.adsets.reduce((u, a) => u + a.ads.length, 0), 0);
  const webinar = camps.flatMap((c) => c.adsets.flatMap((a) => a.ads.filter((x) => x.webinar)));
  const webinarEur = webinar.reduce((t, x) => t + x.spend_eur, 0);
  const toCut = (d?.to_cut || []).filter((x) => x.active);
  const cutAds = new Set(toCut.map((x) => `${x.campaign}|${x.ad}`));
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <Motion.div key="scrim" className="cp-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <Motion.aside key="drawer" className="cp-drawer is-wide" role="dialog" aria-label="Dépense Meta"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.34, ease: EASE }}>
            <header className="cp-drawer-head">
              <div>
                <span className="cp-drawer-eyebrow">Dépense Meta</span>
                <h3 className="cp-drawer-title">{title}</h3>
              </div>
              <button type="button" className="cp-close" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
            </header>
            <div className="cp-drawer-body">
              {!d ? <div className="cp-loading">{state.error || 'Lecture de la dépense…'}</div> : (
                <>
                  {toCut.map((c) => <CutAlert key={`${c.campaign}|${c.ad}`} c={c} />)}
                  <div className="cp-spend-hero fst-num">
                    <div className="cp-spend-big">{eur2(total)}<span>dépensés</span></div>
                    <div className="cp-spend-kpis">
                      <div><span>Leads Meta</span><b>{whole(leads)}</b></div>
                      <div><span>Coût par lead</span><b>{cpl(total, leads)}</b></div>
                      <div><span>Pubs diffusées</span><b>{whole(adsCount)}</b></div>
                    </div>
                    {webinarEur > 0 && (
                      <p className="cp-spend-note">
                        {eur2(webinarEur)} sur {webinar.map((x) => x.ad).join(', ')}, dont les leads arrivent sur l'inscription au webinaire :
                        la carte compte <b>{eur2(d.spend_eur)}</b> hors webinaire.
                      </p>
                    )}
                  </div>

                  <section className="cp-spend-block">
                    <h4>Où est allé l'argent</h4>
                    <div className="cp-spend-stack" aria-hidden="true">
                      {camps.map((c, i) => <i key={`${c.account_id}-${c.campaign}`} style={{ flexGrow: c.spend_eur, background: SPEND_COLORS[i % SPEND_COLORS.length] }} />)}
                    </div>
                    {camps.map((c, i) => (
                      <div key={`${c.account_id}-${c.campaign}`} className="cp-spend-camp-row fst-num">
                        <i style={{ background: SPEND_COLORS[i % SPEND_COLORS.length] }} />
                        <span className="cp-spend-camp-name"><b>{c.campaign}</b><small>{c.account || `Compte ${c.account_id}`}</small></span>
                        <span className="cp-spend-camp-leads">{plural(c.leads, 'lead')}<small>{c.leads ? `${cpl(c.spend_eur, c.leads)} / lead` : 'aucun lead'}</small></span>
                        <span className="cp-spend-camp-eur"><b>{eur2(c.spend_eur)}</b><small>{total ? Math.round((c.spend_eur / total) * 100) : 0} %</small></span>
                      </div>
                    ))}
                  </section>

                  <section className="cp-spend-block">
                    <h4>Pub par pub</h4>
                    {camps.map((c, i) => {
                      const max = Math.max(...c.adsets.flatMap((a) => a.ads.map((x) => x.spend_eur)));
                      return (
                        <div key={`${c.account_id}-${c.campaign}`} className="cp-spend-camp">
                          <div className="cp-spend-camp-head fst-num">
                            <i style={{ background: SPEND_COLORS[i % SPEND_COLORS.length] }} />
                            <b>{c.campaign}</b>
                            <span>{eur2(c.spend_eur)}</span>
                          </div>
                          {c.adsets.map((a) => {
                            const shown = a.ads.filter((x) => x.spend_eur >= SMALL_AD_EUR);
                            const small = a.ads.filter((x) => x.spend_eur < SMALL_AD_EUR);
                            return (
                              <div key={a.adset} className="cp-spend-set">
                                <div className="cp-spend-set-head fst-num">
                                  <span>{a.adset}</span>
                                  <span className="cp-spend-set-facts">{a.leads ? `${plural(a.leads, 'lead')} · ${cpl(a.spend_eur, a.leads)} / lead` : 'aucun lead'}</span>
                                  <b>{eur2(a.spend_eur)}</b>
                                </div>
                                {shown.map((x) => <SpendAd key={x.ad} x={x} max={max} cut={cutAds.has(`${c.campaign}|${x.ad}`)} where={`${c.campaign} · ${a.adset}`} />)}
                                {small.length > 0 && (
                                  <div className="cp-spend-small fst-num" title={small.map((x) => x.ad).join(', ')}>
                                    <span>{plural(small.length, 'autre pub')} à moins de 1 €</span>
                                    <span>{eur2(small.reduce((t, x) => t + x.spend_eur, 0))}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </section>
                  {!camps.length && <div className="cp-drawer-empty">Aucune dépense.</div>}
                </>
              )}
            </div>
          </Motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.querySelector('.fst-root') || document.body,
  );
}

// Budgets Meta jour par jour (dev 02/12/2026) : un jour choisi (aujourd'hui par défaut, relu toutes les 2 min) et le
// mois jour par jour. Le budget d'un jour se corrige depuis ce jour-là ; tout reste en historique côté serveur.
function useBudgetDay(day, range, today) {
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const key = `${day}|${range.from}|${range.to}`;
  const load = useCallback(() => apiClient.get(`/api/v1/lead-statistics/cockpit/budgets?day=${day}&since=${range.from}&until=${range.to}`)
    .then((data) => setState({ key, data, error: '' }))
    .catch(() => setState((s) => ({ ...s, key, error: 'Budgets indisponibles.' }))), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load();
    if (day !== today) return undefined;
    const t = setInterval(() => { if (!document.hidden) load(); }, 120000);
    return () => clearInterval(t);
  }, [load, day, today]);
  return { ...state, fresh: state.key === key, load };
}

const num = (v) => (v == null ? null : Number(v));
const dayShort = (d) => `${Number(d.slice(8, 10)) === 1 ? '1er' : Number(d.slice(8, 10))} ${monthName(d)}`;

function budgetState(spend, budget, isToday) {
  if (budget == null) return { tone: 'none', text: 'Pas de budget ce jour-là' };
  if (spend > budget) return { tone: 'over', text: `Dépassé de ${euros(spend - budget)}`, pct: Math.round((spend / budget) * 100) };
  return { tone: 'ok', text: isToday ? `Reste ${euros(budget - spend)}` : `${euros(budget - spend)} sous le budget`, pct: Math.round((spend / budget) * 100) };
}

function BudgetFigure({ spend, budget, isToday }) {
  const st = budgetState(spend, budget, isToday);
  return (
    <>
      <div className="cp-bud-num fst-num"><b>{euros(spend)}</b>{budget != null && <span>sur {euros(budget)}</span>}</div>
      <span className={`cp-bud-state is-${st.tone}`}>{st.text}{st.pct != null && <i className="fst-num">{st.pct} %</i>}</span>
    </>
  );
}

function BudgetTile({ b, day, isToday, onSaved }) {
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const spend = num(b.spend_eur), budget = num(b.daily_budget_eur), cplMax = num(b.cpl_max_eur);
  const save = async (e) => {
    e.preventDefault();
    const daily = Number(String(edit.budget).replace(',', '.')), max = Number(String(edit.cpl).replace(',', '.'));
    if (!(daily > 0) || !(max > 0)) { setError('Deux montants au-dessus de 0.'); return; }
    setBusy(true);
    setError('');
    try {
      await apiClient.put(`/api/v1/lead-statistics/cockpit/budgets/${b.key}`, { day, daily_budget_eur: daily, cpl_max_eur: max });
      setEdit(null);
      await onSaved();
    } catch (err) {
      setError(err?.data?.detail || 'Pas enregistré.');
    } finally { setBusy(false); }
  };
  const over = budget != null && spend > budget;
  return (
    <div className={`cp-bud${over ? ' is-over' : ''}${edit ? ' is-editing' : ''}`}>
      <div className="cp-bud-top">
        <span className="cp-bud-name">{b.label}</span>
        {!edit && (
          <button type="button" className="cp-bud-pen" onClick={() => setEdit({ budget: budget == null ? '' : String(budget), cpl: cplMax == null ? '' : String(cplMax) })}
            aria-label={`Modifier le budget ${b.label}`}><Pencil size={14} /></button>
        )}
      </div>
      {edit ? (
        <form className="cp-bud-form" onSubmit={save}>
          <label><span>Budget</span><span className="cp-bud-input"><input inputMode="decimal" autoFocus value={edit.budget} onChange={(e) => setEdit({ ...edit, budget: e.target.value })} />€ / jour</span></label>
          <label><span>Coût par lead max</span><span className="cp-bud-input"><input inputMode="decimal" value={edit.cpl} onChange={(e) => setEdit({ ...edit, cpl: e.target.value })} />€</span></label>
          {error && <span className="cp-bud-error">{error}</span>}
          <span className="cp-bud-form-actions">
            <button type="button" className="cp-bud-cancel" onClick={() => { setEdit(null); setError(''); }}>Annuler</button>
            <button type="submit" className="cp-bud-save" disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
          </span>
        </form>
      ) : (
        <>
          <BudgetFigure spend={spend} budget={budget} isToday={isToday} />
          <div className="cp-bud-facts fst-num">
            <span>{plural(b.leads, 'lead')}</span>
            <span className={b.over_cpl ? 'is-over' : ''}>{b.cpl_eur == null ? 'aucun lead' : `${eur2(num(b.cpl_eur))} / lead`}</span>
            {cplMax != null && <span>max {euros(cplMax)}</span>}
          </div>
        </>
      )}
    </div>
  );
}

function BudgetStrip({ history, month, day, today, onPick }) {
  const byDay = new Map(history.map((h) => [h.day, h]));
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const days = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const top = Math.max(1, ...history.map((h) => Math.max(num(h.spend_eur) || 0, num(h.daily_budget_eur) || 0))) * 1.08;
  return (
    <div className="cp-bud-strip">
      <div className="cp-bud-strip-head">
        <span>{monthName(month)[0].toUpperCase()}{monthName(month).slice(1)}, jour par jour</span>
        <span className="cp-bud-legend"><i className="is-in" />dans le budget<i className="is-out" />dépassement<i className="is-line" />budget</span>
      </div>
      <div className="cp-bud-cols" style={{ gridTemplateColumns: `repeat(${last}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const h = byDay.get(d);
          const spend = num(h?.spend_eur) || 0, budget = num(h?.daily_budget_eur);
          const inPart = budget == null ? spend : Math.min(spend, budget);
          const outPart = budget == null ? 0 : Math.max(0, spend - budget);
          const label = h ? `${dayShort(d)} : ${euros(spend)}${budget != null ? ` pour ${euros(budget)} prévus${outPart ? `, dépassé de ${euros(outPart)}` : ''}` : ''}` : dayShort(d);
          return (
            <button key={d} type="button" className={`cp-bud-col${d === day ? ' is-on' : ''}${outPart ? ' is-over' : ''}`} disabled={!h || d > today}
              onClick={() => onPick(d)} title={label} aria-label={label} aria-pressed={d === day}>
              <span className="cp-bud-bar">
                {budget != null && <i className="cp-bud-line" style={{ bottom: `${(budget / top) * 100}%` }} />}
                <i className="cp-bud-in" style={{ height: `${(inPart / top) * 100}%` }} />
                {outPart > 0 && <i className="cp-bud-out" style={{ bottom: `${(inPart / top) * 100}%`, height: `${(outPart / top) * 100}%` }} />}
              </span>
              <small className="fst-num">{Number(d.slice(8, 10))}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BudgetsCard({ month, range }) {
  const today = parisToday();
  const [day, setDay] = useState(range.to);
  useEffect(() => { setDay(range.to); }, [range.to]);
  const { data, error, fresh, load } = useBudgetDay(day, range, today);
  const isToday = day === today;
  const t = data?.total;
  return (
    <Box title="Budgets Meta" Icon={Wallet} className="cp-bud-box"
      aside={(
        <div className="cp-day-nav is-inline">
          <button type="button" className="cp-round" disabled={day <= range.from} onClick={() => setDay(shiftDay(day, -1))} aria-label="Jour précédent"><ChevronLeft size={15} /></button>
          <span className="fst-num">{dayTitle(day, today)}</span>
          <button type="button" className="cp-round" disabled={day >= range.to} onClick={() => setDay(shiftDay(day, 1))} aria-label="Jour suivant"><ChevronRight size={15} /></button>
        </div>
      )}>
      {!data ? <div className="cp-loading">{error || 'Lecture des budgets…'}</div> : (
        <div className={`cp-bud-body${fresh ? '' : ' is-stale'}`}>
          <div className="cp-bud-grid">
            <div className={`cp-bud is-total${t.daily_budget_eur != null && num(t.budgeted_spend_eur) > num(t.daily_budget_eur) ? ' is-over' : ''}`}>
              <div className="cp-bud-top"><span className="cp-bud-name">{isToday ? 'Total du jour' : 'Total'}</span></div>
              <BudgetFigure spend={num(t.spend_eur)} budget={num(t.daily_budget_eur)} isToday={isToday} />
              <div className="cp-bud-facts fst-num">
                <span>{plural(t.leads, 'lead')}</span>
                <span>{cpl(num(t.spend_eur), t.leads)} / lead</span>
                {num(data.other.spend_eur) > 0 && <span>dont {euros(num(data.other.spend_eur))} hors budget</span>}
              </div>
            </div>
            {data.budgets.map((b) => <BudgetTile key={`${b.key}-${day}`} b={b} day={day} isToday={isToday} onSaved={load} />)}
          </div>
          <BudgetStrip history={data.history} month={month} day={day} today={today} onPick={setDay} />
        </div>
      )}
    </Box>
  );
}

const dayTitle = (day, today) => {
  const name = dayName(day, today);
  const date = `${Number(day.slice(8, 10)) === 1 ? '1er' : Number(day.slice(8, 10))} ${monthName(day)}`;
  return name === "Aujourd'hui" || name === 'Hier' ? `${name}, ${date}` : date;
};

function AdsCard({ ads, month, range }) {
  const today = parisToday();
  const [day, setDay] = useState(null);           // null : le mois entier
  const daily = useAdsSpan(day, day);
  const [detail, setDetail] = useState(false);
  const closeDetail = useCallback(() => setDetail(false), []);
  const spanFrom = day || range.from;
  const spanTo = day || range.to;
  const spend = useAdsSpan(detail ? spanFrom : null, spanTo);
  const now = useAdsSpan(today, today);              // pubs à couper : l'état du jour, quel que soit le mois affiché
  const toCut = (now.data?.to_cut || []).filter((x) => x.active);
  const a = day ? daily.data : ads;
  const months = ads.by_month || [];
  const max = Math.max(1, ...months.map((m) => m.sales));
  const intake = a?.intake || {};
  const reasons = [
    intake.small_revenue ? `${intake.small_revenue} CA sous 100 000 €` : null,
    intake.duplicate ? plural(intake.duplicate, 'doublon') : null,
    intake.other ? `${intake.other} autres` : null,
  ].filter(Boolean).join(' · ');
  const last = ads.window?.months?.[ads.window.months.length - 1];
  const metaLate = day && a && a.meta_status !== 'ok';
  return (
    <Box title="Ads Meta" Icon={Megaphone} tone="ads"
      aside={(
        <div className="cp-when">
          <span className="cp-pill">hors webinaire</span>
          <div className="cp-when-switch" role="group" aria-label="Période de la carte">
            <button type="button" className={day ? '' : 'is-on'} aria-pressed={!day} onClick={() => setDay(null)}>Mois</button>
            <button type="button" className={day ? 'is-on' : ''} aria-pressed={!!day} onClick={() => setDay(day || range.to)}>Jour</button>
          </div>
        </div>
      )}>
      {day && (
        <div className="cp-day-nav">
          <button type="button" className="cp-round" disabled={day <= range.from} onClick={() => setDay(shiftDay(day, -1))} aria-label="Jour précédent"><ChevronLeft size={15} /></button>
          <span className="fst-num">{dayName(day, today)}</span>
          <button type="button" className="cp-round" disabled={day >= range.to} onClick={() => setDay(shiftDay(day, 1))} aria-label="Jour suivant"><ChevronRight size={15} /></button>
        </div>
      )}
      {day && !a ? <div className="cp-loading">{daily.error || 'Lecture du jour…'}</div> : (
        <>
          <div className="cp-big is-ink fst-num">
            <Num value={a.leads} format={whole} duration={600} /><span className="cp-big-unit">{day ? 'leads reçus' : `leads reçus en ${monthName(month)}`}</span>
            {!day && (
              <span className="cp-per-day">
                <b>
                  {String(Math.round((ads.leads / daysIn(range)) * 10) / 10).replace('.', ',')}
                  <Trend t={ads.trend} />
                </b>
                par jour
              </span>
            )}
          </div>
          <div className="cp-split" aria-hidden="true">
            <i style={{ flexGrow: intake.assigned || 0 }} />
            <i className="is-off" style={{ flexGrow: intake.not_assigned || 0 }} />
          </div>
          <div className="cp-tiles">
            <Mini label="Affectés à un sales" value={count(intake.assigned || 0)} />
            <Mini label="Non affectés" value={count(intake.not_assigned || 0)} sub={reasons} />
            <Mini label="Coût par lead" value={a.cpl_eur == null ? '–' : eur(a.cpl_eur, 2)} sub={metaLate ? 'Meta pas encore à jour' : null} />
            <button type="button" className="cp-mini-link" onClick={() => setDetail(true)} aria-label="Détail de la dépense">
              <Mini label="Budget" value={euros(a.spend_eur)} sub="Détail" />
            </button>
          </div>
          <AdsSectors s={a.sectors} />
          {toCut.length > 0 && (
            <button type="button" className="cp-cut-line" onClick={() => setDetail(true)}>
              <span className="cp-cut-tag">À couper</span>
              <span>{toCut.map((x) => x.ad).join(', ')} : inscrit encore à un webinaire passé</span>
            </button>
          )}
          <SpendDrawer open={detail} title={day ? dayTitle(day, today) : `${monthName(month)[0].toUpperCase()}${monthName(month).slice(1)}`}
            state={spend} onClose={closeDetail} />
          {!day && (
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
          )}
        </>
      )}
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

// Appels (01/12) : deux colonnes. Un sales : ses appels par jour et sa réactivité sur les leads chauds. Un setter : ses
// appels par jour et ce qu'il crée en cold call (fiches, listes). Seuls les comptes Allo reliés sont suivis.
function PerDay({ who, v, people }) {
  return (
    <div className="cp-perday">
      <span className="cp-rdv-title">Un {who} appelle</span>
      <span className="cp-act-big fst-num">{v?.per_day ?? '–'}<small>fois par jour</small></span>
      <span className="cp-act-sub fst-num">{people}</span>
    </div>
  );
}

function ActivityCard({ a }) {
  const c = a.calls;
  const r = a.reactivity;
  const k = a.ccs;
  const l = k.lists || {};
  return (
    <Box title="Appels" Icon={PhoneOutgoing} className="cp-activity">
      <div className="cp-act-cols">
        <div className="cp-act-col">
          <span className="cp-act-head">Sales</span>
          <PerDay who="sales" v={c.sales} people={c.sales ? `moyenne de ${c.sales.people} sales suivis sur Allo` : 'Allo indisponible'} />
          <div className="cp-act">
            <span className="cp-rdv-title">Leads chauds traités en 6 min</span>
            <span className="cp-act-big is-large fst-num">{pct1(r.rate)}</span>
            <div className="cp-split is-react" aria-hidden="true"><i style={{ flexGrow: r.on_time }} /><i className="is-off" style={{ flexGrow: r.missed }} /></div>
            <div className="cp-act-legend fst-num">
              <span><i className="is-on" />{count(r.on_time)} à temps</span>
              <span><i className="is-off" />{count(r.missed)} ratés</span>
              <span className="is-total">sur {count(r.on_time + r.missed)} leads chauds</span>
            </div>
          </div>
        </div>
        <div className="cp-act-col">
          <span className="cp-act-head">Setters</span>
          <PerDay who="setter" v={c.setters} people={c.setters ? `moyenne de ${c.setters.people} setters suivis sur Allo` : 'Allo indisponible'} />
          <div className="cp-act">
            <span className="cp-rdv-title"><Ticket channel="setters" label="Cold call setter" small /></span>
            <div className="cp-ccs fst-num">
              {[['Fiches créées', k.created], ['R1', k.r1], ['Ventes', k.sales]].map(([label, v], i, rows) => (
                <div key={label} className="cp-ccs-row">
                  <span>{label}<b>{v}{i > 0 && rows[i - 1][1] > 0 && <small>{Math.round((v / rows[i - 1][1]) * 100)} %</small>}</b></span>
                  <div className="cp-ccs-bar"><i style={{ width: `${k.created ? (v / k.created) * 100 : 0}%` }} /></div>
                </div>
              ))}
            </div>
            <span className="cp-act-sub fst-num">{plural(l.lists || 0, 'liste')} · {count(l.companies || 0)} sociétés · {l.worked || 0} traitées</span>
          </div>
        </div>
      </div>
      {c.unread?.length > 0 && <span className="cp-act-foot is-warn">Allo n'a pas répondu pour {c.unread.map((n) => n.split(' ')[0]).join(', ')} : moyenne incomplète</span>}
    </Box>
  );
}

const TABS = [
  { key: 'overview', label: "Vue d'ensemble" }, { key: 'meta', label: 'Meta Ads' }, { key: 'webinar', label: 'Webinaire' },
  { key: 'sales', label: 'Sales' }, { key: 'setters', label: 'Setter' },
];

export default function CeoCockpit() {
  const today = parisToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const range = useMemo(() => monthRange(month, today), [month, today]);
  const { data: d, loading, error } = useCockpit(range);
  // Leads du mois choisi, signés jusqu'à aujourd'hui : la rentabilité Meta par cohorte (même lecture pour le mois en cours).
  const cohortRange = useMemo(() => ({ from: range.from, to: today }), [range.from, today]);
  const { data: cohort } = useCockpit(cohortRange);
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState('overview');
  const close = useCallback(() => setOpen(null), []);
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
      <div className="cp-tabs"><Segmented value={tab} onChange={setTab} label="Vue" options={TABS} /></div>
      {error && tab !== 'meta' && <div className="cp-error">{error}</div>}
      {!d && loading && tab !== 'meta' && <div className="cp-loading">Chargement des chiffres de {monthLabel(month)}…</div>}
      {/* Monté dès l'ouverture et seulement caché : les chiffres Meta se lisent pendant qu'on regarde la vue d'ensemble. */}
      <div hidden={tab !== 'meta'}>
        <Suspense fallback={tab === 'meta' ? <div className="cp-loading">Chargement de Meta Ads…</div> : null}>
          <MetaAds cockpit={{ since: range.from, until: range.to, label: monthLabel(month), crm: d, cohort }} />
        </Suspense>
      </div>
      {d && !['overview', 'meta'].includes(tab) && <div className="cp-soon">{TABS.find((t) => t.key === tab).label} : à venir.</div>}
      {d && tab === 'overview' && (
        <div className={`cp-grid${loading ? ' is-stale' : ''}`}>
          <SalesHero d={d} month={month} onOpen={setOpen} />
          <AdsCard key={month} ads={d.ads} month={month} range={range} />
          <BudgetsCard key={`b-${month}`} month={month} range={range} />
          <PresenceCard rdv={d.rdv} />
          <ActivityCard a={d.activity} />
        </div>
      )}
      {d && <ChannelDrawer d={d} channel={open} month={month} onClose={close} />}
    </Page>
  );
}
