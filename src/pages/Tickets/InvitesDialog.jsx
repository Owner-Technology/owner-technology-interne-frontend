// Liens d'invitation des tickets (dev 08/12/2026, réunion du 02/12 : « un espace invité » pour les externes, sans
// formulaire public qui attirerait le spam). Un directeur ou un dev crée un lien nommé, le copie et l'envoie ; l'invité
// y dépose un signalement et reçoit son lien de suivi. Un lien se révoque ici.
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, Trash2, X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { Empty } from '../TrackingSheetFinance/components/PageKit.jsx';
import { fullDate, timeAgo } from '../../utils/timeAgo.js';
import { serverErrors } from './ticketsModel.js';

const API = '/api/v1/tickets/invites';
const EASE = [0.22, 1, 0.36, 1];

// Adresse complète à envoyer à l'externe : le serveur donne le chemin (/tickets/invite/<code>), rattaché à ce site.
const inviteUrl = (invite) => new URL(invite.url || `/tickets/invite/${invite.code}`, window.location.origin).href;

export default function InvitesDialog({ open, onClose }) {
  const reduce = useReducedMotion();
  return createPortal(
    <AnimatePresence>
      {open && (
        <Motion.div key="tk-inv-veil" className="tk-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.2 }}>
          <Motion.div className="tk-dialog fst-root fst-embed" role="dialog" aria-modal="true" aria-label="Liens d’invitation"
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.985, transition: { duration: 0.14 } }} transition={{ duration: 0.26, ease: EASE }}>
            <header className="tk-form-head">
              <h3 className="tk-form-title">Liens d’invitation</h3>
              <button type="button" className="tk-x" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
            </header>
            <Body onClose={onClose} />
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Body({ onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState(null);

  const load = useCallback(async () => {
    try { const res = await apiClient.get(API); setList(res?.invites || []); setError(''); }
    catch (e) { setError(e?.message || 'Liens indisponibles.'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const copy = async (invite) => {
    try { await navigator.clipboard.writeText(inviteUrl(invite)); setCopied(invite.id); setTimeout(() => setCopied((c) => (c === invite.id ? null : c)), 1600); }
    catch { setError('Copie impossible : sélectionnez l’adresse à la main.'); }
  };
  const create = async (e) => {
    e.preventDefault();
    if (!label.trim() || busy) return;
    setBusy('create'); setError('');
    try { const invite = await apiClient.post(API, { label: label.trim() }); setLabel(''); await load(); if (invite?.id) copy(invite); }
    catch (err) { setError(serverErrors(err).label || serverErrors(err)._); }
    finally { setBusy(''); }
  };
  const revoke = async (invite) => {
    setBusy(invite.id); setError('');
    try { await apiClient.delete(`${API}/${invite.id}`); await load(); }
    catch (err) { setError(serverErrors(err)._); }
    finally { setBusy(''); }
  };

  return (
    <div className="tk-form-body tk-invites">
      <form className="tk-link-add" onSubmit={create}>
        <input className="tk-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Pour qui ? (ex. prestataire, cabinet partenaire)"
          aria-label="Nom du lien" maxLength={120} disabled={busy === 'create'} autoFocus />
        <button type="submit" className="fst-btn is-dark is-small" disabled={!label.trim() || busy === 'create'}>Créer le lien</button>
      </form>
      {error && <p className="tk-error" role="alert">{error}</p>}
      {list == null ? <div className="tk-skel" /> : list.length === 0 ? <Empty>Aucun lien.</Empty> : (
        <ul className="tk-invite-list">
          {list.map((invite) => (
            <li key={invite.id} className="tk-invite">
              <div className="tk-invite-main">
                <span className="tk-invite-label">{invite.label}</span>
                <span className="tk-invite-meta" title={fullDate(invite.created_at)}>
                  {invite.created_by?.name ? `${invite.created_by.name} · ` : ''}{timeAgo(invite.created_at)} · {invite.tickets || 0} ticket{(invite.tickets || 0) > 1 ? 's' : ''}
                </span>
                <code className="tk-invite-url">{inviteUrl(invite)}</code>
              </div>
              <button type="button" className="fst-btn is-small" onClick={() => copy(invite)}>{copied === invite.id ? <><Check size={14} />Copié</> : <><Copy size={14} />Copier</>}</button>
              <button type="button" className="tk-icon-btn" onClick={() => revoke(invite)} disabled={busy === invite.id} aria-label="Révoquer le lien" title="Révoquer"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
