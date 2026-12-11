// Fiche de lecture d'un mail, à droite de la page, ouverte depuis le panneau du menu (dev 08/12/2026), sur le modèle de la fiche des tickets : l'objet,
// l'expéditeur (et sa fiche du board quand son adresse y est), les destinataires, la date ; les gestes Archiver, Marquer
// non lu et Partager en interne (MailShare) ; le mail lui-même, puis ses pièces jointes (un clic télécharge) et la réponse. Le mail s'affiche dans une iframe
// sans script : le serveur a déjà retiré scripts, formulaires et attributs dangereux, la politique de contenu et le bac à
// sable empêchent tout le reste. `allow-same-origin` sert seulement à mesurer la hauteur du mail ; sans `allow-scripts`, rien
// du mail ne s'exécute. Images distantes masquées tant que la personne ne les demande pas (pixels de suivi).
// Mouvement (dev 08/12/2026 : « faire vraiment quelque chose de bien ») : la fiche glisse depuis la droite et repart du
// même côté ; passer d'un mail à l'autre fond le contenu sans refermer la fiche ; un squelette tient la place pendant le
// chargement. Mouvement réduit : fondus seuls.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from 'framer-motion';
import { Archive, Download, Image as ImageIcon, MailOpen, MessageSquareShare, Paperclip, X } from 'lucide-react';
import { Segmented, Tag } from '../TrackingSheetFinance/components/PageKit.jsx';
import { Composer } from '../../components/automationBoard/Followup.jsx';
import useBodyTheme from '../../components/sequences/useBodyTheme.js';
import { AWAY, EASE } from '../Tickets/ticketMotion.js';
import MailShare from './MailShare.jsx';
import apiClient from '../../services/apiClient';
import { isReadOnlyViewer } from '../../utils/readOnlyRoles.js';
import { clientLabel, clientPath, mailApi, mailDocument, mailError, mailFullTime, personLabel, sizeLabel } from './mailModel.js';
import '../../components/automationBoard/automation.css';
import '../TrackingSheetFinance/components/ExchangeThread.css';
import '../TrackingSheetFinance/components/DetailLayout.css';

export default function MailSheet({ id, onClose, onRead, onArchived, onUnread }) {
  const reduce = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {id && (
          <Motion.button key="ml-close" type="button" className="fd-close ab-sheet-close" onClick={onClose} title="Fermer (Échap)" aria-label="Fermer le mail"
            initial={{ opacity: 0, scale: 0.7, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.7, x: 12, transition: { duration: 0.14 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 30, delay: 0.1 }}>
            <X size={17} strokeWidth={2} />
          </Motion.button>
        )}
        {id && (
          <Motion.aside key="ml-sheet" className="ab-sheet ml-sheet" aria-label="Mail"
            initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 56, opacity: 0, transition: { duration: 0.22, ease: AWAY } }}
            transition={{ duration: 0.32, ease: EASE }}>
            <div className="fd-scroll ab-sheet-scroll">
              <div className="fd-wrap fst-root fst-embed">
                <AnimatePresence mode="popLayout" initial={false}>
                  <Motion.div key={id} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.24, ease: EASE }}>
                    <SheetBody id={id} onRead={onRead} onArchived={onArchived} onUnread={onUnread} />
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

function Skeleton() {
  return (
    <div className="ml-pad ml-skel" aria-busy="true" aria-label="Chargement du mail">
      <span className="is-line" style={{ width: '62%', height: 22 }} />
      <span className="is-line" style={{ width: '40%' }} />
      <span className="is-line" style={{ width: '28%', marginBottom: 26 }} />
      {[92, 88, 95, 70, 84, 40].map((w, i) => <span key={i} className="is-line" style={{ width: `${w}%` }} />)}
    </div>
  );
}

