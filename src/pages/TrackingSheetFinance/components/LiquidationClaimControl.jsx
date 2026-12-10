import React, { useState, useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import apiClient from '../../../services/apiClient.js';
import { LIQUIDATION_CLAIMS } from '../constants.js';

// Statut de la créance d'un client en liquidation (dev 10/12/2026, réunion finance), posé depuis le menu « Actions » de
// la fiche comme « Ne pas rappeler » : partagé avec l'équipe, journalisé. Le statut en place est coché.
export default function LiquidationClaimControl({ clientId, value, loaded, canEdit, onChanged }) {
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const choose = async (status) => {
    if (!loaded || busy || status === value) return;
    setBusy(status); setError('');
    try {
      const result = await apiClient.put(`/api/v1/finance-periods/client/${clientId}/liquidation-claim`, { status });
      if (mounted.current) onChanged?.(result.liquidation_claim);
    } catch (e) {
      setError(e?.data?.detail || 'Le statut de la créance n’a pas été enregistré. Réessayez.');
    } finally { setBusy(null); }
  };
  if (!canEdit) return null;
  return <div role="radiogroup" aria-label="Statut de la créance" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
    {LIQUIDATION_CLAIMS.map(({ key, label }) => {
      const current = key === value;
      const waiting = busy === key;
      return <button key={key} type="button" role="radio" aria-checked={current} disabled={!loaded || !!busy}
        onClick={() => choose(key)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #e3ded6', borderRadius: 7,
          padding: '6px 12px', background: current ? '#f1eee9' : '#fff', color: '#1c1b19', font: 'inherit', fontWeight: 500,
          cursor: current || busy || !loaded ? 'default' : 'pointer', opacity: !loaded || (busy && !waiting) ? 0.5 : 1 }}>
        <span style={{ width: 14, display: 'inline-flex' }}>{current && <Check size={14}/>}</span>
        {waiting ? 'Enregistrement…' : label}
      </button>;
    })}
    {error && <p role="alert" style={{ color: '#c5221f' }}>{error}</p>}
  </div>;
}
