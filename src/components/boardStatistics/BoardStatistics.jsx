import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { CalendarClock, CalendarRange, ChevronRight, CircleHelp, FileCheck2, FileSignature, FileX2, Hourglass, LogOut, MailX, Trophy, Undo2,
  UserCheck, UserX, X } from 'lucide-react';
import { EASE } from '../perfSales/motion.jsx';
import { monthLabel, rangeLabel } from '../../pages/TrackingSheetFinance/statistics/period.js';
import { Avatar, Num, Pill } from '../../pages/TrackingSheetFinance/statistics/parts.jsx';
import { count, dayFR, pct, plural } from '../../pages/TrackingSheetFinance/statistics/model.js';
import { PeriodControl } from '../../pages/TrackingSheetFinance/statistics/StatisticsView.jsx';
import { StatisticsSource, useStatistic } from '../../pages/TrackingSheetFinance/statistics/useStatistics.js';
import { Mini } from '../ceoCockpit/parts.jsx';
import '../../pages/TrackingSheetFinance/statistics/statistics.css';
import '../ceoCockpit/cockpit.css';
import './boardStatistics.css';

// Statistiques du board (demande du Client Success, 03/12/2026), mises en page d'après une page Notion (dev 08/12/2026 :
// « inspire-toi un peu de ce style de page ») : chaque section a son titre hors de la carte (picto et libellé gris, la
// pastille à droite) ; la carte, blanche à filet fin, se coupe en deux : à gauche, centrés, le chiffre en grand, son calcul,
// la barre empilée ; à droite, une ligne par état, une barre verticale à sa couleur (en pointillé tant que l'état n'est pas
// tranché), son nom, puis le nombre et la part. Une ligne ouvre ses clients à droite.
// Les no show sont ceux qualifiés par le Client Success (depuis le 20/11/2026), jamais déduits ; les clients d'avant
// sont hors calcul.
const SOURCE = '/api/v1/optilex/statistics';

// Une couleur = un état, la même dans la barre, l'étiquette et la liste ; celles de la présence aux RDV de Gestion des ads
// (venu vert, absent rose, à qualifier jaune, à venir lavande). `ink` : le texte de l'étiquette sur sa teinte.
const ONBOARDING = {
  no_show: { label: 'Jamais venus', color: '#f0a3a0', ink: '#8c2f28', Icon: UserX },
  reported: { label: 'Venus après un no show', color: '#f5c08f', ink: '#86501a', Icon: Undo2 },
  held: { label: 'Venus', color: '#4cc96f', ink: '#1a5c2f', Icon: UserCheck },
  to_confirm: { label: 'Non qualifiés', color: '#f3dc8c', ink: '#6f5600', Icon: CircleHelp, pending: true },
  upcoming: { label: 'À venir', color: '#c7bce4', ink: '#4a3d82', Icon: CalendarClock, pending: true },
};
const UPCOMING = ['upcoming', 'rescheduling', 'none'];
const onboardingKey = (r) => (UPCOMING.includes(r.onboarding) ? 'upcoming' : r.onboarding);
const OPTILEX = {
  signed: { label: 'Signée', tone: 'green', color: '#4cc96f', ink: '#1a5c2f', Icon: FileCheck2 },
  waiting: { label: 'En attente', tone: 'amber', color: '#f3dc8c', ink: '#6f5600', Icon: Hourglass, pending: true },
  never: { label: 'Jamais signée', tone: 'red', color: '#f0a3a0', ink: '#8c2f28', Icon: FileX2 },
  not_sent: { label: 'Jamais envoyée', tone: 'ghost', color: '#dedad3', ink: '#6b665e', Icon: MailX },
};
// Délai : une seule teinte, du plus court (clair) au plus long (foncé).
const DELAY_COLORS = ['#d9d5ce', '#aaa59d', '#77726b', '#3f3c38'];
const EXIT = { retracted: { label: 'Rétractation', tone: 'red' }, terminated: { label: 'Résiliation', tone: 'red' }, pending: { label: 'Sortie en cours', tone: 'amber' } };
const days = (n) => (n == null ? '–' : `${String(n).replace('.', ',')} j`);
const share = (n, total) => (total ? (n || 0) / total : null);
const short = (iso) => (iso ? dayFR(iso).slice(0, 5) : '');
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Ordre des clients d'un sales : no show, venus ensuite, non qualifiés, venus, puis le reste.
const CASES = { no_show: 0, reported: 1, to_confirm: 2, held: 3 };

