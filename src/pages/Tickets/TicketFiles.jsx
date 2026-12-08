// Pièces jointes d'un ticket (dev 08/12/2026) : la galerie de la fiche (vignette pour une image, sinon le type et le
// poids ; un clic télécharge) et le champ des formulaires (trombone ou glisser-déposer, pastilles retirables).
import React, { useEffect, useRef, useState } from 'react';
import { FileText, FileVideo, Paperclip } from 'lucide-react';
import { ComposerFiles } from '../../components/BoardClientFiles.jsx';
import { TICKET_FILE_ACCEPT, isImage, pickTicketFiles, saveBlob, sizeLabel } from './ticketFiles.js';

export function FileGallery({ files, getBlob }) {
  if (!files?.length) return null;
  return <ul className="tk-files">{files.map((file) => <FileTile key={file.id} file={file} getBlob={getBlob} />)}</ul>;
}

function FileTile({ file, getBlob }) {
  const [thumb, setThumb] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const image = isImage(file);
  useEffect(() => {
    if (!image) return undefined;
    let alive = true;
    let url = null;
    getBlob(file.id).then((blob) => { if (!alive) return; url = URL.createObjectURL(blob); setThumb(url); }).catch(() => {});
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [file.id, image, getBlob]);
  const open = async () => {
    setBusy(true); setError('');
    try { saveBlob(await getBlob(file.id), file.file_name); }
    catch (e) { setError(e?.message || 'Fichier indisponible.'); }
    finally { setBusy(false); }
  };
  const Icon = /^video\//.test(file.mime_type || '') || file.kind === 'video' ? FileVideo : FileText;
  return (
    <li>
      <button type="button" className="tk-file" onClick={open} disabled={busy} title={error || `Télécharger ${file.file_name}`}>
        {thumb ? <img className="tk-file-thumb" src={thumb} alt="" /> : <span className="tk-file-icon"><Icon size={20} strokeWidth={1.7} /></span>}
        <span className="tk-file-tx"><strong>{file.file_name}</strong><small>{error || sizeLabel(file.byte_size)}</small></span>
      </button>
    </li>
  );
}

// Champ « Pièces jointes » d'un formulaire : les fichiers partent juste après la création du ticket.
export function AttachField({ files, onChange, disabled, error, onError }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const attach = (incoming) => { const [list, refused] = pickTicketFiles(files, incoming); onChange(list); onError?.(refused); };
  const hasFiles = (e) => e.dataTransfer?.types?.includes('Files');
  return (
    <div className="tk-attach" data-dragging={dragging || undefined}
      onDragEnter={(e) => { if (hasFiles(e)) { e.preventDefault(); setDragging(true); } }}
      onDragOver={(e) => { if (hasFiles(e)) e.preventDefault(); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={(e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); setDragging(false); attach(e.dataTransfer.files); }}>
      <button type="button" className="tk-attach-btn" onClick={() => input.current?.click()} disabled={disabled}>
        <Paperclip size={15} />Joindre une capture, un PDF ou une vidéo<small>ou glisser ici · 20 Mo au plus</small>
      </button>
      <input ref={input} id="tk-q-files" type="file" hidden multiple accept={TICKET_FILE_ACCEPT} onChange={(e) => { attach(e.target.files); e.target.value = ''; }} />
      <ComposerFiles files={files} disabled={disabled} onRemove={(key) => onChange(files.filter((f) => f.key !== key))} />
      {error && <p className="tk-field-error" role="alert">{error}</p>}
    </div>
  );
}
