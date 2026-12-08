// Fiche d'un ticket, à droite de la liste (dev 08/12/2026), sur le modèle de la fiche des missions (`ab-sheet`) :
// en tête la référence, le titre et les étiquettes ; pour les devs, la prise en charge (« Prendre » avec le délai prévu),
// le statut (Livré demande le temps passé), l'application et les liens GitHub ; puis les réponses du formulaire et la
// frise (messages, changements, push GitHub), du plus ancien au plus récent. Les droits viennent du serveur (meta.is_dev) ;
// le serveur refuse de toute façon ce qui ne l'est pas. `TicketView` sert aussi la page publique de suivi d'un invité.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';
import { ClipboardList, GitCommitHorizontal, GitPullRequest, Hand, Link2, MessageCircle, Paperclip, Plus, Timer, Trash2, UserRound, X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Empty, Tag, Who } from '../TrackingSheetFinance/components/PageKit.jsx';
import { Composer } from '../../components/automationBoard/Followup.jsx';
import { fullDate, timeAgo } from '../../utils/timeAgo.js';
import {
  KIND_LABEL, applicationLabel, eventText, githubLabel, hoursLabel, isGithubUrl, needsSpentHours, parseHours, serverErrors,
  addHours, parseDuration, priorityColor, priorityLabel, statusLabel, statusTone, ticketDates, ticketRef, todayParis,
} from './ticketsModel.js';
import { TICKET_FILE_ACCEPT, TICKET_FILE_HINT, pickTicketFiles, ticketFiles } from './ticketFiles.js';
import { FileGallery } from './TicketFiles.jsx';
import { MicButton } from './Dictation.jsx';
import '../TrackingSheetFinance/components/ExchangeThread.css';
import '../TrackingSheetFinance/components/DetailLayout.css';

const API = '/api/v1/tickets';

// `deliver` : la liste a demandé « Livré » sans temps passé ; la fiche s'ouvre sur la saisie des heures.
export default function TicketSheet({ number, meta, deliver = false, onClose, onChanged }) {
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
            initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 56, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <div className="fd-scroll ab-sheet-scroll">
              <div className="fd-wrap fst-root fst-embed">
                <SheetBody key={`${number}-${deliver}`} number={number} meta={meta} deliver={deliver} onClose={onClose} onChanged={onChanged} />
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

function SheetBody({ number, meta, deliver, onClose, onChanged }) {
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
  if (!data) return <div className="tk-sheet-pad"><div className="tk-skel" /><div className="tk-skel is-short" /></div>;

  return (
    <TicketView ticket={data.ticket || {}} form={data.form} timeline={data.timeline} files={data.files} getBlob={getBlob} meta={meta} onSend={send}
      panel={meta?.is_dev ? <DevPanel ticket={data.ticket || {}} meta={meta} startDelivering={deliver} onChanged={changed} /> : null} />
  );
}

// Le ticket lui-même : en-tête, suivi, réponses, frise et réponse. `panel` remplace le suivi en lecture (devs).
export function TicketView({ ticket: t, form, timeline, files, getBlob, meta, onSend, panel, guestView = false }) {
  const questions = (form || meta?.forms?.[t.kind] || { questions: [] }).questions || [];
  const answers = t.answers || {};
  const asked = questions.filter((q) => answers[q.id] != null && String(answers[q.id]).trim() !== '');
  const people = meta?.devs || [];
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
        {(ticketDates(t) || Number(t.spent_hours) > 0) && (
          <p className="tk-dates">
            {ticketDates(t)}
            {Number(t.spent_hours) > 0 && <><span className="tk-dates-sep">{ticketDates(t) ? ' · ' : ''}</span><b>{hoursLabel(t.spent_hours)}</b> passées</>}
          </p>
        )}
      </header>

      {panel || (
        <Sec title="Suivi" Icon={UserRound}>
          <div className="tk-facts">
            {!guestView && <><span>Priorité</span><span className="tk-fact tk-prio"><PrioritySquare value={t.priority} />{priorityLabel(meta, t.priority)}</span></>}
            <span>Pris par</span>{guestView ? <span className="tk-fact">{t.assignee ? 'Pôle tech' : '–'}</span> : <Who name={t.assignee?.name} />}
            {!guestView && (t.github_links || []).length > 0 && <><span>GitHub</span><LinkList links={t.github_links} /></>}
          </div>
        </Sec>
      )}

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
        <Timeline events={timeline || []} meta={meta} people={people} />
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

function Timeline({ events, meta, people }) {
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
        if (e.kind === 'push') {
          const d = e.data || {};
          return (
            <li key={e.id} className="tk-event is-push">
              <GitCommitHorizontal size={15} className="tk-push-icon" aria-hidden="true" />
              <span className="tk-push">
                <span><b>{d.author || e.author?.name || 'GitHub'}</b> {eventText(meta, e, people)}</span>
                {d.message && (d.url ? <a className="tk-push-msg" href={d.url} target="_blank" rel="noopener noreferrer">{String(d.message).split('\n')[0]}</a>
                  : <span className="tk-push-msg">{String(d.message).split('\n')[0]}</span>)}
              </span>
              <time className="tk-when" dateTime={e.created_at} title={fullDate(e.created_at)}>{timeAgo(e.created_at)}</time>
            </li>
          );
        }
        return (
          <li key={e.id} className={`tk-event${e.kind === 'file' ? ' is-file' : ''}`}>
            {e.kind === 'file' ? <Paperclip size={14} className="tk-push-icon" aria-hidden="true" /> : <span className="tk-dot" aria-hidden="true" />}
            <span><b>{e.author?.name || 'Quelqu’un'}</b> {eventText(meta, e, people)}</span>
            <time className="tk-when" dateTime={e.created_at} title={fullDate(e.created_at)}>{timeAgo(e.created_at)}</time>
          </li>
        );
      })}
    </ol>
  );
}

