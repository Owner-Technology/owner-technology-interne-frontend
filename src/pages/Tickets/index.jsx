// src/pages/Tickets/index.jsx
//
// « Tickets » (dev 08/12/2026, réunion du 02/12) : un seul endroit pour les demandes faites au pôle tech.
// Tout compte connecté dépose un signalement (formulaire léger) et suit ses tickets ; les directeurs déposent aussi des
// demandes de projet (formulaire complet) et voient tous les tickets. Chaque ticket est rangé dans une application. Tout dev
// prend un ticket avec un délai prévu, pose la priorité et le statut depuis la liste ; le temps passé se calcule seul (V6 :
// du passage en « En cours » jusqu'à la livraison). L'onglet « Invités » (meta.can_manage_invites) gère les externes et
// leur espace. Les droits, les formulaires, les applications, les priorités et les statuts sont servis par le serveur
// (GET /api/v1/tickets/meta) : le dépôt du front est public, aucun nom ici. Mise en page de la maquette validée le 08/12 :
// quatre tuiles de chiffres, une barre de filtres, une carte blanche par ticket. Une carte ouvre sa fiche à droite
// (`?t=<n°>`), sans quitter la liste. La direction a aussi l'onglet « Équipe tech » (une carte par dev, clic = ses tickets).
// Mouvement (dev 08/12/2026 : « améliorer le motion design ») : les chiffres des tuiles défilent jusqu'à leur valeur ; les
// cartes arrivent en cascade une fois ; quand un filtre change, celles qui sortent s'effacent et les autres glissent à leur
// place ; changer d'onglet fond le contenu (montée de 6 px). Mouvement réduit : fondus seuls, chiffres posés.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from 'framer-motion';
import { Activity, Bug, ChevronDown, CircleCheck, Clock3, History, Lightbulb, RefreshCw, Ticket, Timer, UserPlus } from 'lucide-react';
import apiClient from '../../services/apiClient';
import PageWithSidebar from '../../components/shared/Sidebar/PageWithSidebar.jsx';
import { Empty, Page, Segmented, Tag } from '../TrackingSheetFinance/components/PageKit.jsx';
import { timeAgo, fullDate } from '../../utils/timeAgo.js';
import { useCountUp } from '../../components/perfSales/motion.jsx';
import {
  applicationLabel, assigneeOptions, dayLabel, firstName, priorityLabel, serverErrors, statusLabel,
  ticketCounts, ticketRef, timeText, visibleTickets,
} from './ticketsModel.js';
import { EASE, cardMotion, useNow } from './ticketMotion.js';
import TicketForm from './TicketForm.jsx';
import TicketSheet, { PrioritySquare } from './TicketSheet.jsx';
import TeamTab from './TeamTab.jsx';
import GuestsTab from './GuestsTab.jsx';
import Face from './Face.jsx';
import '../../components/automationBoard/automation.css';
import './tickets.css';

const API = '/api/v1/tickets';
const FILTERS = { status: 'open', priority: 'all', application: 'all', assignee: 'all', since: '' };
const createdLabel = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: 'short', year: '2-digit' });
};

function useDarkMode() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
  useEffect(() => {
    localStorage.setItem('darkMode', String(darkMode));
    document.body.classList.toggle('dark-mode', darkMode);
    document.documentElement.classList.toggle('dark-mode', darkMode);
  }, [darkMode]);
  return [darkMode, setDarkMode];
}

