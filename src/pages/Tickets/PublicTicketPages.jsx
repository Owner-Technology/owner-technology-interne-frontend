// Espace invité des tickets (V6, dev 08/12/2026 : « une page d'invités pour des gens qui sont externes à Owner et
// Opti'Lex […] bien sécuriser ça »), sans connexion ni menu : /tickets/invite/:token.
// En tête le logo et « Bonjour <prénom> » ; la liste de ses tickets et « Nouveau signalement » (formulaire léger, le serveur
// connaît déjà son nom) ; `?t=n` ouvre la fiche (frise version invité, réponse avec dictée, pièces jointes).
// Le serveur répond 404 à un jeton inconnu, expiré ou coupé, et 429 au-delà des quotas. La page pose `referrer=no-referrer`
// et `robots=noindex` tant qu'elle est ouverte. Style Owner : toile grège, carte blanche.
// Mouvement : la carte arrive une fois (montée de 10 px) ; liste, formulaire et fiche se remplacent dans la carte par un
// fondu croisé (la fiche monte de 8 px, le retour à la liste descend) ; les tickets arrivent en cascade une seule fois.
// Mouvement réduit : fondus seuls.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bug, MessageCircle } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from 'framer-motion';
import { Empty, Tag } from '../TrackingSheetFinance/components/PageKit.jsx';
import OwnerMark from '../../components/shared/Sidebar/OwnerMark.jsx';
import { timeAgo, fullDate } from '../../utils/timeAgo.js';
import { TicketFormBody } from './TicketForm.jsx';
import { SheetSkeleton, TicketView } from './TicketSheet.jsx';
import { guestSpace } from './publicApi.js';
import { applicationLabel, statusLabel, statusTone, ticketRef } from './ticketsModel.js';
import { EASE, cardMotion, useHeadMeta } from './ticketMotion.js';
import '../TrackingSheetFinance/statistics/statistics.css';
import '../../components/automationBoard/automation.css';
import './tickets.css';

const META_TAGS = { referrer: 'no-referrer', robots: 'noindex, nofollow' };
const INVALID = 'Lien invalide ou expiré';
const errorText = (e) => (e?.status === 404 ? INVALID : e?.message || 'Page indisponible.');

export function TicketGuestSpace() {
  useHeadMeta(META_TAGS);
  const reduce = useReducedMotion();
  const { token } = useParams();
  const [params, setParams] = useSearchParams();
  const [space, setSpace] = useState(null);
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  const back = useRef(false);
  const listSeen = useRef(false);

  const open = params.get('t');
  const number = open && /^\d+$/.test(open) ? Number(open) : null;
  const go = useCallback((n) => {
    back.current = n == null;
    setWriting(false);
    const next = new URLSearchParams(params);
    if (n == null) next.delete('t'); else next.set('t', String(n));
    setParams(next);
  }, [params, setParams]);

  const load = useCallback(async () => {
    try { setSpace(await guestSpace.load(token)); setError(''); }
    catch (e) { setError(errorText(e)); }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const view = number != null ? `t-${number}` : writing ? 'new' : 'list';
  // Les tickets n'arrivent en cascade qu'à la première ouverture ; ensuite c'est la vue entière qui fond.
  useEffect(() => { if (space && view === 'list') listSeen.current = true; });
  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: view === 'list' && back.current ? -8 : 8 };

  return (
    <MotionConfig reducedMotion="user">
      <div className="tk-public">
        <Motion.div className="tk-public-card fst-root fst-embed" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
          <header className="tk-public-head">
            <OwnerMark size={26} />
            {space?.guest && <h1 className="tk-public-hello">Bonjour {space.guest.first_name}</h1>}
            {space && view === 'list' && (
              <button type="button" className="fst-btn is-dark tk-public-new" onClick={() => setWriting(true)}><Bug size={15} />Nouveau signalement</button>
            )}
          </header>
          {error && !space ? (
            <div className="tk-public-pad"><Empty boxed>{error}</Empty></div>
          ) : !space ? (
            <ListSkeleton />
          ) : (
            <AnimatePresence mode="popLayout" initial={false}>
              <Motion.div key={view} initial={enter} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.26, ease: EASE }}>
                {view === 'new' ? (
                  <NewTicket token={token} space={space} onCancel={() => { back.current = true; setWriting(false); }}
                    onCreated={async (n) => { await load(); go(n); }} />
                ) : number != null ? (
                  <GuestTicket token={token} number={number} onBack={() => go(null)} onChanged={load} />
                ) : (
                  <GuestList tickets={space.tickets || []} reduce={reduce} cascade={!listSeen.current} onOpen={go} />
                )}
              </Motion.div>
            </AnimatePresence>
          )}
        </Motion.div>
      </div>
    </MotionConfig>
  );
}

