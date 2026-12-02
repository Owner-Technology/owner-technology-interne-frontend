import React from 'react';
import { Search } from 'lucide-react';

// Briques communes de l'espace Sales (Équipe Sales / Setters, Enregistrement sales, Agenda des RDV). Les styles sont dans salesSpace.css (famille `sx-`).

// Onglets pastel de la page (choix d'une vue) : bleu, puis vert, puis ambre. `options` : [{ id, label, icon?, tone? }].
const TABS = ['blue', 'green', 'amber', 'peach'];
export function Seg({ options, value, onChange, label, onWarm }) {
  return (
    <div className="sx-tabs" role="group" aria-label={label} onPointerEnter={onWarm} onFocus={onWarm} onTouchStart={onWarm}>
      {options.map((o, i) => {
        const Glyph = o.icon;
        return (
          <button type="button" key={o.id} className={`sx-tab is-${o.tone || TABS[i % TABS.length]}`} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
            {Glyph ? <Glyph size={15} strokeWidth={2} aria-hidden="true" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Champ de recherche.
export function SearchField({ value, onChange, placeholder, label }) {
  return (
    <label className="sx-search">
      <Search size={16} aria-hidden="true" />
      <input aria-label={label || placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

// Pastille d'icône des chiffres et des compteurs ; `tone` : blue | green | amber | peach | terra.
export const Chip = ({ icon, tone = 'blue', size = 15 }) => {
  const Glyph = icon;
  return <span className={`sx-chip is-${tone}`} aria-hidden="true"><Glyph size={size} strokeWidth={2} /></span>;
};

// Bilan chiffré : une carte, quelques chiffres. `items` : [{ icon, tone, label, value (texte ou nœud), note? }].
export function StatStrip({ items, label }) {
  return (
    <section className="sx-stats" aria-label={label}>
      {items.map((s) => (
        <div className="sx-stat" key={s.label}>
          <span className="sx-stat-label"><Chip icon={s.icon} tone={s.tone} />{s.label}</span>
          <span className="sx-stat-value">{s.value}</span>
          {s.note ? <span className="sx-stat-note">{s.note}</span> : null}
        </div>
      ))}
    </section>
  );
}

// États : rien à montrer, lecture impossible (avec « Réessayer »).
export const StateBox = ({ children, warn = false }) => <div className={`sx-state${warn ? ' is-warn' : ''}`}>{children}</div>;
export function Failed({ children, onRetry, retryLabel = 'Réessayer' }) {
  return (
    <div className="sx-state" role="alert">
      <span>{children}</span>
      {onRetry ? <button type="button" className="sx-btn is-sm" onClick={onRetry}>{retryLabel}</button> : null}
    </div>
  );
}
