// Onglet « Invités » de la page Tickets (dev 08/12/2026 : « une page d'invités pour des gens qui sont externes à Owner et
// Opti'Lex […] bien sécuriser ça ») : réservé à meta.can_manage_invites, il remplace les liens d'invitation anonymes.
// Une ligne par invité (nom, e-mail, société, actif ou expiré, expiration, dernière visite, tickets). « Inviter » crée
// l'invité et montre son lien une seule fois (le serveur l'envoie aussi par e-mail) ; « Nouveau lien » tue l'ancien et
// repousse l'expiration ; « Couper l'accès » se confirme dans la ligne et ferme l'espace tout de suite.
// Mouvement : les lignes arrivent en cascade une fois ; un invité créé entre en haut et s'éclaire ; un accès coupé teinte la
// ligne en rouge, glisse à droite puis sa place se referme ; la confirmation s'ouvre en hauteur. La fenêtre se range vers
// le bouton qui l'a ouverte. Mouvement réduit : fondus seuls.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, Link2, Mail, UserPlus, X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Empty, Tag } from '../TrackingSheetFinance/components/PageKit.jsx';
import { fullDate, timeAgo } from '../../utils/timeAgo.js';
import { GUEST_DAYS, serverErrors, validateGuest } from './ticketsModel.js';
import { EASE, cardMotion, removeMotion, useCopy, useFoldBack } from './ticketMotion.js';
import Face from './Face.jsx';

const API = '/api/v1/tickets/guests';
const dateLabel = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric' });
};
const fullName = (g) => `${g?.first_name || ''} ${g?.last_name || ''}`.trim();

