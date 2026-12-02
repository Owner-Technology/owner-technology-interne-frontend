import { useState } from 'react';
import { initialsOf } from './recordingsData';
import './recordings.css';

// Briques propres à la page « Enregistrements sales » : portée des jetons, avatar, états. Le cadre (navigation, titre, fond, police Geist) est celui de l'espace Sales :
// components/salesSpace/SalesLayout.

// Jetons propres à la page (clair / sombre), posés sur son contenu ; le reste vient du cadre.
export const Scope = ({ darkMode = false, children }) => <div className={`rc-root${darkMode ? ' is-dark' : ''}`}>{children}</div>;

// Photo, ou initiales si l'image manque ou ne charge pas.
export function Avatar({ src, name, large = false, flat = false }) {
  const [failed, setFailed] = useState(false);
  const cls = `rc-ava${large ? ' is-lg' : ''}${flat ? ' is-flat' : ''}`;
  if (src && !failed) {
    const px = large ? 64 : 48;
    return <img className={cls} src={src} alt="" width={px} height={px} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  }
  return <span className={cls} aria-hidden="true">{initialsOf(name)}</span>;
}

export function Skeleton({ kind = 'cards' }) {
  if (kind === 'rows') {
    return <div role="status" aria-label="Chargement">{Array.from({ length: 5 }, (_, i) => <i className="rc-skel rc-skel-row" key={i} />)}</div>;
  }
  if (kind === 'block') return <i className="rc-skel rc-skel-block" role="status" aria-label="Chargement" />;
  return (
    <div className="rc-teams" role="status" aria-label="Chargement">
      {[0, 1].map((p) => (
        <div className="sx-card" key={p}>
          <i className="rc-skel rc-skel-title" />
          <div className="rc-people">{Array.from({ length: 3 }, (_, i) => <i className="rc-skel rc-skel-person" key={i} />)}</div>
        </div>
      ))}
    </div>
  );
}

export const Empty = ({ children }) => <div className="rc-state">{children}</div>;

export function Failed({ children, onRetry, retryLabel = 'Réessayer' }) {
  return (
    <div className="rc-state" role="alert">
      <span>{children}</span>
      {onRetry ? <button type="button" className="rc-retry" onClick={onRetry}>{retryLabel}</button> : null}
    </div>
  );
}