const inBucket = (key) => {
  const [low, high] = key.split('-').map((v) => (v === '' ? null : Number(v)));
  return (r) => !r.onboarded_before && r.delay_days != null && r.delay_days >= low && (high == null || r.delay_days <= high);
};
const isExited = (r) => r.exit === 'retracted' || r.exit === 'terminated';

export function StatisticsPeriod(props) {
  return <div className="fst-root fst-embed bst-period"><PeriodControl {...props} /></div>;
}

function Stack({ parts }) {
  const shown = parts.filter((p) => p.n);
  if (!shown.length) return null;
  return (
    <div className="cp-stack" aria-hidden="true">
      {shown.map((p) => <i key={p.key} style={{ flexGrow: p.n, background: p.color }} />)}
    </div>
  );
}

// Étiquette d'un état, dessinée comme le « ticket » des canaux de Gestion des ads : le picto et le nom sur la teinte de l'état.
function StateTicket({ state }) {
  const { Icon } = state;
  return (
    <span className="cp-ticket is-small" style={{ '--tk-bg': state.color, '--tk-ink': state.ink }}>
      <span className="cp-ticket-icon"><Icon size={13} strokeWidth={2.2} /></span>
      <span className="cp-ticket-label">{state.label}</span>
    </span>
  );
}

// Une section : son titre hors de la carte (picto et libellé gris, la pastille à droite), puis la carte.
function Section({ title, aside, children, ...props }) {
  const { Icon } = props;
  return (
    <section className="bst-sec">
      <header className="bst-sec-head">
        <h3 className="bst-sec-title"><Icon size={16} strokeWidth={1.8} aria-hidden="true" />{title}</h3>
        {aside}
      </header>
      <div className="bst-card">{children}</div>
    </section>
  );
}

// Une ligne d'état : barre verticale à la couleur de l'état (pointillée s'il n'est pas tranché), nom, puis nombre et part.
// Une ligne à zéro reste à sa place, effacée, sans rien à ouvrir.
function Row({ color, pending, label, n, unit = 'client', total, title, onOpen }) {
  return (
    <button type="button" className={`bst-row${pending ? ' is-pending' : ''}`} style={{ '--state': color }} onClick={onOpen} disabled={!n} title={title}>
      <span className="bst-row-bar" aria-hidden="true" />
      <span className="bst-row-text">
        <span className="bst-row-title">{label}</span>
        <span className="bst-row-meta fst-num"><b>{plural(n || 0, unit)}</b>{total ? <span>{pct(share(n, total), 0)}</span> : null}</span>
      </span>
      <ChevronRight className="bst-row-go" size={15} aria-hidden="true" />
    </button>
  );
}

// La carte coupée en deux : le chiffre et son calcul à gauche, les états à droite.
function Split({ hero, rows }) {
  return (
    <div className="bst-split">
      <div className="bst-hero">{hero}</div>
      <div className="bst-rows">{rows}</div>
    </div>
  );
}