export default function Tickets() {
  const [darkMode, setDarkMode] = useDarkMode();
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState('');
  const [scope, setScope] = useState('mine');
  const [list, setList] = useState({ data: null, loading: true, error: '' });
  const [filters, setFilters] = useState(FILTERS);
  const [creating, setCreating] = useState(null);
  const [inviting, setInviting] = useState(false);
  const [rowError, setRowError] = useState('');
  const [busyRow, setBusyRow] = useState(null);

  const open = params.get('t');
  const openNumber = open && /^\d+$/.test(open) ? Number(open) : null;
  const openTicket = useCallback((number) => {
    const next = new URLSearchParams(params);
    if (number == null) next.delete('t'); else next.set('t', String(number));
    setParams(next, { replace: number == null });
  }, [params, setParams]);

  const loadMeta = useCallback(async () => {
    try { setMeta(await apiClient.get(`${API}/meta`)); setMetaError(''); }
    catch (e) { setMetaError(e?.message || 'Tickets indisponibles.'); }
  }, []);

  const loadList = useCallback(async () => {
    setList((prev) => ({ ...prev, loading: true }));
    try {
      const res = await apiClient.get(`${API}?scope=${scope}`);
      setList({ data: res?.tickets || [], loading: false, error: '' });
    } catch (e) {
      setList((prev) => ({ ...prev, loading: false, error: e?.message || 'Liste indisponible.' }));
    }
  }, [scope]);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  const listed = scope === 'mine' || scope === 'all';
  useEffect(() => { if (meta && listed) loadList(); }, [meta, listed, loadList]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden && meta && listed) loadList(); }, 60000);
    return () => clearInterval(timer);
  }, [meta, listed, loadList]);
  // Onglets selon les droits : « Tous » et « Équipe tech » pour ceux qui voient tout, « Invités » pour qui les gère.
  const tabs = useMemo(() => [
    { key: 'mine', label: 'Mes tickets' },
    ...(meta?.can_see_all ? [{ key: 'all', label: 'Tous' }, { key: 'team', label: 'Équipe tech' }] : []),
    ...(meta?.can_manage_invites ? [{ key: 'guests', label: 'Invités' }] : []),
  ], [meta]);
  useEffect(() => { if (meta && !tabs.some((t) => t.key === scope)) setScope('mine'); }, [meta, tabs, scope]);
  const now = useNow();
  const reduce = useReducedMotion();
  // Les cartes n'arrivent en cascade qu'au premier affichage d'une liste.
  const shownOnce = useRef(false);

  const rows = useMemo(() => visibleTickets(list.data, filters), [list.data, filters]);
  const counts = useMemo(() => ticketCounts(list.data), [list.data]);
  const takers = useMemo(() => assigneeOptions(meta, list.data), [meta, list.data]);
  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
  const filtered = JSON.stringify(filters) !== JSON.stringify(FILTERS);

  // Le serveur renvoie la fiche créée ({ticket, form, timeline}) : elle s'ouvre à droite.
  const created = (result) => {
    setCreating(null);
    loadList();
    const number = result?.ticket?.number ?? result?.number;
    if (number != null) openTicket(number);
  };

  // Statut et priorité posés depuis la carte (devs) ; le temps passé suit seul le statut (serveur).
  const change = async (t, body) => {
    setBusyRow(t.number); setRowError('');
    setList((prev) => ({ ...prev, data: (prev.data || []).map((r) => (r.number === t.number ? { ...r, ...body } : r)) }));
    try { await apiClient.patch(`${API}/${t.number}`, body); }
    catch (e) { setRowError(`${ticketRef(t)} : ${serverErrors(e)._ || Object.values(serverErrors(e))[0]}`); }
    finally { setBusyRow(null); loadList(); }
  };

  const actions = meta && (
    <>
      {scope === 'guests' && (
        <button type="button" className="fst-btn is-dark" onClick={() => setInviting(true)}><UserPlus size={15} />Inviter</button>
      )}
      <button type="button" className={`fst-btn${meta.can_create_project ? '' : ' tk-btn-accent'}`} onClick={() => setCreating('signalement')}><Bug size={15} />Signaler</button>
      {meta.can_create_project && (
        <button type="button" className="fst-btn tk-btn-accent" onClick={() => setCreating('projet')}><Lightbulb size={15} />Demande de projet</button>
      )}
    </>
  );

  const loading = !meta || (list.loading && list.data == null);
  useEffect(() => { if (!loading && list.data) shownOnce.current = true; });
  // Clic sur un dev de l'onglet « Équipe tech » : tous les tickets, filtrés sur lui.
  const pickDev = (next) => { setList({ data: null, loading: true, error: '' }); shownOnce.current = false; setScope('all'); setFilters({ ...FILTERS, status: 'all', ...next }); };
  const pickTab = (v) => { if (v !== scope) { setList({ data: null, loading: true, error: '' }); shownOnce.current = false; setScope(v); } };
  const empty = (list.data || []).length ? (
    <Empty boxed>
      <span className="tk-empty-line">Aucun ticket pour ces filtres.</span>
      <button type="button" className="fst-btn is-small" onClick={() => setFilters(FILTERS)}>Réinitialiser</button>
    </Empty>
  ) : (
    <Empty boxed>
      <span className="tk-empty-line">Aucun ticket pour l’instant.</span>
      <button type="button" className="fst-btn is-small" onClick={() => setCreating('signalement')}><Bug size={14} />Signaler</button>
    </Empty>
  );
  const cascade = !shownOnce.current;
  return (
    <PageWithSidebar darkMode={darkMode} setDarkMode={setDarkMode}>
      <MotionConfig reducedMotion="user">
      <div className="ab-root tk-page" style={{ background: darkMode ? '#141414' : '#f4f2ef' }}>
        <Page title="Tickets" actions={actions}>
          {metaError ? (
            <Empty boxed>{metaError}</Empty>
          ) : (
            <>
              {tabs.length > 1 && (
                <div className="tk-tabs">
                  <Segmented label="Tickets affichés" value={scope} onChange={pickTab} options={tabs} />
                </div>
              )}
              <AnimatePresence mode="popLayout" initial={false}>
              <Motion.div key={listed ? 'list' : scope} className="tk-tab-pane" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.24, ease: EASE, delay: 0.08 }}>
              {scope === 'team' ? <TeamTab onPick={pickDev} face={(person) => <Face person={person} size="md" />} />
                : scope === 'guests' ? <GuestsTab inviting={inviting} onInviting={setInviting} /> : (
              <>
              <div className="tk-tiles">
                <Tile label="Ouverts" value={counts.open} Icon={Ticket} loading={loading} />
                <Tile label="En attente de réponse" value={counts.waiting} Icon={Clock3} loading={loading} />
                <Tile label="En cours" value={counts.active} Icon={RefreshCw} loading={loading} />
                <Tile label="Livrés" value={counts.done} Icon={CircleCheck} loading={loading} />
              </div>

              <div className="tk-filters">
                <FilterSelect label="Statut" value={filters.status} onChange={(v) => setFilter('status', v)}>
                  <option value="open">En cours de traitement</option>
                  <option value="waiting">En attente de réponse</option>
                  <option value="late">En retard</option>
                  <option value="all">Tous</option>
                  {(meta?.statuses || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </FilterSelect>
                <FilterSelect label="Priorité" value={filters.priority} onChange={(v) => setFilter('priority', v)}>
                  <option value="all">Toutes</option>
                  <option value="none">À trier</option>
                  {(meta?.priorities || []).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </FilterSelect>
                <FilterSelect label="Application" value={filters.application} onChange={(v) => setFilter('application', v)}>
                  <option value="all">Toutes</option>
                  {(meta?.applications || []).map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
                </FilterSelect>
                <FilterSelect label="Preneur" value={filters.assignee} onChange={(v) => setFilter('assignee', v)}>
                  <option value="all">Tous</option>
                  <option value="none">Personne</option>
                  {takers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </FilterSelect>
                <label className="tk-filter">
                  <span className="tk-filter-label">Date de création</span>
                  <input type="date" className="tk-filter-control" value={filters.since} onChange={(e) => setFilter('since', e.target.value)} aria-label="Créés depuis le" />
                </label>
                <button type="button" className="fst-btn tk-btn-accent tk-reset" onClick={() => setFilters(FILTERS)} disabled={!filtered}>Réinitialiser</button>
              </div>

              <div className="tk-list-head" aria-hidden="true">
                <span>Titre</span><span>Statut</span><span>Priorité</span><span>Preneur</span><span>Mis à jour</span><span>Créé le</span>
              </div>
              {rowError && <p className="tk-error tk-row-error" role="alert">{rowError}</p>}
              {loading ? (
                <ul className="tk-list" aria-busy="true" aria-label="Chargement des tickets">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</ul>
              ) : list.error && list.data == null ? (
                <Empty boxed>{list.error}</Empty>
              ) : (
                <ul className="tk-list">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {rows.map((t, i) => (
                      <TicketCard key={t.number} t={t} meta={meta} now={now} index={i} cascade={cascade} reduce={reduce} open={openNumber === t.number} busy={busyRow === t.number}
                        onOpen={() => openTicket(t.number)} onChange={(body) => change(t, body)} />
                    ))}
                    {!rows.length && (
                      <Motion.li key="empty" className="tk-list-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
                        transition={{ duration: 0.2, delay: 0.1 }}>{empty}</Motion.li>
                    )}
                  </AnimatePresence>
                </ul>
              )}
              </>
              )}
              </Motion.div>
              </AnimatePresence>
            </>
          )}
        </Page>
      </div>
      </MotionConfig>
      <TicketForm kind={creating} form={creating ? meta?.forms?.[creating] : null} applications={meta?.applications || []} onClose={() => setCreating(null)} onCreated={created} />
      <TicketSheet number={openNumber} meta={meta} onClose={() => openTicket(null)} onChanged={loadList} />
    </PageWithSidebar>
  );
}

// Chiffre d'une tuile : il défile jusqu'à sa valeur à l'arrivée, puis d'une valeur à l'autre quand elle change.
function Tile({ label, value, Icon, loading }) {
  const shown = useCountUp(loading ? 0 : Number(value) || 0, { duration: 900 });
  return (
    <div className="tk-tile">
      <span className="tk-tile-label">{label}</span>
      <span className="tk-tile-value fst-num">{loading ? <span className="tk-skel is-num" aria-label="Chargement" /> : String(Math.round(shown)).padStart(2, '0')}</span>
      {React.createElement(Icon, { className: 'tk-tile-mark', size: 92, strokeWidth: 1.3, 'aria-hidden': true })}
    </div>
  );
}

// Squelette d'une carte, à la taille d'une vraie : visage, titre, extrait, étiquettes, puis les colonnes.
const CardSkeleton = () => (
  <li className="tk-card is-skel-row" aria-hidden="true">
    <span className="tk-card-main">
      <span className="tk-skel is-face is-lg" />
      <span className="tk-skel-col"><span className="tk-skel is-line" style={{ width: '58%' }} /><span className="tk-skel is-line is-thin" style={{ width: '82%' }} />
        <span className="tk-skel-row"><span className="tk-skel is-tag" /><span className="tk-skel is-tag" /></span></span>
    </span>
    {[82, 70, 86, 64, 64].map((w, i) => <span key={i} className="tk-skel is-line" style={{ width: w }} />)}
  </li>
);

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="tk-filter">
      <span className="tk-filter-label">{label}</span>
      <span className="tk-filter-select">
        <select className="tk-filter-control" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </label>
  );
}

