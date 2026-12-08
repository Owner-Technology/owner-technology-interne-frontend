// Dictée des tickets (dev 08/12/2026, « pièce jointe, transcription ») : même schéma que la dictée du Tracking Sheet.
// La reconnaissance vocale du navigateur montre le texte pendant qu'on parle, et ce texte rejoint le champ à l'arrêt.
// Secours si l'écoute décroche (erreur, navigateur sans reconnaissance, rien d'entendu) : l'enregistrement part à
// POST /api/v1/tracking/transcribe. Un invité n'a pas de compte : écoute en direct seule, et pas de micro si son
// navigateur ne sait pas reconnaître la voix.
import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from '../../services/apiClient';
import { createLiveListener } from '../../utils/liveDictation.js';

const recognitionClass = () => (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;
const canRecord = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
const mimeType = () => {
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) {
    if (MediaRecorder.isTypeSupported?.(type)) return type;
  }
  return undefined;
};
const fileName = (type = '') => (type.includes('mp4') ? 'recording.mp4' : type.includes('ogg') ? 'recording.ogg' : 'recording.webm');

// `onText(texte)` reçoit le texte dicté une fois l'écoute arrêtée. `guest` : sans compte, donc sans transcription serveur.
export function useDictation({ onText, guest = false }) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [live, setLive] = useState('');
  const [error, setError] = useState('');
  const listener = useRef(null);
  const recorder = useRef(null);
  const chunks = useRef([]);
  const deliver = useRef(onText);
  deliver.current = onText;

  const available = guest ? Boolean(recognitionClass()) : Boolean(recognitionClass()) || canRecord();

  const flash = useCallback((message) => {
    setError(message);
    setTimeout(() => setError((current) => (current === message ? '' : current)), 4000);
  }, []);

  const release = useCallback(() => {
    listener.current?.cancel();
    listener.current = null;
    const mr = recorder.current;
    recorder.current = null;
    if (mr) {
      try { if (mr.state !== 'inactive') mr.stop(); } catch { /* déjà arrêté */ }
      mr.stream?.getTracks().forEach((track) => track.stop());
    }
  }, []);
  useEffect(() => release, [release]);

  const start = useCallback(async () => {
    if (recording || transcribing) return;
    setError(''); setLive('');
    const Recognition = recognitionClass();
    if (!guest && canRecord()) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
        const type = mimeType();
        const mr = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
        chunks.current = [];
        mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.current.push(e.data); };
        mr.start();
        recorder.current = mr;
      } catch {
        if (!Recognition) { flash('Micro non autorisé.'); return; }
      }
    }
    listener.current = createLiveListener({ Recognition: Recognition || undefined, onText: setLive });
    listener.current.start();
    setRecording(true);
  }, [recording, transcribing, guest, flash]);

  const stop = useCallback(async () => {
    if (!recording) return;
    const heard = listener.current ? listener.current.finish() : Promise.resolve({ text: '', trusted: false });
    listener.current = null;
    const mr = recorder.current;
    recorder.current = null;
    setRecording(false);
    const closed = mr && mr.state !== 'inactive' ? new Promise((resolve) => { mr.onstop = resolve; mr.stop(); }) : Promise.resolve();
    const [{ text, trusted }] = await Promise.all([heard, closed]);
    mr?.stream?.getTracks().forEach((track) => track.stop());
    if (trusted) { deliver.current(text); setLive(''); return; }
    if (!mr || !chunks.current.length) {
      if (text) deliver.current(text); else flash('Aucun texte entendu.');
      setLive('');
      return;
    }
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append('audio', new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' }), fileName(mr.mimeType));
      const response = await apiClient._authenticatedFetch(`${apiClient.baseUrl}/api/v1/tracking/transcribe`, { method: 'POST', body: form });
      const data = response.ok ? await response.json().catch(() => ({})) : {};
      if (data.text) deliver.current(data.text);
      else if (text) deliver.current(text);
      else flash(response.ok ? 'Aucun texte entendu.' : 'Transcription impossible.');
    } catch {
      if (text) deliver.current(text); else flash('Transcription impossible.');
    } finally {
      setTranscribing(false);
      setLive('');
    }
  }, [recording, flash]);

  return { available, recording, transcribing, live, error, start, stop, toggle: recording ? stop : start };
}

// Texte dicté ajouté au bout de ce qui est déjà écrit, séparé par une espace.
export const appendText = (value, text) => {
  const add = String(text || '').trim();
  if (!add) return value || '';
  const before = String(value || '').replace(/\s+$/, '');
  return before ? `${before} ${add}` : add;
};