function NoShowHero({ d, clients, onOpen }) {
  const o = d.onboarding;
  const base = clients.filter((r) => r.no_show_base);
  const n = (key) => base.filter((r) => onboardingKey(r) === key).length;
  const parts = Object.entries(ONBOARDING).map(([key, v]) => ({ key, ...v, n: n(key) }));
  return (
    <Section title="No show à l’onboarding" Icon={UserX}
      aside={<span className="cp-pill fst-num" title={`No show qualifiés par les CSM depuis le ${short(o.since)}`}>Depuis le {short(o.since)}</span>}>
      <Split
        hero={<>
          <div className="cp-big fst-num">
            <Num value={o.rate == null ? null : o.rate * 100} format={(v) => pct(v / 100)} /><span className="cp-big-unit">de no show</span>
          </div>
          <div className="cp-hero-facts">
            <Mini label="No show qualifiés" value={count(o.no_show)} sub={o.reported ? `dont ${count(o.reported)} venu${o.reported > 1 ? 's' : ''} ensuite` : undefined} />
            <Mini label="Onboardings passés" value={count(o.due)} sub="venus ou no show" />
          </div>
          <Stack parts={parts} />
          {o.before_qualification > 0 && (
            <button type="button" className="bst-foot" onClick={() => onOpen({ kind: 'onboarding', title: `Onboardings d’avant le ${short(o.since)}`,
              sub: 'Hors calcul : pas encore de qualification par les CSM', test: (r) => !r.no_show_base })}>
              {plural(o.before_qualification, 'client')} d’avant le {short(o.since)}, hors calcul
            </button>
          )}
        </>}
        rows={parts.map((p) => (
          <Row key={p.key} color={p.color} pending={p.pending} label={p.label} n={p.n} total={base.length}
            onOpen={() => onOpen({ kind: 'onboarding', eyebrow: 'Onboarding', state: ONBOARDING[p.key], title: p.label,
              test: (r) => r.no_show_base && onboardingKey(r) === p.key })} />
        ))} />
    </Section>
  );
}

