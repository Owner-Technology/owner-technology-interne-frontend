import React, { useState, useEffect, useRef } from 'react';
import { PhoneOff, Phone, Gavel } from 'lucide-react';
import apiClient from '../../../services/apiClient.js';

// Marqueurs Finance posés depuis le menu « Actions » de la fiche : partagés avec l'équipe, réversibles, journalisés.
// - « Ne pas rappeler » (dev 09/10/2026).
// - « Mise en demeure envoyée » (dev 10/12/2026, réunion finance) : le client sort des créances antérieures et passe
//   dans « Pré-contentieux ».
const CLIENT_FLAGS = {
  do_not_call: {
    path: 'do-not-call', Icon: PhoneOff, OffIcon: Phone,
    set: 'Ne pas rappeler', unset: 'Retirer « Ne pas rappeler »',
    error: 'La consigne de rappel n’a pas été enregistrée. Réessayez.',
  },
  formal_notice: {
    path: 'formal-notice', Icon: Gavel, OffIcon: Gavel,
    set: 'Mise en demeure envoyée', unset: 'Retirer « Mise en demeure envoyée »',
    error: 'La mise en demeure n’a pas été enregistrée. Réessayez.',
  },
};

export default function ClientFlagControl({ flag, clientId, value, loaded, canEdit, onChanged }) {
  const meta = CLIENT_FLAGS[flag];
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = async () => {
    if (!loaded || busy) return;
    setBusy(true); setError('');
    try {
      const result = await apiClient.put(`/api/v1/finance-periods/client/${clientId}/${meta.path}`, { enabled: !value });
      if (mounted.current) onChanged?.(result[flag]);
    } catch (e) {
      setError(e?.data?.detail || meta.error);
    } finally { setBusy(false); }
  };
  if (!canEdit) return null;
  const Icon = value ? meta.OffIcon : meta.Icon;
  return <div style={{ fontSize: 12.5 }}>
    <button type="button" disabled={busy || !loaded} onClick={change}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #e3ded6', borderRadius: 7,
        padding: '6px 12px', background: '#fff', color: '#1c1b19', font: 'inherit', fontWeight: 500,
        cursor: busy || !loaded ? 'default' : 'pointer', opacity: busy || !loaded ? 0.5 : 1 }}>
      <Icon size={14}/>{busy ? 'Enregistrement…' : value ? meta.unset : meta.set}
    </button>
    {error && <p role="alert" style={{ color: '#c5221f' }}>{error}</p>}
  </div>;
}