export default function GuestsTab({ inviting, onInviting }) {
  const reduce = useReducedMotion();
  const [state, setState] = useState({ guests: null, error: '' });
  const [fresh, setFresh] = useState(null);
  const [link, setLink] = useState(null);
  const [rowError, setRowError] = useState('');
  const first = useRef(true);

  const load = useCallback(async () => {
    try { const res = await apiClient.get(API); setState({ guests: res?.guests || [], error: '' }); }
    catch (e) { setState((prev) => ({ ...prev, error: e?.message || 'Invités indisponibles.' })); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (state.guests) first.current = false; }, [state.guests]);

  // Invité créé ou lien refait : la ligne se met à jour, le lien s'affiche une fois.
  const shown = (result) => {
    const guest = result?.guest;
    if (guest) {
      // Un lien refait garde la ligne à sa place ; un nouvel invité entre en haut.
      setState((prev) => {
        const list = prev.guests || [];
        return { ...prev, guests: list.some((g) => g.id === guest.id) ? list.map((g) => (g.id === guest.id ? guest : g)) : [guest, ...list] };
      });
      setFresh(guest.id);
      setTimeout(() => setFresh((id) => (id === guest.id ? null : id)), 1800);
    }
    setLink(result);
  };
  const renew = async (guest) => {
    setRowError('');
    try { shown(await apiClient.post(`${API}/${guest.id}/link`, {})); }
    catch (e) { setRowError(`${fullName(guest)} : ${serverErrors(e)._ || Object.values(serverErrors(e))[0]}`); }
  };
  const cut = async (guest) => {
    setRowError('');
    try {
      await apiClient.delete(`${API}/${guest.id}`);
      setState((prev) => ({ ...prev, guests: (prev.guests || []).filter((g) => g.id !== guest.id) }));
      return true;
    } catch (e) {
      setRowError(`${fullName(guest)} : ${serverErrors(e)._ || Object.values(serverErrors(e))[0]}`);
      return false;
    }
  };

  const guests = state.guests;
  return (
    <div className="tk-guests">
      <div className="tk-list-head tk-guest-grid" aria-hidden="true">
        <span>Invité</span><span>Société</span><span>Statut</span><span>Expiration</span><span>Dernière visite</span><span>Tickets</span><span />
      </div>
      <AnimatePresence initial={false}>
        {rowError && (
          <Motion.p key="err" className="tk-error tk-row-error" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease: EASE }}>{rowError}</Motion.p>
        )}
      </AnimatePresence>
      {state.error && !guests ? <Empty boxed>{state.error}</Empty> : !guests ? (
        <ul className="tk-list" aria-busy="true">{[0, 1, 2].map((i) => <GuestSkeleton key={i} />)}</ul>
      ) : guests.length ? (
        <ul className="tk-list">
          <AnimatePresence initial={false}>
            {guests.map((g, i) => (
              <GuestRow key={g.id} guest={g} index={first.current ? i : 0} reduce={reduce} fresh={fresh === g.id} onRenew={() => renew(g)} onCut={() => cut(g)} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <Empty boxed>
          <span className="tk-empty-line">Aucun invité.</span>
          <button type="button" className="fst-btn is-small" onClick={() => onInviting(true)}><UserPlus size={14} />Inviter</button>
        </Empty>
      )}
      <InviteDialog open={inviting} link={link} onClose={() => { onInviting(false); setLink(null); }} onDone={shown} />
    </div>
  );
}

const GuestSkeleton = () => (
  <li className="tk-card tk-guest-grid is-skel-row" aria-hidden="true">
    <span className="tk-card-main"><span className="tk-skel is-face" /><span className="tk-skel-col"><span className="tk-skel is-line" style={{ width: 140 }} /><span className="tk-skel is-line is-thin" style={{ width: 180 }} /></span></span>
    {[90, 54, 80, 70, 24].map((w, i) => <span key={i} className="tk-skel is-line" style={{ width: w }} />)}
    <span />
  </li>
);

function GuestRow({ guest: g, index, reduce, fresh, onRenew, onCut }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState('');
  const base = cardMotion(index, reduce);
  const renew = async () => { setBusy('link'); try { await onRenew(); } finally { setBusy(''); } };
  const cut = async () => { setBusy('cut'); if (!(await onCut())) setBusy(''); };
  return (
    <Motion.li layout={reduce ? false : 'position'} className={`tk-card tk-guest${fresh ? ' is-fresh' : ''}${g.active ? '' : ' is-expired'}`}
      initial={base.initial} animate={base.animate} exit={removeMotion(reduce)} style={{ overflow: 'hidden' }}>
      <div className="tk-guest-grid">
        <div className="tk-card-main tk-guest-who">
          <Face person={{ name: fullName(g), guest: true }} size="md" />
          <div className="tk-card-text">
            <span className="tk-title">{fullName(g)}</span>
            <span className="tk-guest-mail">{g.email}</span>
          </div>
        </div>
        <span className="tk-card-cell tk-guest-company" data-label="Société">{g.company || '–'}</span>
        <span className="tk-card-cell" data-label="Statut">{g.active ? <Tag tone="green">Actif</Tag> : <Tag>Expiré</Tag>}</span>
        <span className={`tk-card-cell${g.active ? '' : ' fst-cell-muted'}`} data-label="Expiration" title={fullDate(g.expires_at)}>{dateLabel(g.expires_at)}</span>
        <span className="tk-card-cell" data-label="Dernière visite" title={g.last_seen_at ? fullDate(g.last_seen_at) : undefined}>
          {g.last_seen_at ? timeAgo(g.last_seen_at) : <span className="fst-cell-muted">Jamais</span>}
        </span>
        <span className="tk-card-cell tk-guest-count fst-num" data-label="Tickets" title={g.open ? `${g.open} en cours` : undefined}>
          {g.tickets || 0}{g.open > 0 && <span className="tk-guest-open">{g.open} en cours</span>}
        </span>
        <span className="tk-guest-actions">
          <button type="button" className="fst-btn is-small" onClick={renew} disabled={Boolean(busy) || confirming} data-busy={busy === 'link' || undefined}>
            <Link2 size={14} />Nouveau lien
          </button>
          <button type="button" className="tk-text-danger" onClick={() => setConfirming(true)} disabled={Boolean(busy) || confirming}>Couper l’accès</button>
        </span>
      </div>
      <AnimatePresence initial={false}>
        {confirming && (
          <Motion.div key="confirm" className="tk-confirm" role="alertdialog" aria-label={`Couper l’accès de ${fullName(g)}`}
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: EASE }}>
            <div className="tk-confirm-in">
              <span>Couper l’accès de <b>{fullName(g)}</b> ?</span>
              <button type="button" className="fst-btn is-small" onClick={() => setConfirming(false)} disabled={busy === 'cut'} autoFocus>Annuler</button>
              <button type="button" className="tk-text-danger is-strong" onClick={cut} disabled={busy === 'cut'}>{busy === 'cut' ? 'Coupure…' : 'Couper l’accès'}</button>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
    </Motion.li>
  );
}

// Fenêtre « Inviter », puis le lien montré une seule fois. Aussi ouverte par « Nouveau lien » (lien seul).
function InviteDialog({ open, link, onClose, onDone }) {
  const show = open || Boolean(link);
  return createPortal(
    <AnimatePresence>
      {show && <DialogBox key="tk-guest-dialog" link={link} onClose={onClose} onDone={onDone} />}
    </AnimatePresence>,
    document.body,
  );
}

function DialogBox({ link, onClose, onDone }) {
  const reduce = useReducedMotion();
  const fold = useFoldBack(reduce);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);
  const title = link ? 'Lien d’invitation' : 'Inviter';
  return (
    <Motion.div className="tk-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.2 }}>
      <Motion.div ref={fold.ref} className="tk-dialog tk-dialog-sm fst-root fst-embed" role="dialog" aria-modal="true" aria-label={title}
        initial={fold.initial} animate={fold.animate} exit={fold.exit}>
        <header className="tk-form-head">
          <AnimatePresence mode="popLayout" initial={false}>
            <Motion.h3 key={title} className="tk-form-title" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE }}>{title}</Motion.h3>
          </AnimatePresence>
          <button type="button" className="tk-x" onClick={onClose} aria-label="Fermer" disabled={busy}><X size={17} /></button>
        </header>
        <AnimatePresence mode="popLayout" initial={false}>
          {link ? (
            <Motion.div key="link" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: EASE }}>
              <LinkOnce result={link} onClose={onClose} />
            </Motion.div>
          ) : (
            <Motion.div key="form" exit={{ opacity: 0, transition: { duration: 0.12 } }}>
              <GuestForm busy={busy} setBusy={setBusy} onCancel={onClose} onDone={onDone} />
            </Motion.div>
          )}
        </AnimatePresence>
      </Motion.div>
    </Motion.div>
  );
}