// Un nom saisi en capitales (tout en capitales) s'affiche comme les autres.
const nameCase = (name) => String(name || '').split(' ').map((w) => (w.length > 1 && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(' ');
const delayText = (spread) => (spread?.count ? days(spread.median) : '–');
const noShowCell = (n) => (n.due ? <>{n.no_show}<small> / {n.due}</small></> : <span className="bst-muted">–</span>);
const rateCell = (n) => <b className={`fst-num${n.no_show ? ' bst-out' : ' bst-muted'}`}>{n.due ? pct(n.rate, 0) : '–'}</b>;
const quiet = (n) => <span className={n ? '' : 'bst-muted'}>{n || 0}</span>;

// Les ventes comptées sans fiche client : hors calcul, listées.
function UnlinkedFoot({ d, onOpen }) {
  if (!d.without_client?.length) return null;
  return (
    <button type="button" className="bst-foot" onClick={() => onOpen({ kind: 'unlinked', title: 'Ventes sans fiche client', sub: 'Hors calcul', rows: d.without_client })}>
      {plural(d.without_client.length, 'vente')} sans fiche client, hors calcul
    </button>
  );
}

// Tableau de détail, le même pour les mois et pour les sales : mêmes colonnes, même grille, en-tête à deux niveaux
// (Onboarding, Convention Opti'Lex). `compact` : sans les colonnes de la convention (la carte de la convention est à côté).
function DetailHead({ first, compact }) {
  return (
    <>
      <div className={`bst-tr bst-detail-tr is-group${compact ? ' is-compact' : ''}`} role="presentation">
        <span className="bst-group is-onboarding">Onboarding</span>
        {!compact && <span className="bst-group is-optilex">Convention Opti’Lex</span>}
      </div>
      <div className={`bst-tr bst-detail-tr is-head${compact ? ' is-compact' : ''}`} role="row">
        <span role="columnheader">{first}</span><span role="columnheader">Clients</span><span role="columnheader">Délai médian</span>
        <span role="columnheader">No show</span><span role="columnheader">Taux</span>
        {!compact && <><span role="columnheader">En attente</span><span role="columnheader">Jamais signée</span></>}
        <span role="columnheader">Sortis</span><span />
      </div>
    </>
  );
}

function DetailRow({ name, m, compact, total, onOpen }) {
  return (
    <button type="button" role="row" className={`bst-tr bst-detail-tr is-link${total ? ' is-total' : ''}${compact ? ' is-compact' : ''}`} onClick={onOpen}>
      <span className="bst-rank-who">{name}</span>
      <span className="fst-num">{m.clients}</span>
      <span className="fst-num">{delayText(m.delay)}</span>
      <span className="fst-num">{noShowCell(m.no_show)}</span>
      {rateCell(m.no_show)}
      {!compact && <><span className="fst-num">{quiet(m.optilex.waiting)}</span><span className="fst-num">{quiet(m.optilex.never)}</span></>}
      <span className={`fst-num${m.exited ? ' bst-out' : ' bst-muted'}`}>{m.exited || 0}</span>
      <ChevronRight className="cp-channel-go" size={15} />
    </button>
  );
}

// Le détail sales par sales (dev 08/12/2026), aux règles des cartes : taux de no show le plus haut en tête, puis délai,
// convention et sorties. Chaque ligne ouvre les clients du sales.
const SALES_SHOWN = 8;
// `compact` (un seul mois, à côté de la convention) : sans les colonnes de la convention.
function SalesBox({ people, onOpen, compact, foot }) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, SALES_SHOWN);
  return (
    <Section title="Par sales" Icon={Trophy}>
      <div className="bst-table" role="table" aria-label="Détail par sales">
        <DetailHead first="Sales" compact={compact} />
        {shown.map((p) => (
          <DetailRow key={p.key} m={p} compact={compact}
            name={<><Avatar name={nameCase(p.name)} /><b>{nameCase(p.name)}</b></>}
            onOpen={() => onOpen({ kind: 'all', eyebrow: 'Sales', title: nameCase(p.name), sub: plural(p.clients, 'client signé', 'clients signés'),
              test: (r) => r.sales_key === p.key, order: (r) => CASES[r.no_show_base ? r.onboarding : 'old'] ?? 4 })} />
        ))}
      </div>
      {people.length > SALES_SHOWN && (
        <button type="button" className="bst-foot bst-more" onClick={() => setAll((v) => !v)}>{all ? 'Voir moins' : `Voir les ${people.length} sales`}</button>
      )}
      {foot}
    </Section>
  );
}

// Mois par mois (mois de signature) depuis le premier mois des statistiques, et la ligne Total, qui est celle des cartes.
function MonthsBox({ d, onOpen }) {
  const total = { clients: d.totals.clients, delay: d.delay, no_show: d.onboarding, optilex: d.optilex, exited: d.totals.exited };
  const open = (title, clients, test) => () => onOpen({ kind: 'all', eyebrow: 'Signés en', title, sub: plural(clients, 'client signé', 'clients signés'), test });
  return (
    <Section title="Mois par mois" Icon={CalendarRange}>
      <div className="bst-table" role="table" aria-label="Détail mois par mois">
        <DetailHead first="Signés en" />
        {d.by_month.map((m) => {
          const label = capitalize(monthLabel(m.month));
          return <DetailRow key={m.month} m={m} name={label} onOpen={open(label, m.clients, (r) => (r.signed_on || '').slice(0, 7) === m.month)} />;
        })}
        {d.by_month.length > 1 && <DetailRow m={total} name="Total" total onOpen={open('Tous les mois', total.clients, () => true)} />}
      </div>
      <UnlinkedFoot d={d} onOpen={onOpen} />
    </Section>
  );
}

