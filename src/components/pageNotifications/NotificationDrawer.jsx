// Panneau des notifications d'une page : un grand volet à droite, comme les fiches clients, avec « Non lus » (à
// l'ouverture) et « Tous ». Chaque ligne dit qui, quoi, où, pour quel client, quand, et si c'est lu. Changer d'onglet ou
// fermer ne marque rien.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion';
import { CheckCheck, X } from 'lucide-react';
import NotificationAvatar from '../shared/Sidebar/NotificationAvatar.jsx';
import { notificationDate } from '../../utils/notificationPresentation.js';
import { badgeText, describe, groupByDay, PAGE_LABELS, shortAge } from './pageNotifications.js';
import { closePage, openPage, retryPage, usePageNotifications } from './store.js';

const EASE = [0.22, 1, 0.36, 1];
const STEP = 40;   // lignes dessinées d'un coup ; la suite arrive en défilant
const TABS = [{ key: 'unread', label: 'Non lus' }, { key: 'all', label: 'Tous' }];
const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"])';

export default function NotificationDrawer({ page, open, onClose, onPick, onExited }) {
  return createPortal(
    <AnimatePresence onExitComplete={onExited}>
      {open && <Panel key="panel" page={page} onClose={onClose} onPick={onPick} />}
    </AnimatePresence>,
    document.body,
  );
}

