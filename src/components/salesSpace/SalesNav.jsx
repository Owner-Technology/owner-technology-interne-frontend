import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Users, Video } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { hubTabs } from './salesHubLinks';

// Navigation commune aux trois pages de l'espace Sales : Équipe Sales / Setters · Enregistrement sales · Agenda des RDV.
// `current` : 'sales_team' | 'sales_recordings' | 'acquisition_agenda' (la page où l'on est). Chaque onglet est un lien : le retour du navigateur
// ramène à la page d'avant. Moins de deux onglets accessibles pour ce rôle : rien à afficher.
const ICONS = { sales_team: Users, sales_recordings: Video, acquisition_agenda: CalendarCheck };

export default function SalesNav({ current }) {
  const tabs = useMemo(() => hubTabs(apiClient.getUser()?.role), []);
  if (tabs.length < 2) return null;
  return (
    <nav className="sx-nav" aria-label="Espace Sales">
      <ul className="sx-nav-list">
        {tabs.map((t) => {
          const Glyph = ICONS[t.id];
          return (
            <li key={t.id} className="sx-nav-item">
              <Link className="sx-nav-tab" to={t.to} aria-current={t.id === current ? 'page' : undefined} title={t.hint}>
                <Glyph size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
