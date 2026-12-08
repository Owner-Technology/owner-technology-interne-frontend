// Bouton micro des tickets : un clic pour dicter, un clic pour arrêter ; le texte entendu s'affiche pendant qu'on parle
// puis rejoint le champ. Absent quand le navigateur ne peut pas dicter (voir useDictation).
import React from 'react';
import { LoaderCircle, Mic, Square } from 'lucide-react';
import { appendText, useDictation } from './useDictation.js';

export function MicButton({ onText, guest = false, className = 'tk-mic' }) {
  const d = useDictation({ onText, guest });
  if (!d.available) return null;
  const label = d.recording ? 'Arrêter la dictée' : 'Dicter';
  return (
    <>
      <button type="button" className={`${className}${d.recording ? ' is-recording' : ''}`} onClick={d.toggle} disabled={d.transcribing}
        aria-pressed={d.recording} aria-label={label} title={label}>
        {d.transcribing ? <LoaderCircle size={15} className="tk-spin" /> : d.recording ? <Square size={12} fill="currentColor" /> : <Mic size={16} />}
      </button>
      {(d.recording || d.transcribing || d.error) && (
        <span className={`tk-dict-live${d.error ? ' is-error' : ''}`} role="status">{d.error || (d.transcribing ? 'Transcription…' : d.live || 'Parlez…')}</span>
      )}
    </>
  );
}

// Zone de texte avec micro : le texte dicté s'ajoute au bout de ce qui est écrit.
export function DictableArea({ value, onChange, guest, ...props }) {
  return (
    <div className="tk-dictable">
      <textarea {...props} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      <MicButton guest={guest} onText={(text) => onChange(appendText(value, text))} />
    </div>
  );
}
