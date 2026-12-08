// Notifications d'une page (demandes dev 07 et 08/12/2026) : l'icône en haut de la page, avec une petite pastille
// rouge en bas à droite quand il y a du non lu, et le grand panneau qu'elle ouvre. Le composant lit lui-même ses
// données : la page, lourde, n'est pas redessinée quand elles changent.
// Un clic sur une notification : le panneau se referme, la page ouvre la fiche (`onOpen(intent)`, sans rechargement),
// l'élément d'origine est retrouvé et mis en évidence, et seulement alors la notification est enregistrée comme lue.
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare } from 'lucide-react';
import apiClient from '../../services/apiClient.js';
import { intentOf } from './pageNotifications.js';
import { revealTarget } from './reveal.js';
import { markPageRead, usePageUnread } from './store.js';
import './pageNotifications.css';

// Le panneau n'est téléchargé qu'au premier besoin (survol ou focus de l'icône) : le chargement de la page n'en paie rien.
const loadDrawer = () => import('./NotificationDrawer.jsx');
const NotificationDrawer = lazy(loadDrawer);

function PageNotifications({ page, onOpen, className = '' }) {
  const count = usePageUnread(page);
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const [status, setStatus] = useState(null);   // { text, tone? }
  const button = useRef(null);
  const picked = useRef(null);
  const running = useRef(null);
  const opener = useRef(onOpen);
  opener.current = onOpen;

  useEffect(() => () => running.current?.cancel(), []);
  useEffect(() => {
    if (!status) return undefined;
    const timer = setTimeout(() => setStatus(null), 6000);
    return () => clearTimeout(timer);
  }, [status]);

  const show = () => { setStatus(null); setUsed(true); setOpen(true); };
  const close = useCallback(() => setOpen(false), []);
  const pick = useCallback((notification) => { picked.current = notification; setOpen(false); }, []);

  const follow = useCallback(async (notification) => {
    running.current?.cancel();
    const intent = intentOf(page, notification, apiClient.getUser()?.role);
    let outcome = 'found';
    if (!intent) setStatus({ text: 'Cette notification n’est liée à aucune fiche.' });
    else {
      const probe = opener.current?.(intent) || {};
      running.current = revealTarget(page, intent, probe);
      outcome = await running.current.done;
    }
    if (outcome === 'cancelled') return;
    if (outcome === 'unknown') {
      setStatus({ tone: 'warn', text: 'L’élément n’a pas pu être affiché : la notification reste non lue.' });
      return;
    }
    if (outcome === 'missing') setStatus({ text: 'Cet élément n’est plus disponible.' });
    if (!notification.read && !(await markPageRead(page, notification))) {
      setStatus({ tone: 'warn', text: 'La lecture n’a pas été enregistrée : la notification reste non lue.' });
    }
  }, [page]);

  // Panneau entièrement refermé : on suit la notification choisie, sinon le focus revient sur l'icône.
  const exited = useCallback(() => {
    const notification = picked.current;
    picked.current = null;
    if (notification) follow(notification);
    else button.current?.focus({ preventScroll: true });
  }, [follow]);

  const label = count > 0 ? `Notifications de la page, ${count} non lue${count > 1 ? 's' : ''}` : 'Notifications de la page';

  return (
    <>
      <button ref={button} type="button" className={`pgn-btn ${className}`.trim()} onClick={show}
        onPointerEnter={loadDrawer} onFocus={loadDrawer}
        aria-haspopup="dialog" aria-expanded={open} title="Notifications de la page" aria-label={label}>
        <span className="pgn-ic">
          <MessageSquare size={16} strokeWidth={1.9} aria-hidden="true" />
          {count > 0 && <span className="pgn-bdot" aria-hidden="true" />}
        </span>
      </button>
      {used && (
        <Suspense fallback={null}>
          <NotificationDrawer page={page} open={open} onClose={close} onPick={pick} onExited={exited} />
        </Suspense>
      )}
      {status && createPortal(
        <div className={`pgn-toast${status.tone ? ` is-${status.tone}` : ''}`} role="status">{status.text}</div>,
        document.body,
      )}
    </>
  );
}

export default memo(PageNotifications);