// Liste déroulante posée dans la carte : la carte ne s'ouvre pas quand on s'en sert.
function InlineSelect({ value, onChange, disabled, label, children }) {
  const stop = (e) => e.stopPropagation();
  return (
    <span className="tk-inline-select" onClick={stop} onKeyDown={stop}>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label={label}>{children}</select>
      <ChevronDown size={14} aria-hidden="true" />
    </span>
  );
}

// Une carte = un ticket. L'enveloppe porte l'arrivée, le départ et le glissement vers sa nouvelle place ; la carte garde son
// survol (elle se soulève d'un pixel) et sa pression.
function TicketCard({ t, meta, now, index, cascade, reduce, open, busy, onOpen, onChange }) {
  const isDev = Boolean(meta?.is_dev);
  const app = t.application ? applicationLabel(meta, t.application) : null;
  const time = timeText(t, now);
  const m = cardMotion(index, reduce);
  return (
    <Motion.li layout={reduce ? false : 'position'} className="tk-card-wrap" initial={cascade ? m.initial : (reduce ? { opacity: 0 } : { opacity: 0, y: 8 })}
      animate={m.animate} exit={m.exit} transition={{ layout: { duration: 0.32, ease: EASE } }}>
    <div className={`tk-card${open ? ' is-open' : ''}`} role="button" tabIndex={0} aria-label={`${ticketRef(t)} ${t.title}`} aria-pressed={open}
      onClick={onOpen} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onOpen(); } }}>
      <div className="tk-card-main">
        <Face person={t.author} size="lg" />
        <div className="tk-card-text">
          <p className="tk-card-title"><span className="tk-title">{t.title}</span> <span className="tk-card-ref fst-num">{ticketRef(t)}</span></p>
          {t.excerpt && <p className="tk-card-excerpt">{t.excerpt}</p>}
          <p className="tk-card-meta">
            <span className="tk-card-author">{t.author?.name || '–'}</span>
            {t.author?.guest && <Tag tone="peach">Invité</Tag>}
            {app && <Tag>{app}</Tag>}
            {t.kind === 'projet' && <Tag tone="lilac">Projet</Tag>}
            {t.late && <Tag tone="red">En retard</Tag>}
            {t.messages > 0 && <span className="tk-count" title={`${t.messages} message${t.messages > 1 ? 's' : ''}`}>{t.messages}</span>}
            {time && <span className={`tk-card-time${t.running ? ' is-running' : ''}`}><Timer size={13} aria-hidden="true" />{time}</span>}
          </p>
        </div>
      </div>
      <div className="tk-card-cell" data-label="Statut">
        <Activity size={15} className="tk-cell-icon" aria-hidden="true" />
        {isDev ? (
          <InlineSelect value={t.status || ''} onChange={(status) => onChange({ status })} disabled={busy} label="Statut">
            {(meta.statuses || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </InlineSelect>
        ) : <span>{statusLabel(meta, t.status, t.status_label)}</span>}
      </div>
      <div className="tk-card-cell" data-label="Priorité">
        <PrioritySquare value={t.priority} />
        {isDev ? (
          <InlineSelect value={t.priority || ''} onChange={(priority) => onChange({ priority: priority || null })} disabled={busy} label="Priorité">
            <option value="">À trier</option>
            {(meta.priorities || []).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </InlineSelect>
        ) : <span className={t.priority ? '' : 'fst-cell-muted'}>{priorityLabel(meta, t.priority)}</span>}
      </div>
      <div className="tk-card-cell tk-card-taker" data-label="Preneur">
        {t.assignee ? (
          <>
            <Face person={t.assignee} size="sm" />
            <span className="tk-taker">
              <span>{firstName(t.assignee.name)}</span>
              {t.due_on && <span className={`tk-taker-due${t.late ? ' is-late' : ''}`}>pour le {dayLabel(t.due_on).slice(0, 5)}</span>}
            </span>
          </>
        ) : <span className="fst-cell-muted">Personne</span>}
      </div>
      <div className="tk-card-cell tk-card-when" data-label="Mis à jour" title={fullDate(t.updated_at || t.created_at)}>
        <History size={15} className="tk-cell-icon" aria-hidden="true" />{timeAgo(t.updated_at || t.created_at)}
      </div>
      <div className="tk-card-cell tk-card-when" data-label="Créé le" title={fullDate(t.created_at)}>
        <Clock3 size={15} className="tk-cell-icon" aria-hidden="true" />{createdLabel(t.created_at)}
      </div>
    </div>
    </Motion.li>
  );
}
