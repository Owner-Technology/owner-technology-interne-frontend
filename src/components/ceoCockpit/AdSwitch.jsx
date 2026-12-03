// Couper ou relancer une pub chez Meta, à la main ; partagé par le détail de la dépense et le panneau d'une créa.
// Jamais en un clic : le bouton ouvre une fenêtre centrée, le geste part seulement à la confirmation.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Pause, Play, X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useCanEditAds } from './adsRights.js';
import './adSwitch.css';

const LIVE_STATUS = new Set(['ACTIVE', 'PENDING_REVIEW', 'IN_PROCESS', 'WITH_ISSUES', 'PREAPPROVED']);
const STATUS_WORD = { CAMPAIGN_PAUSED: 'campagne en pause', ADSET_PAUSED: 'ensemble en pause', DISAPPROVED: 'refusée', ARCHIVED: 'archivée', DELETED: 'supprimée' };
const EASE = [0.2, 0.8, 0.2, 1];

function ConfirmAd({ open, live, name, where, busy, error, onConfirm, onClose }) {
  const confirm = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const id = requestAnimationFrame(() => confirm.current?.focus());
    const onKey = (e) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', onKey, true); };
  }, [open, busy, onClose]);
  const Icon = live ? Pause : Play;
  return createPortal(
    <AnimatePresence>
      {open && (
        <Motion.div className="ads-confirm-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
          <Motion.div className={`ads-confirm${live ? ' is-cut' : ' is-run'}`} role="alertdialog" aria-modal="true" aria-labelledby="ads-confirm-title"
            initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.26, ease: EASE }}>
            <button type="button" className="ads-confirm-close" onClick={onClose} disabled={busy} aria-label="Fermer"><X size={16} /></button>
            <span className="ads-confirm-icon"><Icon size={20} strokeWidth={2.2} /></span>
            <h2 id="ads-confirm-title">{live ? 'Couper cette pub ?' : 'Relancer cette pub ?'}</h2>
            <div className="ads-confirm-ad">
              <b>{name || 'Pub sans nom'}</b>
              {where && <span>{where}</span>}
            </div>
            {error && <p className="ads-confirm-error">{error}</p>}
            <div className="ads-confirm-actions">
              <button type="button" className="ads-confirm-cancel" onClick={onClose} disabled={busy}>Annuler</button>
              <button type="button" ref={confirm} className="ads-confirm-go" onClick={onConfirm} disabled={busy}>
                <Icon size={15} strokeWidth={2.2} />
                {busy ? 'Envoi à Meta…' : live ? 'Couper la pub' : 'Relancer la pub'}
              </button>
            </div>
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>,
    document.querySelector('.fst-root') || document.body,
  );
}

export default function AdSwitch({ id, status, name, where }) {
  const [st, setSt] = useState(status);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canEdit = useCanEditAds();
  useEffect(() => { setSt(status); }, [status]);
  if (!id || !st) return <span className="cp-ad-state" />;
  const live = LIVE_STATUS.has(st);
  if (!canEdit) return <span className="cp-ad-state">{live ? '' : STATUS_WORD[st] || 'en pause'}</span>;
  if (!live && st !== 'PAUSED') return <span className="cp-ad-state">{STATUS_WORD[st] || ''}</span>;
  const close = () => { setOpen(false); setError(''); };
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await apiClient.post(`/api/v1/lead-statistics/cockpit/ads/${id}/status`, { status: live ? 'PAUSED' : 'ACTIVE' });
      setSt(r?.effective_status || r?.status || (live ? 'PAUSED' : 'ACTIVE'));
      setOpen(false);
    } catch (e) {
      setError(e?.data?.detail ? `Meta a refusé : ${e.data.detail}` : 'Meta n’a pas répondu. Rien n’a changé.');
    } finally { setBusy(false); }
  };
  return (
    <span className="cp-ad-state">
      <button type="button" className={`cp-ad-switch${live ? ' is-live' : ''}`} onClick={() => setOpen(true)}>
        {live ? <Pause size={12} /> : <Play size={12} />}
        {live ? 'Couper' : 'Relancer'}
      </button>
      {!live && <small>en pause</small>}
      <ConfirmAd open={open} live={live} name={name} where={where} busy={busy} error={error} onConfirm={send} onClose={close} />
    </span>
  );
}