function DelayBox({ d, onOpen }) {
  const delay = d.delay;
  const measured = delay.count || 0;
  const parts = delay.buckets.map((b, i) => ({ key: b.key, n: b.clients, color: DELAY_COLORS[i], label: b.label }));
  return (
    <Section title="Délai signature → onboarding" Icon={CalendarClock}>
      <Split
        hero={<>
          <div className="cp-big fst-num">
            <Num value={delay.median} format={(n) => String(Math.round(n * 10) / 10).replace('.', ',')} /><span className="cp-big-unit">jours en médiane</span>
          </div>
          <div className="cp-hero-facts">
            <Mini label="Moyenne" value={days(delay.mean)} />
            <Mini label="90 % en moins de" value={days(delay.p90)} />
            <Mini label="Pas encore onboardés" value={count(delay.pending)} sub={`${count(measured)} mesurés sur ${count(d.totals.clients)}`} />
          </div>
          <Stack parts={parts} />
        </>}
        rows={parts.map((p) => (
          <Row key={p.key} color={p.color} label={p.label} n={p.n} total={measured}
            onOpen={() => onOpen({ kind: 'delay', eyebrow: 'Délai signature → onboarding', title: p.label, test: inBucket(p.key) })} />
        ))} />
    </Section>
  );
}

function OptilexBox({ d, onOpen }) {
  const o = d.optilex;
  const total = d.totals.clients;
  const parts = Object.entries(OPTILEX).map(([key, v]) => ({ key, ...v, n: o[key] }));
  return (
    <Section title="Convention Opti’Lex" Icon={FileSignature}>
      <Split
        hero={<>
          <div className="cp-big fst-num">
            <Num value={share(o.never, total) == null ? null : share(o.never, total) * 100} format={(n) => pct(n / 100)} /><span className="cp-big-unit">jamais signée</span>
          </div>
          <div className="cp-hero-facts">
            <Mini label="Signée en" value={o.days.median === 0 ? 'le jour même' : days(o.days.median)} sub="médiane" />
            <Mini label="90 % en moins de" value={days(o.days.p90)} />
          </div>
          <Stack parts={parts} />
        </>}
        rows={parts.map((p) => (
          <Row key={p.key} color={p.color} pending={p.pending} label={p.label} n={p.n} total={total}
            title={p.key === 'never' ? `Pas signée plus de ${o.never_after_days} jours après la signature Owner` : undefined}
            onOpen={() => onOpen({ kind: 'optilex', eyebrow: 'Convention Opti’Lex', state: OPTILEX[p.key], title: p.label, test: (r) => r.optilex === p.key })} />
        ))} />
    </Section>
  );
}

// Sorties selon le parcours : trois tableaux côte à côte, par profil le nombre de sortis et leur part. Les profils portent
// le nom des cartes (`names`), la tranche de délai garde le sien.
function ExitTable({ title, groups, names, test, kind, onOpen }) {
  return (
    <div className="bst-exit-col">
      <div className="cp-tr is-head bst-exit-tr"><span>{title}</span><span>Clients</span><span>Sortis</span><span>Part</span></div>
      {groups.filter((g) => g.clients).map((g) => {
        const label = names?.[g.key]?.label || g.label;
        return (
          <button key={g.key} type="button" className="cp-tr bst-exit-tr is-link" disabled={!g.exited}
            onClick={() => onOpen({ kind, eyebrow: 'Sorties', state: names?.[g.key], title: label, test: (r) => test(g.key)(r) && isExited(r) })}>
            <span>{label}</span>
            <span className="fst-num">{g.clients}</span>
            <b className={`fst-num${g.exited ? ' bst-out' : ' bst-muted'}`}>{g.exited || 0}</b>
            <span className="fst-num bst-muted">{pct(g.rate, 0)}</span>
          </button>
        );
      })}
    </div>
  );
}

