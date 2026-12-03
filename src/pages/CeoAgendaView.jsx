// src/pages/CeoAgendaView.jsx
//
// Onglet « Agenda des RDV » de l'espace Sales (/ceo/agenda, demande dev 05/10/2026) : tous les RDV de l'équipe, jour par jour et
// par commercial, en distinguant ceux que suit un setter de ceux que la direction doit relancer (aucun setter ne les a posés).
// Lecture seule, calendrier interne partagé. Le menu, le fond et l'écran de chargement sont dans CeoSalesSpaceView.
// Accès : CEO, admin, Gaylord, Timothy (salesHubLinks.js) ; l'API garde sa propre porte.

import InternalCalendar from "../components/calendar/InternalCalendar";
import SalesLayout from "../components/salesSpace/SalesLayout";

export default function CeoAgendaView({ active = true, darkMode = false, C, onReady }) {
  return (
    <SalesLayout current="acquisition_agenda" title="Agenda des RDV" darkMode={darkMode}>
      {/* .sx-calendar : isolation, pour que les z-index internes du calendrier (en-têtes 60, règle des heures 45, pastille « maintenant » 46)
          restent dans ce bloc ; sans cela ils passent au-dessus du menu de gauche (z-index 40) quand il s'ouvre en surimpression. */}
      <div className="sx-calendar">
        <InternalCalendar view="director" C={C} darkMode={darkMode} fill={false} active={active} onFirstLoad={onReady} />
      </div>
    </SalesLayout>
  );
}
