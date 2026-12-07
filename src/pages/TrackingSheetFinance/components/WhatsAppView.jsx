// WhatsApp clients (dev 03/12/2026) : la finance parle aux clients par le numéro WhatsApp d'Owner, depuis la page.
// Le ressenti de WhatsApp (discussions à gauche, fil à droite, bulles à queue, coches, fond de discussion) posé dans
// la page. Le serveur décide de tout : portefeuille, fenêtre de 24 h, envoi, qui peut écrire. La page relit la liste
// toutes les 10 s et le fil ouvert toutes les 4 s, seulement quand l'onglet du navigateur est visible.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion as Motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  AlertCircle, Archive, ArchiveRestore, ArrowLeft, Check, CheckCheck, ChevronDown, Clock3, ExternalLink, Lock, MessageCircle, MessageSquarePlus,
  RefreshCw, Search, SendHorizontal, X,
} from 'lucide-react';
import apiClient from '../../../services/apiClient.js';
import { avatarTone, conversationTitle, dayLabel, groupByDay, initials, listTime, messageText, phoneLabel, replyWindow, timeLabel } from '../whatsappChat.js';
import './WhatsAppView.css';

const ROOT = '/api/v1/finance-whatsapp';
const FILTERS = [
  { key: 'mine', label: 'Mes clients' },
  { key: 'all', label: 'Toutes' },
  { key: 'unread', label: 'Non lues' },
  { key: 'unknown', label: 'Inconnus' },
  // Archivées (dev 07/12/2026) : rangées pour moi seulement ; un nouveau message du client les ressort.
  { key: 'archived', label: 'Archivées' },
];
const WRITER_FILTERS = new Set(['mine', 'unread', 'archived']);
const SPRING = { type: 'spring', stiffness: 520, damping: 38, mass: 0.8 };
const POP = { type: 'spring', stiffness: 620, damping: 26 };
const EASE = [0.2, 0.75, 0.3, 1];

function useVisibleInterval(callback, ms) {
  const saved = useRef(callback);
  useEffect(() => { saved.current = callback; }, [callback]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === 'visible') saved.current(); }, ms);
    return () => clearInterval(id);
  }, [ms]);
}

function Face({ name, size = 49 }) {
  const tone = avatarTone(name);
  return <span className="wa-face" style={{ width: size, height: size, fontSize: size * 0.36, background: tone.bg, color: tone.ink }} aria-hidden="true">{initials(name)}</span>;
}

// Coches de WhatsApp : une grise (envoyé), deux grises (distribué), deux bleues (lu). Le changement d'état saute.
function Ticks({ status }) {
  const icon = status === 'failed' ? <AlertCircle size={14} />
    : status === 'read' || status === 'delivered' ? <CheckCheck size={16} />
      : status === 'sent' ? <Check size={16} /> : <Clock3 size={12} />;
  const label = { failed: 'Échec', read: 'Lu', delivered: 'Distribué', sent: 'Envoyé' }[status] || 'En cours';
  return (
    <Motion.span key={status} className={`wa-tick is-${status || 'pending'}`} aria-label={label}
      initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={POP}>{icon}</Motion.span>
  );
}

function ConversationRow({ conv, active, showOwner, onSelect }) {
  const title = conversationTitle(conv);
  const last = conv.last || {};
  const owner = conv.client?.referent?.name;
  return (
    <Motion.button layout="position" type="button" className={`wa-row${active ? ' is-active' : ''}`}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      transition={{ layout: SPRING, duration: 0.22, ease: EASE }} whileTap={{ scale: 0.985 }}
      onClick={() => onSelect(conv.wa_phone)}>
      <Face name={title} />
      <span className="wa-row-main">
        <span className="wa-row-line">
          <span className="wa-row-title">{title}</span>
          <span className={`wa-row-time${conv.unread ? ' is-unread' : ''}`}>{listTime(conv.last_at)}</span>
        </span>
        <span className="wa-row-line">
          <span className="wa-row-preview">
            {last.direction === 'out' && <Ticks status={last.status} />}
            <span>{messageText(last)}</span>
          </span>
          {showOwner && owner && <span className="wa-owner" title={`Facturation · ${owner}`}>{initials(owner)}</span>}
          <AnimatePresence>
            {conv.unread > 0 && (
              <Motion.span key={conv.unread} className="wa-badge" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={POP}>
                {conv.unread}
              </Motion.span>
            )}
          </AnimatePresence>
        </span>
      </span>
    </Motion.button>
  );
}

