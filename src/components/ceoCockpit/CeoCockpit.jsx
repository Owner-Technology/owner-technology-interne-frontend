// Tableau de bord du CEO (premier jet, 01/12/2026) : une page, sans onglets, avec ce qu'on demande chaque mois. Les
// ventes, les ads Meta et leur closing (leads du mois et des mois d'avant), la présence aux RDV et la paie des
// setters. Le serveur compte (/api/v1/lead-statistics/cockpit), la page montre.
// Style Owner (kit Finance) ; les canaux en étiquettes « ticket » aux couleurs des canaux d'acquisition.
// Mouvement (dev 17/12/2026 : « le détail des leads […] bien intégré avec le style de la page ») : dans le panneau de
// l'organique, une source se déplie en hauteur sur ses leads et son chevron tourne ; ouvrir une source referme
// l'autre. Mouvement réduit : le chevron ne tourne plus, la liste apparaît en fondu.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import {
  ArrowUpRight, CalendarCheck, ChevronLeft, ChevronRight, Briefcase, Gift, Globe, Handshake, Megaphone, Phone, PhoneOutgoing,
  Presentation, Trophy, Users, UtensilsCrossed, HardHat, Ambulance, Baby, Pill, Truck, HandHeart, Laptop, Building2, KeyRound, Store,
  TrendingUp, TrendingDown, ChevronRight as Chevron, X, Calculator,
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { EASE } from '../perfSales/motion.jsx';
import { Num, Page, Segmented } from '../../pages/TrackingSheetFinance/components/PageKit.jsx';
import { Collapse } from '../../pages/TrackingSheetFinance/statistics/parts.jsx';
import { count, dayShort, eur, plural } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { acquisitionColor, acquisitionFamily } from '../../utils/acquisitionColors.js';
import { parisToday } from '../../utils/parisDates.js';
import { Box, Mini, RdvBlock } from './parts.jsx';
import {
  RDV_PARTS, cpl, dayName, dayTitle, daysIn, eur2, euros, monthName, monthRange, pct1, perDay, shiftDay, shiftMonth,
} from './figures.js';
import BudgetsCard from './BudgetsCard.jsx';
import WebinarTab, { CohortPick } from './WebinarTab.jsx';
import CreativeThumb from '../../pages/MetaAds/CreativeThumb.jsx';
import { cockpitTheme } from '../../pages/MetaAds/theme.js';
import AdSwitch from './AdSwitch.jsx';
import { AdsRights } from './adsRights.js';
import { FacebookMark, InstagramMark, LinkedinMark, MetaLogo, TiktokMark, YoutubeMark } from './AdsMark.jsx';
import LeadStar from '../leadCount/LeadStar.jsx';
import './cockpit.css';

// La page Meta Ads, chargée seulement à l'ouverture de son onglet.
const MetaAds = lazy(() => import('../../pages/MetaAds/index.jsx'));

const monthLabel = (m) => `${monthName(m)} ${m.slice(0, 4)}`;
const whole = (n) => count(Math.round(n || 0));
const decimal = (n) => String(n).replace('.', ',');

const CHANNEL_ICON = {
  meta_ads: Megaphone, cold_call: Phone, webinar: Presentation, setters: PhoneOutgoing, organic: Globe, partners: Handshake,
  referral: Gift, linkedin: Briefcase,
};
const CHANNEL_KEY = { setters: 'ccs', organic: 'web' };   // clés du board → palette commune
// Les setters vendent aussi dans le webinaire : leur canal à eux, c'est le cold call des setters.
const CHANNEL_LABEL = { setters: 'Cold call setter' };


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

// Les leads d'un canal, source par source (dev 17/12/2026, l'organique : les liens du site et des réseaux, le simulateur).
// Même lecture que la carte Ads Meta par secteur : une barre de couleur, une ligne par source ; une source se déplie sur
// ses leads, chacun avec où il en est (les couleurs de la carte Présence). La somme des sources = les leads de la ligne.
// Un lien porte aussi ses visites (calendrier ouvert), dans l'ordre du parcours : visites, leads, R1 honorés, ventes.
const SOURCE_ICON = {
  site: Globe, instagram: InstagramMark, facebook: FacebookMark, linkedin: LinkedinMark, youtube: YoutubeMark, tiktok: TiktokMark,
  simulator: Calculator,
};
const SOURCE_TONE = {
  site: ['#bfe7ed', '#22626b'], instagram: ['#f4c2d4', '#86304f'], facebook: ['#b8d2f4', '#1f4c85'],
  linkedin: ['#f0dfb4', '#6e5516'], youtube: ['#f7cdc2', '#8c3b2a'], tiktok: ['#ddd9d3', '#3f3c38'], simulator: ['#d9c7ee', '#55358a'],
};
const RDV_COLOR = Object.fromEntries(RDV_PARTS.map(([k, , color]) => [k, color]));
const RDV_NAME = { r1: 'R1', r2: 'R2' };