const ListSkeleton = () => (
  <ul className="tk-guest-tickets" aria-busy="true" aria-label="Chargement">
    {[0, 1, 2].map((i) => (
      <li key={i} className="tk-gt is-skel-row" aria-hidden="true">
        <span className="tk-skel-col"><span className="tk-skel is-line" style={{ width: '62%' }} /><span className="tk-skel is-line is-thin" style={{ width: '34%' }} /></span>
        <span className="tk-skel is-tag" />
      </li>
    ))}
  </ul>
);

function GuestList({ tickets, reduce, cascade, onOpen }) {
  if (!tickets.length) return <div className="tk-public-pad"><Empty boxed>Aucun ticket pour l’instant.</Empty></div>;
  return (
    <ul className="tk-guest-tickets">
      {tickets.map((t, i) => {
        const m = cardMotion(i, reduce);
        return (
          <Motion.li key={t.number} initial={cascade ? m.initial : false} animate={m.animate}>
            <button type="button" className="tk-gt" onClick={() => onOpen(t.number)}>
              <span className="tk-gt-main">
                <span className="tk-gt-title"><span className="tk-title">{t.title}</span> <span className="tk-card-ref fst-num">{ticketRef(t)}</span></span>
                <span className="tk-gt-meta">
                  {t.application && <Tag>{applicationLabel(null, t.application)}</Tag>}
                  <span title={fullDate(t.updated_at || t.created_at)}>{timeAgo(t.updated_at || t.created_at)}</span>
                </span>
              </span>
              {t.answered && <span className="tk-gt-answered"><MessageCircle size={14} aria-hidden="true" />Réponse reçue</span>}
              <Tag tone={statusTone(t.status)}>{statusLabel(null, t.status, t.status_label)}</Tag>
            </button>
          </Motion.li>
        );
      })}
    </ul>
  );
}

function NewTicket({ token, space, onCancel, onCreated }) {
  const [failed, setFailed] = useState(null);
  return (
    <div className="tk-public-new-form">
      <div className="tk-public-sub">
        <button type="button" className="tk-back" onClick={onCancel}><ArrowLeft size={15} />Mes tickets</button>
        <h2 className="tk-public-title">{space.form?.title || 'Signalement'}</h2>
      </div>
      {failed && <p className="tk-error tk-public-pad-x" role="alert">Non envoyé : {failed.join(', ')}.</p>}
      <TicketFormBody kind="signalement" form={space.form || { questions: [] }} applications={space.applications || []} guest
        onSubmit={(payload) => { const { kind: _kind, ...rest } = payload; return guestSpace.create(token, rest); }}
        onUpload={(result, file) => guestSpace.upload(token, result?.ticket?.number ?? result?.number, file)}
        onDone={(result, { failed: missed }) => { if (missed.length) setFailed(missed); onCreated(result?.ticket?.number ?? result?.number); }}
        onCancel={onCancel} />
    </div>
  );
}

function GuestTicket({ token, number, onBack, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const getBlob = useCallback((id) => guestSpace.blob(token, number, id), [token, number]);
  const load = useCallback(async () => {
    try { setData(await guestSpace.ticket(token, number)); setError(''); }
    catch (e) { setError(e?.status === 404 ? 'Ce ticket n’est pas dans votre espace.' : errorText(e)); }
  }, [token, number]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(timer);
  }, [load]);
  // Message puis pièces jointes ; la fiche se recharge même si un envoi échoue (le serveur dit pourquoi : quota, taille).
  const send = async (text, files = []) => {
    try {
      if (text) await guestSpace.reply(token, number, text);
      for (const file of files) await guestSpace.upload(token, number, file);
    } finally { await load(); onChanged?.(); }
  };
  return (
    <div className="tk-public-ticket">
      <div className="tk-public-sub"><button type="button" className="tk-back" onClick={onBack}><ArrowLeft size={15} />Mes tickets</button></div>
      {error ? <div className="tk-public-pad"><Empty boxed>{error}</Empty></div> : !data ? <SheetSkeleton /> : (
        <TicketView ticket={data.ticket || {}} form={data.form} timeline={data.timeline} files={data.files} getBlob={getBlob} meta={null} guestView onSend={send} />
      )}
    </div>
  );
}