function ReferentPill({ client, people, canWrite, onAssigned }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = client.referent?.user_id || '';
  if (!canWrite) return <span className="wa-pill"><em>Facturation</em>{client.referent?.name || 'Non attribué'}</span>;
  const change = async (event) => {
    setBusy(true); setError('');
    try {
      onAssigned(await apiClient.put(`${ROOT}/clients/${client.id}/referent`, { user_id: event.target.value || null }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className={`wa-pill is-select${error ? ' is-error' : ''}`} title={error || 'Référente facturation du client'}>
      <em>Facturation</em>
      <select value={current} onChange={change} disabled={busy}>
        <option value="">Non attribué</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        {current && !people.some((p) => p.id === current) && <option value={current}>{client.referent?.name}</option>}
      </select>
      <ChevronDown size={13} />
    </label>
  );
}

function NewChat({ onClose, onOpen }) {
  const [q, setQ] = useState('');
  const [mine, setMine] = useState(true);
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => {
      apiClient.get(`${ROOT}/clients?q=${encodeURIComponent(q)}&mine=${mine}`)
        .then((d) => { if (live) { setList(d.clients); setError(''); } })
        .catch((e) => { if (live) setError(e.message); });
    }, 220);
    return () => { live = false; clearTimeout(id); };
  }, [q, mine]);
  return (
    <Motion.div className="wa-new" role="dialog" aria-label="Nouvelle discussion"
      initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ duration: 0.28, ease: EASE }}>
      <div className="wa-new-head">
        <button type="button" className="wa-icon" onClick={onClose} aria-label="Retour"><ArrowLeft size={19} /></button>
        <strong>Nouvelle discussion</strong>
      </div>
      <div className="wa-search"><Search size={16} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="N° client ou société" /></div>
      <div className="wa-chips">
        {[['mine', 'Mes clients'], ['all', 'Tous les clients']].map(([key, label]) => (
          <button key={key} type="button" className="wa-chip" aria-pressed={(key === 'mine') === mine} onClick={() => setMine(key === 'mine')}>{label}</button>
        ))}
      </div>
      <div className="wa-list">
        {error && <div className="wa-error">{error}</div>}
        {list === null && !error && <div className="wa-hint">Chargement…</div>}
        {list?.length === 0 && <div className="wa-hint">Aucun client</div>}
        {list?.map((c) => (
          <button key={c.id} type="button" className="wa-row" disabled={!c.wa_phone} onClick={() => onOpen(c.wa_phone)}>
            <Face name={c.societe || c.numero_client} />
            <span className="wa-row-main">
              <span className="wa-row-line"><span className="wa-row-title">{c.societe || 'Société non renseignée'}</span></span>
              <span className="wa-row-line"><span className="wa-row-preview"><span>
                {c.numero_client} · {c.wa_phone ? phoneLabel(c.wa_phone) : 'Aucun numéro'}{c.referent?.name ? ` · ${c.referent.name}` : ''}
              </span></span></span>
            </span>
          </button>
        ))}
      </div>
    </Motion.div>
  );
}

function Bubble({ message, tail, fresh }) {
  const out = message.direction === 'out';
  const failed = message.status === 'failed';
  return (
    <Motion.div className={`wa-bubble is-${message.direction}${tail ? ' has-tail' : ''}${failed ? ' is-failed' : ''}`}
      style={{ transformOrigin: out ? '100% 100%' : '0% 100%' }}
      initial={fresh ? { opacity: 0, scale: 0.6, y: 18 } : false} animate={{ opacity: 1, scale: 1, y: 0 }} transition={SPRING}>
      {out && tail && message.sent_by_name && <span className="wa-author">{message.sent_by_name}</span>}
      <span className={`wa-text${message.kind && message.kind !== 'text' ? ' is-media' : ''}`}>
        {messageText(message)}<span className="wa-spacer" aria-hidden="true" />
      </span>
      <span className="wa-foot">{timeLabel(message.created_at)}{out && <Ticks status={message.status} />}</span>
      {failed && <span className="wa-fail">Non envoyé · {message.error || 'refusé par WhatsApp'}</span>}
    </Motion.div>
  );
}

