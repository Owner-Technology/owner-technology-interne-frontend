// Nouveau ticket (dev 08/12/2026) : « Signalement » (formulaire léger, ouvert à tous) ou « Demande de projet » (formulaire
// complet, directeurs). Les questions et les applications viennent du serveur (meta) : quand les formulaires définitifs
// arrivent, seul le serveur change. Erreurs sous leur champ, celles du serveur comprises.
// `TicketFormBody` sert aussi l'espace invité (`guest` : dictée en direct seule, l'invité n'a pas de compte ; le serveur
// connaît déjà son nom). Les pièces jointes partent une à une juste après la création (`onUpload(résultat, fichier)`) ;
// un envoi raté ne défait pas le ticket : `onDone(résultat, {payload, failed})` dit lesquelles n'ont pas suivi.
// Mouvement : la fenêtre monte en fondu et se range vers le bouton qui l'a ouverte ; une erreur s'ouvre en hauteur sous son
// champ ; le bouton garde sa largeur pendant l'envoi. Mouvement réduit : fondus seuls.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { cleanAnswers, serverErrors, validateTicket } from './ticketsModel.js';
import { EASE, useFoldBack } from './ticketMotion.js';
import { ticketFiles } from './ticketFiles.js';
import { AttachField } from './TicketFiles.jsx';
import { DictableArea } from './Dictation.jsx';

const TITLE_MAX = 160;

// Une fenêtre avec une saisie ne se ferme pas d'un clic à côté : seulement par Annuler, la croix ou Échap.
export default function TicketForm({ kind, form, applications, onClose, onCreated }) {
  return createPortal(
    <AnimatePresence>
      {kind && form && <FormDialog key={kind} kind={kind} form={form} applications={applications} onClose={onClose} onCreated={onCreated} />}
    </AnimatePresence>,
    document.body,
  );
}

function FormDialog({ kind, form, applications, onClose, onCreated }) {
  const reduce = useReducedMotion();
  const fold = useFoldBack(reduce);
  const submit = (payload) => apiClient.post('/api/v1/tickets', payload);
  const upload = (result, file) => ticketFiles.upload(result?.ticket?.number ?? result?.number, file);
  return (
    <Motion.div className="tk-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.2 }}>
      <Motion.div ref={fold.ref} className="tk-dialog fst-root fst-embed" role="dialog" aria-modal="true" aria-label={form.title}
        initial={fold.initial} animate={fold.animate} exit={fold.exit}>
        <header className="tk-form-head">
          <h3 className="tk-form-title">{form.title}</h3>
          <button type="button" className="tk-x" onClick={onClose} aria-label="Fermer"><X size={17} /></button>
        </header>
        <TicketFormBody kind={kind} form={form} applications={applications} onSubmit={submit} onUpload={upload} onDone={onCreated} onCancel={onClose} />
      </Motion.div>
    </Motion.div>
  );
}

export function TicketFormBody({ kind, form, applications = [], guest = false, submitLabel = 'Envoyer', onSubmit, onUpload, onDone, onCancel }) {
  const [title, setTitle] = useState('');
  const [application, setApplication] = useState('');
  const [answers, setAnswers] = useState({});
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const first = useRef(null);

  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!onCancel) return undefined;
    // Échap ferme, sauf pendant l'envoi.
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const clear = (id) => setErrors((prev) => (prev[id] || prev._ ? { ...prev, [id]: undefined, _: undefined } : prev));
  const setAnswer = (id, value) => { setAnswers((prev) => ({ ...prev, [id]: value })); clear(id); };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const found = validateTicket(form, { title, application, answers }, applications);
    if (Object.keys(found).length) { setErrors(found); return; }
    setBusy(true); setErrors({});
    const payload = { application, title: title.trim(), answers: cleanAnswers(form, answers) };
    if (kind) payload.kind = kind;
    let result;
    try {
      result = await onSubmit(payload);
    } catch (err) {
      setErrors(serverErrors(err));
      setBusy(false);
      return;
    }
    const failed = [];
    for (const item of onUpload ? files : []) {
      try { await onUpload(result, item.file); } catch { failed.push(item.file.name); }
    }
    try {
      onDone?.(result, { payload, failed });
    } finally {
      setBusy(false);
    }
  };

  const titleLabel = kind === 'projet' ? 'Projet' : 'Titre';
  return (
    <form className="tk-form" onSubmit={submit} noValidate>
      <div className="tk-form-body">
        <Field id="application" label="Application" required error={errors.application}>
          <Pills id="application" options={applications} value={application} onChange={(v) => { setApplication(v); clear('application'); }} required />
        </Field>
        <Field id="title" label={titleLabel} required error={errors.title}>
          <input ref={first} id="tk-q-title" className="tk-input" value={title} maxLength={TITLE_MAX}
            onChange={(e) => { setTitle(e.target.value); clear('title'); }} aria-invalid={Boolean(errors.title)} autoComplete="off" />
        </Field>
        {(form.questions || []).map((q) => (
          <Field key={q.id} id={q.id} label={q.label} required={q.required} error={errors[q.id]}>
            <Question q={q} value={answers[q.id]} onChange={(value) => setAnswer(q.id, value)} invalid={Boolean(errors[q.id])} guest={guest} />
          </Field>
        ))}
        {onUpload && (
          <div className="tk-field">
            <label className="tk-label" htmlFor="tk-q-files">Pièces jointes</label>
            <AttachField files={files} onChange={setFiles} disabled={busy} error={fileError} onError={setFileError} />
          </div>
        )}
      </div>
      <footer className="tk-form-foot">
        {errors._ && <p className="tk-error" role="alert">{errors._}</p>}
        {onCancel && <button type="button" className="fst-btn" onClick={onCancel} disabled={busy}>Annuler</button>}
        <button type="submit" className="fst-btn is-dark tk-btn-steady" disabled={busy} data-busy={busy || undefined}>
          <span className={busy ? 'is-hidden' : ''}>{submitLabel}</span><span className={busy ? '' : 'is-hidden'} aria-hidden={!busy}>Envoi…</span>
        </button>
      </footer>
    </form>
  );
}

function Field({ id, label, required, error, children }) {
  return (
    <div className="tk-field" data-invalid={error ? 'true' : undefined}>
      <label className="tk-label" htmlFor={`tk-q-${id}`}>{label}{required && <span className="tk-req" aria-hidden="true">*</span>}</label>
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

function Pills({ id, options, value, onChange, required }) {
  return (
    <div className="tk-pills" role="radiogroup" id={`tk-q-${id}`}>
      {(options || []).map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key} className="tk-pill"
          onClick={() => onChange(value === o.key && !required ? undefined : o.key)}>{o.label}</button>
      ))}
    </div>
  );
}

function Question({ q, value, onChange, invalid, guest }) {
  if (q.type === 'choice') return <Pills id={q.id} options={q.options} value={value} onChange={onChange} required={q.required} />;
  if (q.type === 'textarea') {
    return <DictableArea id={`tk-q-${q.id}`} className="tk-input tk-area" rows={3} value={value} placeholder={q.placeholder || ''}
      onChange={onChange} aria-invalid={invalid} guest={guest} />;
  }
  return <input id={`tk-q-${q.id}`} className="tk-input" value={value || ''} placeholder={q.placeholder || ''}
    onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} autoComplete="off" />;
}
