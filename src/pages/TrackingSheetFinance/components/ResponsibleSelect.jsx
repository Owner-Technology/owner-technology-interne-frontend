// ResponsibleSelect.jsx — la référente : qui suit ce client dans l'équipe finance (ex-« Responsable »).
//
// Demande dev 2026-09-03 : « la personne qui a eu le dernier contact avec le
// client et qui a les infos. Un drop-down avec les personnes de l'équipe
// finance ; ils peuvent se sélectionner, ou une autre personne peut prendre
// la responsabilité. Ça se met à jour chez tout le monde. »
//
// Pas dans le tableau (pas de colonne), seulement dans la fiche — et dans le
// menu Filtre, pour retrouver ses clients. La propagation aux autres postes
// passe par le delta de la page, rien à faire ici.
//
// Depuis le 10/12/2026 (« il faut qu'il n'y ait que Ismahane qui puisse changer
// un référent »), seule la direction finance la change : l'appelant passe
// `canEdit` à faux pour les autres, qui lisent le nom. Le serveur refuse aussi.

import React, { useCallback, useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';

import apiClient from '../../../services/apiClient.js';
import { READ_ONLY_PROPS } from '../../../utils/readOnlyRoles.js';

const N = {
  text: '#1c1b19',
  textMuted: '#8b867e',
  textFaint: '#a8a39b',
  border: '#e8e4de',
  sideBg: '#f7f5f2',
};

// La liste ne change pas en cours de session : un seul chargement, partagé
// entre toutes les fiches ouvertes.
let teamPromise = null;
const loadTeam = () => {
  if (!teamPromise) {
    teamPromise = apiClient.get('/api/v1/finance-periods/team')
      .catch((e) => { teamPromise = null; throw e; });
  }
  return teamPromise;
};

// `readOnly` (rôles en lecture seule) : la liste reste affichée, désactivée.
export default function ResponsibleSelect({ clientId, value, canEdit, onChanged, onShowToast, readOnly = false }) {
  const [team, setTeam] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    loadTeam()
      .then((list) => { if (alive) setTeam(Array.isArray(list) ? list : []); })
      .catch((e) => { if (alive) setUnavailable(e?.status === 404); });
    return () => { alive = false; };
  }, []);

  const me = apiClient.getUser();
  const meId = me?.id ? String(me.id) : null;
  const currentId = value?.responsible_user_id || '';
  const currentName = value?.responsible_name || null;
  const meInTeam = !!(meId && team?.some((m) => m.id === meId));

  const assign = useCallback(async (userId) => {
    if (readOnly || !clientId || saving) return;
    setSaving(true);
    try {
      const r = await apiClient.put(
        `/api/v1/finance-periods/client/${clientId}/responsible`,
        { user_id: userId || null },
      );
      onChanged?.(r);
      onShowToast?.(
        r?.responsible_name ? `${r.responsible_name} suit désormais ce client` : 'Plus de référente sur ce client',
        'success',
      );
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Changement impossible', 'error');
    } finally {
      setSaving(false);
    }
  }, [clientId, saving, onChanged, onShowToast, readOnly]);

  const editable = (canEdit || readOnly) && !unavailable && !!team;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 24, flexWrap: 'wrap' }}>
      {editable ? (
        <select
          value={currentId}
          disabled={saving}
          onChange={(e) => assign(e.target.value)}
          aria-label="Référente"
          title="Qui suit ce client dans l'équipe finance"
          style={{
            border: `1px solid ${N.border}`, borderRadius: 6,
            padding: '3px 26px 3px 9px', fontSize: 12.5, fontFamily: 'inherit', maxWidth: '100%',
            background: '#fff', color: currentId ? N.text : N.textMuted,
            fontWeight: currentId ? 600 : 500, outline: 'none',
            cursor: saving ? 'wait' : 'pointer',
          }}
          {...(readOnly ? READ_ONLY_PROPS : {})}
        >
          <option value="">Personne</option>
          {team.map((m) => (
            <option key={m.id} value={m.id}>{m.full_name}</option>
          ))}
        </select>
      ) : (
        <span
          title={unavailable ? "Indisponible tant que l'API n'est pas déployée" : undefined}
          style={{ fontSize: 12.5, fontWeight: currentName ? 600 : 500, color: currentName ? N.text : N.textFaint }}
        >
          {currentName || '—'}
        </span>
      )}

      {editable && meInTeam && currentId !== meId && (
        <button
          type="button"
          onClick={() => assign(meId)}
          disabled={saving}
          title="Devenir la référente de ce client"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            border: `1px solid ${N.border}`, background: '#fff', borderRadius: 6,
            padding: '3px 9px', fontSize: 12, fontWeight: 500, fontFamily: 'inherit',
            color: N.textMuted, cursor: saving ? 'wait' : 'pointer',
            transition: 'background 0.12s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = N.sideBg; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
        >
          <UserCheck size={12} />
          Je prends la main
        </button>
      )}

      {value?.responsible_set_by && currentName && (
        <span style={{ fontSize: 11, color: N.textFaint }}>
          désignée par {value.responsible_set_by}
        </span>
      )}
    </div>
  );
}
