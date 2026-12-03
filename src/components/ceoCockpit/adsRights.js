// Qui pose les plafonds et coupe les pubs sur la page « Gestion des ads » : le back le dit (`can_edit` de /cockpit),
// la page le fournit. Hors de la page (onglet Meta Ads seul), personne : les boutons ne s'affichent pas.
import { createContext, useContext } from 'react';

export const AdsRights = createContext(false);
export const useCanEditAds = () => useContext(AdsRights);
