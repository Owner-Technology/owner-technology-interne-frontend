// Fiche d'un ticket, à droite de la liste (dev 08/12/2026), sur le modèle de la fiche des missions (`ab-sheet`) :
// en tête la référence, le titre, les étiquettes et le temps passé, calculé par le serveur (« En cours depuis 3 h », qui
// avance seul, puis « Traité en 2 j 4 h ») ; pour les devs, la prise en charge (« Prendre » avec le délai prévu), le statut,
// l'application et les PR GitHub (attachées seules par le serveur quand elles citent « T-12 ») ; puis les réponses du
// formulaire et la frise (messages, changements, push et PR GitHub), du plus ancien au plus récent. Les droits viennent du
// serveur (meta.is_dev) ; le serveur refuse de toute façon ce qui ne l'est pas. `TicketView` sert aussi l'espace invité.
// Mouvement (dev 08/12/2026 : « améliorer le motion design ») : la fiche glisse depuis la droite et repart du même côté ;
// passer d'un ticket à l'autre fond le contenu (montée de 6 px) sans refermer la fiche ; un squelette à la forme de la
// fiche tient la place pendant le chargement. Mouvement réduit : fondus seuls.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from 'framer-motion';
import { ClipboardList, GitCommitHorizontal, GitMerge, GitPullRequest, Hand, Link2, MessageCircle, Paperclip, Timer, UserRound, X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Empty, Tag, Who } from '../TrackingSheetFinance/components/PageKit.jsx';
import { Composer } from '../../components/automationBoard/Followup.jsx';
import { fullDate, timeAgo } from '../../utils/timeAgo.js';
import {
  KIND_LABEL, applicationLabel, eventText, githubLabel, serverErrors,
  priorityColor, priorityLabel, statusLabel, statusTone, ticketDates, ticketRef, timeText, todayParis,
} from './ticketsModel.js';
import { AWAY, EASE, useNow } from './ticketMotion.js';
import { TICKET_FILE_ACCEPT, TICKET_FILE_HINT, pickTicketFiles, ticketFiles } from './ticketFiles.js';
import { FileGallery } from './TicketFiles.jsx';
import { MicButton } from './Dictation.jsx';
import '../TrackingSheetFinance/components/ExchangeThread.css';
import '../TrackingSheetFinance/components/DetailLayout.css';

const API = '/api/v1/tickets';

export default function TicketSheet({ number, meta, onClose, onChanged }) {
  const reduce = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {number != null && (
          <Motion.button key="tk-close" type="button" className="fd-close ab-sheet-close" onClick={onClose} title="Fermer (Échap)" aria-label="Fermer le ticket"
            initial={{ opacity: 0, scale: 0.7, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.7, x: 12, transition: { duration: 0.14 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 30, delay: 0.1 }}>
            <X size={17} strokeWidth={2} />
          </Motion.button>
        )}
        {number != null && (
          <Motion.aside key="tk-sheet" className="ab-sheet tk-sheet" aria-label="Fiche du ticket"
            initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 56, opacity: 0, transition: { duration: 0.22, ease: AWAY } }}
            transition={{ duration: 0.32, ease: EASE }}>
            <div className="fd-scroll ab-sheet-scroll">
              <div className="fd-wrap fst-root fst-embed">
                <AnimatePresence mode="popLayout" initial={false}>
                  <Motion.div key={number} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.24, ease: EASE }}>
                    <SheetBody number={number} meta={meta} onClose={onClose} onChanged={onChanged} />
                  </Motion.div>
                </AnimatePresence>
              </div>
            </div>
          </Motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

// Carré de couleur de la priorité ; gris pointillé tant qu'elle n'est pas posée.
export const PrioritySquare = ({ value }) => <span className="tk-prio-dot" style={priorityColor(value) ? { background: priorityColor(value) } : undefined} data-empty={priorityColor(value) ? undefined : 'true'} aria-hidden="true" />;

export function Sec({ title, Icon, children }) {
  return (
    <section className="tk-sec">
      <h4 className="fd-block-title">{React.createElement(Icon, { size: 16, strokeWidth: 1.7 })}{title}</h4>
      <div className="tk-sec-body">{children}</div>
    </section>
  );
}

