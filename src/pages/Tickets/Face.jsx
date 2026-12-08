// Visage d'une personne dans les pages Tickets : la photo du compte, sinon les initiales (un invité garde ses initiales).
import React from 'react';

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

export default function Face({ person, size = 'md' }) {
  const url = person?.guest ? null : person?.avatar_url;
  return url
    ? <img className={`tk-face is-${size}`} src={url} alt="" loading="lazy" />
    : <span className={`tk-face is-${size}`} aria-hidden="true">{initials(person?.name)}</span>;
}
