// ModeChangeConfirm.jsx — deuxième temps d'un changement de formule ou de modalité (dev 2026-12-02).
//
// Après le choix du mois, la fenêtre montre ce qui change, mois par mois, avant d'écrire (POST
// /contract/preview, rien n'est enregistré). Pour un passage en mensuel, la mensualité Owner et Opti'Lex se
// saisit : pré-remplie avec la grille, modifiable pour les anciens clients à un autre tarif. Les mois fixés à la
// main (report, ajustement) passent eux aussi au nouveau rythme : un mois reporté restait sinon à l’annuel.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';

import { formatEUR, formatMonthLabel } from '../constants.js';
import apiClient from '../../../services/apiClient.js';
import { contractBody } from '../modeChange.js';

const N = {
  text: '#1c1b19',
  textMuted: '#8b867e',
  textFaint: '#a8a39b',
  border: '#e3ded6',
  borderSft: '#ebe8e3',
  sideBg: '#f7f5f2',
  red: '#c5221f',
  amber: '#a8480f',
};

function Pair({ owner, optilex, strong }) {
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: strong ? 500 : 400 }}>
      {formatEUR(owner || 0)}<span style={{ color: N.textFaint }}> · </span>{formatEUR(optilex || 0)}
    </span>
  );
}

export default function ModeChangeConfirm({ clientId, base, title, monthly, onConfirm, onBack, onCancel }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [amounts, setAmounts] = useState({ owner: '', optilex: '' });
  const [busy, setBusy] = useState(false);
  const seeded = useRef(false);
  const suggested = preview?.suggested_monthly || null;
  const body = useMemo(() => contractBody(base, monthly ? amounts : null, suggested),
    [base, monthly, amounts, suggested]);

  // Aperçu relu à chaque saisie (petit délai pour ne pas interroger à chaque touche).
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      apiClient.post(`/api/v1/finance-periods/client/${clientId}/contract/preview`, body)
        .then((res) => {
          if (!alive) return;
          setPreview(res);
          setError(null);
          if (!seeded.current && monthly) {
            seeded.current = true;
            const s = res?.suggested_monthly || {};
            setAmounts({
              owner: s.owner != null ? String(s.owner).replace('.', ',') : '',
              optilex: s.optilex != null ? String(s.optilex).replace('.', ',') : '',
            });
          }
        })
        .catch((e) => { if (alive) setError(e?.message || 'Aperçu impossible'); });
    }, seeded.current ? 350 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [clientId, body, monthly]);

  const months = preview?.months || [];
  const changed = months.filter((m) => m.changed);
  const recalculated = new Set(preview?.manual_recalculated || []);
  const first = months[0]?.after || {};
  const showOwner = monthly && first.mode_owner === 'MONTHLY';
  const showOptilex = monthly && first.mode_optilex === 'MONTHLY';

  const confirm = async () => {
    setBusy(true);
    try { await onConfirm(body); } finally { setBusy(false); }
  };

  const input = (entity, label) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: N.textMuted, textAlign: 'left' }}>
      {label}
      <input
        inputMode="decimal"
        value={amounts[entity]}
        onChange={(e) => setAmounts((a) => ({ ...a, [entity]: e.target.value }))}
        style={{
          width: 120, border: `1px solid ${N.border}`, borderRadius: 6, padding: '6px 8px',
          fontSize: 13, fontFamily: 'inherit', color: N.text, outline: 'none', textAlign: 'right',
        }}
      />
    </label>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      style={{
        position: 'absolute', inset: 0, zIndex: 31,
        background: 'rgba(255,255,255,0.97)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
        padding: 20, overflowY: 'auto',
      }}
    >
      <div style={{ fontSize: 13, color: N.text, fontWeight: 500, textAlign: 'center' }}>{title}</div>

      {(showOwner || showOptilex) && (
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end' }}>
          {showOwner && input('owner', 'Mensualité Owner HT')}
          {showOptilex && input('optilex', 'Mensualité Opti’lex TTC')}
        </div>
      )}

      {error && <div style={{ fontSize: 12, color: N.red, maxWidth: 360, textAlign: 'center' }}>{error}</div>}

      {preview && (
        <div style={{ width: '100%', maxWidth: 380 }}>
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '6px 14px',
            fontSize: 12, color: N.text, alignItems: 'center',
          }}>
            <span style={{ color: N.textFaint, fontSize: 11 }}>Owner · Opti’lex</span>
            <span style={{ color: N.textFaint, fontSize: 11, textAlign: 'right' }}>Avant</span>
            <span style={{ color: N.textFaint, fontSize: 11, textAlign: 'right' }}>Après</span>
            {changed.slice(0, 14).map((m) => (
              <React.Fragment key={m.period}>
                <span>
                  {formatMonthLabel(m.period)}
                  {recalculated.has(m.period) && (
                    <span style={{ marginLeft: 6, fontSize: 10.5, color: N.amber }}>fixé, recalculé</span>
                  )}
                  {m.paused && <span style={{ marginLeft: 6, fontSize: 10.5, color: N.textMuted }}>en pause</span>}
                </span>
                <span style={{ textAlign: 'right', color: N.textMuted }}>
                  {m.before ? <Pair owner={m.before.owner} optilex={m.before.optilex} /> : '—'}
                </span>
                <span style={{ textAlign: 'right' }}>
                  <Pair owner={m.after.owner} optilex={m.after.optilex} strong />
                </span>
              </React.Fragment>
            ))}
          </div>
          {changed.length === 0 && (
            <div style={{ fontSize: 12, color: N.textMuted, textAlign: 'center' }}>Aucun montant ne change.</div>
          )}
          {changed.length > 14 && (
            <div style={{ fontSize: 11.5, color: N.textMuted, marginTop: 6, textAlign: 'center' }}>
              et {changed.length - 14} mois de plus
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button
          type="button"
          disabled={!preview || busy}
          onClick={confirm}
          style={{
            border: 'none', borderRadius: 6, padding: '7px 16px', fontSize: 12.5, fontWeight: 500,
            fontFamily: 'inherit', cursor: preview && !busy ? 'pointer' : 'default',
            background: preview && !busy ? N.text : N.sideBg, color: preview && !busy ? '#fff' : N.textFaint,
          }}
        >
          Valider
        </button>
        <button
          type="button"
          onClick={onBack}
          style={{
            border: `1px solid ${N.border}`, borderRadius: 6, padding: '7px 12px', fontSize: 12.5,
            fontFamily: 'inherit', cursor: 'pointer', background: '#fff', color: N.text,
          }}
        >
          Retour
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            border: 'none', borderRadius: 6, padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit',
            cursor: 'pointer', background: 'transparent', color: N.textMuted,
          }}
        >
          Annuler
        </button>
      </div>
    </motion.div>
  );
}