function ExitsBox({ d, onOpen }) {
  const t = d.totals;
  return (
    <Section title="Sorties selon le parcours" Icon={LogOut}
      aside={<span className="cp-pill fst-num">{plural(t.exited, 'sorti')} sur {count(t.clients)} ({pct(t.rate)})</span>}>
      <div className="bst-exits">
        <ExitTable title="Onboarding" kind="onboarding" groups={d.exits.onboarding} names={ONBOARDING} test={(key) => (r) => r.no_show_base && r.onboarding === key} onOpen={onOpen} />
        <ExitTable title="Convention Opti’Lex" kind="optilex" groups={d.exits.optilex} names={OPTILEX} test={(key) => (r) => r.optilex === key} onOpen={onOpen} />
        <ExitTable title="Délai signature → onboarding" kind="delay" groups={d.exits.delay} test={inBucket} onOpen={onOpen} />
      </div>
    </Section>
  );
}

// Ce qui s'est passé à l'onboarding d'un client, en une phrase : la qualification (jour, CSM), puis la suite.
function onboardingText(r) {
  const q = r.qualified?.[r.qualified.length - 1];
  const by = q?.by ? ` par ${q.by}` : '';
  if (!r.no_show_base) return { color: '#dedad3', text: r.held_on ? `Venu le ${short(r.held_on)} · avant les qualifications` : 'Avant les qualifications' };
  switch (r.onboarding) {
    case 'no_show': return { color: ONBOARDING.no_show.color, text: `No show qualifié le ${short(q?.day)}${by}` };
    case 'reported': return { color: ONBOARDING.reported.color, text: `Venu le ${short(r.held_on)}, après un no show qualifié le ${short(q?.day)}${by}` };
    case 'held': return { color: ONBOARDING.held.color, text: `Venu le ${short(r.held_on)}` };
    case 'to_confirm': return { color: ONBOARDING.to_confirm.color, text: `Rendez-vous du ${short(r.rdv_on)} non qualifié` };
    case 'rescheduling': return { color: ONBOARDING.upcoming.color, text: 'À recaler' };
    case 'upcoming': return { color: ONBOARDING.upcoming.color, text: `À venir le ${short(r.rdv_on)}` };
    default: return { color: '#dedad3', text: 'Pas de date' };
  }
}

function ClientTag({ r, kind }) {
  if (kind === 'delay') return <span className="fst-num bst-delay">{days(r.delay_days)}</span>;
  if (kind === 'all') {
    return (
      <>
        {r.delay_days != null && !r.onboarded_before && <span className="fst-num bst-delay">{days(r.delay_days)}</span>}
        <ClientTag r={r} kind="optilex" />
      </>
    );
  }
  if (kind === 'optilex') {
    const o = OPTILEX[r.optilex];
    return <Pill tone={o.tone}>{r.optilex === 'signed' && r.optilex_days != null ? `Signée en ${days(r.optilex_days)}` : o.label}</Pill>;
  }
  return null;
}

// La phrase d'onboarding passe sous le nom du client, précédée de la couleur de son état.
function OnboardingLine({ r }) {
  const o = onboardingText(r);
  return <span className="bst-status"><span className="cp-dot" style={{ background: o.color }} />{o.text}</span>;
}