// Le suivi pour un dev : prendre le ticket (délai prévu), statut (Livré demande le temps passé), application, preneur,
// délai, temps passé, liens GitHub. Chaque geste s'enregistre tout de suite.
const QUICK_ADD = [{ label: '+15 min', hours: 0.25 }, { label: '+30 min', hours: 0.5 }, { label: '+1 h', hours: 1 }];

// Identifiant d'un dev tel que le serveur l'envoie (nombre), « Personne » = null.
const devId = (value) => (!value ? null : /^\d+$/.test(value) ? Number(value) : value);

function DevPanel({ ticket: t, meta, startDelivering, onChanged }) {
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState({});
  const [due, setDue] = useState(t.due_on || '');
  const [spent, setSpent] = useState(t.spent_hours != null ? String(t.spent_hours).replace('.', ',') : '');
  const [delivering, setDelivering] = useState(Boolean(startDelivering) && needsSpentHours(t, 'livre'));
  const me = apiClient.getUser()?.id;
  const mine = Boolean(me) && t.assignee?.id === me;
  const closed = t.status === 'livre' || t.status === 'refuse';

  useEffect(() => { setDue(t.due_on || ''); }, [t.due_on]);
  useEffect(() => { setSpent(t.spent_hours != null ? String(t.spent_hours).replace('.', ',') : ''); }, [t.spent_hours]);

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
  const changeStatus = (next) => {
    if (needsSpentHours(t, next)) { setDelivering(true); setErrors({}); return; }
    setDelivering(false);
    patch('status', { status: next });
  };
  const deliver = async () => {
    const hours = parseHours(spent);
    if (hours == null) { setErrors({ spent_hours: 'Indiquez le temps passé, en heures.' }); return; }
    if (await patch('status', { status: 'livre', spent_hours: hours })) setDelivering(false);
  };
  // Ajout au temps passé : l'API garde le total, la frise montre chaque saisie.
  const [extra, setExtra] = useState('');
  const addSpent = async (hours) => {
    if (await patch('spent', { spent_hours: addHours(t.spent_hours, hours) })) setExtra('');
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
          <select className="fst-select" value={delivering ? 'livre' : (t.status || '')} disabled={Boolean(busy)} onChange={(e) => changeStatus(e.target.value)}>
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

      <AnimatePresence initial={false}>
        {delivering && (
          <Motion.div key="deliver" className="tk-deliver" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <label className="tk-mini">Temps passé (heures)
              <input className="tk-input tk-hours" inputMode="decimal" value={spent} autoFocus onChange={(e) => { setSpent(e.target.value); setErrors({}); }}
                onKeyDown={(e) => { if (e.key === 'Enter') deliver(); }} placeholder="1,5" aria-invalid={Boolean(errors.spent_hours)} />
            </label>
            <button type="button" className="fst-btn is-dark is-small" onClick={deliver} disabled={Boolean(busy)}>Passer en Livré</button>
            <button type="button" className="fst-btn is-small" onClick={() => { setDelivering(false); setErrors({}); }} disabled={Boolean(busy)}>Annuler</button>
          </Motion.div>
        )}
      </AnimatePresence>
      {!delivering && (
        <div className="tk-spent">
          <span className="tk-mini-label"><Timer size={14} />Temps passé</span>
          <div className="tk-spent-row">
            {QUICK_ADD.map((q) => (
              <button key={q.label} type="button" className="fst-btn is-small" onClick={() => addSpent(q.hours)} disabled={Boolean(busy)}>{q.label}</button>
            ))}
            <form className="tk-spent-free" onSubmit={(e) => { e.preventDefault(); const hours = parseDuration(extra); if (hours == null) { setErrors({ spent_hours: 'Durée illisible : 1,5 ou 45 min.' }); return; } addSpent(hours); }}>
              <input className="tk-input tk-hours" value={extra} onChange={(e) => { setExtra(e.target.value); setErrors({}); }} placeholder="1,5 ou 45 min"
                aria-label="Temps à ajouter" aria-invalid={Boolean(errors.spent_hours)} disabled={Boolean(busy)} />
              <button type="submit" className="fst-btn is-small" disabled={Boolean(busy) || !extra.trim()}><Plus size={14} />Ajouter</button>
            </form>
          </div>
        </div>
      )}
      {errors.spent_hours && <p className="tk-field-error" role="alert">{errors.spent_hours}</p>}

      <GithubLinks links={t.github_links || []} busy={busy === 'github'} onSave={(links) => patch('github', { github_links: links })} />
      {(errors._ || errors.status || errors.priority || errors.application || errors.assignee_id || errors.github_links) && (
        <p className="tk-error" role="alert">{errors._ || errors.status || errors.priority || errors.application || errors.assignee_id || errors.github_links}</p>
      )}
    </Sec>
  );
}

