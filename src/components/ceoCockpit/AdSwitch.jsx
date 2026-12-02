// Couper ou relancer une pub chez Meta, à la main ; partagé par le détail de la dépense et le panneau d'une créa.
import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import apiClient from '../../services/apiClient';
import './adSwitch.css';

const LIVE_STATUS = new Set(['ACTIVE', 'PENDING_REVIEW', 'IN_PROCESS', 'WITH_ISSUES', 'PREAPPROVED']);
const STATUS_WORD = { CAMPAIGN_PAUSED: 'campagne en pause', ADSET_PAUSED: 'ensemble en pause', DISAPPROVED: 'refusée', ARCHIVED: 'archivée', DELETED: 'supprimée' };
export default function AdSwitch({ id, status }) {
  const [st, setSt] = useState(status);
  const [step, setStep] = useState('');           // '', 'confirm', 'busy', 'error'
  useEffect(() => { setSt(status); }, [status]);
  if (!id || !st) return <span className="cp-ad-state" />;
  const live = LIVE_STATUS.has(st);
  if (!live && st !== 'PAUSED') return <span className="cp-ad-state">{STATUS_WORD[st] || ''}</span>;
  const send = async () => {
    if (live && step !== 'confirm') { setStep('confirm'); return; }
    setStep('busy');
    try {
      const r = await apiClient.post(`/api/v1/lead-statistics/cockpit/ads/${id}/status`, { status: live ? 'PAUSED' : 'ACTIVE' });
      setSt(r?.effective_status || r?.status || (live ? 'PAUSED' : 'ACTIVE'));
      setStep('');
    } catch { setStep('error'); }
  };
  return (
    <span className="cp-ad-state">
      <button type="button" className={`cp-ad-switch${live ? ' is-live' : ''}${step === 'confirm' ? ' is-confirm' : ''}`}
        disabled={step === 'busy'} onClick={send} onBlur={() => step === 'confirm' && setStep('')}>
        {live ? <Pause size={12} /> : <Play size={12} />}
        {step === 'busy' ? '…' : step === 'confirm' ? 'Confirmer' : step === 'error' ? 'Réessayer' : live ? 'Couper' : 'Relancer'}
      </button>
      {!live && <small>en pause</small>}
    </span>
  );
}