function ClientsDrawer({ list, clients, onClose }) {
  useEffect(() => {
    if (!list) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list, onClose]);
  const picked = list?.rows || (list ? clients.filter(list.test) : []);
  const rows = list?.order ? [...picked].sort((a, b) => list.order(a) - list.order(b)) : picked;
  // Le panneau sort de la page (portail) : il emporte les couleurs du kit avec lui.
  return createPortal(
    <div className="fst-root fst-embed bst-portal">
      <AnimatePresence>
        {list && (
          <>
            <Motion.div key="scrim" className="cp-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
            <Motion.aside key="drawer" className="cp-drawer is-wide" role="dialog" aria-label={list.title}
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.34, ease: EASE }}>
              <header className="cp-drawer-head">
                <div>
                  {list.eyebrow && <span className="cp-drawer-eyebrow bst-eyebrow">{list.eyebrow}</span>}
                  {list.state ? <div className="bst-drawer-tag"><StateTicket state={list.state} /></div> : <h3 className="cp-drawer-title">{list.title}</h3>}
                  <p className="cp-drawer-sub fst-num">{list.sub || plural(rows.length, 'client')}</p>
                </div>
                <button type="button" className="cp-close" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
              </header>
              <div className="cp-drawer-body">
                {rows.length === 0 && <div className="cp-drawer-empty">Aucun client.</div>}
                {rows.map((r) => (
                  <div key={r.sale_id} className="bst-client">
                    <div className="bst-client-main">
                      <b>{r.client || '–'}</b>
                      <span className="fst-num">{[r.numero_client, nameCase(r.sales_person), `signé le ${short(r.signed_on)}`].filter(Boolean).join(' · ')}</span>
                      {(list.kind === 'onboarding' || list.kind === 'all') && <OnboardingLine r={r} />}
                    </div>
                    <div className="bst-client-tags">
                      <ClientTag r={r} kind={list.kind} />
                      {r.exit && <Pill tone={EXIT[r.exit].tone}>{EXIT[r.exit].label}</Pill>}
                    </div>
                  </div>
                ))}
              </div>
            </Motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

// Chargement : les sections à leur taille, en attente (comme Gestion des ads), jamais un cadre vide.
function Skeleton({ label }) {
  return (
    <div className="bst-sections bst-skel" role="status" aria-label={`Chargement des statistiques de ${label}`}>
      {[0, 1, 2].map((i) => (
        <section key={i} className="bst-sec" aria-hidden="true">
          <div className="bst-sec-head"><span className="fst-skel" style={{ width: 190, height: 16 }} /></div>
          <div className="bst-card">
            <div className="bst-split">
              <div className="bst-hero">
                <span className="fst-skel" style={{ width: 150, height: 54 }} />
                <span className="fst-skel" style={{ width: 260, height: 36 }} />
                <span className="fst-skel" style={{ width: '80%', height: 12 }} />
              </div>
              <div className="bst-rows">{[0, 1, 2, 3, 4].map((j) => <span key={j} className="fst-skel" style={{ height: 36 }} />)}</div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

export default function BoardStatistics({ range }) {
  return (
    <StatisticsSource.Provider value={SOURCE}>
      <BoardStatisticsBody range={range} />
    </StatisticsSource.Provider>
  );
}

function BoardStatisticsBody({ range }) {
  const { data: d, loading, error, retry } = useStatistic('onboarding-journey', range);
  const [list, setList] = useState(null);
  const close = useCallback(() => setList(null), []);
  const label = rangeLabel(range);
  const clients = d?.clients || [];
  // Plusieurs mois : le détail mois par mois ; un seul : le détail par sales prend sa place.
  const several = (d?.by_month?.length || 0) > 1;
  return (
    <MotionConfig reducedMotion="user">
      <div className="fst-root fst-embed bst-root">
        {error && <div className="cp-error">{error} <button type="button" className="bst-retry" onClick={retry}>Réessayer</button></div>}
        {!d && loading && <Skeleton label={label} />}
        {d && d.totals.clients === 0 && <div className="cp-loading is-still">Aucun client signé sur {label}.</div>}
        {d && d.totals.clients > 0 && (
          <div className={`bst-sections${loading ? ' is-stale' : ''}`}>
            <NoShowHero d={d} clients={clients} onOpen={setList} />
            <DelayBox d={d} onOpen={setList} />
            <OptilexBox d={d} onOpen={setList} />
            {several && <MonthsBox d={d} onOpen={setList} />}
            <SalesBox people={d.by_sales} onOpen={setList} compact={!several} foot={several ? null : <UnlinkedFoot d={d} onOpen={setList} />} />
            <ExitsBox d={d} onOpen={setList} />
          </div>
        )}
        <ClientsDrawer list={list} clients={clients} onClose={close} />
      </div>
    </MotionConfig>
  );
}