function LinkList({ links, onRemove, busy }) {
  return (
    <ul className="tk-links">
      {links.map((url) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="tk-link"><GitPullRequest size={14} />{githubLabel(url)}</a>
          {onRemove && <button type="button" className="tk-icon-btn" onClick={() => onRemove(url)} disabled={busy} aria-label="Retirer le lien"><Trash2 size={14} /></button>}
        </li>
      ))}
    </ul>
  );
}

function GithubLinks({ links, busy, onSave }) {
  const [draft, setDraft] = useState('');
  const [bad, setBad] = useState('');
  const add = (e) => {
    e.preventDefault();
    const url = draft.trim();
    if (!isGithubUrl(url)) { setBad('Collez l’adresse d’une PR ou d’un commit GitHub.'); return; }
    setBad('');
    if (!links.includes(url)) onSave([...links, url]);
    setDraft('');
  };
  return (
    <div className="tk-github">
      <span className="tk-mini-label"><Link2 size={14} />GitHub</span>
      {links.length > 0 && <LinkList links={links} busy={busy} onRemove={(url) => onSave(links.filter((l) => l !== url))} />}
      <form className="tk-link-add" onSubmit={add}>
        <input className="tk-input" value={draft} onChange={(e) => { setDraft(e.target.value); setBad(''); }} placeholder="https://github.com/…/pull/123" aria-label="Lien GitHub" disabled={busy} />
        <button type="submit" className="fst-btn is-small" disabled={busy || !draft.trim()}><Plus size={14} />Lier</button>
      </form>
      {bad && <p className="tk-field-error" role="alert">{bad}</p>}
    </div>
  );
}