const EMPTY = { first_name: '', last_name: '', email: '', company: '', days: 90 };

function GuestForm({ busy, setBusy, onCancel, onDone }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const set = (key, value) => { setValues((prev) => ({ ...prev, [key]: value })); setErrors((prev) => ({ ...prev, [key]: undefined, _: undefined })); };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const found = validateGuest(values);
    if (Object.keys(found).length) { setErrors(found); return; }
    setBusy(true); setErrors({});
    try {
      const body = { first_name: values.first_name.trim(), last_name: values.last_name.trim(), email: values.email.trim(), company: values.company.trim(), days: values.days };
      onDone(await apiClient.post(API, body));
    } catch (err) {
      setErrors(serverErrors(err));
    } finally { setBusy(false); }
  };
  const input = (key, label, props = {}) => (
    <Field id={key} label={label} error={errors[key]}>
      <input id={`tk-g-${key}`} className="tk-input" value={values[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={Boolean(errors[key])} disabled={busy} {...props} />
    </Field>
  );
  return (
    <form className="tk-form" onSubmit={submit} noValidate>
      <div className="tk-form-body">
        <div className="tk-row-fields">
          {input('first_name', 'Prénom', { autoComplete: 'off', autoFocus: true })}
          {input('last_name', 'Nom', { autoComplete: 'off' })}
        </div>
        {input('email', 'E-mail', { type: 'email', autoComplete: 'off', inputMode: 'email' })}
        {input('company', 'Société', { autoComplete: 'off' })}
        <Field id="days" label="Durée de l’accès" error={errors.days}>
          <div className="tk-pills" role="radiogroup" id="tk-g-days">
            {GUEST_DAYS.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={values.days === d} className="tk-pill" onClick={() => set('days', d)} disabled={busy}>{d} jours</button>
            ))}
          </div>
        </Field>
      </div>
      <footer className="tk-form-foot">
        {errors._ && <p className="tk-error" role="alert">{errors._}</p>}
        <button type="button" className="fst-btn" onClick={onCancel} disabled={busy}>Annuler</button>
        <button type="submit" className="fst-btn is-dark tk-btn-steady" disabled={busy}>
          <span className={busy ? 'is-hidden' : ''}>Inviter</span><span className={busy ? '' : 'is-hidden'} aria-hidden={!busy}>Envoi…</span>
        </button>
      </footer>
    </form>
  );
}

function LinkOnce({ result, onClose }) {
  const [copied, copy] = useCopy();
  const [failed, setFailed] = useState(false);
  const url = result?.url || '';
  return (
    <div className="tk-form">
      <div className="tk-form-body tk-link-once">
        <p className="tk-link-who"><b>{fullName(result?.guest)}</b>{result?.guest?.company ? ` · ${result.guest.company}` : ''}</p>
        <code className="tk-invite-url" onClick={(e) => window.getSelection()?.selectAllChildren(e.currentTarget)}>{url}</code>
        <p className="tk-link-mail"><Mail size={14} aria-hidden="true" />Envoyé par e-mail à <b>{result?.guest?.email}</b></p>
        {failed && <p className="tk-error" role="alert">Copie refusée : sélectionnez l’adresse.</p>}
      </div>
      <footer className="tk-form-foot">
        <button type="button" className="fst-btn" onClick={onClose}>Fermer</button>
        <button type="button" className="fst-btn is-dark tk-btn-steady" onClick={async () => setFailed(!(await copy(url)))}>
          <span className={copied ? 'is-hidden' : ''}><Copy size={14} />Copier</span>
          <span className={copied ? '' : 'is-hidden'} aria-hidden={!copied}><Check size={14} />Copié</span>
        </button>
      </footer>
    </div>
  );
}

function Field({ id, label, error, children }) {
  return (
    <div className="tk-field" data-invalid={error ? 'true' : undefined}>
      <label className="tk-label" htmlFor={`tk-g-${id}`}>{label}</label>
      {children}
      <AnimatePresence initial={false}>
        {error && (
          <Motion.p key="err" className="tk-field-error" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18, ease: EASE }}>{error}</Motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