function Thread({ phone, people, onOpenClient, canOpenClient, onChanged, onBack, archived, onArchive }) {
  const [thread, setThread] = useState(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [below, setBelow] = useState(0);        // messages arrivés pendant qu'on lit plus haut
  const [away, setAway] = useState(false);      // on lit plus haut : le bouton « derniers messages » se montre
  const scroller = useRef(null);
  const known = useRef(null);                   // identifiants déjà affichés : seuls les nouveaux s'animent
  const pinned = useRef(true);
  const lastRead = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await apiClient.get(`${ROOT}/conversations/${phone}`);
      setThread(data); setError(''); setNow(new Date());
      const lastIn = [...data.messages].reverse().find((m) => m.direction === 'in');
      if (data.can_write && lastIn && lastIn.id !== lastRead.current) {
        lastRead.current = lastIn.id;
        apiClient.post(`${ROOT}/conversations/${phone}/read`, {}).then(onChanged).catch(() => {});
      }
    } catch (e) {
      setError(e.message);
    }
  }, [phone, onChanged]);

  useEffect(() => { load(); }, [load]);
  useVisibleInterval(load, 4000);

  const messages = thread?.messages;
  const freshIds = useMemo(() => {
    if (!messages || known.current === null) return new Set();
    return new Set(messages.filter((m) => !known.current.has(m.id)).map((m) => m.id));
  }, [messages]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !messages) return;
    const first = known.current === null;
    const last = messages.at(-1);
    const mineJustSent = last?.direction === 'out' && freshIds.has(last.id);
    if (first || pinned.current || mineJustSent) {
      el.scrollTo({ top: el.scrollHeight, behavior: first ? 'auto' : 'smooth' });
      setBelow(0);
    } else if (freshIds.size) {
      setBelow((n) => n + freshIds.size);
    }
    known.current = new Set(messages.map((m) => m.id));
  }, [messages, freshIds]);

  const onScroll = () => {
    const el = scroller.current;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAway(!pinned.current);
    if (pinned.current) setBelow(0);
  };
  const toBottom = () => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true); setSendError(''); setDraft('');
    try {
      const message = await apiClient.post(`${ROOT}/conversations/${phone}/messages`, { body });
      setThread((t) => ({ ...t, messages: [...t.messages, message] }));
      onChanged();
    } catch (e) {
      setSendError(e.message); setDraft(body);
    } finally {
      setSending(false);
    }
  };

  if (error && !thread) return <div className="wa-thread"><div className="wa-error">Conversation indisponible · {error}</div></div>;
  if (!thread) return <div className="wa-thread"><div className="wa-wall" /></div>;

  const title = conversationTitle(thread);
  const client = thread.client;
  const reply = replyWindow(thread.window_until, now);
  const canWrite = thread.can_write;
  const canSend = canWrite && thread.configured && reply.open;
  const openable = client && onOpenClient && (!canOpenClient || canOpenClient(client.id));
  const closedReason = !canWrite ? 'Lecture seule'
    : !thread.configured ? 'WhatsApp n’est pas encore branché au CRM'
      : !reply.open ? 'Le client n’a pas écrit depuis plus de 24 h : réponse libre impossible' : '';
  const ready = draft.trim().length > 0;

  return (
    <div className="wa-thread">
      <header className="wa-top">
        <button type="button" className="wa-icon wa-back" onClick={onBack} aria-label="Discussions"><ArrowLeft size={19} /></button>
        <Face name={title} size={40} />
        <div className="wa-who">
          <strong>{title}</strong>
          <span>{[phoneLabel(thread.wa_phone), client?.numero_client, client?.societe && thread.contact_name].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="wa-top-side">
          {client ? (
            <>
              <ReferentPill client={client} people={people} canWrite={canWrite}
                onAssigned={(referent) => { setThread((t) => ({ ...t, client: { ...t.client, referent } })); onChanged(); }} />
              <span className="wa-pill"><em>CSM</em>{client.csm_name || 'Non attribué'}</span>
              {openable && <button type="button" className="wa-icon" title="Ouvrir la fiche du client" onClick={() => onOpenClient(client.id)}><ExternalLink size={17} /></button>}
            </>
          ) : <span className="wa-pill is-warn">Numéro inconnu du CRM</span>}
          {canWrite && onArchive && (
            <button type="button" className="wa-icon" title={archived ? 'Désarchiver' : 'Archiver'} aria-label={archived ? 'Désarchiver' : 'Archiver'}
              onClick={() => onArchive(phone, !archived)}>
              {archived ? <ArchiveRestore size={18} /> : <Archive size={18} />}
            </button>
          )}
        </div>
      </header>

      <div className="wa-wall">
        <div className="wa-scroll" ref={scroller} onScroll={onScroll}>
          {messages.length === 0 && <div className="wa-day"><span>Aucun message avec ce numéro</span></div>}
          {groupByDay(messages).map((group) => (
            <React.Fragment key={group.key}>
              <div className="wa-day"><span>{dayLabel(group.at, now)}</span></div>
              {group.messages.map((m, i) => (
                <Bubble key={m.id} message={m} fresh={freshIds.has(m.id)} tail={group.messages[i - 1]?.direction !== m.direction} />
              ))}
            </React.Fragment>
          ))}
        </div>
        <AnimatePresence>
          {(away || below > 0) && (
            <Motion.button type="button" className="wa-down" onClick={toBottom} aria-label="Derniers messages"
              initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={POP}>
              {below > 0 && <span className="wa-badge">{below}</span>}
              <ChevronDown size={20} />
            </Motion.button>
          )}
        </AnimatePresence>
      </div>

      <footer className="wa-bar">
        <AnimatePresence>
          {sendError && (
            <Motion.div className="wa-error" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{sendError}</Motion.div>
          )}
        </AnimatePresence>
        {canSend ? (
          <div className="wa-compose">
            <div className="wa-input">
              <textarea rows={1} value={draft} placeholder="Entrez un message" aria-label="Message"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <span className="wa-left" title="Temps restant pour répondre librement"><Clock3 size={12} /> {reply.label}</span>
            </div>
            <Motion.button type="button" className="wa-send" onClick={send} disabled={!ready || sending} aria-label="Envoyer"
              animate={{ scale: ready ? 1 : 0.88, backgroundColor: ready ? '#00a884' : '#b9c2c7' }}
              whileTap={{ scale: 0.86 }} transition={POP}>
              <Motion.span animate={{ x: ready ? 1 : 0, rotate: sending ? -35 : 0 }} transition={POP}><SendHorizontal size={20} /></Motion.span>
            </Motion.button>
          </div>
        ) : (
          <div className="wa-locked"><Lock size={13} /> {closedReason}</div>
        )}
      </footer>
    </div>
  );
}

