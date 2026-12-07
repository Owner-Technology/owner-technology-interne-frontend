import React, { useEffect, useMemo, useRef, useState } from 'react';
import apiClient from '../../services/apiClient';
import { signatureDraftOf as draftOf, signatureProblem } from '../../utils/emailSignature.js';

/**
 * Section « Ma signature » de l'onglet Paramètres du sales (dev 04/12/2026).
 *
 * La signature enregistrée ici signe ses e-mails aux prospects (relances, confirmations
 * et rappels de RDV) : nom, titre facultatif, téléphone, e-mail, photo. Même carte que
 * les signatures finance (back : /email-signatures/mine). Props : { C, darkMode }.
 */

const API = '/api/v1/email-signatures/mine';

// La carte telle qu'elle part dans l'e-mail : photo et logo à gauche ; nom, titre, e-mail, site, téléphone à droite.
function SignaturePreview({ sig, photo }) {
  const picture = photo || sig.photo_url;
  const link = { color: '#2563eb', textDecoration: 'underline', overflowWrap: 'anywhere' };
  return (
    <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', fontFamily: 'Arial, Helvetica, sans-serif' }}>
      <div style={{ flex: 'none', width: 104, display: 'grid', gap: 10 }}>
        {picture
          ? <img src={picture} alt="" style={{ width: 104, height: 104, borderRadius: 12, objectFit: 'cover', objectPosition: '50% 35%', display: 'block' }} />
          : <div style={{ width: 104, height: 104, borderRadius: 12, display: 'grid', placeItems: 'center', background: '#f1efeb', color: '#a8a39b', fontSize: 12 }}>Photo</div>}
        {sig.logo_url && <img src={sig.logo_url} alt="Owner" style={{ width: 104, height: 'auto', display: 'block' }} />}
      </div>
      <div style={{ display: 'grid', gap: 3, minWidth: 0, fontSize: 13.5, lineHeight: 1.5, color: '#1a1a1a' }}>
        <strong style={{ fontSize: 17, fontWeight: 700, color: '#121b35', lineHeight: 1.3 }}>{sig.full_name || 'Prénom Nom'}</strong>
        {sig.title && <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#5b5b5b', marginBottom: 4 }}>{sig.title}</span>}
        <span style={link}>{sig.email || 'votre adresse e-mail'}</span>
        <span style={link}>{(sig.website || 'www.ownertechnology.com')}/</span>
        {sig.phone ? <span>{sig.phone}</span> : <span style={{ color: '#a8a39b' }}>votre téléphone</span>}
      </div>
    </div>
  );
}

export default function EmailSignatureSettings({ C, darkMode }) {
  const [mine, setMine] = useState(null);
  const [form, setForm] = useState(draftOf(null));
  const [file, setFile] = useState(null);
  const [state, setState] = useState({ busy: false, error: null, done: false });
  const picker = useRef(null);
  const local = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);

  useEffect(() => {
    let cancelled = false;
    apiClient.get(API).then((sig) => { if (!cancelled) { setMine(sig); setForm(draftOf(sig)); } }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!mine) return null;

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setState({ busy: false, error: null, done: false }); };
  const problem = signatureProblem(form);

  const save = async () => {
    setState({ busy: true, error: null, done: false });
    try {
      let saved = await apiClient.put(API, form);
      if (file) saved = await apiClient.uploadFile(`${API}/photo`, file);
      setMine(saved);
      setFile(null);
      setState({ busy: false, error: null, done: true });
      setTimeout(() => setState((s) => (s.done ? { ...s, done: false } : s)), 2000);
    } catch (e) {
      setState({ busy: false, error: e?.data?.detail || e?.message || 'La signature n’a pas pu être enregistrée.', done: false });
    }
  };

  const card = { padding: '20px', borderRadius: 12, background: C.bg, border: `1px solid ${C.border}` };
  const inputStyle = {
    width: '100%', padding: '10px 14px', borderRadius: 10, boxSizing: 'border-box',
    border: `1px solid ${C.border}`, background: darkMode ? C.subtle : '#faf9f7',
    color: C.text, fontSize: 13, fontFamily: 'inherit', outline: 'none', transition: 'border-color 0.2s',
  };
  const labelStyle = { fontSize: 11, fontWeight: 500, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6, display: 'block' };
  const focus = (e) => { e.currentTarget.style.borderColor = C.accent; };
  const blur = (e) => { e.currentTarget.style.borderColor = C.border; };
  const field = (key, label, extra = {}) => (
    <div>
      <label style={labelStyle} htmlFor={`sig-${key}`}>{label}</label>
      <input id={`sig-${key}`} value={form[key]} onChange={set(key)} onFocus={focus} onBlur={blur} style={inputStyle} {...extra} />
    </div>
  );
  const quietButton = {
    padding: '9px 16px', borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent',
    color: C.text, fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit',
  };

  return (
    <div style={{ marginBottom: 32, paddingBottom: 32, borderBottom: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h2 style={{ fontSize: 20, fontWeight: 500, color: C.text, margin: 0, letterSpacing: '-0.02em' }}>Ma signature</h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, alignItems: 'start' }}>
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
            {field('full_name', 'Prénom et nom', { maxLength: 80, autoComplete: 'name' })}
            {field('title', 'Titre', { maxLength: 80, placeholder: 'Facultatif' })}
            {field('phone', 'Téléphone', { maxLength: 24, inputMode: 'tel', placeholder: '06 12 34 56 78', autoComplete: 'tel' })}
            {field('email', 'E-mail', { maxLength: 120, inputMode: 'email', autoComplete: 'email' })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={(e) => { setFile(e.target.files?.[0] || null); setState({ busy: false, error: null, done: false }); }} />
            <button type="button" style={quietButton} onClick={() => picker.current?.click()}>
              {file || mine.photo_url ? 'Changer la photo' : 'Choisir une photo'}
            </button>
            {file && <span style={{ fontSize: 12, color: C.muted, overflowWrap: 'anywhere' }}>{file.name}</span>}
          </div>
          {state.error && (
            <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: darkMode ? 'rgba(239,68,68,0.10)' : 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.30)', color: '#ef4444', fontSize: 13, fontWeight: 500 }}>
              {state.error}
            </div>
          )}
          <button type="button" onClick={save} disabled={state.busy || !!problem} title={problem || undefined} style={{
            padding: '12px 24px', borderRadius: 10, border: 'none', alignSelf: 'flex-start',
            background: state.done ? '#10b981' : (darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'),
            color: state.done ? '#fff' : C.text, opacity: problem ? 0.5 : 1,
            fontSize: 14, fontWeight: 500, cursor: state.busy ? 'wait' : (problem ? 'not-allowed' : 'pointer'),
            fontFamily: 'inherit', transition: 'all 0.2s',
          }}>{state.busy ? 'Enregistrement...' : state.done ? 'Enregistré ✓' : 'Enregistrer ma signature'}</button>
        </div>

        <div style={{ ...card, background: '#fff' }}>
          <SignaturePreview sig={{ ...mine, ...form }} photo={local} />
        </div>
      </div>
    </div>
  );
}