function Panel({ page, onClose, onPick }) {
  const data = usePageNotifications(page);
  const reduced = useReducedMotion();
  const [tab, setTab] = useState('unread');
  const [shown, setShown] = useState(STEP);
  const dialog = useRef(null);
  const direction = tab === 'all' ? 1 : -1;

  useEffect(() => {
    openPage(page);
    return () => closePage(page);
  }, [page]);

  useEffect(() => {
    dialog.current?.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    // En capture : Échap ferme le panneau sans fermer la fiche ouverte derrière.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const list = tab === 'unread' ? data.unread : data.all;
  const groups = useMemo(() => groupByDay((list || []).slice(0, shown)), [list, shown]);
  const total = data.all ? `${data.all.length}${data.truncated ? '+' : ''}` : null;
  const counts = { unread: data.count > 0 ? badgeText(data.count) : null, all: total };

  const choose = (key) => { setTab(key); setShown(STEP); };
  const onScroll = (e) => {
    const el = e.currentTarget;
    if (shown < (list?.length || 0) && el.scrollTop + el.clientHeight > el.scrollHeight - 160) setShown((n) => n + STEP);
  };
  // Le clavier reste dans le panneau ; les flèches passent d'un onglet à l'autre.
  const onKeyDown = (e) => {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.getAttribute('role') === 'tab') {
      const next = tab === 'unread' ? 'all' : 'unread';
      choose(next);
      requestAnimationFrame(() => dialog.current?.querySelector(`#pgn-tab-${next}`)?.focus());
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll(FOCUSABLE)];
    const edge = e.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement !== edge) return;
    e.preventDefault();
    (e.shiftKey ? items.at(-1) : items[0]).focus();
  };

  const slide = { duration: reduced ? 0 : 0.3, ease: EASE };
  const subtitle = data.count === null ? PAGE_LABELS[page]
    : `${PAGE_LABELS[page]} · ${data.count === 0 ? 'rien de non lu' : `${data.count} non lue${data.count > 1 ? 's' : ''}`}`;

  return (
    <Motion.div className="pgn-layer" initial="out" animate="in" exit="out">
      <Motion.div className="pgn-scrim" onClick={onClose} aria-hidden="true"
        variants={{ out: { opacity: 0 }, in: { opacity: 1 } }} transition={{ duration: reduced ? 0 : 0.22 }} />
      <Motion.aside ref={dialog} className="pgn-drawer" role="dialog" aria-modal="true" aria-labelledby="pgn-title"
        onKeyDown={onKeyDown}
        variants={{ out: { x: reduced ? 0 : 48, opacity: 0 }, in: { x: 0, opacity: 1 } }} transition={slide}>
        <header className="pgn-head">
          <div>
            <h2 id="pgn-title">Notifications</h2>
            <p aria-live="polite">{subtitle}</p>
          </div>
          <button type="button" className="pgn-close" onClick={onClose} aria-label="Fermer les notifications" title="Fermer (Échap)">
            <X size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        </header>
        <div className="pgn-tabs" role="tablist" aria-label="Filtrer les notifications" data-tab={tab}>
          <span className="pgn-thumb" aria-hidden="true" />
          {TABS.map((t) => (
            <button key={t.key} id={`pgn-tab-${t.key}`} type="button" role="tab" aria-selected={tab === t.key}
              aria-controls="pgn-panel" tabIndex={tab === t.key ? 0 : -1} onClick={() => choose(t.key)}>
              {t.label}
              {counts[t.key] && <span className="pgn-n">{counts[t.key]}</span>}
            </button>
          ))}
        </div>
        <div className="pgn-stage" id="pgn-panel" role="tabpanel" aria-labelledby={`pgn-tab-${tab}`}>
          <AnimatePresence initial={false} custom={direction}>
            <Motion.div key={tab} className="pgn-list" onScroll={onScroll} custom={direction}
              variants={{
                enter: (d) => ({ opacity: 0, x: reduced ? 0 : 18 * d }),
                center: { opacity: 1, x: 0 },
                leave: (d) => ({ opacity: 0, x: reduced ? 0 : 18 * d }),
              }}
              initial="enter" animate="center" exit="leave" transition={{ duration: reduced ? 0 : 0.2, ease: EASE }}>
              {groups.map((group) => (
                <section key={group.label}>
                  <h3>{group.label}</h3>
                  <ul>
                    <AnimatePresence initial={false}>
                      {group.items.map((n) => <Row key={n.id} n={n} onPick={onPick} reduced={reduced} />)}
                    </AnimatePresence>
                  </ul>
                </section>
              ))}
              {!list?.length && data.loading && (
                <div className="pgn-skeleton" aria-label="Chargement"><i /><i /><i /><i /></div>
              )}
              {!list?.length && !data.loading && data.failed && (
                <div className="pgn-empty">
                  <p>Les notifications n’ont pas pu être chargées.</p>
                  <button type="button" onClick={() => retryPage(page)}>Réessayer</button>
                </div>
              )}
              {list && !list.length && !data.loading && !data.failed && (
                <div className="pgn-empty">
                  <CheckCheck size={22} strokeWidth={1.6} aria-hidden="true" />
                  <p>{tab === 'unread' ? 'Aucune notification non lue.' : 'Aucune notification sur cette page.'}</p>
                </div>
              )}
              {tab === 'all' && data.truncated && shown >= (list?.length || 0) && (
                <p className="pgn-note">Les notifications plus anciennes ne sont pas affichées.</p>
              )}
            </Motion.div>
          </AnimatePresence>
        </div>
      </Motion.aside>
    </Motion.div>
  );
}

function Row({ n, onPick, reduced }) {
  const info = describe(n);
  const date = notificationDate(n.created_at);
  return (
    <Motion.li layout={reduced ? false : 'position'} exit={{ opacity: 0, height: 0 }}
      transition={{ duration: reduced ? 0 : 0.22, ease: EASE }}>
      <button type="button" className={`pgn-row${n.read ? '' : ' is-unread'}`} onClick={() => onPick(n)}>
        <NotificationAvatar n={n} className="pgn-av" />
        <span className="pgn-main">
          <span className="pgn-top">
            <span className="pgn-title">{info.title}</span>
            <time dateTime={date.iso} title={date.label}>{shortAge(n.created_at)}</time>
          </span>
          <span className="pgn-meta">
            <span className="pgn-where">{info.where}</span>
            {(info.client || info.numero) && <span className="pgn-client">{[info.client, info.numero].filter(Boolean).join(' · ')}</span>}
          </span>
          {info.excerpt && <span className="pgn-text">{info.excerpt}</span>}
        </span>
        <span className="pgn-state" aria-hidden="true" />
        <span className="pgn-sr">{n.read ? 'Lue' : 'Non lue'}</span>
      </button>
    </Motion.li>
  );
}
