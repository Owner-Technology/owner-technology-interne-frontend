// src/pages/CeoSalesTeamView.jsx
//
// Onglet « Équipe Sales / Setters » de l'espace Sales (/ceo/sales-team). Le contenu vit dans components/equipe/ ; le menu, le fond
// et l'écran de chargement sont dans CeoSalesSpaceView.
// Auth gate : admin | ceo | hr | acquisition_director | head_of_acquisition | finance_director (salesHubLinks.js).
// Les lectures (/api/v1/users/assignable, /teams, /users/setters-overview) sont ouvertes à tout compte actif authentifié.
// ?view=setters ouvre la vue Setters (retour depuis un compte setter en mode ghost).

import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import EquipePage from "../components/equipe/EquipePage.jsx";
import { prefetchEquipe } from "../components/equipe/useEquipeData.js";

export default function CeoSalesTeamView({ active = true, shown = true, darkMode = false, onReady }) {
  // ── VUE Sales / Setters : portée par l'adresse (?view=setters), donc retour du navigateur et lien direct fonctionnent ──
  const [searchParams, setSearchParams] = useSearchParams();
  const view = active && searchParams.get("view") === "setters" ? "setters" : "sales";
  const setView = useCallback((next) => {
    setSearchParams((prev) => {
      const q = new URLSearchParams(prev);
      if (next === "setters") q.set("view", "setters"); else q.delete("view");
      return q;
    }, { replace: true });
  }, [setSearchParams]);

  // La vue Setters se lit dès que la page est à l'écran (`shown`) ; en revenant sur l'onglet, des chiffres de plus de 30 s sont
  // relus sans écran d'attente.
  useEffect(() => { if (shown) prefetchEquipe("setters"); }, [shown]);
  useEffect(() => { if (active) prefetchEquipe(view); }, [active, view]);

  return <EquipePage darkMode={darkMode} view={view} onView={setView} onReady={onReady} />;
}