function SheetBody({ id, onRead, onArchived, onUnread }) {
  const navigate = useNavigate();
  const [state, setState] = useState({ mail: null, loading: true, error: null });
  const [images, setImages] = useState(false);
  const [busy, setBusy] = useState('');
  const [actError, setActError] = useState('');
  const [replyAll, setReplyAll] = useState(false);
  const [sent, setSent] = useState(false);
  const [sharing, setSharing] = useState(false);

  const load = useCallback((withImages) => {
    let alive = true;
    setState((s) => ({ ...s, loading: !s.mail, error: null }));
    mailApi.read(id, withImages)
      .then((mail) => { if (!alive) return; setState({ mail, loading: false, error: null }); onRead?.(id); })
      .catch((err) => { if (alive) setState({ mail: null, loading: false, error: mailError(err) }); });
    return () => { alive = false; };
  }, [id, onRead]);
  useEffect(() => load(images), [load, images]);

  const act = async (action) => {
    setBusy(action); setActError('');
    try {
      await mailApi.act(id, action);
      if (action === 'archive') onArchived?.(id); else onUnread?.(id);
    } catch (err) { setActError(mailError(err).text); setBusy(''); }
  };

  if (state.loading) return <Skeleton />;
  if (state.error) {
    return <div className="ml-pad"><MailFailure error={state.error} onRetry={() => load(images)} /></div>;
  }
  const m = state.mail;
  const others = [...(m.to || []), ...(m.cc || [])].length > 1;
  return (
    <div className="ml-pad">
      <h2 className="ml-subject">{m.subject || '(Sans objet)'}</h2>
      <div className="ml-from">
        <span className="ml-from-name">{personLabel(m.from)}</span>
        {m.from?.name && <span className="ml-from-mail">{m.from.email}</span>}
        {m.client && (
          <button type="button" className="ml-client" onClick={() => navigate(clientPath(m.client))} title="Ouvrir sa fiche du board">
            <Tag tone="blue">{clientLabel(m.client)}</Tag>
          </button>
        )}
      </div>
      <p className="ml-meta">
        <span>À {(m.to || []).map(personLabel).join(', ') || '–'}</span>
        {(m.cc || []).length > 0 && <span className="ml-meta-cc">Cc {m.cc.map(personLabel).join(', ')}</span>}
        <span className="ml-meta-date">{mailFullTime(m.date)}</span>
      </p>
      <div className="ml-actions">
        <button type="button" className="fst-btn" onClick={() => act('archive')} disabled={!!busy}><Archive size={15} />Archiver</button>
        <button type="button" className="fst-btn" onClick={() => act('unread')} disabled={!!busy}><MailOpen size={15} />Marquer non lu</button>
        {/* Compte en lecture seule (dev 11/12/2026) : sa boîte reste la sienne, mais partager écrit sur la fiche d'un client. */}
        {!isReadOnlyViewer(apiClient.getUser()?.role) && (
          <button type="button" className="fst-btn" aria-expanded={sharing} onClick={() => setSharing((v) => !v)}><MessageSquareShare size={15} />Partager en interne</button>
        )}
        {actError && <span className="ml-error" role="alert">{actError}</span>}
      </div>
      <MailShare open={sharing} id={id} client={m.client} />

      {m.blocked_images > 0 && !images && (
        <button type="button" className="ml-images" onClick={() => setImages(true)}>
          <ImageIcon size={15} />{m.blocked_images > 1 ? `${m.blocked_images} images masquées` : '1 image masquée'}<b>Afficher</b>
        </button>
      )}
      <MailFrame html={m.html} images={images} />

      {(m.attachments || []).length > 0 && (
        <div className="ml-files">
          {m.attachments.map((f) => <Attachment key={f.id} id={id} file={f} />)}
        </div>
      )}

      <div className="ml-reply">
        {others && (
          <Segmented value={replyAll ? 'all' : 'one'} onChange={(v) => setReplyAll(v === 'all')}
            options={[{ key: 'one', label: 'Répondre' }, { key: 'all', label: 'Répondre à tous' }]} small label="Destinataires de la réponse" />
        )}
        <Composer allowFiles={false} sendLabel={replyAll ? 'Répondre à tous' : 'Répondre'}
          placeholder={`Répondre à ${personLabel(m.reply_to || m.from)}…`}
          note={sent ? 'Réponse envoyée.' : null}
          onSend={async (body) => {
            setSent(false);
            try { await mailApi.reply(id, body, replyAll); setSent(true); }
            catch (err) { throw new Error(err?.status === 422 && err.message ? err.message : 'La réponse n’est pas partie. Réessayez.'); }
          }} />
      </div>
    </div>
  );
}

// Échec de chargement : bloc pastel rouge, et « Réessayer » quand un nouvel essai a une chance d'aboutir.
export const MailFailure = ({ error, onRetry }) => (
  <div className="ml-fail" role="alert">
    {error.text}
    {error.retry && <button type="button" className="ml-fail-retry" onClick={onRetry}>Réessayer</button>}
  </div>
);

// Le mail à sa hauteur réelle : mesurée au chargement puis à chaque changement de taille (images qui arrivent).
function MailFrame({ html, images }) {
  const dark = useBodyTheme();
  const frame = useRef(null);
  const [height, setHeight] = useState(120);
  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (doc?.body) setHeight(Math.max(60, Math.ceil(doc.documentElement.scrollHeight)));
  }, []);
  useEffect(() => {
    const el = frame.current;
    if (!el) return undefined;
    let ro;
    const onLoad = () => {
      measure();
      const body = el.contentDocument?.body;
      if (body && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(body); }
    };
    el.addEventListener('load', onLoad);
    return () => { el.removeEventListener('load', onLoad); ro?.disconnect(); };
  }, [measure, html, images]);
  return (
    <iframe ref={frame} className="ml-frame" title="Contenu du mail" style={{ height }}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
      srcDoc={mailDocument(html, images, dark)} />
  );
}

function Attachment({ id, file }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const get = async () => {
    setBusy(true); setError('');
    try { await mailApi.download(id, file); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <button type="button" className="ml-file" onClick={get} disabled={busy} title={error || `Télécharger ${file.name}`} data-error={error ? 'true' : undefined}>
      <Paperclip size={14} /><span className="ml-file-name">{file.name}</span>
      <span className="ml-file-size">{busy ? '…' : sizeLabel(file.size)}</span><Download size={14} className="ml-file-get" />
    </button>
  );
}
