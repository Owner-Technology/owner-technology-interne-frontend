// Enrichissement d'une créa dans son détail (onglet Meta Ads du tableau de bord, 02/12/2026) : la même fenêtre que la
// page Campagnes (texte de la pub, image, vidéo), ouverte depuis la créa. La page Campagnes, elle, reste telle quelle.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Pencil } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { isReadOnlyViewer } from '../../utils/readOnlyRoles';
import { AdEnrichModal, mediaUrl } from '../../pages/Campaigns.jsx';

const norm = (v) => String(v || '').trim().toLowerCase();

// Palette Owner pour la fenêtre de la page Campagnes.
const C = {
  bg: '#ffffff', border: '#ece9e4', surface: '#f4f2ef', text: '#1c1b19', muted: '#9d9890', subtle: '#faf9f7',
  secondary: '#55514b', accent: '#2b2927', shadow: '0 1px 2px rgba(28,27,25,0.04)',
};
const inputStyle = {
  width: '100%', padding: '9px 12px', borderRadius: 12, fontSize: 13, fontWeight: 500, border: `1px solid ${C.border}`, background: '#fff',
  color: C.text, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.15s',
};
const labelStyle = { fontSize: 11, fontWeight: 500, color: C.secondary, marginBottom: 5, display: 'block' };
const KEYFRAMES = `@keyframes modalOverlayIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes modalCardIn { from { opacity: 0; transform: scale(0.96) translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes spin { to { transform: rotate(360deg); } }`;

// Pubs vues au CRM (/campaigns/active-ads) : une lecture partagée par tous les détails ouverts.
export function useActiveAds(enabled) {
  const [state, setState] = useState({ ads: null, error: false });
  const load = useCallback(() => apiClient.get('/api/v1/campaigns/active-ads')
    .then((r) => setState({ ads: r?.ads || [], error: false }))
    .catch(() => setState((s) => ({ ...s, error: true }))), []);
  useEffect(() => { if (enabled) load(); }, [enabled, load]);
  return { ...state, reload: load };
}

export default function MetaEnrich({ name, ads, error, onSaved }) {
  const [open, setOpen] = useState(false);
  if (error) return null; // rôle sans accès aux campagnes : rien à montrer
  const ad = (ads || []).find((a) => norm(a.ad_name) === norm(name)) || (ads ? { ad_name: name, lead_count: 0, last_lead_at: null, campaign: null } : null);
  const creative = ad?.campaign?.creative;
  const done = !!creative;
  const readOnly = isReadOnlyViewer(apiClient.getUser()?.role);
  const media = [creative?.image_thumbnail_url || creative?.image_url, creative?.video_thumbnail_url].filter(Boolean);
  return (
    <section className="cp-enrich">
      <div className="cp-enrich-head">
        <span className="cp-enrich-title">Enrichissement</span>
        {ad && <span className={`cp-enrich-state${done ? ' is-done' : ''}`}><i />{done ? 'Enrichie' : 'À enrichir'}</span>}
      </div>
      {!ad ? <p className="cp-enrich-text is-muted">Lecture des pubs…</p> : (
        <>
          {done ? (
            <div className="cp-enrich-body">
              {media.length > 0 && <div className="cp-enrich-media">{media.map((m) => <img key={m} src={mediaUrl(m)} alt="" />)}</div>}
              <p className="cp-enrich-text">{creative.description || ad.campaign?.description || 'Pas de texte.'}</p>
            </div>
          ) : (
            <p className="cp-enrich-text is-muted">Pas encore de texte ni de visuel pour cette pub.</p>
          )}
          {!readOnly && (
            <button type="button" className="cp-enrich-btn" onClick={() => setOpen(true)}>
              {done ? <Pencil size={14} /> : <ImagePlus size={14} />}{done ? 'Modifier' : 'Enrichir la pub'}
            </button>
          )}
        </>
      )}
      {open && ad && createPortal(
        <>
          <style>{KEYFRAMES}</style>
          <AdEnrichModal ad={ad} C={C} darkMode={false} inputStyle={inputStyle} labelStyle={labelStyle} readOnly={readOnly}
            onClose={() => setOpen(false)} onSaved={async () => { await onSaved(); setOpen(false); }} />
        </>,
        document.querySelector('.fst-root') || document.body,
      )}
    </section>
  );
}