// Squelette à la forme de la fiche : référence, titre, étiquettes, puis deux rubriques.
export const SheetSkeleton = () => (
  <div className="tk-sheet-pad tk-sheet-skel" aria-busy="true" aria-label="Chargement du ticket">
    <span className="tk-skel is-line" style={{ width: '38%' }} />
    <span className="tk-skel is-title" style={{ width: '82%' }} />
    <span className="tk-skel-row"><span className="tk-skel is-tag" /><span className="tk-skel is-tag" /><span className="tk-skel is-tag" /></span>
    <span className="tk-skel is-line" style={{ width: '56%' }} />
    <span className="tk-skel is-block" />
    <span className="tk-skel is-block is-tall" />
  </div>
);

function SheetBody({ number, meta, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const next = await apiClient.get(`${API}/${number}`);
      if (mine !== seq.current) return;
      setData(next); setError('');
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e?.status === 404 ? 'Ce ticket n’existe pas ou ne vous est pas ouvert.' : (e?.message || 'Ticket indisponible.'));
    }
  }, [number]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    // Échap revient à la liste, sauf pendant qu'on écrit.
    const onKey = (e) => { if (e.key === 'Escape' && !/^(TEXTAREA|INPUT|SELECT)$/.test(e.target?.tagName || '')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const changed = async () => { await load(); onChanged?.(); };
  // Message puis pièces jointes, chacune dans la frise ; la fiche se recharge même si un envoi échoue.
  const send = async (text, files = []) => {
    try {
      if (text) await apiClient.post(`${API}/${number}/messages`, { body: text });
      for (const file of files) await ticketFiles.upload(number, file);
    } finally { await changed(); }
  };
  const getBlob = useCallback((id) => ticketFiles.blob(number, id), [number]);

  if (error) return <div className="tk-sheet-pad"><Empty boxed>{error}</Empty></div>;
  if (!data) return <SheetSkeleton />;

  return (
    <TicketView ticket={data.ticket || {}} form={data.form} timeline={data.timeline} files={data.files} getBlob={getBlob} meta={meta} onSend={send}
      panel={meta?.is_dev ? <DevPanel ticket={data.ticket || {}} meta={meta} onChanged={changed} /> : null} />
  );
}

// Le ticket lui-même : en-tête, suivi, réponses, frise et réponse. `panel` remplace le suivi en lecture (devs).
export function TicketView({ ticket: t, form, timeline, files, getBlob, meta, onSend, panel, guestView = false }) {
  const questions = (form || meta?.forms?.[t.kind] || { questions: [] }).questions || [];
  const answers = t.answers || {};
  const asked = questions.filter((q) => answers[q.id] != null && String(answers[q.id]).trim() !== '');
  const people = meta?.devs || [];
  const now = useNow();
  const time = timeText(t, now);
  const dates = ticketDates(t);
  return (
    <div className="tk-sheet-pad">
      <header className="ab-sheet-head">
        <p className="ab-sheet-sub tk-ref">{ticketRef(t)} · ouvert {timeAgo(t.created_at)}{guestView ? '' : ` par ${t.author?.name || '–'}`}</p>
        <h3 className="ab-sheet-title">{t.title}</h3>
        <div className="ab-sheet-tags tk-tags">
          <Tag tone={statusTone(t.status)}>{statusLabel(meta, t.status, t.status_label)}</Tag>
          <Tag>{KIND_LABEL[t.kind] || t.kind}</Tag>
          {t.application && <Tag>{applicationLabel(meta, t.application)}</Tag>}
          {t.late && <Tag tone="red">En retard</Tag>}
          {t.author?.guest && !guestView && <Tag tone="peach">Invité</Tag>}
        </div>
        {(time || dates) && (
          <p className="tk-dates">
            {time && <span className={`tk-time${t.running ? ' is-running' : ''}`}><Timer size={14} aria-hidden="true" />{time}</span>}
            {dates && <span className="tk-dates-text">{dates}</span>}
          </p>
        )}
      </header>

      {panel || (!guestView && (
        <Sec title="Suivi" Icon={UserRound}>
          <div className="tk-facts">
            <span>Priorité</span><span className="tk-fact tk-prio"><PrioritySquare value={t.priority} />{priorityLabel(meta, t.priority)}</span>
            <span>Pris par</span><Who name={t.assignee?.name} />
            {(t.github_links || []).length > 0 && <><span>GitHub</span><LinkList links={t.github_links} /></>}
          </div>
        </Sec>
      ))}

      <Sec title={t.kind === 'projet' ? 'Cadrage' : 'Signalement'} Icon={ClipboardList}>
        {asked.length ? (
          <dl className="tk-answers">
            {asked.map((q) => (
              <div key={q.id} className="tk-answer">
                <dt>{q.label}</dt>
                <dd>{q.type === 'choice' ? ((q.options || []).find((o) => o.key === answers[q.id])?.label || answers[q.id]) : String(answers[q.id])}</dd>
              </div>
            ))}
          </dl>
        ) : <Empty>Aucune réponse.</Empty>}
      </Sec>

      {(files || []).length > 0 && (
        <Sec title="Pièces jointes" Icon={Paperclip}>
          <FileGallery files={files} getBlob={getBlob} />
        </Sec>
      )}

      <Sec title="Échanges" Icon={MessageCircle}>
        <Timeline events={timeline || []} meta={meta} people={people} guest={guestView} />
        {onSend && (
          <div className="ab-root tk-composer">
            <Composer placeholder="Écrire un message…" label="Message" sendLabel="Envoyer" onSend={onSend} compact
              accept={TICKET_FILE_ACCEPT} pick={pickTicketFiles} fileHint={TICKET_FILE_HINT}
              tools={(append) => <MicButton className="fx-tool tk-mic-tool" guest={guestView} onText={append} />} />
          </div>
        )}
      </Sec>
    </div>
  );
}

function Timeline({ events, meta, people, guest }) {
  const sorted = useMemo(() => [...events].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))), [events]);
  if (!sorted.length) return <Empty>Aucun échange.</Empty>;
  return (
    <ol className="tk-timeline">
      {sorted.map((e) => {
        if (e.kind === 'comment') {
          return (
            <li key={e.id} className="tk-msg">
              <Who name={e.author?.name || '–'} />
              <time className="tk-when" dateTime={e.created_at} title={fullDate(e.created_at)}>{timeAgo(e.created_at)}</time>
              <p className="tk-msg-body">{e.body}</p>
            </li>
          );
        }
        if (e.kind === 'push' || (e.kind === 'github' && e.data?.action)) {
          const d = e.data || {};
          const Icon = e.kind === 'push' ? GitCommitHorizontal : d.action === 'merged' ? GitMerge : GitPullRequest;
          const line = String(d.message || d.title || '').split('\n')[0];
          return (
            <li key={e.id} className="tk-event is-push">
              <Icon size={15} className="tk-push-icon" aria-hidden="true" />
              <span className="tk-push">
                <span><b>{d.author || e.author?.name || 'GitHub'}</b> {eventText(meta, e, people)}</span>
                {line && (d.url ? <a className="tk-push-msg" href={d.url} target="_blank" rel="noopener noreferrer">{line}</a>
                  : <span className="tk-push-msg">{line}</span>)}
              </span>
              <time className="tk-when" dateTime={e.created_at} title={fullDate(e.created_at)}>{timeAgo(e.created_at)}</time>
            </li>
          );
        }
        return (
          <li key={e.id} className={`tk-event${e.kind === 'file' ? ' is-file' : ''}`}>
            {e.kind === 'file' ? <Paperclip size={14} className="tk-push-icon" aria-hidden="true" /> : <span className="tk-dot" aria-hidden="true" />}
            <span><b>{e.author?.name || 'Quelqu’un'}</b> {eventText(meta, e, people, { guest })}</span>
            <time className="tk-when" dateTime={e.created_at} title={fullDate(e.created_at)}>{timeAgo(e.created_at)}</time>
          </li>
        );
      })}
    </ol>
  );
}

