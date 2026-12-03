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
import { daysIn, perDay } from './figures.js';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { cockpitTheme } from '../../pages/MetaAds/theme.js';
import AdSwitch from './AdSwitch.jsx';
import { MetaLogo, PLATFORM_NAME, PlatformMark } from './AdsMark.jsx';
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
// Dev 03/12/2026 (« faut que la page se charge plus vite ») : les derniers chiffres vus sur ce poste s'affichent dès
// l'ouverture, marqués « Mise à jour », le temps que la lecture arrive ; quand le serveur sert le mois en cours en
// préparant une version plus fraîche (`refreshing`), la page la relit 30 s plus tard.
const COCKPIT_CACHE = new Map();
const COCKPIT_STORE = 'ceo-cockpit:v1:';
const COCKPIT_RELOAD_MS = 30000;
// Une période qui contient aujourd'hui se relit chaque minute tant que la page est visible, et dès qu'on y revient :
// les montants du jour suivent Meta (relu toutes les deux minutes côté serveur) sans recharger la page.
const COCKPIT_LIVE_MS = 60000;
const readKept = (key) => {
  try { const v = window.localStorage.getItem(COCKPIT_STORE + key); return v ? JSON.parse(v) : null; } catch { return null; }
};
const keep = (key, data) => {
  try { window.localStorage.setItem(COCKPIT_STORE + key, JSON.stringify(data)); } catch { /* stockage plein ou bloqué */ }
};
function fetchCockpit(range, again = false) {
  const key = `${range.from}|${range.to}`;
  if (again) COCKPIT_CACHE.delete(key);
  if (!COCKPIT_CACHE.has(key)) {
    const url = `/api/v1/lead-statistics/cockpit?date_from=${range.from}&date_to=${range.to}`;
    const p = apiClient.get(url).catch(() => apiClient.get(url)) // un second essai avant d'afficher une erreur
      .catch((e) => { COCKPIT_CACHE.delete(key); throw e; });
    COCKPIT_CACHE.set(key, p);
  }
  return COCKPIT_CACHE.get(key);
}