// Où en est un lead : signé, sinon son dernier RDV et son statut, sinon l'étape écrite sur sa fiche.
function leadState(l) {
  if (l.step === 'signed') return { label: 'Signé', signed: true };
  const k = RDV_NAME[l.step];
  if (!k) return { label: l.status || 'Sans RDV' };
  const label = {
    held: `${k} honoré`, no_show: `Absent au ${k}`, cancelled: `${k} annulé`, to_reschedule: `${k} à reprogrammer`,
    to_qualify: `${k} à qualifier`, upcoming: `${k} le ${dayShort(l.rdv_at)}`,
  }[l.state] || k;
  return { label, color: RDV_COLOR[l.state] };
}

function SourceTicket({ k, label }) {
  const Icon = SOURCE_ICON[k] || Globe;
  const tone = SOURCE_TONE[k] || SECTOR_OTHER;
  return (
    <span className="cp-ticket is-small" style={{ '--tk-bg': tone[0], '--tk-ink': tone[1] }}>
      <span className="cp-ticket-icon"><Icon size={13} strokeWidth={2.2} /></span>
      <span className="cp-ticket-label">{label}</span>
    </span>
  );
}

function ChannelLeads({ detail }) {
  const [open, setOpen] = useState(null);
  const total = detail.sources.reduce((t, x) => t + x.leads, 0);
  const counted = detail.sources.some((x) => x.visits != null);   // les visites des liens, quand le serveur les connaît
  const bySource = useMemo(() => detail.leads.reduce((acc, l) => { (acc[l.source] ||= []).push(l); return acc; }, {}), [detail.leads]);
  return (
    <section className="cp-leads">
      <span className="cp-drawer-eyebrow">Leads par source</span>
      {total > 0 && (
        <div className="cp-stack is-thin" aria-hidden="true">
          {detail.sources.filter((x) => x.leads).map((x) => <i key={x.key} style={{ flexGrow: x.leads, background: (SOURCE_TONE[x.key] || SECTOR_OTHER)[0] }} />)}
        </div>
      )}
      <div className="cp-sources">
        {detail.sources.map((x) => {
          const shown = open === x.key;
          const Row = x.leads ? 'button' : 'div';
          return (
            <div key={x.key} className="cp-source">
              <Row className={`cp-source-row${x.leads ? ' is-link' : ' is-none'}${shown ? ' is-open' : ''}${counted ? ' has-visits' : ''}`}
                {...(x.leads ? { type: 'button', 'aria-expanded': shown, onClick: () => setOpen(shown ? null : x.key) } : {})}>
                <span className="cp-channel-name"><SourceTicket k={x.key} label={x.label} /></span>
                {counted && <span className="cp-source-visits fst-num">{x.visits != null ? plural(x.visits, 'visite') : ''}</span>}
                <span className="cp-channel-n fst-num"><b>{plural(x.leads, 'lead')}</b><small>{x.leads ? `${plural(x.held, 'R1 honoré')}` : ''}</small></span>
                <span className="cp-source-sales fst-num">{plural(x.sales, 'vente')}</span>
                <Chevron className="cp-source-go" size={15} aria-hidden="true" />
              </Row>
              <Collapse open={shown}>
                <div className="cp-source-leads">
                  {(bySource[x.key] || []).map((l) => {
                    const st = leadState(l);
                    return (
                      <div key={l.id} className="cp-srclead">
                        <div className="cp-sale-main">
                          <b>{l.name || l.company || 'Sans nom'}</b>
                          <span>{[l.name ? l.company : null, dayLabel(l.at), l.sales].filter(Boolean).join(' · ')}</span>
                        </div>
                        <span className={`cp-srcstate${st.signed ? ' is-signed' : ''}`}>
                          {st.color && <i style={{ background: st.color }} aria-hidden="true" />}{st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          );
        })}
      </div>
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
  const leads = (d.channel_leads || {})[channel];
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
              {leads && <ChannelLeads key={`${channel}-${month}`} detail={leads} />}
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

// Couleur d'étiquette par secteur (fond pastel, encre foncée), comme les canaux de la carte Ventes. Les secteurs n'en
// prennent aucune des canaux : rien ne se confond d'une carte à l'autre. Sans secteur = gris, hachuré dans la barre.
const SECTOR_COLOR = {
  btp: ['#f6d29a', '#7a4a10'], restauration: ['#f7b9a8', '#8a3524'], esn: ['#b8d2f4', '#1f4c85'], immobilier: ['#d9c7ee', '#55358a'],
  transport: ['#a9e0d6', '#1f6257'], ambulance: ['#f4c2d4', '#86304f'], micro_creche: ['#fde59a', '#6f5a0a'], pharmacie: ['#c4e6b0', '#365f1f'],
  service_personne: ['#f1cfe0', '#7b3459'], marchand_biens: ['#d6dbe2', '#3c4a5c'], commerce_artisanat: ['#ecd7bd', '#6b4a24'],
};
const SECTOR_OTHER = ['#e4e0f0', '#4c4470'];
const SECTOR_NONE = ['#ebe7e1', '#6b655c'];

function SectorTicket({ k, label, tone }) {
  const Icon = SECTOR_ICON[k] || (k === 'broad' ? Globe : Briefcase);
  return (
    <span className="cp-ticket is-small" style={{ '--tk-bg': tone[0], '--tk-ink': tone[1] }}>
      <span className="cp-ticket-icon"><Icon size={13} strokeWidth={2.2} /></span>
      <span className="cp-ticket-label">{label}</span>
    </span>
  );
}

// Les leads du mois par secteur, lus comme les ventes par canal (dev 04/12/2026) : une barre de couleur, puis une
// ligne par secteur, son étiquette, ses leads, sa part. Le closing vient des leads des 3 mois (assez pour un taux).
function AdsSectors({ s, windowLabel }) {
  if (!s || !s.total) return null;
  const perf = Object.fromEntries((s.performance || []).map((x) => [x.key, x]));
  const known = s.top.reduce((t, x) => t + x.leads, 0);
  const other = Math.max(0, s.total - (s.without_sector || 0) - known);
  const rows = [
    ...s.top.map((x) => ({ key: x.key, label: SECTOR_SHORT[x.key] || x.label, n: x.leads, tone: SECTOR_COLOR[x.key] || SECTOR_OTHER, perf: perf[x.key] })),
    other ? { key: 'other', label: 'Autres secteurs', n: other, tone: SECTOR_OTHER } : null,
    s.without_sector ? { key: 'broad', label: 'Sans secteur', n: s.without_sector, tone: SECTOR_NONE, perf: s.broad, hatch: true } : null,
  ].filter(Boolean);
  const bestKey = s.best?.sales ? s.best.key : null;
  return (
    <>
      <div className="cp-stack" aria-hidden="true">
        {rows.map((x) => <i key={x.key} className={x.hatch ? 'is-hatch' : ''} style={{ flexGrow: x.n, background: x.hatch ? undefined : x.tone[0] }} />)}
      </div>
      <div className="cp-channels">
        {rows.map((x) => (
          <div key={x.key} className="cp-channel" title={x.perf?.closing_pct != null ? `Closing des leads ${windowLabel} : ${plural(x.perf.sales, 'vente')} sur ${count(x.perf.leads)}` : undefined}>
            <span className="cp-channel-name">
              <SectorTicket k={x.key} label={x.label} tone={x.tone} />
              {x.key === bestKey && <span className="cp-profit-pill">Meilleur closing</span>}
            </span>
            <span className="cp-channel-n fst-num"><b>{plural(x.n, 'lead')}</b><small>{x.perf?.closing_pct != null ? `closing ${pct1(x.perf.closing_pct)}` : ''}</small></span>
            <span className="cp-channel-share fst-num">{Math.round((x.n / s.total) * 100)} %</span>
          </div>
        ))}
      </div>
    </>
  );
}

// Ventes signées dans le mois sur des leads Meta du mois ou des deux mois d'avant : le mois d'arrivée des leads en sous-titre.
function salesSub(ads) {
  const parts = [...(ads.by_month || [])].filter((m) => m.sales).sort((x, y) => (x.month < y.month ? -1 : 1));
  if (!parts.length) return 'aucune sur 3 mois';
  if (parts.length === 1) return `leads ${/^[aeiouéè]/i.test(monthName(parts[0].month)) ? "d'" : 'de '}${monthName(parts[0].month)}`;
  return parts.map((m) => `${m.sales} ${monthName(m.month).slice(0, 4)}.`).join(' · ');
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

// Dépense Meta de la période, lisible d'un coup d'œil : combien, où est allé l'argent, puis pub par pub comme le
// Gestionnaire de publicités (campagne, ensemble de publicités, publicité), avec le visuel de chaque pub.
const SMALL_AD_EUR = 1;
const SPEND_COLORS = ['#3f9d4f', '#93c98a', '#c9e4c1', '#e3d3a8', '#d8d3cb'];
const THUMB_T = cockpitTheme();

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
  const intake = a?.intake || {};
  const first = ads.window?.months?.[ads.window.months.length - 1];
  const windowLabel = first ? `${/^[aeiouéè]/i.test(monthName(first)) ? "d'" : 'de '}${monthName(first)} à ${monthName(month)}` : '';
  const metaLate = day && a && a.meta_status !== 'ok';
  const reasons = [
    intake.small_revenue ? `${intake.small_revenue} CA sous 100 000 €` : null,
    intake.duplicate ? `${intake.duplicate} déjà reçu${intake.duplicate > 1 ? 's' : ''} avant` : null,
    intake.other ? `${intake.other} autres` : null,
  ].filter(Boolean).join(', ');
  return (
    <Box title="Ads Meta" Icon={MetaLogo} className="cp-ads-card"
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
          <div className="cp-big fst-num">
            <span><Num value={a.leads} format={whole} duration={600} /><LeadStar counted={a.lead_count} /></span><span className="cp-big-unit">leads</span>
            {!day && <span className="cp-ads-pace">·&nbsp;{perDay(ads.leads, daysIn(range.from, range.to))} par jour<Trend t={ads.trend} /></span>}
          </div>
          <div className="cp-hero-facts cp-ads-facts">
            <button type="button" className="cp-mini is-link" onClick={() => setDetail(true)} aria-label="Détail de la dépense">
              <span className="cp-mini-label">Dépensé</span>
              <span className="cp-mini-value fst-num">{a.spend_eur == null ? '–' : eur2(a.spend_eur)}<ChevronRight size={15} strokeWidth={2.2} /></span>
              {metaLate && <span className="cp-mini-sub is-late">Meta pas encore à jour</span>}
            </button>
            <Mini label="Coût par lead" value={a.cpl_eur == null ? '–' : eur(a.cpl_eur, 2)} />
            <span title={reasons || undefined}>
              <Mini label="Affectés" value={count(intake.assigned || 0)}
                sub={intake.not_assigned ? `${count(intake.not_assigned)} écartés` : 'aucun écarté'} />
            </span>
          </div>
          <AdsSectors s={a.sectors} windowLabel={windowLabel} />
          {toCut.length > 0 && (
            <button type="button" className="cp-cut-line" onClick={() => setDetail(true)}>
              <span className="cp-cut-tag">À couper</span>
              <span>{toCut.map((x) => x.ad).join(', ')} : inscrit encore à un webinaire passé</span>
            </button>
          )}
          {!day && (
            <div className="cp-ads-foot fst-num">
              <span><b>{count(ads.window?.sales || 0)}</b> {(ads.window?.sales || 0) > 1 ? 'ventes signées' : 'vente signée'} en {monthName(month)}</span>
              <small>{salesSub(ads)}</small>
            </div>
          )}
          <SpendDrawer open={detail} title={day ? dayTitle(day, today) : `${monthName(month)[0].toUpperCase()}${monthName(month).slice(1)}`}
            state={spend} onClose={closeDetail} />
        </>
      )}
    </Box>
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
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState('overview');
  // Onglet Webinaire : la cohorte choisie (null = la dernière) et la liste lue par l'onglet, pour l'en-tête.
  const [cohort, setCohort] = useState(null);
  const [cohorts, setCohorts] = useState({ list: [], shown: null });
  const onCohorts = useCallback((list, shown, fresher) => setCohorts({ list, shown, updating: !!fresher }), []);
  const close = useCallback(() => setOpen(null), []);
  const isCurrent = month === today.slice(0, 7);

  return (
    <AdsRights.Provider value={!!d?.can_edit}>
    <Page title="Gestion des ads"
      actions={tab === 'webinar' ? (
        <div className="cp-cohort-pick">
          <AnimatePresence>
            {cohorts.updating && (
              <Motion.span key="sync" className="cp-bud-live cp-month-sync" initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}><i />Mise à jour</Motion.span>
            )}
          </AnimatePresence>
          <CohortPick cohorts={cohorts.list} value={cohort ?? cohorts.shown} onChange={setCohort} />
        </div>
      ) : (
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
      {error && !['meta', 'webinar'].includes(tab) && <div className="cp-error">{error}</div>}
      {!d && loading && !['meta', 'webinar'].includes(tab) && <div className="cp-loading">Chargement des chiffres de {monthLabel(month)}…</div>}
      {/* Monté dès l'ouverture et seulement caché : les chiffres Meta se lisent pendant qu'on regarde la vue d'ensemble. */}
      <div hidden={tab !== 'meta'}>
        <Suspense fallback={tab === 'meta' ? <div className="cp-loading">Chargement de Meta Ads…</div> : null}>
          <MetaAds cockpit={{ since: range.from, until: range.to, label: monthLabel(month), }} />
        </Suspense>
      </div>
      {/* Le webinaire se lit par cohorte, sur toute sa vie : pas de mois ici, l'onglet choisit sa cohorte. */}
      {tab === 'webinar' && <WebinarTab cohort={cohort} onCohorts={onCohorts} />}
      {d && !['overview', 'meta', 'webinar'].includes(tab) && <div className="cp-soon">{TABS.find((t) => t.key === tab).label} : à venir.</div>}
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
    </AdsRights.Provider>
  );
}