// Le suivi pour un dev : prendre le ticket (délai prévu), statut, priorité, application, preneur, délai, liens GitHub.
// Chaque geste s'enregistre tout de suite ; le temps passé se calcule seul (serveur).

// Identifiant d'un dev tel que le serveur l'envoie (nombre), « Personne » = null.
const devId = (value) => (!value ? null : /^\d+$/.test(value) ? Number(value) : value);

function DevPanel({ ticket: t, meta, onChanged }) {
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState({});
  const [due, setDue] = useState(t.due_on || '');
  const me = apiClient.getUser()?.id;
  const mine = Boolean(me) && t.assignee?.id === me;
  const closed = t.status === 'livre' || t.status === 'refuse';

  useEffect(() => { setDue(t.due_on || ''); }, [t.due_on]);

  const run = async (what, call) => {
    setBusy(what); setErrors({});
    try { await call(); await onChanged(); return true; }
    catch (e) { setErrors(serverErrors(e)); return false; }
    finally { setBusy(''); }
  };
  const patch = (what, body) => run(what, () => apiClient.patch(`${API}/${t.number}`, body));

  const take = () => {
    if (!due) { setErrors({ due_on: 'Indiquez le délai prévu.' }); return; }
    run('take', () => apiClient.post(`${API}/${t.number}/take`, { due_on: due }));
  };
  return (
    <Sec title="Suivi" Icon={UserRound}>
      {!mine && !closed && (
        <div className="tk-take">
          <label className="tk-mini">Délai prévu
            <input type="date" className="tk-input tk-date" value={due} min={todayParis()} onChange={(e) => { setDue(e.target.value); setErrors({}); }} aria-invalid={Boolean(errors.due_on)} />
          </label>
          <button type="button" className="fst-btn is-dark" onClick={take} disabled={Boolean(busy)}><Hand size={15} />{t.assignee ? 'Reprendre' : 'Prendre'}</button>
        </div>
      )}
      {errors.due_on && <p className="tk-field-error" role="alert">{errors.due_on}</p>}

      <div className="tk-triage">
        <label className="tk-mini">Statut
          <select className="fst-select" value={t.status || ''} disabled={Boolean(busy)} onChange={(e) => patch('status', { status: e.target.value })}>
            {(meta.statuses || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label className="tk-mini">Priorité
          <select className="fst-select" value={t.priority || ''} disabled={Boolean(busy)} onChange={(e) => patch('priority', { priority: e.target.value || null })}>
            <option value="">À trier</option>
            {(meta.priorities || []).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        <label className="tk-mini">Application
          <select className="fst-select" value={t.application?.key ?? t.application ?? ''} disabled={Boolean(busy)} onChange={(e) => patch('application', { application: e.target.value })}>
            {(meta.applications || []).map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
          </select>
        </label>
        <label className="tk-mini">Pris par
          <select className="fst-select" value={t.assignee?.id || ''} disabled={Boolean(busy)} onChange={(e) => patch('assign', { assignee_id: devId(e.target.value) })}>
            <option value="">Personne</option>
            {(meta.devs || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {(mine || closed) && t.assignee && (
          <label className="tk-mini">Délai prévu
            <input type="date" className="tk-input tk-date" value={due} disabled={Boolean(busy)} onChange={(e) => setDue(e.target.value)}
              onBlur={() => { if (due && due !== t.due_on) patch('due', { due_on: due }); }} />
          </label>
        )}
      </div>

      {(t.github_links || []).length > 0 && (
        <div className="tk-github">
          <span className="tk-mini-label"><Link2 size={14} />GitHub</span>
          <LinkList links={t.github_links} />
        </div>
      )}
      {(errors._ || errors.status || errors.priority || errors.application || errors.assignee_id) && (
        <p className="tk-error" role="alert">{errors._ || errors.status || errors.priority || errors.application || errors.assignee_id}</p>
      )}
    </Sec>
  );
}

function LinkList({ links }) {
  return (
    <ul className="tk-links">
      {links.map((url) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="tk-link"><GitPullRequest size={14} />{githubLabel(url)}</a>
        </li>
      ))}
    </ul>
  );
}