function useCockpit(range) {
  const [state, setState] = useState({ key: '', data: null, error: '', updating: false });
  const key = `${range.from}|${range.to}`;
  useEffect(() => {
    let alive = true;
    let timer = null;
    let tries = 0;
    const kept = COCKPIT_CACHE.has(key) ? null : readKept(key);
    if (kept) setState({ key, data: kept, error: '', updating: true });
    const load = (again) => fetchCockpit(range, again)
      .then((data) => {
        if (!alive) return;
        keep(key, data);
        const later = !!data?.refreshing && tries < 4;
        setState({ key, data, error: '', updating: later });
        clearTimeout(timer);
        if (later) { tries += 1; timer = setTimeout(() => load(true), COCKPIT_RELOAD_MS); }
      })
      .catch((e) => {
        if (!alive) return;
        setState((s) => (s.key === key && s.data ? { ...s, updating: false }
          : { key, data: null, error: e?.data?.detail || 'Chiffres indisponibles.', updating: false }));
      });
    load(false);
    if (range.to < parisToday()) return () => { alive = false; clearTimeout(timer); };
    const tick = () => { if (!document.hidden) { tries = 0; load(true); } };
    const live = setInterval(tick, COCKPIT_LIVE_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { alive = false; clearTimeout(timer); clearInterval(live); document.removeEventListener('visibilitychange', tick); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = state.key === key;
  return { data: current ? state.data : null, loading: !current, error: current ? state.error : '', updating: current && state.updating };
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
        <Mini label="Total dépensé en ads" value={s.ads_spend_eur == null ? '–' : eur2(s.ads_spend_eur)} sub="webinaire compris" />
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

// La carte « Ads Meta » sur un jour, et le détail de la dépense (dev 02/12/2026) : lecture légère. Une période close
// quand elle a été lue reste gardée pour la session ; une période qui touche aujourd'hui se relit chaque minute tant
// que la page est visible, et dès qu'on y revient (une lecture d'hier faite hier après-midi n'est pas la journée).
const ADS_SPAN_CACHE = new Map();
const ADS_LIVE_MS = 60000;
function fetchAdsSpan(from, to) {
  const key = `${from}|${to}`;
  const hit = ADS_SPAN_CACHE.get(key);
  if (hit && (to < hit.day || Date.now() - hit.at < ADS_LIVE_MS)) return hit.p;
  const url = `/api/v1/lead-statistics/cockpit/ads?date_from=${from}&date_to=${to}`;
  const p = apiClient.get(url).catch((e) => { if (ADS_SPAN_CACHE.get(key)?.p === p) ADS_SPAN_CACHE.delete(key); throw e; });
  ADS_SPAN_CACHE.set(key, { p, day: parisToday(), at: Date.now() });
  return p;
}
function useAdsSpan(from, to) {
  const key = from ? `${from}|${to}` : '';
  const [state, setState] = useState({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const read = (quiet) => fetchAdsSpan(from, to)
      .then((data) => { if (alive) setState({ key, data, error: '' }); })
      .catch(() => { if (alive && !quiet) setState({ key, data: null, error: 'Chiffres indisponibles.' }); });
    read(false);
    if (to < parisToday()) return () => { alive = false; };
    const tick = () => { if (!document.hidden) read(true); };
    const t = setInterval(tick, ADS_LIVE_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', tick); };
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
        <span className="cp-spend-ad-name">{x.ad}{cut && <em className="cp-spend-tag is-cut">à couper</em>}</span>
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
  const total = d?.spend_eur || 0;
  const leads = camps.reduce((t, c) => t + c.leads, 0);
  const adsCount = camps.reduce((t, c) => t + c.adsets.reduce((u, a) => u + a.ads.length, 0), 0);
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
              {!d ? <div className={`cp-loading${state.error ? ' is-still' : ''}`}>{state.error || 'Lecture de la dépense…'}</div> : (
                <>
                  {toCut.map((c) => <CutAlert key={`${c.campaign}|${c.ad}`} c={c} />)}
                  <div className="cp-spend-hero fst-num">
                    <div className="cp-spend-big">{eur2(total)}<span>dépensés</span></div>
                    <div className="cp-spend-kpis">
                      <div><span>Leads Meta</span><b>{whole(leads)}</b></div>
                      <div><span>Coût par lead</span><b>{cpl(total, leads)}</b></div>
                      <div><span>Pubs diffusées</span><b>{whole(adsCount)}</b></div>
                    </div>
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

const num = (v) => (v == null ? null : Number(v));
const dayShort = (d) => `${Number(d.slice(8, 10)) === 1 ? '1er' : Number(d.slice(8, 10))} ${monthName(d)}`;

function budgetState(spend, budget, isToday) {
  if (budget == null) return { tone: 'none', text: 'Pas de budget ce jour-là' };
  if (spend > budget) return { tone: 'over', text: `Dépassé de ${euros(spend - budget)}`, pct: Math.round((spend / budget) * 100) };
  return { tone: 'ok', text: isToday ? `Reste ${euros(budget - spend)}` : `${euros(budget - spend)} sous le budget`, pct: Math.round((spend / budget) * 100) };
}

// Une teinte par budget, gardée d'une vue à l'autre (le total, la ligne du budget, le mois).
const BUDGET_HUES = ['#4f7cf0', '#1fa597', '#e0962e', '#9a7ae0', '#d0668e'];
const OTHER_HUE = '#c9c3b8';
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${euros(Math.abs(n))}`;

function BudgetPill({ spend, budget, isToday }) {
  const st = budgetState(spend, budget, isToday);
  if (st.tone === 'none') return <span className="cp-bud-pill is-none">Pas de budget</span>;
  return (
    <span className={`cp-bud-pill is-${st.tone}`}>
      {st.tone === 'over' ? <TrendingUp size={13} strokeWidth={2.2} /> : null}
      {st.tone === 'over' ? `${signed(spend - budget)} au-dessus` : isToday ? `Reste ${euros(budget - spend)}` : `${euros(budget - spend)} sous le budget`}
    </span>
  );
}

// Le total : un grand chiffre, puis la dépense en traits, une couleur par budget, et le repère du budget prévu.
// Chaque budget garde sa couleur pleine d'un bout à l'autre ; ce qui dépasse le prévu se lit comme une zone rouge
// derrière les traits, pas comme un changement de motif (qui faisait croire que c'était le dernier budget qui dépassait).
// Une étiquette proche du bord droit s'écrit vers la gauche ; deux étiquettes trop proches se mettent sur deux étages.
const PIN_FLIP = 0.62;   // au-delà, l'étiquette s'aligne à droite de son trait
const PIN_NEAR = 0.36;   // deux étiquettes plus proches que ça (part de la barre) : la seconde monte d'un étage
function BudgetHero({ t, lines, isToday, liveAt }) {
  const spend = num(t.spend_eur), budget = num(t.daily_budget_eur), other = num(t.other_spend_eur) || 0;
  const scale = Math.max(spend, budget || 0, 1);
  // Du budget le plus en dessous de son prévu à celui qui le dépasse le plus (le hors budget en dernier) : la zone
  // rouge, au bout de la barre, tombe sur le budget qui fait le dépassement.
  const parts = [...lines.map((l) => {
    const v = num(l.spend_eur) || 0, b = num(l.daily_budget_eur);
    return { key: l.key, label: l.label, hue: l.hue, v, b, gap: b == null ? 0 : v - b };
  }), ...(other > 0 ? [{ key: 'other', label: 'Hors budget', hue: OTHER_HUE, v: other, b: null, gap: Infinity }] : [])]
    .sort((x, y) => x.gap - y.gap);
  let at = 0;
  const segs = parts.map((p) => { const s = { ...p, from: at, to: at + p.v }; at += p.v; return s; });
  const TICKS = 72;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const pos = ((i + 0.5) / TICKS) * scale;
    return segs.find((s) => pos >= s.from && pos < s.to)?.hue;
  });
  // Chaque étiquette part du début de son budget ; la dernière se pose au bout du sien, écrite vers la gauche.
  let lastLow = -1;
  const shown = segs.filter((s) => s.v > 0);
  const pins = shown.map((s, i) => {
    const last = shown.length > 1 && i === shown.length - 1;
    const x = (last ? s.to : s.from) / scale;
    const end = last || x > PIN_FLIP;
    const reach = end ? x - PIN_NEAR : x;                 // bord gauche approché de l'étiquette
    const high = reach < lastLow;
    if (!high) lastLow = end ? x : x + PIN_NEAR;
    return { ...s, x, end, high };
  });
  const pct = budget ? Math.round((spend / budget) * 100) : null;
  const over = budget != null && spend > budget;
  return (
    <div className="cp-bud-hero">
      <div className="cp-bud-kicker">
        <span>{isToday ? "Dépensé aujourd'hui" : 'Dépensé ce jour-là'}</span>
        {liveAt && <span className="cp-bud-live"><i />En direct · {clock(liveAt)}</span>}
      </div>
      <div className="cp-bud-hero-num fst-num">
        <b><Num value={spend} format={euros} duration={700} /></b>
        <BudgetPill spend={spend} budget={budget} isToday={isToday} />
      </div>
      <span className="cp-bud-hero-sub fst-num">
        {budget == null ? 'Aucun budget fixé ce jour-là' : <>sur <b>{euros(budget)}</b> prévus · {pct} %</>}
      </span>
      <div className="cp-bud-snap" aria-hidden="true">
        <div className={`cp-bud-snap-pins${pins.some((x) => x.high) ? ' has-high' : ''}`}>
          {pins.map((s) => (
            <span key={s.key} className={`cp-bud-pin${s.end ? ' is-end' : ''}${s.high ? ' is-high' : ''}`}
              style={{ left: `${s.x * 100}%`, '--hue': s.hue }}>
              <b className="fst-num">{euros(s.v)}</b>
              <small>{s.label}{s.b != null && <em className={s.v > s.b ? 'is-over' : ''}> · sur {euros(s.b)}</em>}</small>
            </span>
          ))}
        </div>
        <div className="cp-bud-ticks" style={{ gridTemplateColumns: `repeat(${TICKS}, minmax(0, 1fr))` }}>
          {over && <span className="cp-bud-over" style={{ left: `${(budget / scale) * 100}%` }} />}
          {ticks.map((hue, i) => <i key={i} className={hue ? '' : 'is-empty'} style={hue ? { '--hue': hue } : undefined} />)}
          {budget != null && (
            <span className={`cp-bud-mark${budget / scale > 0.7 ? ' is-end' : ''}`} style={{ left: `${(budget / scale) * 100}%` }}>
              <small className="fst-num">Budget {euros(budget)}{over && <em> · {signed(spend - budget)}</em>}</small>
            </span>
          )}
        </div>
      </div>
      <dl className="cp-bud-rows fst-num">
        <div><dt>Leads</dt><dd>{count(t.leads || 0)}</dd></div>
        <div><dt>Coût par lead</dt><dd>{cpl(spend, t.leads)}</dd></div>
        {other > 0 && <div><dt>Hors budget</dt><dd>{euros(other)}</dd></div>}
      </dl>
    </div>
  );
}

// Un budget : sa teinte, sa dépense contre le prévu (repère au budget, dépassement hachuré), son coût par lead.
function BudgetLine({ b, day, isToday, onSaved }) {
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setEdit(null); setError(''); }, [day]);
  const spend = num(b.spend_eur) || 0, budget = num(b.daily_budget_eur), cplMax = num(b.cpl_max_eur);
  const scale = Math.max(spend, budget || 0, 1);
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
  const inPart = budget == null ? spend : Math.min(spend, budget);
  const over = budget != null && spend > budget;
  return (
    <div className={`cp-bud-line${over ? ' is-over' : ''}`} style={{ '--hue': b.hue }}>
      <div className="cp-bud-line-head">
        <span className="cp-bud-line-name"><i />{b.label}</span>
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
          <div className="cp-bud-line-num fst-num">
            <b><Num value={spend} format={euros} duration={700} /></b>
            {budget != null && <span>sur {euros(budget)}</span>}
            <BudgetPill spend={spend} budget={budget} isToday={isToday} />
          </div>
          <div className="cp-bud-gauge" aria-hidden="true">
            <i className="cp-bud-gauge-in" style={{ width: `${(inPart / scale) * 100}%` }} />
            {over && <i className="cp-bud-gauge-out" style={{ left: `${(budget / scale) * 100}%`, width: `${((spend - budget) / scale) * 100}%` }} />}
            {budget != null && <i className="cp-bud-gauge-mark" style={{ left: `${(budget / scale) * 100}%` }} />}
          </div>
          <div className="cp-bud-line-facts fst-num">
            {b.leads ? <span>{plural(b.leads, 'lead')}</span> : <span className={spend > 0 ? 'is-over' : ''}>aucun lead</span>}
            {b.cpl_eur != null && (
              <span className={cplMax != null && num(b.cpl_eur) > cplMax ? 'is-over' : ''}>{eur2(num(b.cpl_eur))} / lead</span>
            )}
            {cplMax != null && <span>max {euros(cplMax)} / lead</span>}
          </div>
        </>
      )}
    </div>
  );
}

// Le mois en ruban : un jour par case. Au-dessus du budget, la case rougit et dit de combien ; dessous, elle dit la
// part du budget dépensée. Un point par budget (sa teinte, rouge s'il a dépassé). Survol : le détail du jour.
const wholeNum = (n) => count(Math.round(Math.abs(n)));

function DayTip({ d, h, hues, align }) {
  const spend = num(h.spend_eur) || 0, budget = num(h.daily_budget_eur);
  return (
    <Motion.span className={`cp-bud-tip is-${align}`} role="tooltip"
      initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.98 }}
      transition={{ duration: 0.18, ease: EASE }}>
      <b className="cp-bud-tip-head">{dayShort(d)}<span className="fst-num">{euros(spend)}{budget != null && <> / {euros(budget)}</>}</span></b>
      {(h.budgets || []).map((x) => {
        const s = num(x.spend_eur) || 0, b = num(x.daily_budget_eur);
        return (
          <span key={x.key} className={`cp-bud-tip-row${x.over_budget ? ' is-over' : ''}`}>
            <i style={{ background: hues.get(x.key)?.hue }} />{hues.get(x.key)?.label}
            <span className="fst-num">{euros(s)}{b != null && <> / {euros(b)}</>}</span>
          </span>
        );
      })}
    </Motion.span>
  );
}

function BudgetMonth({ history, hues, month, day, today, onPick, onMonth, canNext }) {
  const [hover, setHover] = useState(null);
  const byDay = new Map(history.map((h) => [h.day, h]));
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const days = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const closed = history.filter((h) => h.day < today && h.daily_budget_eur != null);
  const over = closed.filter((h) => num(h.spend_eur) > num(h.daily_budget_eur));
  const overSum = over.reduce((t, h) => t + num(h.spend_eur) - num(h.daily_budget_eur), 0);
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
          {[...hues].map(([key, v]) => <span key={key}><i style={{ background: v.hue }} />{v.label}</span>)}
          <span><i className="is-over" />au-dessus</span>
        </span>
      </div>
      <div className="cp-bud-cal" style={{ gridTemplateColumns: `repeat(${last}, minmax(0, 1fr))` }} onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => {
          const h = byDay.get(d);
          const spend = num(h?.spend_eur) || 0, budget = num(h?.daily_budget_eur);
          const state = d > today ? 'future' : !h || budget == null ? 'none' : spend > budget ? 'over' : d === today ? 'live' : 'ok';
          const value = !h ? null : budget == null ? (spend ? wholeNum(spend) : null)
            : state === 'over' ? `+${wholeNum(spend - budget)}` : `${Math.round((spend / budget) * 100)} %`;
          const label = h ? `${dayShort(d)} : ${euros(spend)}${budget != null ? ` pour ${euros(budget)} prévus` : ''}` : dayShort(d);
          return (
            <Motion.button key={d} type="button" className={`cp-bud-day is-${state}${d === day ? ' is-on' : ''}`}
              disabled={!h || d > today} onClick={() => onPick(d)} aria-label={label} aria-pressed={d === day}
              onMouseEnter={() => setHover(h ? d : null)} onFocus={() => setHover(h ? d : null)} onBlur={() => setHover(null)}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.014, duration: 0.35, ease: EASE }}>
              {d === day && <Motion.span layoutId="cp-bud-day-on" className="cp-bud-day-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
              <small className="fst-num">{Number(d.slice(8, 10))}</small>
              <b className="fst-num">{value || ''}</b>
              <span className="cp-bud-day-dots">
                {(h?.budgets || []).map((x) => (
                  <i key={x.key} className={x.over_budget ? 'is-over' : ''} style={{ '--hue': hues.get(x.key)?.hue }} />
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

// Budgets Ads : un mois se lit en une fois et reste gardé pour la session (un jour passé ne bouge plus) ; passer d'un
// jour à l'autre ne relit rien. Seul le jour en cours se relit, chaque minute tant que la page est visible, et dès
// qu'on y revient. Le mois d'avant se lit en avance pour s'ouvrir aussitôt.
const BUDGET_MONTHS = new Map();
const LIVE_MS = 60000;
const budgetsUrl = (since, until) => `/api/v1/lead-statistics/cockpit/budgets?since=${since}&until=${until}`;

function fetchBudgetMonth(month, today) {
  const { from, to } = monthRange(month, today);
  const key = `${month}|${to}`;
  if (!BUDGET_MONTHS.has(key)) {
    BUDGET_MONTHS.set(key, apiClient.get(budgetsUrl(from, to)).catch((e) => { BUDGET_MONTHS.delete(key); throw e; }));
  }
  return BUDGET_MONTHS.get(key);
}

function useBudgetMonth(month, today) {
  const [state, setState] = useState({ month: null, data: null, error: '', liveAt: null });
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
      const data = { ...s.data, history };
      BUDGET_MONTHS.set(key, Promise.resolve(data));
      return { ...s, data, liveAt: new Date() };
    });
  }).catch(() => {}), [month, today, key]);
  const reload = useCallback(() => {
    BUDGET_MONTHS.delete(key);
    return fetchBudgetMonth(month, today).then((data) => setState({ month, data, error: '', liveAt: live ? new Date() : null }));
  }, [key, month, today, live]);
  useEffect(() => {
    let gone = false;
    fetchBudgetMonth(month, today)
      .then((data) => {
        if (gone) return;
        setState({ month, data, error: '', liveAt: live ? new Date() : null });
        if (live) loadToday();
        setTimeout(() => { fetchBudgetMonth(shiftMonth(month, -1), today).catch(() => {}); }, 1500);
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

function BudgetsCard({ month: pageMonth }) {
  const today = parisToday();
  const [month, setMonth] = useState(pageMonth);
  const [day, setDay] = useState(() => lastOfMonth(pageMonth, today));
  useEffect(() => { setMonth(pageMonth); setDay(lastOfMonth(pageMonth, today)); }, [pageMonth]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, error, fresh, liveAt, reload } = useBudgetMonth(month, today);
  const goTo = useCallback((d) => {
    if (d > today) return;
    if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7));
    setDay(d);
  }, [month, today]);
  const goMonth = (by) => {
    const m = shiftMonth(month, by);
    if (`${m}-01` > today) return;
    setMonth(m);
    setDay(lastOfMonth(m, today));
  };
  const history = data?.history || [];
  const entry = (fresh && history.find((h) => h.day === day)) || history[history.length - 1];
  const shown = entry?.day || day;
  const isToday = shown === today;
  const keys = useMemo(() => {
    const out = new Map();
    for (const h of data?.history || []) for (const b of h.budgets || []) if (!out.has(b.key)) out.set(b.key, b.label);
    return out;
  }, [data]);
  const hues = useMemo(() => new Map([...keys].map(([k, label], i) => [k, { hue: BUDGET_HUES[i % BUDGET_HUES.length], label }])), [keys]);
  const lines = (entry?.budgets || []).map((b) => ({ ...b, hue: hues.get(b.key)?.hue }));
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
            <BudgetHero t={entry.total} lines={lines} isToday={isToday} liveAt={isToday ? liveAt : null} />
            <div className="cp-bud-side">
              {(entry.platforms || []).map((p) => (
                <section key={p.platform} className="cp-bud-plat">
                  <header className="cp-bud-plat-head">
                    <span className="cp-bud-plat-mark"><PlatformMark platform={p.platform} size={20} /></span>
                    <b>{p.label || PLATFORM_NAME[p.platform]}</b>
                    <span className="fst-num">{euros(num(p.spend_eur))}{p.daily_budget_eur != null && ` sur ${euros(num(p.daily_budget_eur))}`}</span>
                  </header>
                  {lines.filter((b) => b.platform === p.platform).map((b) => (
                    <BudgetLine key={b.key} b={b} day={shown} isToday={isToday} onSaved={reload} />
                  ))}
                </section>
              ))}
            </div>
          </div>
          <BudgetMonth key={dataMonth} history={history} hues={hues} month={dataMonth} day={shown} today={today} onPick={goTo}
            onMonth={goMonth} canNext={`${shiftMonth(dataMonth, 1)}-01` <= today} />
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

// Le jour en lecture : la forme de la carte se dessine tout de suite (grand chiffre, barre, quatre tuiles), un reflet la
// parcourt et une barre défile en haut. On voit que ça charge, et rien ne saute quand les chiffres arrivent.
function AdsDayLoading({ label }) {
  return (
    <Motion.div className="cp-skel" role="status" aria-live="polite"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <span className="cp-skel-run" aria-hidden="true" />
      <div className="cp-skel-top">
        <span className="cp-skel-b is-big" aria-hidden="true" />
        <span className="cp-skel-label">{label}<span className="cp-skel-dots" aria-hidden="true"><i /><i /><i /></span></span>
      </div>
      <span className="cp-skel-b is-bar" aria-hidden="true" />
      <div className="cp-tiles" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <Motion.span key={i} className="cp-skel-b is-tile" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 * i, duration: 0.3, ease: EASE }} />
        ))}
      </div>
    </Motion.div>
  );
}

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
  // Le jour d'avant se lit en avance : la flèche répond aussitôt.
  useEffect(() => {
    if (!day || !daily.data || day <= range.from) return;
    const before = shiftDay(day, -1);
    fetchAdsSpan(before, before).catch(() => {});
  }, [day, daily.data, range.from]);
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
    <Box title="Ads Meta" Icon={MetaLogo} tone="ads"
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
      {day && !a ? (daily.error ? <div className="cp-loading is-still">{daily.error}</div>
        : <AdsDayLoading label={`Lecture du ${dayTitle(day, today).toLowerCase()}`} />) : (
        <>
          <div className="cp-big is-ink fst-num">
            <Num value={a.leads} format={whole} duration={600} /><span className="cp-big-unit">{day ? 'leads reçus' : `leads reçus en ${monthName(month)}`}</span>
            {!day && (
              <span className="cp-per-day">
                <b>
                  {perDay(ads.leads, daysIn(range.from, range.to))}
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
              <Mini label="Dépensé" value={a.spend_eur == null ? '–' : eur2(a.spend_eur)} sub="Détail" />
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
  const { data: d, loading, error, updating } = useCockpit(range);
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
          <AnimatePresence>
            {updating && (
              <Motion.span key="sync" className="cp-bud-live cp-month-sync" initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}><i />Mise à jour</Motion.span>
            )}
          </AnimatePresence>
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
          <BudgetsCard key={`b-${month}`} month={month} />
          <PresenceCard rdv={d.rdv} />
          <ActivityCard a={d.activity} />
        </div>
      )}
      {d && <ChannelDrawer d={d} channel={open} month={month} onClose={close} />}
    </Page>
  );
}