export default function WhatsAppView({ onOpenClient, canOpenClient, onUnread }) {
  const [filter, setFilter] = useState(null);     // null : le serveur n'a pas encore dit si cette personne a un portefeuille
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState([]);
  const [newChat, setNewChat] = useState(false);
  const scope = filter === 'unread' || filter === 'archived' || filter === null ? 'all' : filter;

  const load = useCallback(async () => {
    try {
      const d = await apiClient.get(`${ROOT}/conversations?scope=${scope}`);
      setData(d); setError('');
      // Première réponse : « Mes clients » pour qui tient un portefeuille, « Toutes » pour les autres (direction, lecture).
      setFilter((f) => f ?? (d.has_portfolio ? 'mine' : 'all'));
      onUnread?.(d.unread_total || 0, d.unread_mine || 0);
    } catch (e) {
      setError(e.message);
    }
  }, [scope, onUnread]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { apiClient.get(`${ROOT}/people`).then((d) => setPeople(d.people)).catch(() => {}); }, []);
  useVisibleInterval(load, 4000);

  const refresh = async () => { setBusy(true); await load(); setTimeout(() => setBusy(false), 500); };
  const canWrite = data?.can_write;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = (data?.conversations || []).filter((c) => (filter === 'archived') === !!c.archived);
    if (filter === 'unread') list = list.filter((c) => c.unread > 0);
    if (!q) return list;
    return list.filter((c) => [conversationTitle(c), c.contact_name, c.wa_phone, c.client?.numero_client]
      .some((v) => String(v || '').toLowerCase().includes(q)));
  }, [data, query, filter]);
  const emptyText = { mine: 'Aucune discussion avec vos clients', unread: 'Aucun message non lu', unknown: 'Aucun numéro inconnu',
    archived: 'Aucune discussion archivée' }[filter] || 'Aucune discussion';
  const archivedCount = (data?.conversations || []).filter((c) => c.archived).length;
  const selectedArchived = !!(data?.conversations || []).find((c) => c.wa_phone === selected)?.archived;
  // Archiver range la discussion et referme le fil ; désarchiver la remet dans la liste et la garde ouverte.
  const archive = async (phone, value) => {
    try {
      await apiClient.post(`${ROOT}/conversations/${phone}/archive`, { archived: value });
      if (value) setSelected(null);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <section className={`wa-shell${selected ? ' has-thread' : ''}`} aria-label="WhatsApp clients">
        <aside className="wa-side">
          <header className="wa-side-head">
            <h2>WhatsApp clients</h2>
            <button type="button" className={`wa-icon${busy ? ' is-busy' : ''}`} title="Actualiser" onClick={refresh}><RefreshCw size={18} /></button>
            {canWrite && <button type="button" className="wa-icon" title="Nouvelle discussion" onClick={() => setNewChat(true)}><MessageSquarePlus size={20} /></button>}
          </header>
          <div className="wa-search">
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une discussion" />
            {query && <button type="button" className="wa-clear" onClick={() => setQuery('')} aria-label="Effacer"><X size={14} /></button>}
          </div>
          <div className="wa-chips" role="group" aria-label="Discussions affichées">
            {FILTERS.filter((f) => canWrite || !WRITER_FILTERS.has(f.key)).map((f) => (
              <button key={f.key} type="button" className="wa-chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.key === 'archived' && <Archive size={13} />}{f.label}{f.key === 'archived' && archivedCount > 0 ? ` · ${archivedCount}` : ''}
              </button>
            ))}
          </div>
          <div className="wa-list">
            {error && <div className="wa-error">Discussions indisponibles · {error}</div>}
            {data === null && !error && [0, 1, 2, 3, 4].map((i) => <div key={i} className="wa-ghost" style={{ animationDelay: `${i * 90}ms` }} />)}
            {data && filter !== null && shown.length === 0 && <div className="wa-hint">{emptyText}</div>}
            <AnimatePresence initial={false}>
              {shown.map((conv) => (
                <ConversationRow key={conv.wa_phone} conv={conv} active={conv.wa_phone === selected} showOwner={filter !== 'mine'} onSelect={setSelected} />
              ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {newChat && <NewChat onClose={() => setNewChat(false)} onOpen={(phone) => { setSelected(phone); setNewChat(false); }} />}
          </AnimatePresence>
        </aside>
        <AnimatePresence mode="wait" initial={false}>
          {selected ? (
            <Motion.div key={selected} className="wa-pane" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE }}>
              <Thread phone={selected} people={people} onOpenClient={onOpenClient} canOpenClient={canOpenClient}
                onChanged={load} onBack={() => setSelected(null)} archived={selectedArchived} onArchive={archive} />
            </Motion.div>
          ) : (
            <Motion.div key="intro" className="wa-pane wa-intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Motion.span className="wa-intro-mark" animate={{ y: [0, -6, 0] }} transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}>
                <MessageCircle size={44} strokeWidth={1.4} />
              </Motion.span>
              <strong>WhatsApp clients</strong>
              <p>Choisissez une discussion pour lire et répondre.</p>
            </Motion.div>
          )}
        </AnimatePresence>
      </section>
    </MotionConfig>
  );
}
