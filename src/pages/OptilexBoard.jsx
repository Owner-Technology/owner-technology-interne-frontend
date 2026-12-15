import { confirmBoardFinanceExit } from '../components/BoardFinanceExitDialog.jsx';
import { requiresExitDecision } from '../utils/boardFinanceExit.js';
import { confirmBoardResiliation } from '../components/BoardResiliationDialog.jsx';
import { CONSERVATION_ISSUES, CONSERVATION_ROLES, CONSERVATION_STATES, historyItems, matchesMeteo, noShowLine, RESILIATION, RETRACTATION, REPECHE_FILTER, repecheLine, slotLabel } from '../utils/boardRepeche.js';
import { BoardCalls, BoardDocuments, ComposerFiles, ContractFolders, ContractThumb, MESSAGE_FILE_ACCEPT, MESSAGE_FILE_MAX, MessageFiles, uploadMessageFile, useClientFiles } from '../components/BoardClientFiles.jsx';
import { EmojiPalette, Reactions, toggledReactions } from '../components/BoardReactions.jsx';
import { RECEIVABLES_ROLES, ReceivablesValue } from '../components/BoardReceivables.jsx';
import { Panel, Stat, Tag } from '../components/DashParts.jsx';
import { AirportKPI } from '../components/AirportCounter.jsx';
import { ContactMore, RankTag, useContactEntries, WhatsAppTag } from '../components/BoardContactLine.jsx';
import ContactPeople from '../components/BoardContactPeople.jsx';
import RefIcon from '../components/shared/icons/RefIcon.jsx';
import { Barcode, OnboardedPass, OnboardedSeal } from '../components/OnboardingPass.jsx';
import WeatherCaseComposer, { WeatherQualification } from '../components/WeatherCaseComposer';
import { WEATHER, WEATHER_LEVELS, weatherPresentation, weatherFilter, weatherRatingLabel } from '../utils/weatherCase';
import { departementLabel } from '../utils/departements';
import AppointmentConfirmation from "../components/booking/AppointmentConfirmation";
import LaunchRescheduleModal from "../components/BoardLaunchReschedule";
import BoardIntegrationSheet from "../components/BoardIntegrationSheet";
import BoardContactsEditor from "../components/BoardContactsEditor";
import { AlertCabinetButton, ConventionBar, ConventionGlyph, MailIcon } from "../components/CabinetAlertBlock";
import OnboardingFlowModal from "../components/OnboardingFlowModal";
import BoardOnboardingDateCorrection from "../components/BoardOnboardingDateCorrection";
import BoardStateDateInput from "../components/BoardStateDateInput";
import BoardReminder from "../components/BoardReminder.jsx";
import { REMINDER_ROLES } from "../utils/boardReminder.js";
import { appointmentConfirmation, appointmentFailure } from "../utils/appointmentConfirmation";
import { DetailText } from "../components/OptilexClientDetail";
import { MissionsValue } from "../components/BoardMissions.jsx";
import { BoardCsmContext, CSM_CSS, CsmFace, CsmValue, useBoardCsm } from "../components/BoardCsm.jsx";
import { assignableCsms, assignInBatches, createLongPress, csmIndex, csmMenuEntries, csmTagLabel, isPickable, matchesCsm, pickModeAvailable } from "../utils/boardCsm.js";
import CsmBulkBar, { BULK_CSS } from "../components/BoardCsmBulk.jsx";
import MentionTextarea, { MentionedText } from "../components/MentionTextarea";
import { mentionedIds, notifiedSummary } from "../utils/mentions.js";
import { VisibilityBadge, VisibilityToggle, useMentionDirectories } from "../components/clientComments/CommentAudience.jsx";
import { canChooseVisibility, scopeOf, sendBlocker } from "../utils/commentVisibility.js";
import { canRescheduleOnboarding, isOnboardingToReschedule, onboardingDateOf, onboardingSituation } from "../utils/boardIntegration.js";
import OnboardingBilling, { useOnboardingBilling } from "../components/OnboardingBilling.jsx";
import { isOnboardingUpcoming, isOnboardingOverdue, isIntegrationUpcoming, isIntegrationOverdue } from "../utils/boardPredicates.js";
import { createLatestRequestTracker, displayEtat, EXITED_ETATS, isOutOfOnboarding, matchesSignedClient, withConfirmedEtat } from "../utils/boardClientState.js";
import { Fragment, createContext, memo, useContext, useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, useId } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { pinIntoView } from "../utils/pinIntoView.js";
import { emailChoices } from "../utils/boardContacts.js";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { CircleDashed, CloudSun, FileSignature, Maximize2, Minimize2, Scale, Store, UserRound } from "lucide-react";
import apiClient from "../services/apiClient";
import BoardStatistics, { StatisticsPeriod } from "../components/boardStatistics/BoardStatistics.jsx";
import useStatisticsPeriod from "../components/boardStatistics/useStatisticsPeriod.js";
import { Segmented } from "./TrackingSheetFinance/statistics/parts.jsx";
import { isReadOnlyViewer, READ_ONLY_PROPS, READ_ONLY_TITLE } from "../utils/readOnlyRoles";
import { boardViewRole, isBoardReadGrantee } from "../utils/boardAccess";
// Météo client : primitives partagées avec la météo d'onboarding (fiche d'intégration, parcours).
import { METEO_BANDS, meteoBandOf, meteoStyle, METEO_MEANING, MeteoIcon } from "../components/meteo.jsx";
import Pager from "../components/shared/Pager";
import { clientNumber } from '../utils/clientNumber.js';

// ── Charte sobre (navy + neutre, style Attio/Linear) ─────────────────────────
const NAVY = "var(--o-ink)";
const CHARCOAL = "var(--o-solid)"; // fonds pleins (bouton principal, case cochée) : charbon, l'encre reste au texte
const BORDER = "var(--o-line-soft)";
const MUTED = "var(--o-ink-3)";
const TEXT = "var(--o-ink)";
const BG = "var(--o-page)";   // toile blanche de la référence Notion (08/12/2026)
const CARD = "var(--o-card)";
const GREEN = "#0b7a4b";

export const ETAT_STYLE = {
  "Signé":            { bg: "light-dark(#e2f6ea, var(--o-green-bg-d))", fg: "light-dark(#0b7a4b, var(--o-green-d))", dot: "#34a36e", bd: "light-dark(#c3ebd3, var(--o-green-bd-d))" },
  "Résiliation":      { bg: "light-dark(#fde6e6, var(--o-red-bg-d))", fg: "light-dark(#c5221f, var(--o-red-d))", dot: "#e0504c", bd: "light-dark(#f8cccc, var(--o-red-bd-d))" },
  "Rétractation":     { bg: "light-dark(#fde9da, var(--o-peach-bg-d))", fg: "light-dark(#c2500e, var(--o-peach-d))", dot: "#e08a2e", bd: "light-dark(#f8d4ba, var(--o-peach-bd-d))" },
  "Self-Résiliation": { bg: "light-dark(#fde6e6, var(--o-red-bg-d))", fg: "light-dark(#c5221f, var(--o-red-d))", dot: "#e0504c", bd: "light-dark(#f8cccc, var(--o-red-bd-d))" },
  "Pause":            { bg: "var(--o-fill)", fg: "var(--o-ink-2)", dot: "#898785", bd: "var(--o-line-soft)" },
  "Liquidation":      { bg: "light-dark(#f6e4e1, var(--o-red-bg-d))", fg: "light-dark(#7a271a, var(--o-red-d))", dot: "#a3382a", bd: "light-dark(#ecd0cb, var(--o-red-bd-d))" },
  "En cours de liquidation": { bg: "light-dark(#fbf1c2, var(--o-yellow-bg-d))", fg: "light-dark(#7a5a05, var(--o-yellow-d))", dot: "#c79a1a", bd: "light-dark(#f0e09a, var(--o-yellow-bd-d))" },
  "Renouvellement client":   { bg: "light-dark(#eae9fb, var(--o-lilac-bg-d))", fg: "light-dark(#4a3fc4, var(--o-lilac-d))", dot: "#6c62d8", bd: "light-dark(#d6d4f6, var(--o-lilac-bd-d))" },
  "Attente Opti'Lex": { bg: "light-dark(#fbf1c2, var(--o-yellow-bg-d))", fg: "light-dark(#7a5a05, var(--o-yellow-d))", dot: "#c79a1a", bd: "light-dark(#f0e09a, var(--o-yellow-bd-d))" },
  "En cours":         { bg: "light-dark(#e4f0fd, var(--o-blue-bg-d))", fg: "light-dark(#1b6fd0, var(--o-blue-d))", dot: "#3b82d6", bd: "light-dark(#c9e0fa, var(--o-blue-bd-d))" },
  "En cours de résiliation":  { bg: "light-dark(#fde6e6, var(--o-red-bg-d))", fg: "light-dark(#c5221f, var(--o-red-d))", dot: "#e0504c", bd: "light-dark(#f8cccc, var(--o-red-bd-d))" },
  "En cours de rétractation": { bg: "light-dark(#fde9da, var(--o-peach-bg-d))", fg: "light-dark(#c2500e, var(--o-peach-d))", dot: "#e08a2e", bd: "light-dark(#f8d4ba, var(--o-peach-bd-d))" },
  "En attente":       { bg: "var(--o-fill)", fg: "var(--o-ink-2)", dot: "#898785", bd: "var(--o-line-soft)" },
  "Sans suite":       { bg: "var(--o-fill)", fg: "var(--o-ink-2)", dot: "#c9c4bc", bd: "var(--o-line-soft)" },
  "Inactifs":         { bg: "light-dark(#fde9da, var(--o-peach-bg-d))", fg: "light-dark(#c2500e, var(--o-peach-d))", dot: "#e08a2e", bd: "light-dark(#f8d4ba, var(--o-peach-bd-d))" },
};
// Onglets PRIMAIRES = les plus actionnables (toujours visibles). Le reste vit dans un
// filtre multi-sélection "Filtre" pour désencombrer la barre.
// Barre allégée (demande dev 2026-09-03) : seuls les onglets du quotidien restent
// en chips directes. Les familles résiliation/rétractation/liquidation (« en
// cours de » ET actées) vivent dans le menu Filtre ; l'onboarding et les
// programmes ont chacun leur menu ; la météo repasse en chips directes.
// Retour de Paul (2026-09-03) : « en cours de résiliation » et « en cours de
// rétractation » restent visibles en première ligne, le reste vit en menus.
// Dev 2026-10-27 : l'onglet « RDV intégration à venir » (et son sous-filtre « En retard ») n'est plus utile,
// il sort de la barre ; « En cours de liquidation » y entre à sa place. L'alerte et le badge « En retard »
// d'une ligne restent (boardPredicates).
const VIEWS = [{ key: "board", label: "Board" }, { key: "stats", label: "Statistiques" }];
const PRIMARY_TABS = ["Tous", "Signé", "Attente Opti'Lex", "En cours de résiliation", "En cours de rétractation", "En cours de liquidation"];
const SECONDARY_CATS = ["Résiliation", "Rétractation", "Self-Résiliation", "Liquidation", "Pause", "Renouvellement client", "Inactifs", "En cours", "En attente", "Sans suite"];
// Onglets à logique de tri PROPRE (pas le tri "entré le plus récemment dans l'état") : tout le
// reste = onglet d'état -> tri par date d'entrée dans l'état, le plus récent en haut.
const NON_ETAT_SORTED_TABS = ["Tous", "Renouvellement client", "Inactifs", "Onboarding à venir"];
const TAB_LABEL = { "Attente Opti'Lex": "En attente Opti'Lex", "Onboarding à venir": "Onboarding Owner à venir" };
// Libellés courts des filtres posés, rappelés sous la barre (dev 28/10/2026).
const ONBOARDING_TAGS = { venir: "À venir", done: "Réalisé", confirm: "À confirmer", todo: "À faire", noshow: "No show", recaler: "À recaler" };
// Menu « Programmes » de « Affiner » (dev 16/11/2026, « filtrer par tout ce qu'on a dans Client Success ») : la
// lettre de mission et l'avis Trustpilot (faits ou à faire), puis les trois programmes. UNION des cases cochées.
const CS_FILTERS = [
  { key: "lettre_ok", kind: "lettre", label: "Lettre de mission analysée", tag: "Lettre analysée", test: (r) => !!r.mission_letter_analyzed },
  { key: "lettre_todo", kind: "lettre", label: "Lettre de mission à analyser", tag: "Lettre à analyser", test: (r) => !!r.numero_client && !r.mission_letter_analyzed },
  { key: "trustpilot_ok", kind: "trustpilot", label: "Avis Trustpilot laissé", tag: "Avis Trustpilot", test: (r) => !!r.trustpilot_review },
  { key: "trustpilot_todo", kind: "trustpilot", label: "Pas encore d'avis Trustpilot", tag: "Sans avis Trustpilot", test: (r) => !!r.numero_client && !r.trustpilot_review },
  { key: "temoignage", kind: "temoignage", label: "Témoignage", tag: "Témoignage", test: (r) => !!r.temoignage_eligible },
  { key: "parrainage", kind: "parrainage", label: "Programme de parrainage", tag: "Parrainage", test: (r) => !!r.parrainage_eligible },
  { key: "ambassadeur", kind: "ambassadeur", label: "Programme ambassadeur", tag: "Ambassadeur", test: (r) => !!r.ambassador_eligible },
];
// Pictogrammes des programmes (dev 29/10/2026) : l'ambassadeur parle (porte-voix), le parrainage se serre la main,
// le témoignage est une bulle avec son étoile. Deux tons, teinte de la palette du dev quand le programme est coché.
const PROGRAM_ICONS = {
  ambassadeur: <><path d="M3 10.4v3.2A1.4 1.4 0 0 0 4.4 15H6l5.5 4.2V4.8L6 9H4.4A1.4 1.4 0 0 0 3 10.4Z" fill="currentColor" fillOpacity=".16" /><path className="pg-wave pg-wave-1" d="M15 9.3a3.8 3.8 0 0 1 0 5.4" /><path className="pg-wave pg-wave-2" d="M17.9 6.6a7.6 7.6 0 0 1 0 10.8" /></>,
  parrainage: <g className="pg-shake"><path d="m11 17 2 2a1 1 0 1 0 3-3" /><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" /><path d="m21 3 1 11h-2" /><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" /><path d="M3 4h8" /></g>,
  temoignage: <><path d="M20.5 11.5a8 8 0 0 1-11.6 7.1L4 20l1.3-4.4a8 8 0 1 1 15.2-4.1Z" fill="currentColor" fillOpacity=".14" /><path className="pg-star" d="m12.3 7.8 1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.3-2.2 1.3.4-2.5-1.8-1.7 2.5-.3Z" fill="currentColor" stroke="none" /></>,
  // Section CSM (dev 13/11/2026) : lettre de mission analysée (feuille et loupe), avis Trustpilot (étoile).
  lettre: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" fill="currentColor" fillOpacity=".14" /><path d="M14 3v5h5M14 3l5 5v3M8.5 9h3M8.5 13h2" /><circle className="pg-star" cx="16.5" cy="16.5" r="3" /><path d="m18.7 18.7 2.3 2.3" /></>,
  trustpilot: <path className="pg-star" d="m12 3 2.6 5.9 6.4.6-4.8 4.3 1.4 6.3L12 16.8 6.4 20.1l1.4-6.3L3 9.5l6.4-.6Z" fill="currentColor" fillOpacity=".16" />,
};
const PROGRAM_TONES = { ambassadeur: ["#eae9fb", "#4a3fc4"], parrainage: ["#d9f3f7", "#0f7286"], temoignage: ["#fde9da", "#c2500e"],
  lettre: ["#e3f1e6", "#1f7a3a"], trustpilot: ["#e2f4ec", "#0b7a52"] };
const ProgramIcon = ({ kind, size = 16 }) => (
  <svg className={`pg pg-${kind}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PROGRAM_ICONS[kind]}</svg>
);
const tabLabel = (t) => TAB_LABEL[t] || t;
// États que le cabinet peut poser manuellement (badge cliquable, table + fiche).
const ETAT_OPTIONS = ["Signé", "En cours de résiliation", "En cours de rétractation", "Résiliation", "Rétractation", "Self-Résiliation", "Pause", "Liquidation", "En cours de liquidation"];
// RÈGLE MÉTIER : acter une sortie (Résiliation, Rétractation, Self-Résiliation, Liquidation) est réservé aux comptes
// que le serveur désigne (`permissions.act_exit` du board) ; les autres posent les "En cours de ...". Le serveur
// applique la même règle (403) ; ici on retire les options de leur picker.
const ACTED_ETATS = ["Résiliation", "Rétractation", "Self-Résiliation", "Liquidation"];
const BoardExitActContext = createContext(false);
// La finance (finance_team, finance_director) a sur le board les droits du Client Success (dev 25/11/2026), sauf ce
// que le serveur garde au Client Success : constater un onboarding réalisé, transférer un onboarding ou choisir son
// animateur.
const FINANCE_ROLES = ["finance_team", "finance_director"];
// Rôles en lecture seule (RH, 06/11/2026) : le board de la direction financière, rien ne s'y écrit (ni état,
// ni onboarding, ni météo, ni commentaire, ni rendez-vous). Les contrôles
// d'écriture restent visibles et désactivés ; les valeurs éditables s'affichent comme des valeurs.
// Accès nominatif en lecture (utils/boardAccess.js, dev 03/12/2026) : le board du Client Success, en lecture seule aussi.
const isBoardReadOnly = () => {
  try { const role = (apiClient.getUser() || {}).role; return isReadOnlyViewer(role) || isBoardReadGrantee(role); } catch { return false; }
};
// Accès nominatif en lecture (dev 03/12/2026, « ouvre les messages ») : il écrit, tague, répond, modifie et supprime ses
// messages dans le fil ; pièces jointes, réactions, météo et le reste de la fiche restent en lecture. Le serveur juge.
const boardMessagesOpen = () => {
  try { return isBoardReadGrantee((apiClient.getUser() || {}).role); } catch { return false; }
};
const etatOptionsForUser = (canActExit) => (canActExit ? ETAT_OPTIONS : ETAT_OPTIONS.filter((o) => !ACTED_ETATS.includes(o)));
// ── Météo client : bandes, sens et icônes vivent dans components/meteo.jsx (partagés avec la
// météo d'onboarding). Réexportés d'ici pour les pages qui les importent déjà du board.
export { METEO_BANDS, meteoBandOf, MeteoIcon };
// Commentaire OBLIGATOIRE quand on signale un client Critique (1-2) ou Mécontent (3) : on
// n'enregistre pas une alerte de risque sans contexte écrit (motif de la dégradation).
const meteoNoteRequired = (score) => score != null;
// Qui peut POSER une note : pour l'instant Owner uniquement (le cabinet la voit mais ne la
// modifie pas). Plus tard on ouvrira au rôle optilex -> retirer ce gate (backend déjà OK).
const meteoSettable = () => { try { return (apiClient.getUser() || {}).role !== "optilex"; } catch { return true; } };
// Champ(s) date à saisir par état (raisonnement fiscaliste). Absent = pas de date.
// Pause = période : début (etat_date) + fin CONNUE (pause_end_date) OU indéterminée -> relance
// (pause_relance_date), car en B2B le dirigeant ne sait pas toujours quand il reprend.
export const ETAT_DATE_CONFIG = {
  "Résiliation": { label: "Date de résiliation" },
  "Self-Résiliation": { label: "Date de résiliation" },
  "Rétractation": { label: "Date de rétractation" },
  "Liquidation": { label: "Date de clôture" },
  "En cours de liquidation": { label: "Date d'ouverture de liquidation" },
  "Pause": { pause: true },
};

// RDV à venir (date de RDV >= aujourd'hui à Paris, pas encore effectué) — onglets dédiés.
// Dates stockées en heure-mur Paris labellisée UTC -> on compare les PARTIES date (YYYY-MM-DD),
// indépendamment du fuseau du navigateur, pour coller à l'affichage. Restreint aux lignes avec
// un numéro client (RDV réellement pilotables ; un contrat pas encore résolu n'est pas actionnable).
const _todayParisISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
// Split des contrats effectif au 01/07/2026 : depuis cette date, un RDV intégration NON marqué
// "effectué" reste "à venir" MÊME si sa date est passée (il n'a pas été réalisé par Lisa).
// Avant le 01/07 = pré-split, pas de suivi "effectué" fiable -> exclu (on n'inonde pas la case).
// Définis dans utils/boardPredicates.js (réexportés ici, avec `displayEtat` plus bas) : les
// cartes d'états du dashboard CEO comptent avec CES prédicats-ci, sans embarquer cette page.
// Une seule définition de la règle métier, pas de copie qui dérive — board et dashboard
// affichent forcément les mêmes chiffres.
export { isOnboardingUpcoming, isOnboardingOverdue, isIntegrationUpcoming, isIntegrationOverdue };
// Contrat Opti'Lex SÉPARÉ (split) pas encore signé : optilex_status existe (non null =
// pas le cas "groupé/inclus") et != done. Sert l'alerte "RDV intégration mais Opti'Lex
// non signé". Disparaît d'elle-même dès que le contrat est signé (status -> done).
const optilexNotSigned = (r) => !!r.optilex_status && r.optilex_status !== "done";
const integrationAlert = (r) => isIntegrationUpcoming(r) && optilexNotSigned(r);
// Un état DATÉ (Résiliation/Rétractation/Pause/Liquidation…) n'est EFFECTIF qu'à partir de sa date
// d'effet. Posé avec une date FUTURE (ou sans date = à renseigner) = "PRÉVU", pas encore appliqué :
// le client reste dans son état actuel, puis bascule AUTOMATIQUEMENT à l'échéance (calcul fait
// par le back à chaque chargement du board, aucun cron). La date devient donc de fait obligatoire :
// sans elle, l'état ne prend jamais effet. Les "En cours de résiliation/rétractation" (sans date)
// restent des marqueurs immédiats.
export const isEtatPending = (r) => !!(r.etat_manuel && ETAT_DATE_CONFIG[r.etat_manuel]
  && (!r.etat_date || String(r.etat_date).slice(0, 10) > _todayParisISO()));

// État affiché : calculé par le back (`etat_affiche` de GET /optilex/board), lu tel quel
// par `displayEtat` (utils/boardClientState.js). Réexporté d'ici : les cartes d'états du
// dashboard CEO et la page Finance comptent avec CETTE valeur, donc avec les mêmes
// chiffres que les onglets du board et que la synchro vers le SaaS Opti'Lex.
// `isEtatPending` ci-dessus ne décide pas de l'état : il ne pilote que le badge
// « ⏳ prévu le … » d'un état posé dont la date d'effet n'est pas encore atteinte.
export { displayEtat };
// Une ligne appartient-elle à une catégorie (onglet primaire OU secondaire) ? Unifie les
// prédicats calculés (RDV à venir) et les états (Sheet/override/interne) pour un filtrage unique.
// Client cabinet sans mission suivie depuis 60 j (enrichissement SaaS Opti'Lex, jointure email).
// Indépendant de l'état : un client peut être "Signé" ET inactif — signal de churn silencieux.
// Inactif = sans mission depuis >= 60 j ET au moins une mission passée (le cabinet a
// travaillé puis plus rien = vrai churn). Les zéro-mission (probablement encore en
// onboarding) ne sont affichés NULLE PART comme inactifs (décision produit 2026-07-08).
const isInactif = (r) => r.is_inactive_60d === true && (r.mission_count_total || 0) > 0;
// ── Renouvellement client : anniversaire du contrat Owner (date de signature + 1 an).
// Les contrats durent 1 an, renouvelables (ou rétractation) à l'échéance. L'onglet montre
// les clients ENCORE actifs qui approchent l'anniversaire (fenêtre 90 j), pour anticiper
// qui va renouveler / partir. La notif email J-90 (backend) est indépendante.
const RENEWAL_WINDOW_DAYS = 90;
const TERMINATED_ETATS = EXITED_ETATS; // liste partagée avec le dashboard CEO (utils/boardClientState.js)
// Catégories qui ne sont PAS des états mais des CRITÈRES (un client peut en
// cumuler plusieurs) : elles se combinent en ET avec les états, pour permettre
// des croisements du type « en cours de résiliation ET contrat qui arrive à
// échéance ET onboarding encore à faire » (besoin Vincent, 2026-08-26).
const CRITERIA_CATS = ["Onboarding à venir", "Renouvellement client", "Inactifs", "Impayés"];
// Impayé depuis plus de 2 mois (dev 29/10/2026) : retard calculé par la finance (mêmes chiffres que la page Finance),
// renvoyé par le board seulement aux rôles qui voient les créances ; ailleurs le champ vaut null et le filtre se cache.
const UNPAID_MONTHS = 2;
const isUnpaid = (r) => (r.finance_overdue_months || 0) >= UNPAID_MONTHS;
// Puces de la ligne « Alertes » : pièce marquée d'un point d'exclamation, mallette en sommeil, pause.
const ALERT_FILTERS = [
  { cat: "Impayés", key: "unpaid", label: "Impayés +2 mois", hint: "Clients en retard de paiement depuis plus de 2 mois (chiffres de la page Finance)", tile: "light-dark(#ffe2dc, var(--o-red-bg-d))", ink: "light-dark(#bf4436, var(--o-red-d))",
    icon: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".14" /><path className="al-bang" d="M12 7.5v5.5M12 16.5h.01" /></> },
  { cat: "Inactifs", key: "idle", label: "Sans mission +2 mois", hint: "Le cabinet a déjà travaillé pour ce client, mais plus aucune mission depuis 60 jours", tile: "light-dark(#ffe9cf, var(--o-peach-bg-d))", ink: "light-dark(#b45d14, var(--o-peach-d))",
    icon: <><rect x="3" y="8" width="13" height="11" rx="2.4" fill="currentColor" fillOpacity=".14" /><path d="M7 8V6.5A1.5 1.5 0 0 1 8.5 5h2A1.5 1.5 0 0 1 12 6.5V8" /><path className="al-z" d="M17 4h4l-4 4.5h4" strokeWidth="1.7" /></> },
  { cat: "Pause", key: "pause", label: "En pause", hint: "Clients dont l'état est « Pause »", tile: "light-dark(#e4f0fd, var(--o-blue-bg-d))", ink: "light-dark(#1b6fd0, var(--o-blue-d))",
    icon: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".14" /><path d="M10 9v6M14 9v6" /></> },
];
const anniversaryDaysLeft = (r) => {
  const d = sigDateOf(r);
  if (!d) return null;
  const [, m, day] = d.split("-").map(Number);
  const today = new Date(_todayParisISO() + "T00:00:00");
  let anniv = new Date(today.getFullYear(), m - 1, day);
  if (anniv < today) anniv = new Date(today.getFullYear() + 1, m - 1, day);
  return Math.round((anniv - today) / 86400000);
};
// L'onglet ne montre QUE les clients actifs dont l'anniversaire de contrat tombe dans la
// fenêtre de renouvellement (<= 90 j), triés par proximité de l'échéance (voir `filtered`).
// Le badge J-X passe en alerte : rouge <=30 j, orange au-delà dans la fenêtre. La date de
// signature vient de `owner_signed_at` (contrat OU fallback fiche appliqué côté back), ce qui
// couvre les clients hérités sans contrat CRM lié (dates 2024/2025 -> anniversaire imminent).
const isRenewalUpcoming = (r) => {
  if (!r.numero_client) return false;
  if (TERMINATED_ETATS.includes(displayEtat(r))) return false;
  const days = anniversaryDaysLeft(r);
  return days != null && days >= 0 && days <= RENEWAL_WINDOW_DAYS;
};

const matchesCat = (r, cat) => {
  if (cat === "Signé") return matchesSignedClient(r, displayEtat(r));
  if (cat === "Onboarding à venir") return isOnboardingUpcoming(r);
  if (cat === "Inactifs") return isInactif(r);
  if (cat === "Impayés") return isUnpaid(r);
  if (cat === "Renouvellement client") return isRenewalUpcoming(r);
  return displayEtat(r) === cat;
};
// Alerte fiscaliste sur un état posé par le cabinet (etat_manuel) : pause échue (relance ou
// fin passée -> AGIR) ou date d'effet manquante (état daté posé sans date). Restituée là où
// l'œil se pose : sous le badge en table, sous le sélecteur en fiche. Les états hérités du
// Sheet (sans etat_manuel) ne déclenchent rien : pas de bruit sur l'antériorité.
const etatHint = (r) => {
  if (!r.numero_client || !r.etat_manuel) return null;
  const e = r.etat_manuel;
  if (e === "Pause") {
    const today = _todayParisISO();
    if (r.pause_relance_date && String(r.pause_relance_date).slice(0, 10) < today)
      return { text: `à relancer depuis le ${fmt(r.pause_relance_date)}`, urgent: true };
    if (r.pause_end_date && String(r.pause_end_date).slice(0, 10) < today)
      return { text: `fin de pause dépassée (${fmt(r.pause_end_date)})`, urgent: true };
    if (!r.etat_date) return { text: "période à renseigner", urgent: false };
    return null;
  }
  if (ETAT_DATE_CONFIG[e] && !r.etat_date) return { text: "date à renseigner", urgent: false };
  return null;
};
// Valeur affichée = override cabinet si présent, sinon original Owner (antériorité préservée).
const ov = (r, ovrKey, origKey) => (r[ovrKey] != null && r[ovrKey] !== "" ? r[ovrKey] : r[origKey]);
// Clé de ligne stable (les contrats pré-client n'ont pas de numero_client).
const rowKey = (r) => r.row_key || r.numero_client;
// Fil d'une fiche ouverte depuis une notification (21/11/2026) : demandé dès l'arrivée sur le board, en même temps que la
// ligne du client, au lieu d'attendre que la fiche s'affiche. Pris une seule fois, et seulement s'il est récent.
const commentsUrl = (numero) => `/api/v1/optilex/comments?numero_client=${encodeURIComponent(numero)}`;
const commentsAhead = new Map();
function prefetchComments(numero) {
  if (!numero || commentsAhead.has(numero)) return;
  const promise = apiClient.get(commentsUrl(numero));
  promise.catch(() => { /* la fiche redemandera le fil */ });
  commentsAhead.set(numero, { promise, at: Date.now() });
}
function takeComments(numero) {
  const ahead = commentsAhead.get(numero);
  commentsAhead.delete(numero);
  return ahead && Date.now() - ahead.at < 15000 ? ahead.promise : null;
}
// Nom de la société (Sheet/CRM), et nom mis en avant : la PERSONNE (contact CRM) si on
// l'a, sinon la société. Beaucoup de vieux clients n'ont que la société (pas de contrat lié).
const companyName = (r) => r.crm_societe || r.societe_sheet || null;
const primaryName = (r) => ov(r, "contact_name_ovr", "contact_name") || r.crm_societe || r.societe_sheet || "—";
// Le client tel qu'il est dans les coordonnées (dev 08/12/2026) : « Prénom NOM » du NDA, comme l'export CSV ;
// à défaut, le nom connu de la fiche.
const coordName = (r) => [r.client_first_name, r.client_last_name].filter(Boolean).join(" ") || primaryName(r);
// Même nom à la casse et aux accents près (« ODYSSEE TIXIER » et « Odyssée TIXIER ») : on ne l'écrit qu'une fois.
const sameName = (a, b) => {
  const k = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  return k(a) === k(b);
};
const rowSubtitle = (r) => {
  const parts = [];
  const comp = companyName(r);
  if (comp && comp !== primaryName(r)) parts.push(comp);
  if (r.numero_client) parts.push(r.numero_client);
  else if (r.email) parts.push(r.email);
  return parts.join(" · ");
};
// Tranche salariale déclarée à la vente (employee_range CRM) -> libellé lisible.
const fmtTranche = (t) => {
  if (!t) return null;
  const s = String(t).trim();
  let m = s.match(/^(\d+)\s*[-_ ]+\s*(\d+)$/);
  if (m) return `${m[1]} à ${m[2]} salariés`;
  m = s.match(/^(\d+)\s*\+$/);
  if (m) return `${m[1]}+ salariés`;
  return s;
};
const AVATAR_COLORS = ["#1b6fd0", "#4a3fc4", "#0f7286", "#0b7a4b", "#c2500e", "#7a5a05", "#3f6b12", "#4a4540"];

// ── Export CSV (extraction résiliés / en cours de résiliation, etc.) ─────────
// Découpage prénom/nom "au feeling" : convention de la fiche RH = nom de famille
// EN MAJUSCULES. Donc les tokens tout-en-capitales (>=2 lettres) = nom, le reste =
// prénom. Repli : 1er token = prénom, reste = nom. Best-effort, pas garanti exact.
const _isUpperToken = (t) => t.length >= 2 && t === t.toLocaleUpperCase("fr") && /[A-ZÀ-Ÿ]/.test(t);
const splitName = (full) => {
  const s = (full || "").trim();
  if (!s) return { first: "", last: "" };
  const tokens = s.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) return { first: "", last: tokens[0] };
  const upper = tokens.filter(_isUpperToken);
  if (upper.length && upper.length < tokens.length) {
    return { first: tokens.filter((t) => !_isUpperToken(t)).join(" "), last: upper.join(" ") };
  }
  return { first: tokens[0], last: tokens.slice(1).join(" ") };
};
// Colonnes de base (format de la feuille RH). "Scoring" = note météo (1-5) ; Statut/Suivi
// planifié restent vides (renseignés par l'équipe). + colonnes météo (bande/note/auteur/date)
// pour permettre l'automatisation en aval.
const CSV_HEADERS = ["Client", "Scoring", "Statut", "Suivi planifié", "Numéro", "First name", "Last name", "email", "Météo (bande)", "Note météo", "Noté par", "Noté le",
  "N° client", "Ville", "Code postal", "Département", "Secteur"];
const _csvCell = (v) => {
  const s = (v ?? "").toString();
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const rowToCsvCells = (r) => {
  const societe = companyName(r);
  const person = ov(r, "contact_name_ovr", "contact_name");
  // "société - Personne", sauf si la société contient déjà le nom (évite le doublon
  // "LOC DESIGN - Luis Fernandez - Luis Fernandez" quand la fiche société embarque le dirigeant).
  const client = person && societe && !societe.toLowerCase().includes(person.toLowerCase())
    ? `${societe} - ${person}`
    : (societe || person || "");
  // Nom et prénom de la fiche (dev 10/11/2026) : un seul prénom, le premier, jamais tous ceux du NDA ; le
  // découpage du nom du contact ne sert qu'à défaut.
  const guess = splitName(person);
  const first = r.client_first_name || (guess.first || "").split(/\s+/)[0] || "";
  const last = r.client_last_name || guess.last || "";
  const phone = ov(r, "phone_ovr", "contact_phone") || "";
  const email = ov(r, "email_ovr", "email") || "";
  const band = weatherPresentation(r.meteo_score, r.meteo_context)?.label || "";
  const meteoAt = r.meteo_at ? String(r.meteo_at).slice(0, 16).replace("T", " ") : "";
  return [client, r.meteo_score ?? "", "", "", phone, first, last, email, band, r.meteo_note || "", r.meteo_by || "", meteoAt,
    r.numero_client || "", r.client_city || "", r.client_postal_code || "", departementLabel(r.client_department),
    r.secteur_activite ? secteurLabel(r.secteur_activite) : ""];
};
const exportRowsToCsv = (rows, label) => {
  const lines = [CSV_HEADERS, ...rows.map(rowToCsvCells)].map((cells) => cells.map(_csvCell).join(","));
  // BOM UTF-8 (accents corrects dans Excel/Sheets) + CRLF.
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  const slug = (label || "export").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").toLowerCase();
  a.href = url;
  a.download = `optilex_${slug || "export"}_${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ── Colonnes du tableau (dev 28/10/2026) ────────────────────────────────────
// Chaque colonne a la largeur de son contenu mesuré sur tout le board, plus la même marge ; aucune ne prend
// « le reste ». Sur un écran plus large, le surplus est partagé À PARTS ÉGALES (et non au prorata, qui
// creusait surtout la colonne État, dimensionnée pour « En cours de rétractation ») : les espaces entre
// colonnes grandissent tous de la même quantité.
const TABLE_COLS = [
  256, // client : nom et société, coupés au-delà
  172, // secteur : icône + libellé (« Grande Distribution »)
  148, // météo : tuile + libellé sur une ligne
  228, // état : « En cours de rétractation » + flèche du menu
  138, // contrat owner
  172, // contrat opti'lex + badge d'intégration
  168, // onboarding : date + heure, badges dessous
];
const TABLE_CHEVRON_W = 36;
const TABLE_MIN_W = TABLE_COLS.reduce((a, b) => a + b, 0) + TABLE_CHEVRON_W;

// Changement de vue (dev 28/10/2026) : la liste glisse comme une page de carrousel. L'ancienne part vers le côté
// opposé au contrôle cliqué, la nouvelle arrive de son côté, sur un ressort. Elle n'arrive qu'avec ses premières
// lignes : le reste de la page se dessine une fois la glissade posée.
// Pagination (dev 07/12/2026 : « mettre de la pagination, surtout au niveau du tableau en bas ») : PAGE_ROWS clients
// par page. La recherche, les filtres et le tri portent toujours sur tous les clients, jamais sur la page affichée.
const ROWS_FIRST = 30;
const PAGE_ROWS = 50;
const ROWS_SETTLE_MS = 520;
const VIEW_SLIDE = {
  enter: (dir) => ({ x: 72 * dir, opacity: 0 }),
  center: { x: 0, opacity: 1, transition: { x: { type: "spring", stiffness: 360, damping: 36, mass: 0.9 }, opacity: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } } },
  exit: (dir) => ({ x: -72 * dir, opacity: 0, transition: { duration: 0.17, ease: [0.4, 0, 1, 1] } }),
};
const VIEW_FADE = { enter: { opacity: 0 }, center: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.1 } } };

const ROW_TD = { padding: "12px 14px", fontSize: 13, color: TEXT, borderTop: "1px solid var(--o-line-soft)", verticalAlign: "middle", whiteSpace: "nowrap" };

// ── Secteur d'activité (dev 28/10/2026) ─────────────────────────────────────
// Type d'entreprise du NDA (client_data.business_type), déduit du code NAF trouvé sur Pappers.
// Seule l'orthographe de la valeur enregistrée « Micro créche » est corrigée à l'affichage.
export const secteurLabel = (v) => (v === "Micro créche" ? "Micro-crèche" : v);
// Secteurs proposés quand on corrige celui d'un client (dev 03/12/2026) : ceux du NDA et les niches du registre.
// Un autre secteur peut être saisi.
const SECTEUR_CHOICES = ["Micro créche", "Restauration", "BTP", "Transport et logistique", "Commerce de détail", "Conseil",
  "Services à la personne", "Commerce de gros", "Services aux entreprises", "Holding", "Boulangerie", "Nettoyage", "Esthétique",
  "Industrie", "Formation", "Automobile", "Architecture et ingénierie", "Hôtellerie", "Immobilier", "Santé", "Ambulance",
  "Sport et loisirs", "Salle de sport", "Grande Distribution", "Tech", "Coiffure", "Communication et médias",
  "Finance et assurance", "Dentiste", "Agriculture", "Sécurité", "Pharmacie", "Tertiaire", "Générales"];
const sectorKey = (r) => r.secteur_activite || "none";
// Une icône dessinée par secteur de la liste du NDA, en deux tons : trait marine, volumes en bleu
// Owner pâle ; seuls la croix de l'ambulance et celle de la pharmacie gardent leur couleur.
// Secteur inconnu : l'immeuble de « Générales ».
const SECTEUR_INK = "var(--o-ink-2)";
const SECTEUR_FILL = "var(--o-fill)";
const SECTEUR_ICONS = {
  "Ambulance": (f) => <>
    <rect x="2.5" y="7" width="11" height="10" rx="1.6" fill={f} />
    <path d="M13.5 10h4.1l3.4 3.7V17h-7.5z" fill={f} />
    <path d="M15.2 11.6h1.8l1.9 2.1h-3.7z" fill="#fff" />
    <rect x="6.6" y="5" width="2.8" height="2" rx=".7" fill="#fbe3e3" stroke="#d14343" />
    <path d="M8 10.2v3.6M6.2 12h3.6" stroke="#d14343" strokeWidth="1.8" />
    <circle cx="6.6" cy="17.4" r="1.9" fill="#fff" /><circle cx="17.4" cy="17.4" r="1.9" fill="#fff" />
  </>,
  "Micro créche": (f) => <>
    <path d="M4 11.2a7 7 0 0 1 7-7v7z" fill={f} />
    <path d="M7.1 6.3 11 11.2" />
    <path d="M3.5 11.2H19c0 3.3-2.9 6-6.5 6H10c-3.6 0-6.5-2.7-6.5-6z" fill={f} />
    <path d="M19 11.2l1.1-4.4h1.7" />
    <circle cx="7.6" cy="19.6" r="1.6" fill="#fff" /><circle cx="15.4" cy="19.6" r="1.6" fill="#fff" />
  </>,
  "Dentiste": (f) => <>
    <path d="M7.4 3.6c-2.4 0-4 2-4 4.6 0 2.3 1 3.6 1.7 5.6.6 1.8.8 3.6 1.3 5.3.3 1.1.8 1.7 1.5 1.7 1 0 1.3-1 1.6-2.4l.6-2.8c.3-1.2.9-1.8 1.9-1.8s1.6.6 1.9 1.8l.6 2.8c.3 1.4.6 2.4 1.6 2.4.7 0 1.2-.6 1.5-1.7.5-1.7.7-3.5 1.3-5.3.7-2 1.7-3.3 1.7-5.6 0-2.6-1.6-4.6-4-4.6-1.9 0-2.7 1-4.6 1s-2.7-1-4.6-1z" fill={f} />
    <path d="M6.6 7.1c.3-.9.9-1.4 1.8-1.6" stroke="#fff" strokeWidth="1.5" />
  </>,
  "Pharmacie": () => <>
    <path d="M9.4 3.5h5.2v5.9h5.9v5.2h-5.9v5.9H9.4v-5.9H3.5V9.4h5.9z" fill="#e2f1e8" stroke="#2f7a52" />
    <path d="M12 9.6v4.8M9.6 12h4.8" stroke="#2f7a52" strokeWidth="1.4" opacity=".55" />
  </>,
  "Salle de sport": (f) => <g transform="rotate(-35 12 12)">
    <path d="M7.5 12h9" strokeWidth="2" />
    <rect x="4.2" y="7" width="3.3" height="10" rx="1.2" fill={f} />
    <rect x="16.5" y="7" width="3.3" height="10" rx="1.2" fill={f} />
    <rect x="1.8" y="9.3" width="2.4" height="5.4" rx=".9" fill={f} />
    <rect x="19.8" y="9.3" width="2.4" height="5.4" rx=".9" fill={f} />
  </g>,
  "Esthétique": (f) => <>
    <path d="M9.4 11.4V6.6l5.2-3v7.8" fill={f} />
    <rect x="8.4" y="11.4" width="7.2" height="2.8" rx=".7" fill="#fff" />
    <rect x="7.4" y="14.2" width="9.2" height="7" rx="1.4" fill={f} />
    <path d="M11 7.4v2.4" stroke="#fff" strokeWidth="1.4" />
    <path d="M19.6 4.4l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill={SECTEUR_INK} strokeWidth=".8" />
  </>,
  "Tech": (f) => <>
    <rect x="4" y="4.5" width="16" height="11.5" rx="1.6" fill={f} />
    <path d="M2.5 18.2h19c0 1-.8 1.8-1.8 1.8H4.3c-1 0-1.8-.8-1.8-1.8z" fill={f} />
    <path d="M9.8 8.4 7.6 10.3l2.2 1.9M14.2 8.4l2.2 1.9-2.2 1.9" />
  </>,
  "Hôtellerie": (f) => <>
    <path d="M4.5 16.6a7.5 7.5 0 0 1 15 0z" fill={f} />
    <rect x="2.8" y="16.6" width="18.4" height="2.8" rx="1.3" fill={f} />
    <path d="M12 9.1V7.6" /><path d="M10.4 6.2h3.2" strokeWidth="1.8" />
    <path d="M7.9 14.4a4.6 4.6 0 0 1 2.3-2.9" stroke="#fff" strokeWidth="1.5" />
  </>,
  "Grande Distribution": (f) => <>
    <path d="M6 8h14.8l-2.1 6.5a1.5 1.5 0 0 1-1.4 1H8.6a1.5 1.5 0 0 1-1.5-1.2z" fill={f} />
    <path d="M2.5 4.2h2.2l2.4 10.1a1.5 1.5 0 0 0 1.5 1.2h8.7" />
    <path d="M10.6 8.4v6.6M14.6 8.4v6.6" strokeWidth="1.2" opacity=".55" />
    <circle cx="9.2" cy="19.4" r="1.6" fill="#fff" /><circle cx="16.6" cy="19.4" r="1.6" fill="#fff" />
  </>,
  "Tertiaire": (f) => <>
    <path d="M9 7V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V7" />
    <rect x="3" y="7" width="18" height="12.5" rx="2" fill={f} />
    <path d="M3 12.4h18" />
    <rect x="10.5" y="10.9" width="3" height="3" rx=".7" fill="#fff" />
  </>,
  "BTP": (f) => <>
    <path d="M4.4 16.2a7.6 7.6 0 0 1 15.2 0z" fill={f} />
    <rect x="10.4" y="7.4" width="3.2" height="6.4" rx="1.3" fill="#fff" />
    <path d="M7.6 16.2v-3.4M16.4 16.2v-3.4" strokeWidth="1.3" opacity=".55" />
    <rect x="2.4" y="16.2" width="19.2" height="2.8" rx="1.4" fill={f} />
  </>,
  "Boulangerie": (f) => <g transform="rotate(-38 12 12)">
    <rect x="1.8" y="8.8" width="20.4" height="6.4" rx="3.2" fill={f} />
    <path d="M6.6 10.4l1.6 3.2M10.6 10.4l1.6 3.2M14.6 10.4l1.6 3.2" />
  </g>,
  "Immobilier": (f) => <>
    <path d="M15.6 6.8V4.4h2.2v4.3" fill={f} />
    <path d="M5.4 9.6V19a1 1 0 0 0 1 1h11.2a1 1 0 0 0 1-1V9.6L12 4.4z" fill={f} />
    <path d="M3.4 11.2 12 4.2l8.6 7" />
    <path d="M10 20v-4.8a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V20" fill="#fff" />
  </>,
  "Restauration": (f) => <>
    <path d="M6.4 3.2v4.4a2.6 2.6 0 0 0 5.2 0V3.2M9 3.2v4.9M9 10.2V21" />
    <path d="M17.4 21V3.4c-2 1-3.4 3.5-3.4 6.6V14h3.4" fill={f} />
  </>,
  "Générales": (f) => <>
    <rect x="4" y="3.8" width="10" height="16.2" rx="1.2" fill={f} />
    <rect x="14" y="9.6" width="6" height="10.4" rx="1.2" fill={f} />
    <path d="M7.2 7.6h.6M10.2 7.6h.6M7.2 11.2h.6M10.2 11.2h.6M7.2 14.8h.6M10.2 14.8h.6M16.7 13.2h.6M16.7 16.4h.6" strokeWidth="1.9" />
    <path d="M2.6 20h18.8" />
  </>,
};
export function SectorIcon({ secteur, size = 18 }) {
  const draw = SECTEUR_ICONS[secteur] || SECTEUR_ICONS["Générales"];
  return (
    <svg className="ob-sector-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={SECTEUR_INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {draw(SECTEUR_FILL)}
    </svg>
  );
}

// ── Icônes des onglets d'état (dev 29/10/2026, « très bons svg ») ────────────
// Une image par onglet, en deux tons : trait dans la teinte de l'état, volume en aplat pâle ; blanches sur la
// pastille marine. Au survol, chacune bouge à sa façon : les feuilles s'écartent, la coche se redessine, le
// sablier se retourne, la croix se trace, la flèche sort du contrat, le marteau frappe.
const TAB_DOC = "M14 3H7.2A2.2 2.2 0 0 0 5 5.2v13.6A2.2 2.2 0 0 0 7.2 21h9.6a2.2 2.2 0 0 0 2.2-2.2V8z";
const TAB_DOC_FOLD = "M14 3v3.8A1.2 1.2 0 0 0 15.2 8H19";
const TAB_ICONS = {
  "Tous": (t) => <>
    <path className="ob-ti-l3" d="M3.5 16.4 12 20.6l8.5-4.2" />
    <path d="M3.5 12.2 12 16.4l8.5-4.2" />
    <path className="ob-ti-l1" d="M12 3.4 3.5 7.7 12 12l8.5-4.3z" fill={t} />
  </>,
  "Signé": (t) => <>
    <path d={TAB_DOC} fill={t} /><path d={TAB_DOC_FOLD} />
    <path className="ob-ti-check" d="M8.4 14.4l2.6 2.6 4.8-5" pathLength="1" />
  </>,
  "Attente Opti'Lex": (t) => <g className="ob-ti-glass">
    <path d="M8 3v2.4a5 5 0 0 0 1.8 3.85L12 12l2.2-2.75A5 5 0 0 0 16 5.4V3z" fill={t} />
    <path d="M8 21v-2.4a5 5 0 0 1 1.8-3.85L12 12l2.2 2.75A5 5 0 0 1 16 18.6V21z" fill={t} />
    <path d="M9.4 19.8c.5-1.4 1.4-2.2 2.6-2.2s2.1.8 2.6 2.2z" fill="currentColor" stroke="none" />
    <path d="M6.5 3h11M6.5 21h11" />
  </g>,
  "En cours de résiliation": (t) => <>
    <path d={TAB_DOC} fill={t} /><path d={TAB_DOC_FOLD} />
    <path className="ob-ti-x" d="M9.4 12.4l5.2 5.2" pathLength="1" /><path className="ob-ti-x ob-ti-x2" d="M14.6 12.4l-5.2 5.2" pathLength="1" />
  </>,
  "En cours de rétractation": (t) => <>
    <path d="M9 9.6V5.2A2.2 2.2 0 0 1 11.2 3H16l4 4v11.8a2.2 2.2 0 0 1-2.2 2.2h-6.6A2.2 2.2 0 0 1 9 18.8v-2.4" fill={t} />
    <path d="M16 3v2.8A1.2 1.2 0 0 0 17.2 7H20" />
    <g className="ob-ti-arrow"><path d="M14.5 13H3.8" /><path d="M7.1 9.7 3.8 13l3.3 3.3" /></g>
  </>,
  "En cours de liquidation": (t) => <>
    <rect x="12.2" y="17.9" width="9" height="3.3" rx="1.1" fill={t} />
    <g className="ob-ti-gavel">
      <path d="M11.9 11.3 4 19.2" strokeWidth="2.2" />
      <g transform="rotate(45 14.3 8.7)">
        <rect x="8.4" y="5.6" width="11.8" height="6.2" rx="1.5" fill={t} />
        <path d="M11.3 5.6v6.2M17.3 5.6v6.2" />
      </g>
    </g>
  </>,
};
function TabIcon({ tab, on }) {
  const draw = TAB_ICONS[tab];
  if (!draw) return null;
  const s = ETAT_STYLE[tab];
  const ink = s ? s.fg : on ? "var(--o-ink)" : "#55514b";
  const tint = s ? `${s.dot}38` : "#55514b26";
  return (
    <svg className="ob-tab-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden
      style={{ color: ink }}>
      {draw(tint)}
    </svg>
  );
}

// ── Filtre par date de signature Owner ──────────────────────────────────────
// owner_signed_at (fallback fiche appliqué côté back) -> date seule YYYY-MM-DD.
const sigDateOf = (r) => (r.owner_signed_at ? String(r.owner_signed_at).slice(0, 10) : null);

// ── Tri par colonne de date (en-têtes cliquables) ────────────────────────────
const SORT_ACCESSORS = {
  owner_signed: (r) => sigDateOf(r),
  onboarding: (r) => { const d = r.rdv_onboarding_date_manual || r.rdv_onboarding_date; return d ? String(d).slice(0, 10) : null; },
};
// Comparateur : dates absentes toujours en bas, sinon ascendant / descendant.
const byDateSort = (accessor, dir) => (a, b) => {
  const da = accessor(a), db = accessor(b);
  const ta = da ? Date.parse(da) : NaN, tb = db ? Date.parse(db) : NaN;
  const na = Number.isNaN(ta), nb = Number.isNaN(tb);
  if (na && nb) return 0;
  if (na) return 1;
  if (nb) return -1;
  return dir === "asc" ? ta - tb : tb - ta;
};
// Flèche de tri : ▲ (asc) / ▼ (desc). Les deux grisées quand la colonne est triable mais inactive.
function SortArrow({ dir }) {
  return (
    <svg width="9" height="13" viewBox="0 0 10 14" style={{ flexShrink: 0, marginLeft: 2 }} aria-hidden>
      <path d="M5 1 L9 5.5 L1 5.5 Z" fill={dir === "asc" ? NAVY : "var(--o-faint)"} />
      <path d="M5 13 L1 8.5 L9 8.5 Z" fill={dir === "desc" ? NAVY : "var(--o-faint)"} />
    </svg>
  );
}
const _toISODate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// "2026-07" -> { from: "2026-07-01", to: "2026-07-31" }
const monthToRange = (month) => {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: _toISODate(new Date(y, m, 0)) };
};
// "2026-07" -> "Juillet 2026"
const monthLabel = (m) => {
  const s = new Date(`${m}-01T00:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const _fmtShort = (iso) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y.slice(2)}`; };
// Libellé du bouton : "juil. 2026" si mois plein, sinon "du → au".
const sigRangeLabel = (from, to) => {
  if (!from && !to) return null;
  if (from && to) {
    const r = monthToRange(from.slice(0, 7));
    if (from === r.from && to === r.to) {
      return new Date(`${from}T00:00:00`).toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
    }
    return `${_fmtShort(from)} → ${_fmtShort(to)}`;
  }
  return from ? `dès ${_fmtShort(from)}` : `jusqu'au ${_fmtShort(to)}`;
};

const fmt = (iso) => {
  if (!iso) return "";
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
};
const toDateInput = (v) => (v ? String(v).slice(0, 10) : "");
// Date + heure (les rdv_*_date stockent l'heure-mur Paris labellisée UTC -> parties UTC).
// Heure masquée si minuit pile (dates saisies sans heure : fiche, overrides manuels).
const fmtDT = (iso) => {
  const base = fmt(iso);
  if (!base) return "";
  const t = String(iso).match(/T(\d{2}):(\d{2})/);
  if (!t) return base;                    // date seule
  return (+t[1] || +t[2]) ? `${base} · ${t[1]}h${t[2]}` : base;   // minuit = pas d'heure
};
const timeAgo = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 45) return "à l'instant";
  const m = Math.floor(s / 60); if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60); if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24); if (j < 30) return `il y a ${j} j`;
  return fmt(iso);
};

// Date d'un lancement fiscal / social : la réservation, qui suit Google, fait foi ; sinon la date saisie, sinon celle du lead.
const launchDate = (row, kind) => row?.[`${kind}_rdv`]?.start || row?.[`rdv_${kind}_date_manual`] || row?.[`rdv_${kind}_date`];

const inputStyle = { padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: CARD, color: TEXT, fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" };

const hashStr = (s) => { let h = 0; const str = s || ""; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; };

function Avatar({ name, n, src, size = 30, round = false }) {
  const c = AVATAR_COLORS[(n != null ? n : hashStr(name)) % AVATAR_COLORS.length];
  const letter = (name || "?").trim().charAt(0).toUpperCase();
  if (src) return <img src={src} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />;
  // Lettre de couleur sur fond pâle (dev 28/10/2026, « meilleur tableau ») : la couleur repère sans crier.
  return <div style={{ width: size, height: size, borderRadius: round ? "50%" : Math.round(size * 0.32), background: `${c}1a`, boxShadow: `inset 0 0 0 1px ${c}24`, color: c, display: "flex", alignItems: "center", justifyContent: "center", fontSize: Math.round(size * 0.43), fontWeight: 500, flexShrink: 0 }}>{letter}</div>;
}

// ── Icônes de statut (dev 28/10/2026 : « meilleur état en svg ») ─────────────────
// Une seule famille, dessinée sur 16 px : le cercle dit où en est le client. Pointillé = pas commencé,
// demi = en attente, trois quarts = sortie en cours, plein avec coche = signé, plein avec glyphe = sorti.
const ETAT_ICON = {
  "Signé": "done",
  "Attente Opti'Lex": "half",
  "En cours": "half",
  "En cours de résiliation": "three",
  "En cours de rétractation": "three",
  "En cours de liquidation": "three",
  "Résiliation": "cross",
  "Self-Résiliation": "outcross",
  "Rétractation": "back",
  "Liquidation": "minus",
  "Pause": "pause",
  "Renouvellement client": "renew",
  "Inactifs": "clock",
  "En attente": "dashed",
  "Sans suite": "dashslash",
};
const FILLED_GLYPHS = new Set(["done", "cross", "back", "minus"]);
export function StatusGlyph({ kind, color, size = 14 }) {
  const ring = <circle cx="8" cy="8" r="6.25" fill="none" stroke={color} strokeWidth="1.5" />;
  const ink = { fill: "none", stroke: color, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" };
  const white = { fill: "none", stroke: "#fff", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" };
  const disc = <circle cx="8" cy="8" r="7" fill={color} />;
  const glyphs = {
    done: <>{disc}<path d="M5 8.3 7.1 10.3 11 6.2" {...white} /></>,
    cross: <>{disc}<path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" {...white} /></>,
    back: <>{disc}<path d="M6.9 5.1 5 7l1.9 1.9M5.2 7h4a2.1 2.1 0 0 1 0 4.2H7.8" {...white} strokeWidth="1.4" /></>,
    minus: <>{disc}<path d="M5.2 8h5.6" {...white} /></>,
    half: <>{ring}<path d="M8 8V3.6a4.4 4.4 0 0 1 0 8.8Z" fill={color} /></>,
    three: <>{ring}<path d="M8 8V3.6a4.4 4.4 0 1 1-4.4 4.4Z" fill={color} /></>,
    outcross: <>{ring}<path d="M6 6l4 4M10 6l-4 4" {...ink} /></>,
    pause: <>{ring}<path d="M6.6 5.9v4.2M9.4 5.9v4.2" {...ink} /></>,
    clock: <>{ring}<path d="M8 5.1V8l1.9 1.3" {...ink} /></>,
    renew: <path d="M12.5 8a4.5 4.5 0 1 1-1.32-3.18M11.3 2.7l-.1 2.1 2.1.2" {...ink} />,
    dashslash: <><circle cx="8" cy="8" r="6.25" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="2.2 1.73" /><path d="M5.4 10.6l5.2-5.2" {...ink} /></>,
    dashed: <circle cx="8" cy="8" r="6.25" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="2.2 1.73" />,
  };
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>{glyphs[kind] || glyphs.dashed}</svg>;
}
// Icône d'un état du board : glyphe plein dans la teinte du texte, contour dans la teinte vive.
export function EtatIcon({ etat, size = 14 }) {
  const s = ETAT_STYLE[etat];
  const kind = ETAT_ICON[etat] || "dashed";
  const color = !s ? "#c9c4bc" : FILLED_GLYPHS.has(kind) ? s.fg : s.dot;
  return <StatusGlyph kind={kind} color={color} size={size} />;
}

// `withIcon` : pastille à icône SVG du board (Signé, en cours, sorti…) ; sans, l'ancien point de couleur,
// que la page Finance réutilise telle quelle. `pop` change à chaque nouvel état : l'icône rebondit une fois.
export function EtatBadge({ etat, withIcon = false, pop = 0 }) {
  const s = ETAT_STYLE[etat] || { bg: "var(--o-fill)", fg: "var(--o-ink-2)", dot: "#c9c4bc", bd: "var(--o-line-soft)" };
  if (withIcon) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 9px 3px 6px", borderRadius: 7, background: s.bg, border: `1px solid ${s.bd || "transparent"}`, color: s.fg, fontSize: 12.5, fontWeight: 500, whiteSpace: "nowrap" }}>
        <span key={pop} className={`ob-etat-ic${pop ? " is-pop" : ""}`}><EtatIcon etat={etat} /></span>
        {etat || "—"}
      </span>
    );
  }
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 9px", borderRadius: 7, background: s.bg, border: `1px solid ${s.bd || "transparent"}`, color: s.fg, fontSize: 12, fontWeight: 500, whiteSpace: "nowrap" }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.dot }} />{etat || "—"}
    </span>
  );
}

// Badge d'état CLIQUABLE : menu pour changer l'état (override cabinet). Read-only si disabled.
// Menu en PORTAL (échappe l'overflow de la table) + fontFamily Inter réappliquée. "Automatique
// (Sheet)" -> onPick(null) efface l'override. Se ferme au scroll/resize ; flip vers le haut.
const ETAT_MENU_H = 360;
function EtatPicker({ etat, onPick, disabled }) {
  const canActExit = useContext(BoardExitActContext);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  // Pose en cours : l'état affiché vient du serveur, le badge garde donc l'état confirmé,
  // estompé, jusqu'à sa réponse (pas d'état deviné, pas de double pose).
  const [saving, setSaving] = useState(false);
  // Rebond de l'icône quand l'état change (pas au premier affichage : 700 lignes rebondiraient d'un coup).
  const [pop, setPop] = useState(0);
  const shownEtat = useRef(etat);
  useEffect(() => {
    if (shownEtat.current === etat) return;
    shownEtat.current = etat;
    setPop((n) => n + 1);
  }, [etat]);
  const btnRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  if (disabled) return <EtatBadge etat={etat} withIcon />;
  const toggle = (e) => {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    const up = r.bottom + ETAT_MENU_H > window.innerHeight && r.top > ETAT_MENU_H;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: r.left, up });
    setOpen(true);
  };
  const pick = (opt) => {
    const pending = onPick(opt);
    if (!pending?.then) return;
    const done = () => setSaving(false);
    setSaving(true);
    pending.then(done, done);
  };
  // "Automatique" = état calculé (suivi cabinet / signatures), efface l'override manuel.
  const items = [{ opt: null, label: "Automatique" }, ...etatOptionsForUser(canActExit).map((o) => ({ opt: o, label: o }))];
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button ref={btnRef} type="button" onClick={toggle} title="Changer l'état" disabled={saving} aria-busy={saving || undefined}
        className="ob-etat" style={{ border: "none", background: "transparent", padding: 0, cursor: saving ? "progress" : "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 4, opacity: saving ? 0.5 : 1, transition: "opacity 0.2s ease" }}>
        <EtatBadge etat={etat} withIcon pop={pop} />
        {/* Caret d'affordance : le badge est cliquable ; pivote quand le menu est ouvert. */}
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.16s ease", flexShrink: 0 }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10050 }} />
          <div style={{ position: "fixed", ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }), left: pos.left, zIndex: 10051, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)", padding: 5, minWidth: 210, maxHeight: ETAT_MENU_H, overflowY: "auto", fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", animation: "obMenuIn 0.15s cubic-bezier(0.16,1,0.3,1) both", transformOrigin: pos.up ? "bottom left" : "top left" }}>
            {items.map(({ opt, label }) => {
              const sel = opt === etat;
              return (
                <button key={label} type="button" onClick={() => { setOpen(false); if (!sel) pick(opt); }}
                  style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", border: "none",
                    background: sel ? "var(--o-hover)" : "transparent", borderRadius: 7, padding: "8px 10px", cursor: "pointer",
                    fontSize: 12.5, fontWeight: 500, color: opt ? TEXT : MUTED, fontFamily: "inherit", whiteSpace: "nowrap" }}
                  onMouseEnter={(e) => { if (!sel) e.currentTarget.style.background = "var(--o-hover)"; }}
                  onMouseLeave={(e) => { if (!sel) e.currentTarget.style.background = "transparent"; }}>
                  {opt ? <EtatIcon etat={opt} size={13} /> : <StatusGlyph kind="dashed" color={MUTED} size={13} />}
                  {label}
                  {sel && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: "auto", flexShrink: 0 }}>
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </span>
  );
}

// Badge météo : la tuile colorée (1-2 rouge / 3 orange / 4-5 vert), puis le libellé sur une ligne et la note
// dessous en petit, alignés à gauche comme la colonne Client (dev 28/10/2026 : « meilleur agencement »).
// `inline` : libellé et note sur une ligne (« Satisfait · 5/5 »), pour la ligne Météo des propriétés de la fiche.
function MeteoBadge({ score, context, showLabel = true, inline = false }) {
  const s = weatherPresentation(score, context);
  if (!s) return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--o-faint)", fontSize: 12.5, fontWeight: 500, whiteSpace: "nowrap" }}>
      <span className="ob-meteo-tile" style={{ width: 26, height: 26, borderRadius: 8, border: "1.5px dashed var(--o-line-strong)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "var(--o-faint)", flexShrink: 0, boxSizing: "border-box" }}>?</span>
      {showLabel && "À noter"}
    </span>
  );
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0, textAlign: "left" }}>
      <span className="ob-meteo-tile" style={{ width: 26, height: 26, borderRadius: 8, background: s.bg, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <MeteoIcon score={score} size={16} color={s.color} />
      </span>
      {showLabel && inline && (
        <span style={{ fontSize: 13, fontWeight: 500, color: s.color, whiteSpace: "nowrap" }}
          title={s.legacy ? `Note posée sur l'ancienne échelle : ${score}/5` : undefined}>
          {s.label}<span style={{ fontWeight: 500, color: MUTED }}> · {score}/5{s.legacy ? " (ancienne)" : ""}</span>
        </span>
      )}
      {showLabel && !inline && (
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.2 }}>
          <span style={{ fontSize: 12.5, fontWeight: 500, color: s.color, whiteSpace: "nowrap" }}>{s.label}</span>
          <span style={{ fontSize: 10.5, fontWeight: 500, color: MUTED, marginTop: 2, whiteSpace: "nowrap" }}
            title={s.legacy ? `Note posée sur l'ancienne échelle : ${score}/5` : undefined}>
            {s.legacy ? `${score}/5 · ancienne` : `${score}/5`}
          </span>
        </span>
      )}
    </span>
  );
}

// Sélecteur météo CLIQUABLE : popup (portal) avec les 5 notes (sens + action) + une note
// d'interaction. onSave(score, note). Read-only si disabled (badge seul).
// Ouverture (dev 28/10/2026) : la fenêtre naît de la tuile cliquée et s'installe au centre sur un ressort,
// puis son contenu arrive en cascade (titre, les 5 tuiles, icônes qui éclosent) ; à la fermeture elle
// repart vers la tuile. Police posée sur la fenêtre : rendue dans document.body, elle héritait sinon
// de la police par défaut du navigateur (titre à empattements).
const METEO_DIALOG_FONT = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";
// `readOnly` (rôles en lecture seule) : badge affiché comme valeur ; le bouton « Ajouter une météo » désactivé.
// `repeche` (dev 17/11/2026) : client repêché, rappelé en haut de la fenêtre (`repeche` de GET /optilex/board).
function MeteoPicker({ score, context, onSave, disabled, triggerLabel, inline = false, readOnly = false, repeche = null }) {
  const [open,setOpen]=useState(false);
  const [from,setFrom]=useState({x:0,y:0});
  const reduce=useReducedMotion();
  const button=useRef(null);
  const dialog=useRef(null);
  const close=()=>{setOpen(false);button.current?.focus();};
  const openFromTrigger=()=>{const r=button.current?.getBoundingClientRect();
    if(r)setFrom({x:r.left+r.width/2-window.innerWidth/2,y:r.top+r.height/2-window.innerHeight/2});setOpen(true);};
  useEffect(()=>{if(!open)return; dialog.current?.querySelector('button')?.focus();
    const key=e=>{if(e.key==='Escape'){e.stopPropagation();close();}
      if(e.key==='Tab'){const nodes=[...dialog.current.querySelectorAll('button:not(:disabled),textarea,input,summary')].filter(el=>el.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
    const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    window.addEventListener('keydown',key);return()=>{window.removeEventListener('keydown',key);document.body.style.overflow=oldOverflow;};},[open]);
  const enter=reduce?{opacity:0}:{opacity:0,x:from.x*0.6,y:from.y*0.6,scale:0.72};
  const leave=reduce?{opacity:0,transition:{duration:0.12}}:{opacity:0,x:from.x*0.3,y:from.y*0.3,scale:0.9,transition:{duration:0.18,ease:[0.4,0,1,1]}};
  const ro = !readOnly ? {} : triggerLabel ? READ_ONLY_PROPS : { disabled: true, title: READ_ONLY_TITLE };
  return <span onClick={e=>e.stopPropagation()}><button ref={button} type="button" disabled={disabled} onClick={openFromTrigger} aria-label={triggerLabel || "Mettre à jour la météo"} className={triggerLabel ? "wc-add-weather" : "ob-meteo"} style={triggerLabel ? undefined : {border:0,background:'transparent',padding:0,textAlign:'left',font:'inherit',cursor:disabled||readOnly?'default':'pointer'}} {...ro}>{triggerLabel ? <><MeteoIcon score={5} size={18}/>{triggerLabel}</> : <MeteoBadge score={score} context={context} inline={inline}/>}</button>
    {createPortal(<AnimatePresence>{open && <motion.div key="meteo-overlay" role="presentation" initial={{opacity:0}} animate={{opacity:1,transition:{duration:0.22,ease:'easeOut'}}} exit={{opacity:0,transition:{duration:0.2,ease:'easeIn'}}}
      style={{position:'fixed',inset:0,zIndex:10050,background:'rgba(28,27,25,.22)',backdropFilter:'blur(3px)',WebkitBackdropFilter:'blur(3px)',display:'grid',placeItems:'center',padding:16}} onMouseDown={e=>{if(e.target===e.currentTarget)close();}}>
      <motion.div ref={dialog} role="dialog" aria-modal="true" aria-label="Mettre à jour la météo client" className="ob-meteo-dialog"
        initial={enter} animate={{opacity:1,x:0,y:0,scale:1,transition:reduce?{duration:0.15}:{type:'spring',stiffness:420,damping:34,mass:0.9,opacity:{duration:0.16}}}} exit={leave}
        style={{width:'min(580px,100%)',maxHeight:'90vh',overflowY:'auto',background:'white',borderRadius: 22,padding:'26px 26px 22px',boxShadow:'0 24px 70px rgba(28,27,25,.14), 0 2px 6px rgba(43,41,39,.042)',fontFamily:METEO_DIALOG_FONT}}>
        {repeche && <div className="ob-repeche" role="note"><span className="ob-repeche-ic"><LifebuoyIcon size={22}/></span>{repecheLine(repeche)}</div>}
        <WeatherCaseComposer onSave={async payload=>{const ok=await onSave(payload);if(ok!==false)close();return ok;}} onCancel={close}/>
      </motion.div>
    </motion.div>}</AnimatePresence>,document.body)}
  </span>;
}

function FunnelIcon({ size = 13, color = "currentColor" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
    </svg>
  );
}

// Filtre multi-sélection (catégories secondaires). Menu en PORTAL (échappe l'overflow),
// fontFamily Inter réappliquée, se ferme au scroll/resize, flip vers le haut si besoin.
// Cocher/décocher plusieurs états -> union affichée dans la table.
const FILTER_MENU_H = 380;
function FilterMenu({ label = "Filtre", cats, counts, selected, onToggle, onClear }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    // Fermer quand la PAGE scrolle (le menu portalisé se détacherait du bouton),
    // mais PAS quand on scrolle DANS le menu : avec 13 états le panneau dépasse
    // sa hauteur max, et l'écouteur en phase capture attrapait aussi le scroll
    // interne -> le menu se fermait dès qu'on essayait de le faire défiler.
    const close = (e) => {
      // Un redimensionnement vise la fenêtre, qui n'est pas un nœud : contains() lèverait une erreur.
      if (e && e.target instanceof Node && menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  const active = selected.length > 0;
  const toggle = (e) => {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    const up = r.bottom + FILTER_MENU_H > window.innerHeight && r.top > FILTER_MENU_H;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: r.left, up });
    setOpen(true);
  };
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button ref={btnRef} type="button" onClick={toggle} title="Filtrer par état"
        className={`ob-trigger${active ? " is-on" : ""}${open ? " is-open" : ""}`}>
        <FunnelIcon color={active ? "#fff" : MUTED} />
        {label}
        {active && <span style={{ fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,0.85)" }}>{selected.length}</span>}
        <svg className="ob-caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={active ? "rgba(255,255,255,0.75)" : MUTED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10050 }} />
          <div ref={menuRef} style={{ position: "fixed", ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }), left: pos.left, zIndex: 10051, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)", padding: 5, minWidth: 236, maxHeight: FILTER_MENU_H, overflowY: "auto", fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", animation: "obMenuIn 0.15s cubic-bezier(0.16,1,0.3,1) both", transformOrigin: pos.up ? "bottom left" : "top left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 8px 8px" }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: MUTED, textTransform: "uppercase", letterSpacing: "0.04em" }}>Filtrer par état</span>
              {active && <button type="button" onClick={onClear} style={{ border: "none", background: "transparent", color: "var(--o-ink-2)", fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>Tout effacer</button>}
            </div>
            {cats.map((cat) => {
              const on = selected.includes(cat);
              const n = counts[cat] || 0;
              return (
                <button key={cat} type="button" onClick={() => onToggle(cat)}
                  style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", textAlign: "left", border: "none", background: on ? "var(--o-hover)" : "transparent", borderRadius: 7, padding: "8px 10px", cursor: "pointer", fontSize: 12.5, fontWeight: 500, color: TEXT, fontFamily: "inherit", whiteSpace: "nowrap" }}
                  onMouseEnter={(e) => { if (!on) e.currentTarget.style.background = "var(--o-hover)"; }}
                  onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = "transparent"; }}>
                  <span style={{ width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${on ? CHARCOAL : "var(--o-line-strong)"}`, background: on ? CHARCOAL : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.14s, border-color 0.14s" }}>
                    {on && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </span>
                  <EtatIcon etat={cat} size={13} />
                  <span style={{ flex: 1 }}>{cat}</span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: MUTED }}>{n}</span>
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </span>
  );
}

// Filtre par date de signature Owner : un mois (raccourci) OU une période du/au.
// Même mécanique de popup portalisé que FilterMenu (ferme au scroll/resize, flip haut).
const SIG_MENU_H = 300;
// Menu générique à cases (même mécanique portalisée que FilterMenu : ferme au
// scroll/resize, flip vers le haut près du bord). Sert les familles « Onboarding »
// et « Programmes » (demande dev 2026-09-03 : moins de gros blocs dans la barre).
// Multi-sélection = UNION au sein du menu. `items` : [{ key, label, icon, count }].
function ChecklistMenu({ label, title, icon, items, selected, onToggle, onClear, searchable = false }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [find, setFind] = useState("");
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const fold = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = searchable && find.trim() ? items.filter((it) => fold(it.label).includes(fold(find.trim()))) : items;
  useEffect(() => {
    if (!open) return undefined;
    // Comme FilterMenu : la page qui défile ferme le menu, pas sa propre liste (Secteur, Département :
    // plus longs que leur hauteur max, ils se fermaient dès qu'on essayait de les faire défiler, dev 03/12/2026).
    const close = (e) => {
      if (e && e.target instanceof Node && menuRef.current && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  const active = selected.length > 0;
  const toggle = (e) => {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    const h = searchable ? 420 : 240;
    const up = r.bottom + h > window.innerHeight && r.top > h;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: r.left, up });
    setFind("");
    setOpen(true);
  };
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button ref={btnRef} type="button" onClick={toggle} title={title}
        className={`ob-trigger${active ? " is-on" : ""}${open ? " is-open" : ""}`}>
        {icon(active ? "#fff" : MUTED)}
        {label}
        {active && <span style={{ fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,0.85)" }}>{selected.length}</span>}
        <svg className="ob-caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={active ? "rgba(255,255,255,0.75)" : MUTED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10050 }} />
          <div ref={menuRef} style={{ position: "fixed", ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }), left: pos.left, zIndex: 10051, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)", padding: 5, minWidth: searchable ? 280 : 236, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", animation: "obMenuIn 0.15s cubic-bezier(0.16,1,0.3,1) both", transformOrigin: pos.up ? "bottom left" : "top left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 8px 8px" }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: MUTED, textTransform: "uppercase", letterSpacing: "0.04em" }}>{title}</span>
              {active && <button type="button" onClick={onClear} style={{ border: "none", background: "transparent", color: "var(--o-ink-2)", fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>Tout effacer</button>}
            </div>
            {searchable && (
              <input value={find} onChange={(e) => setFind(e.target.value)} autoFocus placeholder="Rechercher…" className="ob-menu-find" />
            )}
            <div style={searchable ? { maxHeight: 340, overflowY: "auto" } : undefined}>
            {shown.map((it) => {
              const on = selected.includes(it.key);
              return (
                <button key={it.key} type="button" onClick={() => onToggle(it.key)}
                  style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", textAlign: "left", border: "none", background: on ? "var(--o-hover)" : "transparent", borderRadius: 7, padding: it.sub ? "6px 10px 6px 34px" : "8px 10px", cursor: "pointer", fontSize: it.sub ? 12 : 12.5, fontWeight: it.sub ? 500 : 500, color: it.sub ? MUTED : TEXT, fontFamily: "inherit", whiteSpace: "nowrap" }}
                  onMouseEnter={(e) => { if (!on) e.currentTarget.style.background = "var(--o-hover)"; }}
                  onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = "transparent"; }}>
                  <span style={{ width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${on ? CHARCOAL : "var(--o-line-strong)"}`, background: on ? CHARCOAL : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.14s, border-color 0.14s" }}>
                    {on && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </span>
                  {it.icon}
                  <span style={{ flex: 1 }}>
                    {it.label}
                    {it.hint && <span style={{ display: "block", fontSize: 10.5, fontWeight: 500, color: MUTED }}>{it.hint}</span>}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: MUTED }}>{it.count}</span>
                </button>
              );
            })}
            </div>
          </div>
        </>,
        document.body,
      )}
    </span>
  );
}

function SigDateFilter({ from, to, onChange, months = [], target = "signature", onTarget }) {
  const isOnb = target === "onboarding";
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  const active = !!(from || to);
  const label = sigRangeLabel(from, to);
  const monthValue = (from && to && (() => { const r = monthToRange(from.slice(0, 7)); return from === r.from && to === r.to; })()) ? from.slice(0, 7) : "";
  const toggle = (e) => {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    const up = r.bottom + SIG_MENU_H > window.innerHeight && r.top > SIG_MENU_H;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: r.left, up });
    setOpen(true);
  };
  const fieldStyle = { padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: CARD, color: TEXT, fontSize: 12.5, fontFamily: "inherit", outline: "none", boxSizing: "border-box", width: "100%" };
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button ref={btnRef} type="button" onClick={toggle}
        title={isOnb ? "Filtrer par date d'onboarding Owner" : "Filtrer par date de signature Owner"}
        className={`ob-trigger${active ? " is-on" : ""}${open ? " is-open" : ""}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? "#fff" : MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        {active ? `${isOnb ? "Onboarding" : "Signature"} · ${label}` : (isOnb ? "Date onboarding" : "Date signature")}
        <svg className="ob-caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={active ? "rgba(255,255,255,0.75)" : MUTED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10050 }} />
          <div style={{ position: "fixed", ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }), left: pos.left, zIndex: 10051, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)", padding: 12, width: 250, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", animation: "obMenuIn 0.15s cubic-bezier(0.16,1,0.3,1) both", transformOrigin: pos.up ? "bottom left" : "top left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: MUTED, textTransform: "uppercase", letterSpacing: "0.04em" }}>{isOnb ? "Onboarding entre" : "Signé le"}</span>
              {active && <button type="button" onClick={() => onChange({ from: "", to: "" })} style={{ border: "none", background: "transparent", color: "var(--o-ink-2)", fontSize: 11.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>Effacer</button>}
            </div>
            {/* Cible du filtre : période de SIGNATURE (défaut) ou d'ONBOARDING. */}
            <div style={{ display: "flex", gap: 4, marginBottom: 10, padding: 3, background: "var(--o-hover)", borderRadius: 8 }}>
              {[["signature", "Signature"], ["onboarding", "Onboarding"]].map(([val, lbl]) => (
                <button key={val} type="button" onClick={() => onTarget?.(val)}
                  style={{ flex: 1, padding: "5px 0", borderRadius: 6, border: "none", cursor: "pointer", fontFamily: "inherit",
                    fontSize: 11.5, fontWeight: 500, transition: "background 0.15s, color 0.15s",
                    background: target === val ? CARD : "transparent", color: target === val ? NAVY : MUTED,
                    boxShadow: target === val ? "0 1px 2px rgba(43,41,39,.07)" : "none" }}>
                  {lbl}
                </button>
              ))}
            </div>
            <label style={{ fontSize: 11, color: MUTED, display: "block", marginBottom: 4 }}>Mois</label>
            <select value={monthValue} onChange={(e) => onChange(e.target.value ? monthToRange(e.target.value) : { from: "", to: "" })}
              style={{ ...fieldStyle, marginBottom: 12, cursor: "pointer", appearance: "auto" }}>
              <option value="">Tous les mois</option>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "2px 0 10px" }}>
              <div style={{ flex: 1, height: 1, background: BORDER }} />
              <span style={{ fontSize: 10.5, color: MUTED, fontWeight: 500 }}>ou période</span>
              <div style={{ flex: 1, height: 1, background: BORDER }} />
            </div>
            <label style={{ fontSize: 11, color: MUTED, display: "block", marginBottom: 4 }}>Du</label>
            <input type="date" value={from || ""} max={to || undefined} onChange={(e) => onChange({ from: e.target.value, to })} style={{ ...fieldStyle, marginBottom: 10 }} />
            <label style={{ fontSize: 11, color: MUTED, display: "block", marginBottom: 4 }}>Au</label>
            <input type="date" value={to || ""} min={from || undefined} onChange={(e) => onChange({ from, to: e.target.value })} style={fieldStyle} />
          </div>
        </>,
        document.body,
      )}
    </span>
  );
}

// Petit crayon = modification.
function PencilIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

// Icônes de section du panneau détail (style lucide : trait 2, sobres, cohérentes).
const SEC_ICONS = {
  infos: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  etat: <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></>,
  histo: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
  contrats: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
  signature: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  rdv: <><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
  facturation: <><rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" /></>,
  comments: <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></>,
  activity: <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></>,
  emails: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>,
  meteo: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>,
  ambassador: <><path d="m3 11 18-5v12L3 13v-2z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
};
// Titre de section du panneau : icône + libellé (remplace les titres nus).
// Titre de bloc de la fiche : phrase simple, plus de capitales espacées (dev 29/10/2026, fiche plus claire).
// `hint` : une phrase d'aide sous le titre, comme les blocs de la fiche Finance.
function SecTitle({ icon, children, style, hint }) {
  const title = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 500, color: NAVY, letterSpacing: "-.005em", marginBottom: 10, ...(hint ? { marginBottom: 0 } : style) }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--o-icon)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>{SEC_ICONS[icon]}</svg>
      {children}
    </div>
  );
  if (!hint) return title;
  return <div style={{ minWidth: 0, marginBottom: 12, ...style }}>{title}<p className="ob-sec-hint">{hint}</p></div>;
}

// Sous-titre de la barre « Convention Opti'Lex » : quand elle est partie, depuis combien de temps, ou quand elle partira.
function conventionSub(row) {
  const sent = row.optilex_sent_at;
  const days = sent ? Math.floor((Date.now() - new Date(sent).getTime()) / 86400000) : null;
  const day = (iso) => fmt(iso).slice(0, 5);
  if (row.optilex_status === "expired") return sent ? `Envoyée le ${day(sent)}, pas signée à temps` : "Pas signée à temps";
  if (row.optilex_status === "ongoing") return sent ? `Envoyée le ${day(sent)}${days > 0 ? `, il y a ${days} j` : ""}` : "En attente de signature";
  return row.optilex_scheduled_at ? `Envoi prévu le ${day(row.optilex_scheduled_at)}` : "Envoi planifié";
}

// Statut de signature riche : signé / envoyé (en attente) / planifié / expiré…
function sigInfo(status, sentAt, signedAt, scheduledAt) {
  if (status === "done") return { label: "Signé", sub: fmt(signedAt), color: GREEN, kind: "done" };
  // Pas de contrat lié mais une date de signature (fiche client interne, remplie à la
  // déclaration de vente) : le client est signé, on l'affiche au lieu d'un "—" trompeur.
  if (!status && signedAt) return { label: "Signé", sub: fmt(signedAt), color: GREEN, kind: "done" };
  if (status === "ongoing") return { label: "Envoyé", sub: fmt(sentAt) + " · en attente", color: "light-dark(#c2500e, var(--o-peach-d))", kind: "half" };
  if (status === "scheduled") return { label: "Planifié", sub: fmt(scheduledAt), color: "var(--o-ink-2)", kind: "dashed" };
  if (status === "expired") return { label: "Expiré", sub: "", color: "light-dark(#c5221f, var(--o-red-d))", kind: "cross" };
  if (status === "canceled") return { label: "Annulé", sub: "", color: "light-dark(#c5221f, var(--o-red-d))", kind: "cross" };
  if (status === "failed") return { label: "Échec", sub: "", color: "light-dark(#c5221f, var(--o-red-d))", kind: "cross" };
  return null;
}
function SigCell({ status, sentAt, signedAt, scheduledAt, grouped }) {
  const i = sigInfo(status, sentAt, signedAt, scheduledAt);
  // Contrat groupé (pas de volet Opti'Lex séparé) : Opti'Lex est inclus dans l'Owner signé.
  if (!i && grouped) {
    return (
      <div style={{ display: "flex", alignItems: "flex-start", gap: 7, lineHeight: 1.25 }}>
        <span style={{ marginTop: 1 }}><StatusGlyph kind="done" color={GREEN} /></span>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 500, color: GREEN }}>Inclus</div>
          <div style={{ fontSize: 11, color: MUTED, marginTop: 1 }}>au contrat Owner</div>
        </div>
      </div>
    );
  }
  if (!i) return <span style={{ color: "var(--o-faint)" }}>—</span>;
  // Expirée : pastille corail et sablier qui se secoue à l'apparition, pour la repérer d'un coup d'œil (29/10/2026).
  if (status === "expired") {
    return (
      <div style={{ lineHeight: 1.25 }}>
        <span className="ob-exp"><ConventionGlyph status="expired" size={13} />Expiré</span>
        {sentAt && <div style={{ fontSize: 11, color: MUTED, marginTop: 3 }}>envoyé le {fmt(sentAt)}</div>}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 7, lineHeight: 1.25 }}>
      <span style={{ marginTop: 1 }}><StatusGlyph kind={i.kind} color={i.color} /></span>
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 500, color: i.color }}>{i.label}</div>
        {i.sub && <div style={{ fontSize: 11, color: MUTED, marginTop: 1 }}>{i.sub}</div>}
      </div>
    </div>
  );
}

// Ligne du tableau, mémorisée (dev 28/10/2026) : elle ne se redessine que si SES données changent (client,
// sélection, no show, entrée animée). Avant, tout rendu de la page redessinait les 700 à 900 lignes
// (400 à 550 ms à chaque onglet, chaque sélection) ; les rappels reçus sont stables (useCallback, setState).
const BoardRow = memo(function BoardRow({ r, rk, isSel, newIdx, noShow, renewal, onSelect, patch, changeEtat, recordMeteo, readOnly = false, csm = null, pick = "", picking = false, onPick }) {
  const td = ROW_TD;
  // Attribution groupée (16/11/2026) : `pick` = "" (hors sélection) | "can" (sélectionnable) | "on" | "saving" | "done" | "leaving" | "failed".
  // Appui long (souris ou doigt) sur une ligne « can » = mode sélection ; ensuite un clic coche ou décoche, sans ouvrir la fiche.
  const [pressing, setPressing] = useState(false);
  const skipClick = useRef(false);
  const numero = r.numero_client;
  const hold = useMemo(() => createLongPress({ onFire: () => { skipClick.current = true; setPressing(false); onPick?.(numero); } }), [numero, onPick]);
  useEffect(() => () => hold.cancel(), [hold]);
  const holdable = pick === "can" && !picking;
  const interactive = (el) => !!el.closest?.("button, a, input, select, textarea, [role='button'], [role='menu'], [role='listbox']");
  return (
    <tr onClick={() => {
        if (skipClick.current) { skipClick.current = false; return; }
        if (picking || (pick && pick !== "can")) { if (pick === "can" || pick === "on" || pick === "failed") onPick?.(numero); return; }
        onSelect(rk);
      }}
      onPointerDown={(e) => { skipClick.current = false; if (!holdable || (e.pointerType === "mouse" && e.button !== 0) || interactive(e.target)) return; hold.start(e.clientX, e.clientY); setPressing(true); }}
      onPointerMove={holdable ? (e) => { hold.move(e.clientX, e.clientY); if (!hold.pending) setPressing(false); } : undefined}
      onPointerUp={holdable ? () => { hold.cancel(); setPressing(false); } : undefined}
      onPointerLeave={holdable ? () => { hold.cancel(); setPressing(false); } : undefined}
      onPointerCancel={holdable ? () => { hold.cancel(); setPressing(false); } : undefined}
      onContextMenu={pick ? (e) => { if (hold.pending || skipClick.current) e.preventDefault(); } : undefined}
      title={holdable ? "Appui long pour sélectionner" : undefined}
      className={`ob-row${isSel ? " is-sel" : ""}${pick ? " is-pickable" : ""}${pressing ? " is-pressing" : ""}${pick && pick !== "can" ? ` is-${pick === "on" ? "picked" : pick}` : ""}`}
      style={newIdx !== undefined ? { animation: "obRowIn 0.28s cubic-bezier(0.16,1,0.3,1) both", animationDelay: `${Math.min(newIdx, 14) * 20}ms` } : undefined}>
      <td style={td}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {/* CSM attitré (portefeuille client, dev 13/11/2026) : sa photo posée sur le coin de l'avatar du client. */}
          <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
            <Avatar name={primaryName(r)} n={r.sheet_num} size={32} />
            {pick && pick !== "can" && pick !== "leaving" && (
              <span className={`bk-badge${pick === "done" ? " is-done" : pick === "failed" ? " is-failed" : ""}`} role="img" aria-label={pick === "done" ? "Attribué" : pick === "failed" ? "Échec de l'attribution" : "Sélectionné"}>
                {pick === "failed"
                  ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M12 6v7M12 18h.01" /></svg>
                  : <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>}
              </span>
            )}
            {csm && <span style={{ position: "absolute", right: -5, bottom: -4, display: "inline-flex" }}><CsmFace csm={csm} size={17} ring /></span>}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <div style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={primaryName(r)}>{primaryName(r)}</div>
              {r.rdv_onboarding_done && <span className="ob-pass is-icon" title={passTitle(r)}><OnboardedPass size={16} /></span>}
              {isInactif(r) && (
                <span title="Aucune mission suivie par le cabinet depuis 60 jours"
                  style={{ flexShrink: 0, fontSize: 10, fontWeight: 500, color: "light-dark(#c2500e, var(--o-peach-d))", background: "light-dark(#fde9da, var(--o-peach-bg-d))", padding: "1px 7px", borderRadius: 10, whiteSpace: "nowrap" }}>
                  Inactif{r.days_since_last_mission != null ? ` · ${r.days_since_last_mission} j` : ""}
                </span>
              )}
              {renewal && (() => {
                const days = anniversaryDaysLeft(r);
                if (days == null) return null;
                const tone = days <= 30 ? { fg: "light-dark(#c5221f, var(--o-red-d))", bg: "light-dark(#fde6e6, var(--o-red-bg-d))", dot: "#e0504c" }
                  : days <= 90 ? { fg: "light-dark(#c2500e, var(--o-peach-d))", bg: "light-dark(#fde9da, var(--o-peach-bg-d))", dot: "#e08a2e" }
                  : { fg: "light-dark(#4a3fc4, var(--o-lilac-d))", bg: "light-dark(#eae9fb, var(--o-lilac-bg-d))", dot: "#6c62d8" };
                return (
                  <span title={`Anniversaire du contrat dans ${days} jour${days > 1 ? "s" : ""}`}
                    style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, fontWeight: 500, color: tone.fg, background: tone.bg, padding: "1px 7px", borderRadius: 10, whiteSpace: "nowrap" }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <circle cx="12" cy="12" r="9" stroke={tone.dot} strokeWidth="2.4" />
                      <path d="M12 7.5V12l3 2" stroke={tone.dot} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    J-{days}
                  </span>
                );
              })()}
            </div>
            <div style={{ fontSize: 11, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rowSubtitle(r) || "en cours d'envoi"}</div>
          </div>
        </div>
      </td>
      <td style={{ ...td, color: r.secteur_activite ? TEXT : "var(--o-faint)" }}>
        {r.secteur_activite ? (
          <div className="ob-sector" title={`Secteur d'activité : ${secteurLabel(r.secteur_activite)}`}>
            <SectorIcon secteur={r.secteur_activite} size={20} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{secteurLabel(r.secteur_activite)}</span>
          </div>
        ) : <span title="Secteur non renseigné">—</span>}
      </td>
      <td style={{ ...td, whiteSpace: "normal" }}>
        <MeteoPicker score={r.meteo_score} context={r.meteo_context} disabled={!r.numero_client} readOnly={readOnly} repeche={r.repeche}
          onSave={payload => recordMeteo(r.numero_client, payload)} />
      </td>
      {/* État daté (Résiliation, Pause…) posé depuis la table -> on ouvre la fiche
          pour saisir la date dans la foulée. + rappel sous le badge si la pause est
          échue ou si la date d'effet manque. */}
      <td style={td}>
        <EtatPicker etat={displayEtat(r)} disabled={!r.numero_client || readOnly}
          onPick={(v) => { const saving = changeEtat(r.numero_client, { etat: v }); if (ETAT_DATE_CONFIG[v]) onSelect(rk); return saving; }} />
        {isEtatPending(r) && r.etat_date && (
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 500, color: "light-dark(#c2500e, var(--o-peach-d))", marginTop: 5, lineHeight: 1.3 }}
            title={`${r.etat_manuel} prévue le ${fmt(r.etat_date)} — pas encore effective, le client reste actif jusqu'à cette date`}>
            <StatusGlyph kind="clock" color="#c2500e" size={11} />{r.etat_manuel} · prévu {fmt(r.etat_date)}
          </div>
        )}
        {(() => {
          const h = etatHint(r);
          return h ? (
            <div style={{ fontSize: 10.5, fontWeight: 500, color: h.urgent ? "light-dark(#c2500e, var(--o-peach-d))" : "#898785", marginTop: 3 }}>{h.text}</div>
          ) : null;
        })()}
      </td>
      <td style={td}><SigCell status={r.owner_status} sentAt={r.owner_sent_at} signedAt={r.owner_signed_at} /></td>
      {/* Colonne Intégration retirée (dev 28/10/2026) : ses deux alertes passent sous le contrat Opti'Lex. */}
      <td style={td}>
        <SigCell status={r.optilex_status} sentAt={r.optilex_sent_at} signedAt={r.optilex_signed_at} scheduledAt={r.optilex_scheduled_at} grouped={r.owner_status === "done" && r.optilex_status == null} />
        {/* « À venir » englobe le retard (non effectué) : un seul badge, le retard d'abord ; le contrat non signé se lit déjà au-dessus. */}
        {isIntegrationOverdue(r) ? <div><IntegrationOverdueBadge /></div> : integrationAlert(r) && <div><OptilexAlertBadge /></div>}
      </td>
      <td style={td}>
        <TableDateEdit value={r.rdv_onboarding_date_manual || r.rdv_onboarding_date}
          disabled={!r.numero_client || readOnly}
          onSave={(d) => patch(r.numero_client, { rdv_onboarding_date_manual: d })} />
        {r.rdv_onboarding_done && r.rdv_onboarding_done_date && (
          <div title="Onboarding réalisé saisi à la main (ancien client)" style={{ marginTop: 3, fontSize: 10.5, fontWeight: 500, color: GREEN }}>
            Réalisé le {fmtDT(r.rdv_onboarding_done_date)}
          </div>
        )}
        {(() => {
          // Pastilles sous la date, pas sur sa ligne (elles débordaient sur la colonne voisine).
          const recaler = r.onboarding_reschedule_pending && !r.rdv_onboarding_done;
          const toConfirm = !!r.onboarding_to_confirm;
          return (noShow || recaler || toConfirm) ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 3 }}>
              {toConfirm && (
                <div title="Onboarding à confirmer : en attente de qualification par le Client Success (fiche du client)" style={{ display: "inline-block", padding: "2px 7px", borderRadius: 999, background: "light-dark(#eae9fb, var(--o-lilac-bg-d))", color: "light-dark(#4a3fc4, var(--o-lilac-d))", fontSize: 10.5, fontWeight: 500 }}>À confirmer</div>
              )}
              {noShow && <OnboardingNoShowBadge date={r.rdv_onboarding_date_manual || r.rdv_onboarding_date} />}
              {recaler && (
                <div title={r.onboarding_reschedule_note || "Onboarding à recaler, sans date"} style={{ display: "inline-block", padding: "2px 7px", borderRadius: 999, background: "light-dark(#fde9da, var(--o-peach-bg-d))", color: "light-dark(#c2500e, var(--o-peach-d))", fontSize: 10.5, fontWeight: 500 }}>À recaler</div>
              )}
            </div>
          ) : null;
        })()}
      </td>
      <td style={{ ...td, textAlign: "center" }}>
        <span className="ob-chev">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </span>
      </td>
    </tr>
  );
});

// Dernier board reçu (dev 07/12/2026, « il met tellement de temps à charger ») : en revenant sur la page, les lignes
// s'affichent tout de suite, telles qu'on les a laissées, puis le rafraîchissement demande au serveur s'il y a du neuf.
// Une seule copie, pour le compte affiché (un admin qui consulte le compte de quelqu'un n'hérite pas de la sienne).
let boardMemo = null;   // { who, version, rows, csms, permissions }
const boardWho = () => { const u = apiClient.getUser() || {}; return `${u.id}:${u.role}`; };

export default function OptilexBoard({ embed = false }) {
  const [memo] = useState(() => (boardMemo && boardMemo.who === boardWho() ? boardMemo : null));
  const [searchParams, setSearchParams] = useSearchParams();
  // Lu une fois : passé aux lignes du tableau (des centaines) plutôt que relu ligne par ligne.
  const [readOnly] = useState(isBoardReadOnly);
  const requestedClient = searchParams.get('client');
  const requestedFocus = searchParams.get('focus');
  // Onglets de la page (comme Gestion des ads) : le tableau des clients, ou leurs statistiques (?vue=statistiques).
  const pageView = searchParams.get('vue') === 'statistiques' ? 'stats' : 'board';
  const setPageView = useCallback((next) => setSearchParams((p) => {
    const q = new URLSearchParams(p);
    if (next === 'stats') q.set('vue', 'statistiques'); else q.delete('vue');
    return q;
  }, { replace: true }), [setSearchParams]);
  const statsPeriod = useStatisticsPeriod();
  const [rows, setRows] = useState(() => memo?.rows || []);
  const [loading, setLoading] = useState(!memo);
  const [etatFilter, setEtatFilter] = useState("Signé");   // onglet primaire actif (défaut Signé, décision dev 2026-08-25)
  const [multiFilter, setMultiFilter] = useState([]);      // catégories secondaires cochées (union)
  const [sigRange, setSigRange] = useState({ from: "", to: "" });
  // Cible du filtre de dates : "signature" (défaut) ou "onboarding" — choix
  // explicite dans le menu, jamais déduit des vignettes actives.
  const [dateTarget, setDateTarget] = useState("signature"); // filtre date signature Owner
  const [meteoFilter, setMeteoFilter] = useState([]);      // bandes météo cochées (rouge/orange/vert)
  // Familles regroupées en menus (demande dev 2026-09-03, barre trop chargée) :
  // multi-sélection = UNION au sein du menu, la famille reste en ET avec le reste.
  const [programmeSel, setProgrammeSel] = useState([]);    // clés de CS_FILTERS (menu « Programmes »)
  // Département et secteur (dev 03/12/2026, préparation des témoignages) : union des cases cochées, « none » = non renseigné.
  const [depSel, setDepSel] = useState([]);
  const [sectorSel, setSectorSel] = useState([]);
  const [onboardingSel, setOnboardingSel] = useState([]);  // 'venir' | 'done' | 'confirm' | 'todo' | 'noshow' | 'recaler'
  // Portefeuille client (dev 13/11/2026) : CSM du board (serveur) et CSM cochés dans « Affiner » (union, « none » =
  // sans CSM). Coché, le board entier se réduit au portefeuille : onglets, compteurs et liste.
  const [csmList, setCsmList] = useState(() => memo?.csms || []);
  const [canAssignCsm, setCanAssignCsm] = useState(!!memo?.permissions?.assign_csm);
  const [canActExit, setCanActExit] = useState(!!memo?.permissions?.act_exit);
  const [csmSel, setCsmSel] = useState([]);
  const [sortCol, setSortCol] = useState(null);  // tri manuel par en-tête : null | owner_signed | onboarding
  // Largeur disponible du tableau -> part égale du surplus pour chaque colonne (cf. TABLE_COLS).
  const tableWrapRef = useRef(null);
  const [tableW, setTableW] = useState(0);
  useEffect(() => {
    const el = tableWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setTableW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const colExtra = Math.max(0, Math.floor((tableW - TABLE_MIN_W) / TABLE_COLS.length));
  const [sortDir, setSortDir] = useState("asc");  // asc | desc
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(null); // numero_client du client ouvert
  // Fiche demandée par un lien (notification) : son client seul arrive en une fraction de seconde, le board entier en
  // plusieurs (dev 21/11/2026 : « l'ouverture est vraiment longue »). La fiche s'ouvre avec lui, le board suit.
  const [quickRow, setQuickRow] = useState(null);
  useEffect(() => {
    if (!requestedClient) return undefined;
    let alive = true;
    if (requestedFocus === "comments") prefetchComments(requestedClient);
    apiClient.get(`/api/v1/optilex/board?numero_client=${encodeURIComponent(requestedClient)}`)
      .then((r) => { const row = (r?.clients || []).find((x) => x.numero_client === requestedClient); if (alive && row) setQuickRow(row); })
      .catch(() => { /* le board entier ouvrira la fiche */ });
    return () => { alive = false; };
  }, [requestedClient, requestedFocus]);
  useEffect(() => {
    if (!requestedClient) return;
    const row = rows.find(r => r.numero_client === requestedClient) || (quickRow?.numero_client === requestedClient ? quickRow : null);
    if (row) setSelected(row.row_key || row.numero_client);
  }, [requestedClient, rows, quickRow]);
  const closeDetail = () => {
    setSelected(null);
    if (requestedClient) {
      const next = new URLSearchParams(searchParams);
      next.delete('client');
      setSearchParams(next, { replace: true });
    }
  };

  // Anti-stale : toute mutation locale incrémente mutSeq ; une réponse de polling partie AVANT
  // la mutation est jetée (sinon elle écraserait l'optimiste avec une photo périmée de la base).
  const mutSeq = useRef(0);
  // Feedback d'échec d'enregistrement (bandeau discret, auto-dismiss).
  const [saveError, setSaveError] = useState("");
  const errTimer = useRef(null);
  const flagSaveError = useCallback((error) => {
    const detail = error?.data?.detail;
    const message = error?.status >= 400 && error.status < 500 && typeof detail === "string"
      ? detail
      : error?.status === 422
        ? "Certaines informations sont invalides. Vérifiez les champs renseignés et les dates avant de réessayer."
        : error?.status >= 500
          ? "Le serveur n’a pas pu enregistrer la modification. Réessayez dans quelques instants ou contactez le support."
          : "Enregistrement non confirmé. Vérifiez votre connexion, actualisez la fiche puis réessayez.";
    setSaveError(message);
    clearTimeout(errTimer.current);
    errTimer.current = setTimeout(() => setSaveError(""), 15000);
  }, []);
  useEffect(() => () => clearTimeout(errTimer.current), []);

  // La liste des CSM ne change que si son contenu change : la ligne mémorisée ne se redessine pas à chaque polling.
  const takeCsms = useCallback((r) => {
    const next = r.csms || [];
    setCsmList((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    setCanAssignCsm(!!r.permissions?.assign_csm);
    setCanActExit(!!r.permissions?.act_exit);
  }, []);
  // Temps réel (dev 07/12/2026, « il met tellement de temps à charger ») : le rafraîchissement de 30 s envoie la
  // version affichée ; tant que rien ne change, le serveur répond en une ligne et la page ne redessine rien. Onglet
  // caché : pas de rafraîchissement ; au retour sur l'onglet, il part tout de suite.
  const boardVersion = useRef(memo?.version || null);
  const takeBoard = useCallback((r) => {
    if (r.unchanged) return;
    boardVersion.current = r.version || null;
    boardMemo = { who: boardWho(), version: r.version || null, rows: r.clients || [], csms: r.csms || [], permissions: r.permissions || {} };
    setRows(r.clients || []);
    takeCsms(r);
  }, [takeCsms]);
  // Les gestes faits ici (état, météo, CSM…) restent dans la copie : on retrouve la page telle qu'on l'a laissée.
  useEffect(() => { if (boardMemo && boardMemo.who === boardWho() && !loading) boardMemo.rows = rows; }, [rows, loading]);
  useEffect(() => {
    let alive = true;
    const load = (spinner) => {
      if (spinner) setLoading(true);
      const seq = mutSeq.current;
      const known = !spinner && boardVersion.current ? `?known=${boardVersion.current}` : "";
      apiClient.get(`/api/v1/optilex/board${known}`)
        .then((r) => { if (alive && seq === mutSeq.current) takeBoard(r); })
        .catch((e) => console.error("board load failed", e))
        .finally(() => { if (alive && spinner) setLoading(false); });
    };
    const refresh = () => { if (document.visibilityState === "visible") load(false); };
    load(!boardVersion.current);
    const id = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { alive = false; clearInterval(id); document.removeEventListener("visibilitychange", refresh); };
  }, [takeBoard]);

  // Rechargement manuel du board (ex. apres un envoi force) -- additif, ne touche pas le polling.
  const reloadBoard = useCallback(() => {
    const seq = mutSeq.current;
    apiClient.get("/api/v1/optilex/board")
      .then((r) => { if (seq === mutSeq.current) takeBoard(r); })
      .catch((e) => console.error("board reload failed", e));
  }, [takeBoard]);

  const csmById = useMemo(() => csmIndex(csmList), [csmList]);
  const csmContext = useMemo(() => ({ csms: csmList, byId: csmById, canAssign: canAssignCsm && !readOnly }), [csmList, csmById, canAssignCsm, readOnly]);
  // Portefeuille coché : socle de tout le board (onglets, compteurs, liste). Sans sélection, toutes les lignes.
  const portfolioRows = useMemo(() => (csmSel.length ? rows.filter((r) => matchesCsm(r, csmSel, csmById)) : rows), [rows, csmSel, csmById]);
  const csmEntries = useMemo(() => csmMenuEntries(csmList, rows.filter((r) => !r.is_pending_contract)), [csmList, rows]);

  const counts = useMemo(() => {
    const c = { "En cours": 0, "Attente Opti'Lex": 0 };
    for (const r of portfolioRows) {
      const e = displayEtat(r);   // état effectif (override / Sheet / signé interne / attente / en cours)
      if (e) c[e] = (c[e] || 0) + 1;
      if (e !== "Signé" && matchesSignedClient(r, e)) c["Signé"] = (c["Signé"] || 0) + 1;
      if (isOnboardingUpcoming(r)) c["Onboarding à venir"] = (c["Onboarding à venir"] || 0) + 1;
      if (isInactif(r)) c["Inactifs"] = (c["Inactifs"] || 0) + 1;
      if (isUnpaid(r)) c["Impayés"] = (c["Impayés"] || 0) + 1;
      if (isRenewalUpcoming(r)) c["Renouvellement client"] = (c["Renouvellement client"] || 0) + 1;
    }
    return c;
  }, [portfolioRows]);
  const establishedCount = useMemo(() => portfolioRows.filter((r) => !r.is_pending_contract).length, [portfolioRows]);
  // Changer d'onglet réinitialise le tri manuel -> on retombe sur le défaut intelligent de l'onglet.
  useEffect(() => { setSortCol(null); }, [etatFilter]);

  // Filtres de la vue SAUF la météo, et situation d'onboarding de chaque ligne. `withOnboarding`
  // à false : même vue sans le menu Onboarding, socle de ses compteurs.
  const viewFilter = useMemo(() => {
    const ql = q.trim().toLowerCase();
    // Sélection multiple : les ÉTATS se combinent en OU, les CRITÈRES en ET.
    const activeCats = [...new Set(etatFilter !== "Tous" ? [etatFilter, ...multiFilter] : multiFilter)];
    const etatsSel = activeCats.filter((c) => !CRITERIA_CATS.includes(c));
    const critsSel = activeCats.filter((c) => CRITERIA_CATS.includes(c));
    const today = _todayParisISO();
    // Réalisé / à venir / à faire : une seule case par client (Vincent 30/09 : leur cumul dépassait
    // le nombre de clients signés). Les clients partis (résiliés / rétractés / liquidés) n'entrent
    // dans aucune case… SAUF si leur état est explicitement sélectionné : Vincent croise
    // résiliés/rétractés × « à faire » pour tenter de les récupérer via la plateforme (retour dev
    // 2026-08-28). Un client parti qui arrive ici avec une sélection d'états active a forcément été
    // demandé (il a passé le filtre d'états).
    const situationOf = (r) => onboardingSituation(r, today, {
      exited: isOutOfOnboarding(displayEtat(r)), includeExited: etatsSel.length > 0,
    });
    // `skip` : même vue sans le menu Département ou Secteur, socle de ses propres compteurs.
    const passes = (r, withOnboarding = true, skip = null) => {
      // « Tous » regroupe les clients actuels et anciens, pas les prospects.
      // Le statut du contrat ne suffit pas : un client peut avoir un contrat expiré.
      if (activeCats.length === 0 && r.is_pending_contract) return false;
      if (etatsSel.length > 0 && !etatsSel.some((cat) => matchesCat(r, cat))) return false;
      if (critsSel.length > 0 && !critsSel.every((cat) => matchesCat(r, cat))) return false;
      // Menu « Programmes » : UNION des cases cochées (CS_FILTERS).
      if (programmeSel.length > 0 && !CS_FILTERS.some((f) => programmeSel.includes(f.key) && f.test(r))) return false;
      if (skip !== "dep" && depSel.length > 0 && !depSel.includes(r.client_department || "none")) return false;
      if (skip !== "sector" && sectorSel.length > 0 && !sectorSel.includes(sectorKey(r))) return false;
      // Menu « Onboarding » : UNION des situations cochées, qui sont EXCLUSIVES (voir situationOf).
      if (withOnboarding && onboardingSel.length > 0) {
        const situation = situationOf(r);
        const recaler = isOnboardingToReschedule(r, situation);
        if (!onboardingSel.includes(situation) && !(onboardingSel.includes("recaler") && recaler)) return false;
      }
      // Filtre date de signature Owner (mois ou période). Une ligne sans date de
      // signature est exclue dès qu'un filtre date est actif.
      if (sigRange.from || sigRange.to) {
        // Cible « Onboarding » (choisie dans le menu) -> la plage porte sur la date d'onboarding,
        // sinon sur la date de signature Owner (comportement historique).
        const d = dateTarget === "onboarding" ? onboardingDateOf(r) : sigDateOf(r);
        if (!d) return false;
        if (sigRange.from && d < sigRange.from) return false;
        if (sigRange.to && d > sigRange.to) return false;
      }
      if (ql) {
        const hay = `${ov(r, "contact_name_ovr", "contact_name") || ""} ${r.crm_societe || ""} ${r.societe_sheet || ""} ${r.numero_client || ""} ${ov(r, "email_ovr", "email") || ""}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    };
    return { passes, situationOf };
  }, [etatFilter, multiFilter, sigRange, dateTarget, q, programmeSel, onboardingSel, depSel, sectorSel]);

  // Base : toutes les lignes passant les filtres SAUF la météo. Sert de socle à la vue finale
  // ET aux compteurs par bande (qui restent stables quand on coche/décoche une bande météo).
  const preMeteoRows = useMemo(() => portfolioRows.filter((r) => viewFilter.passes(r)), [portfolioRows, viewFilter]);

  // Compteurs du menu Onboarding : sur la vue affichée (onglet, filtres, météo) hors ce menu.
  // « À venir + réalisé + à faire + no show » = clients comptés (`total`, affiché dans le menu) ;
  // « à recaler » est un sous-ensemble de « à faire » et du no show.
  const onboardingCounts = useMemo(() => {
    const c = { venir: 0, done: 0, confirm: 0, todo: 0, noshow: 0, recaler: 0, total: 0 };
    for (const r of portfolioRows) {
      if (!viewFilter.passes(r, false)) continue;
      if (!matchesMeteo(r, meteoFilter)) continue;
      const situation = viewFilter.situationOf(r);
      if (!situation) continue;
      c[situation] += 1;
      c.total += 1;
      if (isOnboardingToReschedule(r, situation)) c.recaler += 1;
    }
    return c;
  }, [portfolioRows, viewFilter, meteoFilter]);

  // Onboardings restants (dev 29/10/2026, compteur à volets à gauche de la recherche, comme le Suivi des ventes) :
  // exactement les cases « à venir + à confirmer + à faire + no show » du menu Onboarding, sur la même vue (onglet,
  // filtres, météo) — dev 10/11/2026 : « il faut que ce soit cohérent, sinon on sait qu'il y a un problème ».
  // Clients partis ou en cours de départ exclus, comme dans le menu.
  const onboardingsLeft = onboardingCounts.venir + onboardingCounts.confirm + onboardingCounts.todo + onboardingCounts.noshow;

  // Compteurs par bande météo (rouge 1-2 / orange 3 / vert 4-5 / "none" = non noté), calculés
  // sur la base pré-météo -> le nombre affiché sur chaque chip ne bouge pas quand on coche.
  const meteoCounts = useMemo(() => {
    const c = { 2: 0, 3: 0, 4: 0, 5: 0, none: 0, [REPECHE_FILTER]: 0 };
    for (const r of preMeteoRows) {
      c[weatherFilter(r.meteo_score, r.meteo_context)]++;
      if (r.repeche) c[REPECHE_FILTER]++;   // clients repêchés (dev 17/11/2026), comptés à part des bandes
    }
    return c;
  }, [preMeteoRows]);

  // Compteurs des menus Département et Secteur : la vue affichée (onglet, filtres, météo) sans ce menu.
  const facetCounts = useMemo(() => {
    const dep = {}, sector = {};
    for (const r of portfolioRows) {
      if (!matchesMeteo(r, meteoFilter)) continue;
      if (viewFilter.passes(r, true, "dep")) { const k = r.client_department || "none"; dep[k] = (dep[k] || 0) + 1; }
      if (viewFilter.passes(r, true, "sector")) { const k = sectorKey(r); sector[k] = (sector[k] || 0) + 1; }
    }
    return { dep, sector };
  }, [portfolioRows, viewFilter, meteoFilter]);
  const facetItems = (counts, selected, label, icon) => [...new Set([...Object.keys(counts), ...selected])]
    .map((key) => ({ key, label: key === "none" ? "Non renseigné" : label(key), count: counts[key] || 0, icon: icon?.(key) }))
    .sort((a, b) => (a.key === "none") - (b.key === "none") || b.count - a.count || a.label.localeCompare(b.label, "fr"));

  // Vue finale = base pré-météo + filtre bande météo (union des bandes cochées ; "none" = non noté).
  const filtered = useMemo(() => {
    const base = meteoFilter.length === 0
      ? preMeteoRows
      : preMeteoRows.filter((r) => matchesMeteo(r, meteoFilter));
    // 1) Tri MANUEL par en-tête de colonne (clic) : prioritaire sur tout.
    if (sortCol && SORT_ACCESSORS[sortCol]) {
      return [...base].sort(byDateSort(SORT_ACCESSORS[sortCol], sortDir));
    }
    // 2) Tris par DÉFAUT selon l'onglet (jamais le bazar, même sans clic).
    if (multiFilter.length === 0) {
      if (etatFilter === "Renouvellement client")
        return [...base].sort((a, b) => (anniversaryDaysLeft(a) ?? Infinity) - (anniversaryDaysLeft(b) ?? Infinity));
      if (etatFilter === "Onboarding à venir")
        return [...base].sort(byDateSort(SORT_ACCESSORS.onboarding, "asc"));    // RDV le plus proche en haut
      if (etatFilter === "Signé")
        return [...base].sort(byDateSort(SORT_ACCESSORS.owner_signed, "desc")); // signés récents en haut
      // Autre onglet d'état : entré le plus RÉCEMMENT dans l'état en haut (tracking_updated_at ; NULLs en bas).
      if (!NON_ETAT_SORTED_TABS.includes(etatFilter))
        return [...base].sort((a, b) => {
          const ta = a.tracking_updated_at ? Date.parse(a.tracking_updated_at) : null;
          const tb = b.tracking_updated_at ? Date.parse(b.tracking_updated_at) : null;
          if (ta == null && tb == null) return 0;
          if (ta == null) return 1;
          if (tb == null) return -1;
          return tb - ta;
        });
    }
    return base;
  }, [preMeteoRows, meteoFilter, etatFilter, multiFilter, sortCol, sortDir]);
  // Tri effectif (manuel OU défaut de l'onglet) -> pilote les flèches des en-têtes.
  const effectiveSort = useMemo(() => {
    if (sortCol) return { col: sortCol, dir: sortDir };
    if (multiFilter.length === 0) {
      if (etatFilter === "Onboarding à venir") return { col: "onboarding", dir: "asc" };
      if (etatFilter === "Signé") return { col: "owner_signed", dir: "desc" };
    }
    return { col: null, dir: null };
  }, [sortCol, sortDir, etatFilter, multiFilter]);
  const clickSort = (col) => {
    const nextDir = effectiveSort.col === col ? (effectiveSort.dir === "asc" ? "desc" : "asc") : "asc";
    setSortCol(col); setSortDir(nextDir);
  };

  // Mois qui ont au moins une signature Owner (pour le dropdown), du + récent au + ancien.
  const sigMonths = useMemo(() => {
    const set = new Set();
    for (const r of rows) { const d = sigDateOf(r); if (d) set.add(d.slice(0, 7)); }
    return [...set].sort().reverse();
  }, [rows]);
  // Mois d'ONBOARDING (passés ET à venir) : raccourcis du filtre date quand on
  // travaille sur l'onboarding — Vincent raisonne « quels onboarding me
  // restent sur tel mois », y compris des dates déjà passées jamais traitées.
  const onbMonths = useMemo(() => {
    const set = new Set();
    for (const r of rows) { const d = onboardingDateOf(r); if (d) set.add(d.slice(0, 7)); }
    return [...set].sort().reverse();
  }, [rows]);

  // `throwOnError` (fenêtre « Faire l'onboarding ») : l'appelant apprend l'échec, pour garder la saisie et ne pas
  // annoncer « enregistré » à tort ; les autres appelants gardent le bandeau d'erreur du board seul.
  const patch = useCallback(async (numero, changes, { throwOnError = false } = {}) => {
    if (!numero) return; // contrat pré-client : pas de jalons éditables
    if (isBoardReadOnly()) return; // rôles en lecture seule : aucun contrôle ne mène ici, garde-fou
    mutSeq.current += 1;
    let snapshot = null;   // ligne d'avant la MAJ optimiste, pour rollback si le PATCH échoue
    // Le Client Success qui coche ou décoche l'onboarding tranche un « à confirmer » : le back efface le marqueur.
    let local = ("rdv_onboarding_done" in changes && ONBOARDING_FLOW_ROLES.includes(roleOf()))
      ? { ...changes, onboarding_to_confirm: false } : changes;
    if (changes.client_sector) local = { ...local, secteur_activite: changes.client_sector };
    setRows((prev) => prev.map((r) => {
      if (r.numero_client !== numero) return r;
      snapshot = r;
      return { ...r, ...local };
    }));
    try { await apiClient.patch("/api/v1/optilex/board-tracking", { numero_client: numero, ...changes }); }
    catch (e) {
      console.error("patch failed", e);
      if (snapshot) setRows((prev) => prev.map((r) => (r.numero_client === numero ? snapshot : r)));
      flagSaveError(e);
      if (throwOnError) throw e;
    }
  }, [flagSaveError]);

  // Poser un état + ses dates : passe par l'endpoint dédié (trace l'historique). Les dates de
  // pause ne valent que pour "Pause". Optimiste avec ROLLBACK si le POST échoue (un état qui
  // "a l'air posé" mais ne l'est pas est inacceptable pour un outil d'audit) ; la timeline ne
  // se rafraîchit qu'en cas de succès.
  // L'état AFFICHÉ (`etat_affiche`) n'est jamais deviné ici : il reste celui du serveur jusqu'à sa
  // réponse, qui renvoie le nouvel état calculé ; seuls les champs posés (état, dates) sont optimistes.
  const [etatHistVersion, setEtatHistVersion] = useState(0);
  const [etatRequests] = useState(createLatestRequestTracker);
  const changeEtat = useCallback(async (numero, payload) => {
    if (isBoardReadOnly()) return; // rôles en lecture seule : aucun contrôle ne mène ici, garde-fou
    if (requiresExitDecision(apiClient.getUser()?.role, payload.etat)) {
      payload = await confirmBoardFinanceExit(numero, payload);
      if (!payload) return { cancelled: true };
    }
    // Passage « En cours de résiliation » (dev 17/11/2026) : le mail de résiliation du client est demandé d'abord (facultatif).
    if (payload.etat === RESILIATION && !payload.attachment_ids) {
      payload = await confirmBoardResiliation(numero, payload);
      if (!payload) return { cancelled: true };
    }
    const { etat = null, etat_date = null, pause_end_date = null, pause_relance_date = null, finance_decision = null, attachment_ids = [] } = payload;
    if (!numero) return;
    mutSeq.current += 1;
    const isLatest = etatRequests.start(numero);
    const pe = etat === "Pause" ? pause_end_date : null;
    const pr = etat === "Pause" ? pause_relance_date : null;
    let snapshot = null;
    setRows((prev) => prev.map((r) => {
      if (r.numero_client !== numero) return r;
      snapshot = r;
      return { ...r, etat_manuel: etat, etat_date, pause_end_date: pe, pause_relance_date: pr };
    }));
    try {
      const saved = await apiClient.post("/api/v1/optilex/etat-change", { numero_client: numero, etat, etat_date, pause_end_date: pe, pause_relance_date: pr, finance_decision, attachment_ids });
      if (isLatest()) {
        // Un rechargement parti avant cette réponse peut porter l'ancien état : on l'écarte.
        mutSeq.current += 1;
        setRows((prev) => prev.map((r) => (r.numero_client === numero
          ? { ...withConfirmedEtat(r, saved), pause_end_date: pe, pause_relance_date: pr, finance_review_status: saved.finance_review?.status }
          : r)));
      }
      setEtatHistVersion((v) => v + 1);   // succès uniquement
    } catch (e) {
      console.error("etat-change failed", e);
      if (snapshot && isLatest()) setRows((prev) => prev.map((r) => (r.numero_client === numero ? snapshot : r)));
      flagSaveError(e);
    }
  }, [flagSaveError, etatRequests]);

  // Poser une note météo (1-5) + note d'interaction : POST dédié (historisé). Optimiste avec
  // rollback. La dernière note = la météo courante (badge/filtre/CSV). Bump la version pour
  // rafraîchir l'historique dans la fiche.
  const [meteoHistVersion, setMeteoHistVersion] = useState(0);
  const recordMeteo = useCallback(async (numero, payload) => {
    const {score,note,qualification}=payload;
    if (!numero || !score) return;
    if (isBoardReadOnly()) return false; // rôles en lecture seule : aucun contrôle ne mène ici, garde-fou
    mutSeq.current += 1;
    const u = apiClient.getUser() || {};
    const by = u.name || u.full_name || u.first_name || u.email || "";
    const at = new Date().toISOString();
    let snapshot = null;
    setRows((prev) => prev.map((r) => {
      if (r.numero_client !== numero) return r;
      snapshot = r;
      return { ...r, meteo_score: score, meteo_context: {version:2,qualification}, meteo_note: note || null, meteo_by: by, meteo_at: at };
    }));
    try {
      await apiClient.post("/api/v1/optilex/weather-cases", { numero_client: numero, ...payload });
      setMeteoHistVersion((v) => v + 1);
      return true;
    } catch (e) {
      console.error("meteo failed", e);
      if (snapshot) setRows((prev) => prev.map((r) => (r.numero_client === numero ? snapshot : r)));
      flagSaveError(e);
      return false;
    }
  }, [flagSaveError]);

  // Tant que le board entier n'est pas là, la fiche demandée par un lien vit sur sa ligne rapide.
  const selRow = useMemo(() => rows.find((r) => rowKey(r) === selected) || (quickRow && rowKey(quickRow) === selected ? quickRow : null),
    [rows, selected, quickRow]);

  // Vue = l'ensemble des filtres (onglets, autres états, météo, affiner ; ni la frappe de la recherche ni le tri).
  // Quand elle change, la liste glisse (VIEW_SLIDE) dans le sens du contrôle cliqué : `navTo(position)` le note
  // (un contrôle plus à droite que le précédent pousse la liste vers la gauche) ; sans clic noté, elle avance.
  const reduceMotion = useReducedMotion();
  const viewKey = JSON.stringify([etatFilter, multiFilter, meteoFilter, sigRange, dateTarget, onboardingSel, programmeSel, csmSel]);
  const slideNav = useRef({ pos: 1, dir: 1 });
  const navTo = (pos) => { const n = slideNav.current; n.dir = pos < n.pos ? -1 : 1; n.pos = pos; };
  const [view, setView] = useState({ key: viewKey, dir: 1 });
  if (view.key !== viewKey) setView({ key: viewKey, dir: slideNav.current.dir });
  useEffect(() => { slideNav.current.dir = 1; }, [viewKey]);
  // Rendu par page (29/10/2026, paginé le 07/12/2026) : les premières lignes glissent, le reste de la page suit une
  // fois la glissade posée. Toute la liste rendue d'un coup faisait 57 000 nœuds et ralentissait la page, fiche comprise.
  // La page revient à 1 quand la vue, la recherche ou le tri changent ; le rafraîchissement de 30 s la garde.
  const [settledKey, setSettledKey] = useState(null);
  useEffect(() => { const t = setTimeout(() => setSettledKey(view.key), ROWS_SETTLE_MS); return () => clearTimeout(t); }, [view.key]);
  const pageKey = JSON.stringify([viewKey, q, sortCol, sortDir]);
  const [paging, setPaging] = useState({ key: pageKey, n: 1 });
  if (paging.key !== pageKey) setPaging({ key: pageKey, n: 1 });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_ROWS));
  const page = Math.min(paging.n, pages);
  const pageRows = filtered.slice((page - 1) * PAGE_ROWS, page * PAGE_ROWS);
  const shownRows = settledKey === view.key ? pageRows : pageRows.slice(0, ROWS_FIRST);
  const toPage = (n) => { setPaging({ key: pageKey, n }); if (tableWrapRef.current) tableWrapRef.current.scrollTop = 0; };

  // Attribution groupée de CSM (dev 16/11/2026), sous n'importe quel filtre : appui long sur un client = mode
  // sélection (ligne bleue) ; un clic coche ou décoche ; le panneau des CSM entre à droite de l'étiquette ; « Attribuer »
  // enregistre chaque client comme la fiche (PATCH board-tracking, csm_user_id). Rien de nouveau côté serveur.
  const pickAvailable = pickModeAvailable(canAssignCsm && !readOnly);
  const pickChoices = useMemo(() => assignableCsms(csmList), [csmList]);
  const [picked, setPicked] = useState([]);          // numéros de client sélectionnés
  const [pickCsm, setPickCsm] = useState(null);      // CSM choisi
  const [pickPhase, setPickPhase] = useState("idle"); // idle | saving | done | leaving
  const [pickOk, setPickOk] = useState([]);          // clients enregistrés pendant la confirmation
  const [pickFailed, setPickFailed] = useState([]);  // clients restés en échec
  const pickPhaseRef = useRef("idle");
  const setPhase = (v) => { pickPhaseRef.current = v; setPickPhase(v); };
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const togglePick = useCallback((numero) => {
    if (pickPhaseRef.current !== "idle") return;
    setPicked((p) => (p.includes(numero) ? p.filter((x) => x !== numero) : [...p, numero]));
    setPickFailed((f) => f.filter((x) => x !== numero));
  }, []);
  const cancelPick = useCallback(() => {
    if (pickPhaseRef.current !== "idle") return;
    setPicked([]); setPickCsm(null); setPickFailed([]);
  }, []);
  // Sortie du mode : plus de sélection, droit d'attribuer retiré, client masqué par la recherche ou CSM devenu indisponible.
  useEffect(() => { if (!pickAvailable) cancelPick(); }, [pickAvailable, cancelPick]);
  useEffect(() => {
    if (pickPhaseRef.current !== "idle") return;
    const visible = new Set(filtered.map((r) => r.numero_client));
    setPicked((p) => (p.every((n) => visible.has(n)) ? p : p.filter((n) => visible.has(n))));
  }, [filtered]);
  useEffect(() => { if (picked.length === 0 && pickPhase === "idle") setPickCsm(null); }, [picked.length, pickPhase]);
  useEffect(() => { if (pickCsm && !pickChoices.some((c) => c.id === pickCsm)) setPickCsm(null); }, [pickChoices, pickCsm]);
  useEffect(() => {
    if (!picked.length) return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !e.defaultPrevented) cancelPick(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picked.length, cancelPick]);
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const [pickDone, setPickDone] = useState(0);
  const assignPicked = async () => {
    const ids = picked, csmId = pickCsm;
    if (!csmId || !ids.length || pickPhaseRef.current !== "idle" || isBoardReadOnly()) return;
    setPhase("saving"); setPickFailed([]);
    mutSeq.current += 1;   // une lecture partie avant l'attribution n'écrase pas le résultat
    const { ok, failed } = await assignInBatches(
      (numero, id) => apiClient.patch("/api/v1/optilex/board-tracking", { numero_client: numero, csm_user_id: id }), ids, csmId);
    mutSeq.current += 1;
    if (failed.length) {
      console.error("bulk csm assignment failed", failed);
      const first = failed[0].error;
      flagSaveError(first?.status >= 400 && first.status < 500 && typeof first?.data?.detail === "string" ? first
        : { status: 400, data: { detail: `${failed.length} client${failed.length > 1 ? "s" : ""} n’${failed.length > 1 ? "ont" : "a"} pas pu être attribué${failed.length > 1 ? "s" : ""}. Rien n’a changé pour ${failed.length > 1 ? "eux" : "lui"} : réessayez.` } });
      setPickFailed(failed.map((f) => f.numero));
    }
    if (ok.length) {
      setPickOk(ok); setPickDone(ok.length); setPhase("done");
      await pause(reduceMotion ? 250 : 800);                       // la confirmation se lit avant que les lignes partent
      setPhase("leaving");
      await pause(reduceMotion ? 0 : 220);
      setRows((prev) => prev.map((r) => (ok.includes(r.numero_client) ? { ...r, csm_user_id: csmId } : r)));
      setPicked((p) => p.filter((n) => !ok.includes(n)));
      setPickOk([]);
    }
    setPhase("idle");
    if (!failed.length) setPickCsm(null);
  };
  const pickOf = (r) => {
    if (!pickAvailable || !isPickable(r)) return "";
    const n = r.numero_client;
    if (!pickedSet.has(n)) return "can";
    if (pickPhase === "saving") return "saving";
    // La ligne ne s'efface que si, une fois attribuée, elle sort de la vue (ex. « Sans CSM ») ; sinon elle reste.
    if (pickOk.includes(n)) return pickPhase === "leaving" && !matchesCsm({ ...r, csm_user_id: pickCsm }, csmSel, csmById) ? "leaving" : "done";
    return pickFailed.includes(n) ? "failed" : "on";
  };

  // Entrée SEEN-KEYS : seules les lignes jamais affichées s'animent. Au changement de vue, la glissade porte
  // toute la liste : ses lignes sont marquées vues d'emblée (pas de cascade en plus). Les lignes révélées par la
  // recherche (backspace) entrent proprement SANS faire clignoter celles déjà en place. Le polling ne rejoue rien.
  const seenRows = useRef(new Set());
  const prevViewRef = useRef(viewKey);
  if (prevViewRef.current !== viewKey) { seenRows.current = new Set(filtered.map(rowKey)); prevViewRef.current = viewKey; }
  const newIdxByKey = new Map();
  { let ni = 0; for (const r of filtered) { const k = rowKey(r); if (!seenRows.current.has(k)) newIdxByKey.set(k, ni++); } }
  useEffect(() => { for (const r of filtered) seenRows.current.add(rowKey(r)); }, [filtered]);

  // Onglet primaire -> vide le multi-filtre ; cocher une catégorie -> vide l'onglet primaire.
  // Sélection MULTIPLE (demande Vincent 2026-08-26) : l'onglet actif et les
  // catégories cochées se CUMULENT (union des états). « Tous » = clients actuels
  // et anciens ; les autres familles de filtres (météo, programmes,
  // onboarding, date, recherche) restent en ET par-dessus.
  const pickTab = (t) => {
    setSortCol(null);
    navTo(PRIMARY_TABS.indexOf(t));
    // « Tous » réinitialise ; sinon l'onglet se COCHE/DÉCOCHE et se cumule avec
    // les autres (Vincent doit pouvoir voir résiliation + rétractation +
    // liquidation ensemble). `etatFilter` ne sert plus qu'au tri par défaut :
    // il ne vaut un onglet que si la sélection est unique.
    if (t === "Tous") { setMultiFilter([]); setEtatFilter("Tous"); return; }
    const next = multiFilter.includes(t) ? multiFilter.filter((c) => c !== t) : [...multiFilter, t];
    setMultiFilter(next);
    setEtatFilter(next.length === 1 ? next[0] : "Tous");
  };
  const toggleCat = (cat) => {
    setSortCol(null);
    navTo(PRIMARY_TABS.length);
    setMultiFilter((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };
  // Export CSV de la vue filtrée courante (onglet + filtres + date + recherche).
  // Le nom de fichier reflète le filtre actif (ex. resiliation, en_cours_de_resiliation).
  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const label = multiFilter.length ? multiFilter.join("_") : (etatFilter !== "Tous" ? etatFilter : "board");
    exportRowsToCsv(filtered, label);
  };

  // Filtres posés hors des onglets d'état, rappelés sous la barre et retirables un par un.
  const activeTags = [
    ...multiFilter.filter((c) => !PRIMARY_TABS.includes(c)).map((c) => {
      const alert = ALERT_FILTERS.find((a) => a.cat === c && a.cat !== "Pause");
      return { key: `etat-${c}`, group: alert ? "Alerte" : "État", label: alert ? alert.label : c, clear: () => toggleCat(c) };
    }),
    ...meteoFilter.map((b) => ({ key: `meteo-${b}`, group: "Météo", label: b === REPECHE_FILTER ? "Repêchés" : b === "none" ? "Non noté" : WEATHER[b].label, clear: () => setMeteoFilter((p) => p.filter((x) => x !== b)) })),
    ...(sigRange.from || sigRange.to ? [{ key: "date", group: dateTarget === "onboarding" ? "Onboarding" : "Signature", label: sigRangeLabel(sigRange.from, sigRange.to), clear: () => setSigRange({ from: "", to: "" }) }] : []),
    ...onboardingSel.map((k) => ({ key: `onb-${k}`, group: "Onboarding", label: ONBOARDING_TAGS[k] || k, clear: () => setOnboardingSel((p) => p.filter((x) => x !== k)) })),
    ...programmeSel.map((k) => ({ key: `prog-${k}`, group: "Programme", label: CS_FILTERS.find((f) => f.key === k)?.tag || k, clear: () => setProgrammeSel((p) => p.filter((x) => x !== k)) })),
    ...depSel.map((k) => ({ key: `dep-${k}`, group: "Département", label: k === "none" ? "Non renseigné" : departementLabel(k), clear: () => setDepSel((p) => p.filter((x) => x !== k)) })),
    ...sectorSel.map((k) => ({ key: `sect-${k}`, group: "Secteur", label: k === "none" ? "Non renseigné" : secteurLabel(k), clear: () => setSectorSel((p) => p.filter((x) => x !== k)) })),
    ...csmSel.map((k) => ({ key: `csm-${k}`, group: "CSM", label: csmTagLabel(k, csmById), clear: () => setCsmSel((p) => p.filter((x) => x !== k)) })),
    ...(q ? [{ key: "q", group: "Recherche", label: `« ${q} »`, clear: () => setQ("") }] : []),
  ];
  // Compteur à volets (dev 10/11/2026) : par défaut (onglet Signé, aucun filtre), les onboardings restants ; dès
  // qu'un autre onglet ou un filtre est choisi, le nom de ce filtre et le nombre de clients affichés.
  const tabsOn = multiFilter.length ? multiFilter : [etatFilter];
  const tagText = (t) => (t.group === "Onboarding" ? `Onboarding ${t.label.toLowerCase()}`
    : t.group === "Recherche" ? `Recherche ${t.label}`
    : t.group === "Signature" || t.group === "Onboarding date" ? `${t.group} ${t.label}` : t.label);
  const isDefaultView = activeTags.length === 0 && tabsOn.length === 1 && tabsOn[0] === "Signé";
  const counter = isDefaultView
    ? { label: "Onboardings restants", value: onboardingsLeft,
        title: "Onboardings pas encore réalisés dans la vue affichée : à venir + à confirmer + à faire + no show du menu Onboarding" }
    : (() => {
        const label = activeTags.length ? activeTags.map(tagText).join(" · ") : tabsOn.map(tabLabel).join(" · ");
        return { label, value: filtered.length, title: `${label} : ${filtered.length} client${filtered.length > 1 ? "s" : ""} affiché${filtered.length > 1 ? "s" : ""}` };
      })();
  // « Tout effacer » retire ces filtres et garde les onglets d'état choisis.
  const clearRefinements = () => {
    setSortCol(null);
    navTo(0);
    setMultiFilter((p) => p.filter((c) => PRIMARY_TABS.includes(c)));
    setMeteoFilter([]);
    setSigRange({ from: "", to: "" });
    setOnboardingSel([]);
    setProgrammeSel([]);
    setDepSel([]);
    setSectorSel([]);
    setCsmSel([]);
    setQ("");
  };

  // En-tête léger (le filet du bas est une ombre : une bordure ne suit pas un en-tête collant) ; sa hauteur
  // fixe est celle que l'ascenseur saute (.ob-table-wrap).
  const th = { textAlign: "left", padding: "0 14px", height: 40, boxSizing: "border-box", fontSize: 13, fontWeight: 500, color: "var(--o-ink-2)", whiteSpace: "nowrap", position: "sticky", top: 0, background: CARD, boxShadow: "inset 0 -1px 0 var(--o-line-soft)", zIndex: 1 };
  const thIn = { display: "inline-flex", alignItems: "center", gap: 7 };
  const thIc = { size: 14, color: "var(--o-icon)", strokeWidth: 1.75, "aria-hidden": true };
  const td = ROW_TD;

  return (
    <BoardExitActContext.Provider value={canActExit}>
    <div style={{ minHeight: embed ? "auto" : "100vh", background: embed ? "transparent" : BG, padding: embed ? "10px 24px 28px" : "24px 28px", fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", fontFeatureSettings: "'cv11','ss01'", color: TEXT }} className="ob-root">
      <style>{CSM_CSS}</style>
      <style>{BULK_CSS}</style>
      <style>{`
        .ob-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:14px;min-height:40px}
        .ob-views{margin:0 0 18px}
        .ob-alert-chip .ob-chip-ic{color:var(--al-ink)}
        .ob-alert-chip.is-on{background:var(--al-tile);border-color:transparent;color:var(--al-ink)}
        .ob-alert-chip.is-on .ob-n{color:var(--al-ink)}
        .al{overflow:visible}
        .al-bang,.al-z{transform-box:fill-box;transform-origin:center bottom}
        .ob-alert-chip:hover .al-bang{animation:obAlBang .6s cubic-bezier(.36,.07,.19,.97)}
        @keyframes obAlBang{0%,100%{transform:none}25%{transform:rotate(-14deg)}55%{transform:rotate(10deg)}80%{transform:rotate(-5deg)}}
        .ob-alert-chip:hover .al-z{animation:obAlZ .8s ease-in-out}
        @keyframes obAlZ{0%,100%{transform:none;opacity:1}50%{transform:translate(1px,-2px) scale(1.15);opacity:.5}}
        /* Agenda du client (même mise en page que les autres fenêtres de la fiche). */
        .ag-modal{position:relative;display:flex;flex-direction:column;width:min(680px,100%);max-height:86vh;overflow:hidden;border-radius:22px;background:${CARD};box-shadow:0 24px 70px rgba(28,27,25,.14),0 2px 6px rgba(43,41,39,.042)}
        .ag-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 22px 16px 26px;border-bottom:1px solid var(--o-line-soft)}
        .ag-head h3{margin:0;font-size:17px;font-weight:500;letter-spacing:-.01em;color:${NAVY}}
        .ag-head p{margin:2px 0 0;font-size:12.5px;color:${MUTED};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ag-close{display:grid;place-items:center;width:32px;height:32px;border:0;background:transparent;padding:0;color:${MUTED};cursor:pointer}
        .ag-close svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ag-close:hover{color:${NAVY}}
        .ag-close:hover svg{transform:rotate(90deg)}
        .ag-body{overflow-y:auto;padding:16px 18px 18px;background:var(--o-fill)}
        .ag-day{font-size:13px;text-transform:capitalize}
        .ag-list{display:flex;flex-direction:column;gap:6px}
        .ag-item{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 12px 6px 6px;border:1px solid var(--o-line-soft);border-radius:14px;background:var(--o-fill);animation:obAgIn .4s cubic-bezier(.16,1,.3,1) backwards;animation-delay:calc(.15s + var(--ag-i) * .04s);transition:border-color .15s,background .15s}
        .ag-item:hover{border-color:var(--o-line-soft);background:var(--o-card)}
        @keyframes obAgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
        .ag-time{display:grid;place-items:center;flex-shrink:0;width:58px;height:40px;border-radius:10px;background:var(--o-fill);font-size:13.5px;font-weight:500;font-variant-numeric:tabular-nums;color:${NAVY}}
        .ag-bar{flex-shrink:0;width:3px;align-self:stretch;margin:4px 0;border-radius:2px;background:var(--ag-tone)}
        .ag-tx{display:flex;flex-direction:column;gap:1px;flex:1;min-width:0}
        .ag-tx strong{font-size:13.5px;font-weight:500;color:${NAVY};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ag-tx small{font-size:12px;color:${MUTED};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ag-item.is-cancelled .ag-time,.ag-item.is-cancelled .ag-tx strong{color:var(--o-icon)}
        .ag-item.is-cancelled .ag-tx strong{text-decoration:line-through}
        .ob-contact{gap:8px}
        /* Menus longs (Département, Secteur) : recherche en tête. */
        .ob-menu-find{box-sizing:border-box;width:calc(100% - 12px);margin:0 6px 6px;padding:8px 10px;border:1px solid var(--o-line-soft);border-radius:9px;font:inherit;font-size:12.5px;color:${TEXT};outline:0}
        .ob-menu-find:focus{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        /* Secteur corrigé à la main dans la fiche. */
        .ob-sector-pick{position:relative;display:inline-flex;min-width:0}
        .ob-sector-btn{display:inline-flex;align-items:center;min-width:0;margin:-4px -8px;padding:4px 8px;border:0;border-radius:8px;background:transparent;font:inherit;color:inherit;cursor:pointer;text-align:left}
        .ob-sector-btn:hover{background:var(--o-hover)}
        .ob-sector-pop{position:absolute;top:calc(100% + 8px);left:-8px;z-index:40;width:280px;padding:8px;border:1px solid var(--o-line-soft);border-radius:16px;background:${CARD};box-shadow:0 14px 34px rgba(28,27,25,.10),0 2px 6px rgba(28,27,25,.04)}
        .ob-sector-pop input{box-sizing:border-box;width:100%;margin-bottom:6px;padding:8px 10px;border:1px solid var(--o-line-soft);border-radius:9px;font:inherit;font-size:12.5px;color:${TEXT};outline:0}
        .ob-sector-pop input:focus{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .ob-sector-list{max-height:260px;overflow-y:auto}
        .ob-sector-list button{display:flex;align-items:center;gap:9px;width:100%;padding:7px 8px;border:0;border-radius:7px;background:transparent;font:inherit;font-size:12.5px;font-weight:500;color:${TEXT};text-align:left;cursor:pointer}
        .ob-sector-list button:hover,.ob-sector-list button.is-on{background:var(--o-hover)}
        /* Témoignage : petite fenêtre « un mot pour Morgane ». */
        .tm-anchor{position:relative;display:inline-flex}
        .tm-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:40;width:330px;padding:16px;border:1px solid var(--o-line-soft);border-radius:20px;background:${CARD};box-shadow:0 14px 34px rgba(28,27,25,.10),0 2px 6px rgba(28,27,25,.04);transform-origin:top right;font-weight:500}
        .tm-head{display:flex;align-items:flex-start;gap:10px;margin-bottom:10px}
        .tm-head>div{display:flex;flex-direction:column;gap:2px}
        .tm-head strong{font-size:13.5px;font-weight:500;color:${NAVY}}
        .tm-head small{font-size:12px;line-height:1.45;color:var(--o-ink-3)}
        .tm-ic{display:grid;place-items:center;flex-shrink:0;width:34px;height:34px;border-radius:10px;background:light-dark(#fde9da, var(--o-peach-bg-d));color:light-dark(#c2500e, var(--o-peach-d))}
        .tm-pop textarea{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid var(--o-line-soft);border-radius:12px;font:inherit;font-size:13px;line-height:1.5;color:${TEXT};resize:vertical;outline:0;transition:border-color .15s,box-shadow .15s}
        .tm-pop textarea:focus{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .tm-error{margin:8px 0 0;font-size:12px;color:light-dark(#c5221f, var(--o-red-d))}
        .tm-actions{display:flex;justify-content:flex-end;gap:6px;margin-top:10px}
        .tm-ghost,.tm-go{flex-shrink:0;white-space:nowrap}
        .tm-ghost{height:32px;padding:0 12px;border:1px solid var(--o-line-soft);border-radius:9px;background:${CARD};font:inherit;font-size:12.5px;font-weight:500;color:${TEXT};cursor:pointer}
        .tm-go{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 13px;border:0;border-radius:9px;background:var(--o-solid);font:inherit;font-size:12.5px;font-weight:500;color:#fff;cursor:pointer}
        .tm-go svg{transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
        .tm-go:hover:not(:disabled) svg{transform:translate(2px,-2px) rotate(-6deg)}
        .tm-go:disabled{opacity:.6;cursor:progress}
        /* Une petite fenêtre ouverte dans un bloc de la fiche passe au-dessus des blocs qui suivent. */
        .ob-dp-block:has(.bcl-pop,.ocv-pop,.br-pal,.ob-menu-pop,.tm-pop){position:relative;z-index:30}
        .ob-prop:has(.tm-pop){position:relative;z-index:31}
        .ob-prop:has(.bcl-pop){position:relative;z-index:31}
        .ob-contact .bcl-more{opacity:.0;transition:opacity .15s,border-color .15s,color .15s}
        .ob-prop:hover .ob-contact .bcl-more,.ob-contact .bcl-more[aria-expanded="true"],.ob-contact .bcl-more:focus-visible{opacity:1}
        @media (hover:none){.ob-contact .bcl-more{opacity:1}}
        .ob-exp{display:inline-flex;align-items:center;gap:5px;padding:2px 9px 2px 6px;border-radius:999px;background:light-dark(#ffe2dc, var(--o-red-bg-d));color:light-dark(#bf4436, var(--o-red-d));font-size:12px;font-weight:500}
        .ob-dp-convention{margin-bottom:18px}
        @keyframes obMenuIn{from{opacity:0;transform:scale(0.96)}to{opacity:1;transform:none}}
        @keyframes obRowIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
        @keyframes obFadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
        @keyframes obShimmer{from{background-position:200% 0}to{background-position:-200% 0}}
        .ob-sk{background:linear-gradient(90deg,var(--o-fill) 25%,var(--o-hover) 50%,var(--o-fill) 75%);background-size:200% 100%;animation:obShimmer 1.4s ease-in-out infinite;display:inline-block;flex-shrink:0}
        .ob-chev{display:inline-flex;color:var(--o-faint);transition:transform .18s ease,color .18s ease}
        tr:hover .ob-chev{transform:translateX(3px);color:var(--o-ink)}
        .ob-sec{animation:obFadeUp .32s cubic-bezier(0.16,1,0.3,1) both}
        /* Fiche client (dev 10/11/2026) : le gabarit de la fiche Finance. Carte blanche flottante à dix pixels du
           bord, en-tête (qui, où il en est, trois repères), propriétés en lignes fines, onglets qui restent collés. */
        .ob-detail-panel{position:fixed;top:10px;right:10px;z-index:9999;display:flex;flex-direction:column;width:clamp(600px,42vw,720px);max-width:calc(100vw - 20px);height:calc(100dvh - 20px);overflow:hidden;border:1px solid var(--o-line-soft);border-radius:22px;background:${CARD};box-shadow:0 0 0 5px light-dark(rgba(255,255,255,.5), rgba(255,255,255,.05)),-24px 0 60px rgba(43,41,39,.13),0 10px 30px rgba(43,41,39,.08);font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;transition:width .34s cubic-bezier(.22,1,.36,1),height .34s cubic-bezier(.22,1,.36,1),top .34s cubic-bezier(.22,1,.36,1),right .34s cubic-bezier(.22,1,.36,1),border-radius .34s cubic-bezier(.22,1,.36,1)}
        .ob-detail-panel.is-full{top:0;right:0;width:100vw;max-width:100vw;height:100dvh;border-color:transparent;border-radius:0;box-shadow:none}
        @media (max-width:680px){.ob-detail-panel{top:0;right:0;width:100vw;max-width:100vw;height:100dvh;border-color:transparent;border-radius:0}}
        @media (prefers-reduced-motion:reduce){.ob-detail-panel{transition:none}}
        .ob-dp-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain}
        .ob-dp-scroll::-webkit-scrollbar{width:12px;height:12px}
        .ob-dp-scroll::-webkit-scrollbar-track{background:transparent;margin:16px 0}
        .ob-dp-scroll::-webkit-scrollbar-thumb{background-color:var(--o-line-soft);border:4px solid transparent;border-radius:999px;background-clip:padding-box}
        .ob-dp-scroll:hover::-webkit-scrollbar-thumb{background-color:var(--o-line-strong)}
        .ob-dp-scroll::-webkit-scrollbar-thumb:hover{background-color:var(--o-icon)}
        @supports not selector(::-webkit-scrollbar){.ob-dp-scroll{scrollbar-width:thin;scrollbar-color:var(--o-line-strong) transparent}}
        /* Croix ronde posée sur le voile, à gauche du panneau ; dans le panneau en petit écran, dans l'en-tête en plein écran. */
        .ob-dp-close{position:fixed;top:24px;right:calc(clamp(600px,42vw,720px) + 22px);z-index:9999;display:grid;place-items:center;width:38px;height:38px;padding:0;border:1px solid var(--o-line-soft);border-radius:50%;background:${CARD};color:var(--o-ink-2);box-shadow:0 8px 22px rgba(43,41,39,.16),0 1px 3px rgba(43,41,39,.08);cursor:pointer;transition:color .15s ease,box-shadow .2s ease}
        .ob-dp-close:hover{color:${NAVY};box-shadow:0 10px 28px rgba(43,41,39,.22),0 1px 3px rgba(43,41,39,.1)}
        .ob-dp-close.is-hidden{display:none}
        .ob-dp-close svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-dp-close:hover svg{transform:rotate(90deg)}
        @media (max-width:680px){.ob-dp-close{top:12px;right:12px;z-index:10000;width:34px;height:34px}}
        /* En-tête : pastille ronde, nom, société, étiquettes, puis trois repères en tuiles. */
        .ob-fh{margin-bottom:24px}
        .ob-fh-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
        .ob-fh-id{display:flex;align-items:center;gap:14px;min-width:0}
        /* Nom sur une ligne, coupé avant de passer à la ligne (dev 08/12/2026 : « le cut avant pour que ce soit plus esthétique ») ; le nom entier au survol. */
        .ob-fh-name{margin:0;font-size:22px;font-weight:500;line-height:1.25;letter-spacing:-.02em;color:${TEXT};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ob-fh-sub{margin-top:2px;font-size:13.5px;color:${MUTED};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ob-fh-actions{display:flex;align-items:flex-start;gap:6px;flex-shrink:0}
        .ob-fh-stack{display:flex;flex-direction:column;align-items:stretch;gap:6px}
        /* Les deux boutons de l'en-tête, plus petits (dev 08/12/2026) : 30 px de haut, texte 12 px, icônes 14 px. */
        .ob-fh-stack .brm-btn{justify-content:flex-start;width:100%;height:30px;padding:0 10px 0 8px;gap:6px;border-radius:9px;font-size:12px}
        .ob-fh-stack .brm-btn-ic svg{width:14px;height:14px}
        .ob-fh-go{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px 0 8px;border:0;border-radius:9px;background:var(--o-solid);color:#fff;font:500 12px/1 'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 4px 12px rgba(43,41,39,.12);transition:background .15s}
        .ob-fh-go:hover{background:var(--o-solid)}
        .ob-fh-go:focus-visible{outline:2px solid var(--o-ink);outline-offset:2px}
        .ob-fh-go-ic{flex-shrink:0}
        @media (hover:hover) and (pointer:fine){.ob-fh-go:hover .ob-fh-go-ic{animation:obLift .9s cubic-bezier(.45,0,.55,1)}}
        @media (prefers-reduced-motion:reduce){.ob-fh-go:hover .ob-fh-go-ic{animation:none}}
        .ob-fh-ring{display:grid;place-items:center;width:34px;height:34px;padding:0;border:1px solid var(--o-line-soft);border-radius:50%;background:${CARD};color:${MUTED};box-shadow:0 1px 2px rgba(43,41,39,.06);cursor:pointer;transition:color .15s,border-color .15s,transform .15s}
        .ob-fh-ring:hover{color:${NAVY};border-color:var(--o-line-strong)}
        .ob-fh-ring:active{transform:scale(.9)}
        .ob-fh-ring svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-fh-ring:hover svg{transform:scale(1.14)}
        .ob-fh-ring.is-close:hover svg{transform:rotate(90deg)}
        .ob-fh-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:14px}
        .ob-fh-chip{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 9px;border:1px solid var(--o-line-soft);border-radius:7px;background:var(--o-fill);color:var(--o-ink-2);font-size:12.5px;font-weight:500;white-space:nowrap}
        .ob-fh-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:16px}
        .ob-fh-tile{display:flex;flex-direction:column;gap:6px;min-width:0;padding:14px 14px 13px;border:1px solid ${BORDER};border-radius:16px;background:${CARD};transition:border-color .18s,box-shadow .18s}
        .ob-fh-tile:hover{border-color:var(--o-line-soft);box-shadow:0 6px 18px rgba(43,41,39,.07)}
        .ob-fh-tile-k{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;color:${MUTED}}
        .ob-fh-tile-k svg{flex-shrink:0;width:17px;height:17px;color:var(--o-faint);transition:transform .32s cubic-bezier(.34,1.56,.64,1),color .18s}
        .ob-fh-tile:hover .ob-fh-tile-k svg{transform:translateY(-1px) scale(1.12);color:${NAVY}}
        .ob-fh-tile-v{font-size:20px;font-weight:500;line-height:1.2;letter-spacing:-.015em;color:${TEXT};font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ob-fh-tile-n{font-size:12px;color:${MUTED};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        @media (max-width:680px){.ob-fh-top{padding-right:40px}.ob-fh-actions{display:none}}
        @media (max-width:520px){.ob-fh-tiles{grid-template-columns:1fr}}
        .ob-sec-hint{margin:3px 0 0;font-size:12.5px;font-weight:400;line-height:1.45;color:${MUTED}}
        .ob-dp-close-sr{position:absolute;top:10px;right:12px;z-index:3;padding:6px 10px;border:0;border-radius:8px;background:var(--o-solid);color:#fff;font:inherit;font-size:12px;font-weight:500;cursor:pointer;opacity:0;pointer-events:none}
        .ob-dp-close-sr:focus-visible{opacity:1;pointer-events:auto;outline:2px solid var(--o-line-strong);outline-offset:2px}
        .ob-dp-body{--dp-x:28px;--dp-y:26px;padding:var(--dp-y) var(--dp-x) 56px}
        .ob-detail-panel.is-full .ob-dp-body{--dp-x:40px;--dp-y:34px;max-width:1240px;margin:0 auto;padding-bottom:72px}
        /* Plein écran large : la fiche à gauche, le suivi (onglets) à droite. */
        @media (min-width:1100px){
          .ob-detail-panel.is-full .ob-dp-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);column-gap:52px;align-items:start}
          .ob-detail-panel.is-full .ob-dp-side .ob-tabs{margin:-20px 0 24px;padding-left:0;padding-right:0}
        }
        .ob-dp-block{margin-bottom:24px}
        .ob-props{display:flex;flex-direction:column}
        .ob-props{gap:2px}
        .ob-props-group{display:flex;flex-direction:column;gap:2px}
        .ob-props-group+.ob-props-group{margin-top:12px;padding-top:12px;border-top:1px solid var(--o-line-soft)}
        .ob-props-title{padding:2px 0 6px;font-size:10.5px;font-weight:500;color:var(--o-icon);text-transform:uppercase;letter-spacing:.09em}
        .ob-prop{display:grid;grid-template-columns:152px minmax(0,1fr);align-items:center;column-gap:16px;min-height:40px;margin:0 -10px;padding:4px 10px;border-radius:10px;transition:background .15s}
        .ob-prop:hover{background:var(--o-hover)}
        .ob-prop-vline{display:flex;align-items:center;gap:4px;min-width:0}
        .ob-prop-vline>:first-child{min-width:0}
        /* Ligne qui peut grandir (dates d'effet sous l'état) : contenu en haut, mais marges égales en haut et en bas,
           pour que la zone de survol reste centrée sur une seule ligne (dev 29/10/2026). */
        .ob-prop.is-top{align-items:start;padding-top:8px;padding-bottom:8px}
        .ob-prop-k{display:flex;align-items:center;gap:9px;font-size:13px;font-weight:400;color:${MUTED};white-space:nowrap}
        .ob-prop.is-wrap .ob-prop-k{white-space:normal;line-height:1.25}
        .ob-prop-k>svg{flex-shrink:0;color:var(--o-faint);transition:transform .32s cubic-bezier(.34,1.56,.64,1),color .18s}
        .ob-prop:hover .ob-prop-k>svg{transform:translateY(-1px) scale(1.12);color:${NAVY}}
        .ob-prop-v{min-width:0;font-size:13.5px;font-weight:500;color:${TEXT};overflow-wrap:anywhere}
        .ob-pv-line{display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;max-width:100%}
        .ob-pv-sub{font-size:12px;font-weight:500;color:${MUTED}}
        .ob-pv-none{font-weight:500;color:var(--o-faint)}
        .ob-pv-more{margin-left:8px;padding:0;border:0;background:none;font:inherit;font-size:12px;font-weight:500;color:var(--o-ink-3);cursor:pointer;text-decoration:underline;text-underline-offset:2px}.ob-pv-more:hover{color:var(--o-ink)}
        .ob-pv-text{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ob-contract-line{display:flex;align-items:center;gap:12px;min-width:0}

        .ob-prop-edit{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;padding:4px 2px;color:${MUTED};font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;transition:color .16s}
        .ob-prop-edit svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-prop-edit:hover{color:${NAVY}}
        .ob-prop-edit:hover svg{transform:rotate(-12deg) translateY(-1px)}
        .ob-prog{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px 0 8px;border-radius:999px;border:1px solid ${BORDER};background:${CARD};color:var(--o-ink-2);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;transition:background .18s,border-color .18s,color .18s}
        .ob-prog:disabled{cursor:default}
        .ob-prog:not(:disabled):hover{border-color:var(--o-line-soft);color:var(--pg-ink)}
        .ob-prog.is-on{border-color:transparent;background:var(--pg-tile);color:var(--pg-ink)}
        .ob-prog-ic{display:grid;place-items:center;color:var(--o-icon);transition:color .18s}
        .ob-prog:not(:disabled):hover .ob-prog-ic,.ob-prog.is-on .ob-prog-ic{color:var(--pg-ink)}
        .ob-prog.is-on .ob-prog-ic{animation:obPgPop .5s cubic-bezier(.34,1.56,.64,1)}
        @keyframes obPgPop{0%{transform:scale(.5) rotate(-20deg)}60%{transform:scale(1.25) rotate(6deg)}100%{transform:none}}
        .pg{overflow:visible}
        .pg-wave{opacity:1;transform-box:fill-box;transform-origin:left center}
        .ob-prog:not(:disabled):hover .pg-wave-1{animation:obPgWave .9s ease-in-out}
        .ob-prog:not(:disabled):hover .pg-wave-2{animation:obPgWave .9s ease-in-out .12s}
        @keyframes obPgWave{0%,100%{opacity:1;transform:none}40%{opacity:.2;transform:scaleX(.6)}70%{opacity:1;transform:scaleX(1.12)}}
        .pg-shake{transform-box:fill-box;transform-origin:center}
        .ob-prog:not(:disabled):hover .pg-shake{animation:obPgShake .6s ease-in-out}
        @keyframes obPgShake{0%,100%{transform:none}25%{transform:translateY(-1.2px) rotate(-6deg)}50%{transform:translateY(.8px) rotate(4deg)}75%{transform:translateY(-.6px) rotate(-3deg)}}
        .pg-star{transform-box:fill-box;transform-origin:center}
        .ob-prog:not(:disabled):hover .pg-star{animation:obPgStar .7s cubic-bezier(.34,1.56,.64,1)}
        @keyframes obPgStar{0%{transform:none}50%{transform:scale(1.35) rotate(72deg)}100%{transform:rotate(144deg)}}
        .ob-tabs{position:sticky;top:calc(-1 * var(--dp-y));z-index:6;display:flex;gap:20px;margin:0 calc(-1 * var(--dp-x)) 20px;padding:calc(var(--dp-y) + 4px) var(--dp-x) 0;background:${CARD};border-bottom:1px solid ${BORDER};overflow-x:auto;scrollbar-width:none}
        .ob-detail-panel.is-full .ob-tabs{gap:28px;margin-bottom:24px}
        .ob-tabs::-webkit-scrollbar{display:none}
        .ob-tab{position:relative;display:inline-flex;align-items:center;gap:7px;border:0;background:transparent;padding:10px 0 12px;font:inherit;font-size:13.5px;font-weight:500;color:${MUTED};cursor:pointer;white-space:nowrap;transition:color .16s}
        .ob-tab:hover{color:var(--o-ink-2)}
        .ob-tab.is-on{color:${NAVY}}
        .ob-tab-n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--o-fill);color:var(--o-ink-2);font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;transition:background .16s,color .16s}
        .ob-tab.is-on .ob-tab-n{background:var(--o-solid);color:#fff}
        .ob-tab-line{position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:2px;background:${NAVY}}
        .ob-tabpanel{animation:obPanelIn .26s cubic-bezier(.16,1,.3,1) both}
        @keyframes obPanelIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        .ob-steps{border:1px solid ${BORDER};border-radius:12px;overflow:hidden}
        .ob-step{display:flex;align-items:center;gap:12px;padding:11px 14px}
        .ob-step+.ob-step{border-top:1px solid ${BORDER}}
        .ob-step-ic{flex-shrink:0;color:var(--o-faint)}
        .ob-step.is-done .ob-step-ic{color:${GREEN}}
        .ob-step-t{font-size:13px;font-weight:500;color:${MUTED}}
        .ob-step.is-done .ob-step-t{color:${NAVY}}
        .ob-step-s{margin-top:1px;font-size:11.5px;color:${MUTED}}
        .ob-step-r{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;color:var(--o-faint);white-space:nowrap}
        .ob-step.is-done .ob-step-r{color:${GREEN}}
        /* Passe « Onboardé » : se penche et brille au survol. */
        .ob-pass{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;vertical-align:middle;margin-left:10px;padding:3px 9px 3px 6px;border-radius:999px;background:light-dark(#e2f6ea, var(--o-green-bg-d));color:${GREEN};font-size:12px;font-weight:500;letter-spacing:0;cursor:default}
        .ob-pass.is-icon{margin-left:0;padding:0;background:transparent}
        .ob-pass-svg{display:block;overflow:visible;transition:transform .4s cubic-bezier(.34,1.56,.64,1)}
        .ob-pass:hover .ob-pass-svg,.ob-row:hover .ob-pass .ob-pass-svg{transform:rotate(-10deg) translateY(-1px) scale(1.1)}
        @keyframes obPassGlint{from{transform:rotate(24deg) translateX(0)}to{transform:rotate(24deg) translateX(34px)}}
        .ob-pass-glint{transform-box:view-box;transform-origin:10px 11px}
        .ob-pass:hover .ob-pass-glint,.ob-row:hover .ob-pass .ob-pass-glint{animation:obPassGlint .7s cubic-bezier(.4,0,.2,1)}
        /* Billet d'onboarding (v3, d'après la carte d'embarquement de la référence, dev 29/10/2026) : de → à en
           pointillés avec la fusée, grandes dates, bandeau bleu, lancements, grosses encoches (masque à la hauteur
           de la perforation, contour suivi par l'ombre du conteneur), souche et son code-barres pleine largeur. */
        .ob-tkw{margin-bottom:24px}
        .ob-tk{position:relative;border-radius:22px}
        .ob-tk-shape{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
        .ob-tk-top{position:relative;padding:20px 24px 22px}
        .ob-tk-line{display:flex;align-items:center;gap:7px;font-size:10px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--o-ink-3)}
        .ob-tk-o{flex-shrink:0;width:8px;height:8px;border:1.4px solid var(--o-line-strong);border-radius:50%}
        .ob-tk-o.is-full{background:var(--o-faint)}
        .ob-tk-dots{flex:1;height:0;border-top:1.6px dotted var(--o-icon)}
        .ob-tk-rocket{flex-shrink:0;display:block;color:${NAVY};transition:transform .4s cubic-bezier(.34,1.56,.64,1)}
        .ob-tk:hover .ob-tk-rocket{transform:translateX(4px)}
        .ob-tk-flame{transform-box:fill-box;transform-origin:100% 50%}
        .ob-tk:hover .ob-tk-flame{animation:obFlame .3s ease-in-out infinite alternate}
        @keyframes obFlame{from{transform:scaleX(.6)}to{transform:scaleX(1.25)}}
        .ob-tk.is-done .ob-tk-rocket{color:${GREEN}}
        .ob-tk-codes{display:grid;grid-template-columns:1fr auto 1fr;align-items:start;gap:12px;margin-top:10px}
        .ob-tk-codes>div{display:flex;flex-direction:column;min-width:0}
        .ob-tk-codes>div.is-right{align-items:flex-end;text-align:right}
        .ob-tk-code-big{font-size:34px;line-height:1.05;font-weight:500;letter-spacing:-.02em;color:${NAVY};white-space:nowrap}
        .ob-tk-city{margin-top:6px;font-size:12px;line-height:1.35;color:var(--o-ink-3)}
        .ob-tk-mid{display:flex;flex-direction:column;align-items:center;gap:6px;padding-top:4px}
        .ob-tk-dur{font-size:11px;font-weight:500;color:${TEXT};white-space:nowrap}
        .ob-tk-status{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;background:var(--o-solid);color:#fff;font-size:11px;font-weight:500;white-space:nowrap;cursor:default}
        .ob-tk-status svg{transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
        .ob-tk-status:hover svg{transform:rotate(-8deg) scale(1.14)}
        .ob-tk-flag{transform-box:fill-box;transform-origin:0 100%}
        @keyframes obFlag{0%,100%{transform:skewY(0)}50%{transform:skewY(-7deg)}}
        .ob-tk-status:hover .ob-tk-flag{animation:obFlag .55s ease-in-out 2}
        .ob-tk-status.is-warn{background:#c2500e}
        .ob-tk-status.is-done{background:${GREEN}}
        .ob-tk-status.is-idle{background:var(--o-faint)}
        .ob-tk-times{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
        .ob-tk-times>div{display:flex;flex-direction:column}
        .ob-tk-times>div.is-right{align-items:flex-end;text-align:right}
        .ob-tk-times strong{font-size:15px;font-weight:500;color:${NAVY}}
        .ob-tk-times span{margin-top:2px;font-size:11px;color:var(--o-ink-3)}
        .ob-tk-band{display:grid;grid-template-columns:1.3fr 1fr 1fr .9fr;gap:10px;margin-top:18px;padding:12px 16px;border-radius:12px;background:light-dark(#c9e0fa, var(--o-blue-bd-d))}
        .ob-tk.is-done .ob-tk-band{background:light-dark(#bfe3cd, var(--o-green-bd-d))}
        .ob-tk-band>div{display:flex;flex-direction:column;gap:3px;min-width:0}
        .ob-tk-band span{font-size:11px;font-weight:500;color:var(--o-ink-2)}
        .ob-tk-band strong{display:flex;align-items:center;gap:6px;min-height:22px;font-size:15px;font-weight:500;color:${NAVY};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ob-tk-band a{display:inline-flex;align-items:center;gap:3px;color:${NAVY};text-decoration:none}
        .ob-tk-band a svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-tk-band a:hover svg{transform:translate(1px,-1px) scale(1.1)}
        .ob-tk-band .ob-copy.has-text{font-size:15px;font-weight:500;color:${NAVY}}
        .ob-tk-band .ob-copy.has-text .ob-copy-ic{opacity:1;color:var(--o-ink-2)}
        .ob-tk-legs{margin-top:18px;border-top:1px solid var(--o-line-soft)}
        .ob-tk-leg{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;padding:10px 0}
        .ob-tk-leg+.ob-tk-leg{border-top:1px solid var(--o-line-soft)}
        .ob-tk-leg:last-child{padding-bottom:0}
        .ob-tk-legwhat{display:flex;flex-direction:column;gap:2px;min-width:0}
        .ob-tk-legwhat>span{font-size:11px;color:var(--o-ink-3)}
        .ob-tk-legwhat strong{display:flex;align-items:center;gap:5px;font-size:14px;font-weight:500;color:${NAVY};font-variant-numeric:tabular-nums;white-space:nowrap}
        .ob-tk-legwhat strong.is-none{font-weight:400;color:var(--o-ink-3)}
        .ob-tk-legact{display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:4px 16px;margin-left:auto}
        .ob-tk-legact .ob-tk-link{white-space:nowrap}
        .ob-tk-legact .ob-copy.has-text{gap:2px;color:var(--o-ink-2);white-space:nowrap}
        .ob-tk-legact .ob-copy.has-text .ob-copy-ic{opacity:1;margin-right:-2px}
        .ob-tk-legact .ob-copy.has-text:hover{color:${NAVY}}
        .ob-tk-legact .ob-copy:focus-visible,.ob-tk-legact .ob-tk-link:focus-visible{outline:2px solid var(--o-ink-2);outline-offset:3px;border-radius:4px}
        .ob-tk-link{border:0;background:transparent;padding:0;font:inherit;font-size:12px;font-weight:500;color:var(--o-ink-2);cursor:pointer}
        .ob-tk-link:hover{text-decoration:underline}
        .ob-tk-link.is-danger{color:light-dark(#c5221f, var(--o-red-d))}
        .ob-tk-stubwrap{position:relative;z-index:3;transform-origin:30% 0}
        .ob-tk-stubshape{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
        .ob-tk-perf{position:relative;height:0}
        .ob-tk-scissors{position:absolute;top:-12px;z-index:2;overflow:visible;filter:drop-shadow(0 2px 3px rgba(43,41,39,.175))}
        .ob-tk-cutline{position:absolute;left:30px;right:30px;top:-1px;height:2px;background:var(--o-solid);transform-origin:left center}
        .ob-tk-seal{display:block;width:96px;height:96px;margin:-6px auto -6px;pointer-events:none;mix-blend-mode:multiply}
        html.dark-mode .ob-tk-seal{mix-blend-mode:screen}
        .ob-seal{display:block;opacity:.9}
        .ob-tk-after{display:flex;align-items:center;flex-wrap:wrap;gap:12px 18px;margin:14px 6px 0}
        .ob-tk-after .ob-tk-link{display:inline-flex;align-items:center;gap:6px}
        .ob-tk-perf::after{content:"";position:absolute;left:30px;right:30px;top:-1px;border-top:2px dotted var(--o-line-strong)}
        .ob-tk-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin-top:12px}
        .ob-tk-stub{position:relative;padding:22px 24px 20px}
        .ob-tk-stubrow{display:flex;align-items:center;justify-content:space-between;gap:18px}
        .ob-tk-stubrow.is-solo{justify-content:flex-end}
        .ob-tk-stubact{display:flex;flex-direction:column;align-items:flex-start;gap:8px}
        .ob-tk-codebox{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;flex-shrink:1;min-width:0}
        .ob-tk-barcode{display:block;width:230px;max-width:100%;height:52px;color:var(--o-ink)}
        .ob-tk-num{font-size:10px;letter-spacing:.3em;color:var(--o-ink-3);font-variant-numeric:tabular-nums}
        .ob-tk-cta-ic{flex-shrink:0}
        @keyframes obLift{0%,100%{transform:none}40%{transform:translateY(-2px) rotate(-8deg)}75%{transform:translateY(.5px)}}
        .ob-tk-cta:hover .ob-tk-cta-ic{animation:obLift .9s cubic-bezier(.45,0,.55,1)}
        .ob-tk-cta{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border:0;border-radius:11px;background:var(--o-solid);color:#fff;font:inherit;font-size:13.5px;font-weight:500;cursor:pointer;box-shadow:0 6px 16px rgba(43,41,39,.126)}
        .ob-tk-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border:1px solid ${BORDER};border-radius:999px;background:${CARD};font:inherit;font-size:12px;font-weight:500;color:${NAVY};cursor:pointer;transition:border-color .15s}
        .ob-tk-chip:hover{border-color:var(--o-line-soft)}
        .ob-tk-chip:disabled{cursor:default;color:${MUTED};border-color:${BORDER}}
        .ob-tk-resched{display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 8px;border:1px solid ${BORDER};border-radius:999px;background:${CARD};font:inherit;font-size:12px;font-weight:500;color:${NAVY};cursor:pointer;transition:border-color .15s,background-color .15s,transform .15s}
        .ob-tk-resched svg{flex-shrink:0;color:var(--o-ink-2)}
        .ob-tk-resched-hand{transform-origin:16px 16px;transition:transform .7s cubic-bezier(.34,1.56,.64,1)}
        .ob-tk-resched:hover{border-color:var(--o-line-soft);background:var(--o-fill)}
        .ob-tk-resched:hover .ob-tk-resched-hand{transform:rotate(360deg)}
        .ob-tk-resched:active{transform:scale(.97)}
        .ob-tk-resched:focus-visible{outline:2px solid var(--o-ink-2);outline-offset:2px}
        @media (prefers-reduced-motion: reduce){.ob-tk-resched,.ob-tk-resched-hand{transition:none}.ob-tk-resched:hover .ob-tk-resched-hand{transform:none}}
        .ob-tk-manual{display:block;margin-top:14px;border:0;background:transparent;padding:0;font:inherit;font-size:12px;color:${MUTED};text-decoration:underline;cursor:pointer}
        .ob-tk-manualform{margin-top:12px;padding:12px;border:1px solid ${BORDER};border-radius:10px;background:${CARD};color:${TEXT}}
        .ob-tk-manualform label{display:block;font-size:12px;font-weight:500;color:${TEXT}}
        .ob-tk-manualform input{display:block;margin-top:6px;padding:7px 10px;border:1px solid ${BORDER};border-radius:8px;background:${CARD};font:inherit;font-size:13px;color:${TEXT}}
        .ob-dp-empty{padding:18px;border-radius:12px;border:1px dashed var(--o-line-soft);font-size:12.5px;line-height:1.5;color:${MUTED};text-align:center}
        /* Copie rapide : l'icône apparaît au survol de la ligne ; une bulle confirme. */
        .ob-copy{position:relative;display:inline-flex;align-items:center;gap:6px;flex-shrink:0;border:0;background:transparent;padding:0;font:inherit;color:var(--o-icon);cursor:pointer;transition:color .15s}
        .ob-copy-ic{display:grid;place-items:center;width:24px;height:24px;transition:transform .3s cubic-bezier(.34,1.56,.64,1),opacity .15s}
        .ob-copy:not(.has-text) .ob-copy-ic{opacity:0}
        .ob-prop:hover .ob-copy .ob-copy-ic,.ob-copy:focus-visible .ob-copy-ic,.ob-copy.is-done .ob-copy-ic{opacity:1}
        .ob-copy:hover{color:${NAVY}}
        .ob-copy:hover .ob-copy-ic{transform:translateY(-1px) scale(1.12)}
        .ob-copy.is-done,.ob-copy.is-done:hover{color:${GREEN}}
        .ob-copy.is-fail{color:light-dark(#c5221f, var(--o-red-d))}
        .ob-copy.has-text{color:${TEXT};font-size:12px;font-weight:500}
        .ob-copy.has-text .ob-copy-ic{width:18px;height:18px;opacity:0}
        .ob-copy.has-text:hover .ob-copy-ic,.ob-copy.has-text.is-done .ob-copy-ic{opacity:1}
        .ob-copy-tip{position:absolute;left:50%;bottom:calc(100% + 6px);z-index:5;padding:3px 8px;border-radius:6px;background:var(--o-solid);color:#fff;font-size:11px;font-weight:500;white-space:nowrap;pointer-events:none}
        @media (hover:none){.ob-copy .ob-copy-ic{opacity:1!important}}
        /* Fil d'échanges : zone de saisie avec sa barre, messages aérés, menu « ⋯ », réponses en fil. */
        .ob-composer{border:1px solid ${BORDER};border-radius:12px;background:${CARD};transition:border-color .16s,box-shadow .16s}
        .ob-composer:focus-within{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .ob-composer-ta{display:block;width:100%;min-height:58px;border:0;outline:0;resize:none;background:transparent;padding:12px 14px 8px;font:inherit;font-size:13.5px;line-height:1.55;color:${TEXT}}
        .ob-composer-ta::placeholder{color:var(--o-icon)}
        .ob-composer-bar{display:flex;align-items:center;gap:8px;padding:8px 10px 10px 12px;border-top:1px solid var(--o-line-soft)}
        .ob-composer-tool{display:grid;place-items:center;width:28px;height:28px;border:0;background:transparent;padding:0;color:${MUTED};font:inherit;font-size:16px;font-weight:500;cursor:pointer;transition:color .15s,transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-composer-tool:hover{color:${NAVY};transform:translateY(-1px) scale(1.15)}
        .ob-composer .wc-add-weather{padding:5px 10px 5px 8px;border:1px solid ${BORDER};border-radius:8px;background:${CARD};color:${TEXT};font-size:12px;font-weight:500}
        .ob-composer .wc-add-weather:hover{background:${CARD};border-color:var(--o-line-soft)}
        .ob-composer .wc-add-weather svg{width:16px;height:16px;color:light-dark(#c2500e, var(--o-peach-d));transition:transform .4s cubic-bezier(.34,1.56,.64,1)}
        .ob-composer .wc-add-weather:hover svg{transform:rotate(35deg) scale(1.12)}
        .ob-composer-hint{margin-left:auto;font-size:11px;color:var(--o-faint);white-space:nowrap}
        .ob-composer-send{padding:7px 16px;border:0;border-radius:9px;background:var(--o-solid);color:#fff;font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,transform .15s}
        .ob-composer-send:not(:disabled):active{transform:scale(.97)}
        .ob-composer-send:disabled{background:var(--o-fill);color:var(--o-icon);cursor:default}
        .ob-thread-notice{margin:10px 2px 0;font-size:12px;font-weight:500;color:${GREEN}}
        .ob-thread-error{margin:10px 2px 0;font-size:12px;color:light-dark(#c5221f, var(--o-red-d))}
        .ob-thread-error button{margin-left:6px;border:0;background:transparent;padding:0;font:inherit;font-weight:500;color:light-dark(#c5221f, var(--o-red-d));text-decoration:underline;cursor:pointer}
        .ob-thread-empty{margin:18px 2px;font-size:12.5px;color:${MUTED}}
        .ob-thread-more{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;margin-top:10px;padding:9px 0;border:1px solid ${BORDER};border-radius:10px;background:${CARD};font:inherit;font-size:12.5px;font-weight:500;color:${TEXT};cursor:pointer;transition:border-color .15s,background .15s}
        .ob-thread-more:hover{border-color:var(--o-line-soft);background:var(--o-fill)}
        .ob-thread-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:20px 0 4px}
        .ob-thread-count{font-size:12.5px;font-weight:500;color:${MUTED}}
        .ob-seg-mini{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:var(--o-hover)}
        .ob-seg-mini button{position:relative;border:0;background:transparent;padding:4px 11px;border-radius:7px;font:inherit;font-size:12px;font-weight:500;color:${MUTED};cursor:pointer;transition:color .15s}
        .ob-seg-mini button.is-on,.ob-seg-mini button:hover{color:${TEXT}}
        .ob-seg-mini button>span:last-child{position:relative;z-index:1}
        .ob-seg-mini-pill{position:absolute;inset:0;z-index:0;border-radius:7px;background:${CARD};box-shadow:0 1px 2px rgba(43,41,39,.084)}
        /* Échanges en cartes (réf. de carte de commentaire) : en-tête avatar · nom · ancienneté · ⋯, contenu aligné
           sur le nom, réponses reliées par un fil. Survol : la carte se pose un peu plus nettement. */
        .ob-thread{display:flex;flex-direction:column;gap:10px;margin-top:12px}
        .ob-xc{padding:14px 16px 12px;border:1px solid var(--o-line-soft);border-radius:18px;background:${CARD};box-shadow:0 1px 2px rgba(43,41,39,.021);transition:border-color .2s,box-shadow .2s}
        .ob-xc:hover{border-color:var(--o-line-soft);box-shadow:0 4px 14px rgba(43,41,39,.035)}
        .ob-xc-head{display:flex;align-items:center;gap:8px;min-height:30px}
        .ob-xc-head>:first-child{margin-right:2px}
        .ob-xc-author{font-size:13.5px;font-weight:500;color:${TEXT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ob-xc-author.is-small{font-size:12.5px}
        .ob-xc-time{min-width:0;font-size:12px;color:${MUTED};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ob-xc-head .ob-menu{margin-left:auto}
        .ob-xc-in{padding-left:40px}
        .ob-xc-text{margin-top:2px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13.5px;line-height:1.6;color:var(--o-ink-2)}
        .ob-xc-chip{display:inline-flex;align-items:center;gap:6px;margin:4px 0 6px;padding:3px 10px 3px 7px;border-radius:999px;font-size:12px;font-weight:500;white-space:nowrap}
        .ob-xc-chip .mi{transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
        .ob-xc:hover .ob-xc-chip .mi{transform:rotate(-8deg) scale(1.08)}
        .ob-xc-qual .wc-summary{margin:2px 0 0;border:0;border-radius:14px;background:var(--o-hover)}
        .ob-xc-qual .wc-summary>div{padding:10px 14px}
        .ob-xc-qual .wc-summary>div+div{border-top:1px solid var(--o-line-soft)}
        .ob-xc-qual .wc-summary dt{font-size:11px;color:${MUTED}}
        .ob-xc-foot{display:flex;align-items:flex-start;gap:10px;margin-top:10px}
        .ob-xc-foot .br{flex:1;margin-top:0}
        .ob-xc-foot .ob-xc-reply{height:28px;flex-shrink:0}
        .ob-xr .br{margin-top:8px}
        .ob-xr .br .br-add{display:none}
        .ob-xr-tools{display:flex;align-items:center;gap:2px;margin-left:auto}
        .ob-xr-tools .br-add{width:24px;height:24px;border:0;opacity:0;transition:opacity .15s,color .15s}
        .ob-xr:hover .ob-xr-tools .br-add,.ob-xr-tools .br-add[aria-expanded="true"]{opacity:1}
        @media (hover:none){.ob-xr-tools .br-add{opacity:1}}
        .ob-xr.is-fresh{animation:obFresh 1.8s cubic-bezier(.22,1,.36,1)}
        /* Message visé par une notification : un éclair, puis un trait qui reste (21/11/2026 : « pour vraiment voir celle sur laquelle venait la notification »). */
        .ob-xc.is-target,.ob-xr.is-target{scroll-margin:24px;animation:obTarget 2.8s cubic-bezier(.22,1,.36,1) .2s both}
        @keyframes obTarget{0%,40%{background:light-dark(#fbf1c2, var(--o-yellow-bg-d));border-color:light-dark(#e9d98a, var(--o-yellow-bd-d));box-shadow:0 0 0 4px rgba(233,217,138,.35),inset 0 0 0 0 #e9d98a}100%{box-shadow:0 0 0 0 rgba(233,217,138,0),inset 3px 0 0 0 #e9d98a}}
        @keyframes obFresh{0%{opacity:0;transform:translateY(-6px);background:light-dark(#fbf1c2, var(--o-yellow-bg-d))}18%{opacity:1;transform:none;background:light-dark(#fbf1c2, var(--o-yellow-bg-d))}100%{background:var(--o-fill)}}
        /* Réponse sous le message : une ligne de saisie avec son avatar et l'envoi en avion. */
        .ob-xi{overflow:hidden}
        .ob-xi-box{display:flex;align-items:flex-end;gap:8px;margin-top:10px;padding:6px 6px 6px 8px;border:1px solid var(--o-line-soft);border-radius:14px;background:${CARD};transition:border-color .15s,box-shadow .15s}
        .ob-xi-box:focus-within{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .ob-xi-box>:first-child{margin-bottom:4px}
        .ob-xi-box>:nth-child(2){flex:1;min-width:0}
        .ob-xi-ta{display:block;width:100%;box-sizing:border-box;min-height:30px;max-height:160px;padding:5px 2px;border:0;outline:0;resize:none;background:transparent;font:inherit;font-size:13.5px;line-height:1.5;color:${TEXT}}
        .ob-xi-send{display:grid;place-items:center;flex-shrink:0;width:30px;height:30px;border:0;border-radius:50%;background:var(--o-solid);color:#fff;cursor:pointer;transition:background .15s,opacity .15s}
        .ob-xi-send svg{transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
        .ob-xi-send:hover:not(:disabled) svg{transform:translate(2px,-2px) rotate(-8deg)}
        .ob-xi-send:disabled{opacity:.3;cursor:default}
        .ob-xc-reply[aria-expanded="true"]{color:${NAVY}}
        .ob-xc .br-add{opacity:0;transition:opacity .15s,color .15s,border-color .15s}
        .ob-xc:hover .br-add,.ob-xc:focus-within .br-add,.ob-xc .br-add[aria-expanded="true"]{opacity:1}
        @media (hover:none){.ob-xc .br-add{opacity:1}}
        .ob-composer.is-drag{border-color:var(--o-line-strong);background:var(--o-fill)}
        .ob-composer.is-internal{border-color:light-dark(#f8d4ba, var(--o-peach-bd-d));background:light-dark(#fffaf5, var(--o-peach-bg-d))}
        .ob-composer.is-sales{border-color:light-dark(#c9e0fa, var(--o-blue-bd-d));background:light-dark(#f8fbff, var(--o-blue-bg-d))}
        .ob-audience{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin:8px 2px 0}
        .ob-audience .ca-scope{margin:0;flex:1;min-width:180px}
        .ob-xc-reply{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;padding:2px 0;font:inherit;font-size:12.5px;font-weight:500;color:${MUTED};cursor:pointer;transition:color .15s}
        .ob-xc-reply svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-xc-reply:hover{color:${NAVY}}
        .ob-xc-reply:hover svg{transform:translateX(-2px) rotate(-8deg)}
        /* « Voir plus » : le texte s'arrête en fondu, s'ouvre en douceur. */
        .ob-clamp-in{overflow:hidden;transition:max-height .38s cubic-bezier(.22,1,.36,1)}
        .ob-clamp.is-clamped .ob-clamp-in{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 26px),transparent);mask-image:linear-gradient(180deg,#000 calc(100% - 26px),transparent)}
        .ob-clamp-more{display:inline-flex;align-items:center;gap:4px;margin-top:4px;border:0;background:transparent;padding:2px 0;font:inherit;font-size:12.5px;font-weight:500;color:${NAVY};cursor:pointer}
        .ob-clamp-more svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-clamp-more:hover svg{transform:translateY(1px)}
        .ob-clamp-more[aria-expanded="true"] svg{transform:rotate(180deg)}
        /* Avatars empilés et fil des réponses. */
        .ob-stack{display:inline-flex;flex-shrink:0}
        .ob-stack>span{display:block;margin-left:-7px;border-radius:50%;box-shadow:0 0 0 2px ${CARD}}
        .ob-stack>span:first-child{margin-left:0}
        .ob-xt{margin-top:12px;padding-top:12px;border-top:1px solid var(--o-line-soft)}
        .ob-xt-sum{display:flex;align-items:center;gap:10px;border:0;background:transparent;padding:0;font:inherit;font-size:12.5px;color:${MUTED};cursor:pointer;text-align:left}
        .ob-xt-sum b{font-weight:500;color:${TEXT}}
        .ob-xt-sum>svg{flex-shrink:0;transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-xt-sum[aria-expanded="true"]>svg{transform:rotate(180deg)}
        .ob-xt-sum:hover b{color:${NAVY}}
        .ob-xt-list{display:flex;flex-direction:column;gap:8px;padding:8px 0 0 30px;overflow:hidden}
        .ob-xr{position:relative;padding:10px 12px;border:1px solid var(--o-line-soft);border-radius:14px;background:var(--o-fill)}
        .ob-xr::before{content:"";position:absolute;left:-20px;top:-8px;width:14px;height:31px;border-left:1.5px solid var(--o-line-soft);border-bottom:1.5px solid var(--o-line-soft);border-bottom-left-radius:10px}
        .ob-xr:not(:last-child)::after{content:"";position:absolute;left:-20px;top:22px;bottom:-9px;border-left:1.5px solid var(--o-line-soft)}
        .ob-xr .ob-xc-head{min-height:24px}
        .ob-xr-in{padding-left:31px}
        .ob-dot{display:inline-block;flex-shrink:0;width:3px;height:3px;border-radius:50%;background:var(--o-line-strong)}
        .ob-msg-edit{margin-top:6px;border:1px solid ${BORDER};border-radius:10px;background:${CARD};transition:border-color .16s,box-shadow .16s}
        .ob-msg-edit:focus-within{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .ob-msg-edit .ob-composer-ta{min-height:0;padding:10px 12px 6px}
        .ob-msg-edit .ob-msg-panel-bar{padding:0 8px 8px}
        .ob-msg-panel{margin-top:10px;padding:12px;border:1px solid ${BORDER};border-radius:10px;background:var(--o-fill)}
        .ob-msg-panel-bar{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:8px}
        .ob-msg-confirm{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:8px;padding:8px 10px;border-radius:9px;background:light-dark(#fdf2f1, var(--o-red-bg-d));font-size:12.5px;font-weight:500;color:${TEXT}}
        .ob-msg-confirm>span{margin-right:auto}
        .ob-confirm{border:1px solid light-dark(#d6d4f6, var(--o-lilac-bd-d));background:light-dark(#f6f5fd, var(--o-lilac-bg-d));border-radius:14px;padding:12px 14px;margin-bottom:14px}
        .ob-confirm-title{font-size:13px;font-weight:500;color:light-dark(#4a3fc4, var(--o-lilac-d))}
        .ob-confirm-sub{font-size:12px;color:${MUTED};margin-top:2px}
        .ob-confirm-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}
        .ob-confirm-date{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:${TEXT}}
        .ob-confirm-date input{height:32px;box-sizing:border-box;padding:0 8px;border:1px solid var(--o-line-soft);border-radius:10px;background:${CARD};font:inherit;font-size:12.5px;color:${TEXT};outline:0;transition:border-color .15s,box-shadow .15s}
        .ob-confirm-date input:focus{border-color:var(--o-line-strong);box-shadow:0 0 0 3px rgba(43,41,39,.05)}
        .ob-confirm-btn{display:inline-flex;align-items:center;height:32px;box-sizing:border-box;padding:0 14px;border-radius:10px;transition:background .15s,border-color .15s,transform .15s cubic-bezier(.22,1,.36,1)}
        .ob-confirm-btn:active:not(:disabled){transform:scale(.97)}
        .ob-confirm-btn.ob-btn-ghost:hover:not(:disabled){border-color:var(--o-line-strong);background:var(--o-fill)}
        .ob-confirm-btn:focus-visible{outline:2px solid ${TEXT};outline-offset:2px}
        .ob-confirm-sep{width:1px;height:20px;margin:0 4px;background:light-dark(#d6d4f6, var(--o-lilac-bd-d))}
        .ob-confirm-error{margin-top:8px;padding:7px 10px;border-radius:10px;background:light-dark(#fde6e6, var(--o-red-bg-d));color:light-dark(#c5221f, var(--o-red-d));font-size:12px}
        @media (max-width:520px){.ob-confirm-sep{display:none}}
        .ob-btn-ghost{padding:6px 12px;border:1px solid ${BORDER};border-radius:8px;background:${CARD};color:${TEXT};font:inherit;font-size:12.5px;font-weight:500;cursor:pointer}
        .ob-btn-ghost:hover{border-color:var(--o-line-soft)}
        .ob-btn-danger{padding:6px 12px;border:0;border-radius:8px;background:#c5221f;color:#fff;font:inherit;font-size:12.5px;font-weight:500;cursor:pointer}
        .ob-btn-danger:disabled{opacity:.6;cursor:default}
        .ob-menu{position:relative;display:inline-flex}
        .ob-menu-btn{display:grid;place-items:center;width:28px;height:24px;border:0;background:transparent;padding:0;color:var(--o-icon);cursor:pointer;transition:color .15s}
        .ob-menu-btn svg{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-menu-btn:hover,.ob-menu-btn[aria-expanded="true"]{color:${NAVY}}
        .ob-menu-btn:hover svg{transform:scale(1.18)}
        .ob-menu-pop{position:absolute;right:0;top:calc(100% + 4px);z-index:20;min-width:200px;padding:5px;border:1px solid ${BORDER};border-radius:14px;background:${CARD};box-shadow:0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04);transform-origin:top right}
        .ob-menu-item{display:flex;align-items:center;gap:9px;width:100%;padding:8px 10px;border:0;border-radius:7px;background:transparent;font:inherit;font-size:12.5px;font-weight:500;color:${TEXT};text-align:left;cursor:pointer}
        .ob-menu-item svg{color:${MUTED}}
        .ob-menu-item:hover{background:var(--o-hover)}
        .ob-menu-item.is-danger,.ob-menu-item.is-danger svg{color:light-dark(#c5221f, var(--o-red-d))}
        .ob-menu-item.is-danger:hover{background:light-dark(#fde6e6, var(--o-red-bg-d))}
        /* Barre de filtres : une carte, une ligne par famille, un libellé par ligne. */
        .ob-filters{container-type:inline-size;background:${CARD};border:1px solid ${BORDER};border-radius:22px;padding:3px 18px;margin-bottom:14px}
        .ob-frow{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:8px 0}
        .ob-frows{border-top:1px solid var(--o-line-soft)}
        .ob-frow--alerts{border-top:1px solid var(--o-line-soft)}
        .ob-frows>.ob-frow+.ob-frow{border-top:1px solid var(--o-line-soft)}
        .ob-flabel{flex:0 0 56px;font-size:10.5px;font-weight:500;letter-spacing:.09em;text-transform:uppercase;color:var(--o-icon)}
        .ob-fgroup{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
        /* Météo et Affiner restent chacun sur leur ligne (dev 16/11/2026) : côte à côte, Affiner partait tout à droite. */
        .ob-n{font-size:11px;font-weight:500;color:${MUTED};font-variant-numeric:tabular-nums;transition:color .18s}
        /* États : contrôle segmenté, la pastille marine glisse d'un onglet à l'autre. */
        .ob-seg{display:inline-flex;align-items:center;flex-wrap:wrap;gap:2px;padding:3px;background:var(--o-fill);border-radius:12px}
        .ob-seg-btn{position:relative;border:0;background:transparent;border-radius:9px;padding:6px 12px;font:inherit;font-size:12.5px;font-weight:500;color:var(--o-ink-2);cursor:pointer;white-space:nowrap;transition:background .16s,color .18s}
        .ob-seg-btn:not(.is-on):hover{background:light-dark(rgba(255,255,255,.55), var(--o-hover))}
        .ob-seg-btn.is-on{color:var(--o-ink)}
        .ob-seg-btn.is-on .ob-n{color:var(--o-ink-3)}
        .ob-seg-pill{position:absolute;inset:0;background:var(--o-card);border-radius:9px;z-index:0;box-shadow:0 1px 2px rgba(43,41,39,.06),0 0 0 1px rgba(43,41,39,.04)}
        .ob-seg-txt{position:relative;z-index:1;display:flex;align-items:center;gap:7px}
        /* Icônes des onglets : rebond à l'activation, un geste propre à chacune au survol. */
        .ob-tab-ic{flex-shrink:0;margin-right:-1px;overflow:visible;transition:color .18s}
        .ob-tab-ic path,.ob-tab-ic rect{transition:fill .18s}
        .ob-seg-btn.is-on .ob-tab-ic{animation:obPop .45s cubic-bezier(.34,1.56,.64,1)}
        .ob-ti-l1,.ob-ti-l3{transition:transform .32s cubic-bezier(.34,1.56,.64,1)}
        .ob-seg-btn:hover .ob-ti-l1{transform:translateY(-2.2px)}
        .ob-seg-btn:hover .ob-ti-l3{transform:translateY(1.8px)}
        .ob-ti-check{stroke-dasharray:1}
        @keyframes obTiDraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
        .ob-seg-btn:hover .ob-ti-check{animation:obTiDraw .42s cubic-bezier(.65,0,.35,1)}
        .ob-ti-glass{transform-box:fill-box;transform-origin:center;transition:transform .6s cubic-bezier(.34,1.4,.64,1)}
        .ob-seg-btn:hover .ob-ti-glass{transform:rotate(180deg)}
        .ob-ti-x{stroke-dasharray:1}
        .ob-seg-btn:hover .ob-ti-x{animation:obTiDraw .24s cubic-bezier(.65,0,.35,1) backwards}
        .ob-seg-btn:hover .ob-ti-x2{animation-delay:.14s}
        @keyframes obTiOut{0%,100%{transform:none}45%{transform:translateX(-2.2px)}70%{transform:translateX(.6px)}}
        .ob-seg-btn:hover .ob-ti-arrow{animation:obTiOut .55s cubic-bezier(.34,1.3,.64,1)}
        @keyframes obTiStrike{0%,100%{transform:none}35%{transform:rotate(-16deg)}58%{transform:rotate(9deg)}74%{transform:rotate(4deg)}}
        .ob-ti-gavel{transform-box:view-box;transform-origin:4px 19.2px}
        .ob-seg-btn:hover .ob-ti-gavel{animation:obTiStrike .6s cubic-bezier(.34,1.3,.64,1)}
        /* Météo : puces à bascule, l'icône se redresse au survol. */
        .ob-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid ${BORDER};background:${CARD};color:${TEXT};font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .18s,border-color .18s,color .18s}
        .ob-chip:not(.is-on):hover{background:var(--o-hover);border-color:var(--o-line-soft)}
        .ob-chip-ic{display:inline-flex;transition:transform .32s cubic-bezier(.34,1.56,.64,1)}
        .ob-chip:hover .ob-chip-ic{transform:translateY(-1px) scale(1.14)}
        /* Clients repêchés (dev 17/11/2026) : l'encart de la fenêtre météo, la bouée qui arrive puis tangue au survol. */
        .ob-repeche{display:flex;align-items:center;gap:10px;margin:0 0 18px;padding:10px 14px;border:1px solid light-dark(#c3ebd3, var(--o-green-bd-d));border-radius:12px;background:light-dark(#e2f6ea, var(--o-green-bg-d));color:light-dark(#0b7a4b, var(--o-green-d));font-size:13px;font-weight:500;line-height:1.4}
        .ob-repeche-ic{display:inline-flex;color:${TEXT};animation:obBuoyIn .7s cubic-bezier(.34,1.56,.64,1) both}
        @keyframes obBuoyIn{from{opacity:0;transform:translateY(5px) rotate(-30deg)}to{opacity:1;transform:none}}
        @keyframes obBuoySway{0%,100%{transform:none}30%{transform:rotate(-14deg)}65%{transform:rotate(9deg)}}
        .ob-buoy-ring{transform-box:fill-box;transform-origin:center}
        .ob-chip:hover .ob-buoy-ring,.ob-repeche:hover .ob-buoy-ring{animation:obBuoySway .8s cubic-bezier(.34,1.3,.64,1)}
        @media (prefers-reduced-motion:reduce){.ob-repeche-ic,.ob-chip:hover .ob-buoy-ring,.ob-repeche:hover .ob-buoy-ring{animation:none}}
        /* Menus : rectangle arrondi, la flèche pivote à l'ouverture. */
        .ob-trigger{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:10px;border:1px solid ${BORDER};background:${CARD};color:${TEXT};font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .16s,border-color .16s,color .16s}
        .ob-trigger:not(.is-on):not(:disabled):hover{background:var(--o-hover);border-color:var(--o-line-soft)}
        .ob-trigger.is-open{border-color:${NAVY}}
        .ob-trigger.is-on{background:var(--o-solid);border-color:${NAVY};color:#fff}
        .ob-trigger:disabled{opacity:.55;cursor:default;color:${MUTED}}
        .ob-trigger>svg:first-child{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-trigger:not(:disabled):hover>svg:first-child{transform:translateY(-1px) scale(1.1)}
        .ob-caret{flex-shrink:0;transition:transform .22s cubic-bezier(.22,1,.36,1)}
        .ob-trigger.is-open .ob-caret{transform:rotate(180deg)}
        /* Filtres posés : une étiquette par filtre. */
        .ob-toolbar{display:flex;align-items:center;gap:12px;margin-bottom:12px;min-height:38px}
        .ob-left{display:flex;align-items:center;gap:10px;margin-right:8px}
        .ob-left>span{font-size:10.5px;font-weight:500;line-height:1.25;letter-spacing:.08em;text-transform:uppercase;color:var(--o-icon);text-align:right}
        .ob-left-label{display:block;max-width:112px}
        .ob-left-text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;will-change:transform,opacity}
        .ob-active{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;flex:1;min-width:0;padding:0 4px}
        .ob-tag{display:inline-flex;align-items:center;gap:6px;padding:3px 4px 3px 10px;border-radius:999px;background:var(--o-fill);color:${TEXT};font-size:12px;font-weight:500;white-space:nowrap}
        .ob-tag small{font-size:11px;font-weight:500;color:${MUTED}}
        .ob-tag button{display:grid;place-items:center;width:18px;height:18px;border:0;border-radius:50%;background:transparent;color:${MUTED};cursor:pointer;transition:background .14s,color .14s}
        .ob-tag button:hover{background:var(--o-track);color:${TEXT}}
        .ob-clear{border:0;background:transparent;padding:0 4px;color:var(--o-ink-2);font:inherit;font-size:12px;font-weight:500;cursor:pointer}
        /* Tableau : une carte ; l'ascenseur vit dedans (pas de piste, pouce fin et arrondi), commence sous
           l'en-tête collant (40 px) et s'arrête avant les coins arrondis. */
        .ob-table-wrap{background:${CARD};border:1px solid ${BORDER};border-radius:14px;overflow:auto;max-height:calc(100vh - 190px)}
        .ob-table-wrap.is-sliding{overflow-x:hidden}
        .ob-table-wrap::-webkit-scrollbar{width:12px;height:12px}
        .ob-table-wrap::-webkit-scrollbar-track{background:transparent}
        .ob-table-wrap::-webkit-scrollbar-track:vertical{margin:40px 0 10px}
        .ob-table-wrap::-webkit-scrollbar-track:horizontal{margin:0 12px}
        .ob-table-wrap::-webkit-scrollbar-thumb{background-color:var(--o-line-soft);border:4px solid transparent;border-radius:999px;background-clip:padding-box}
        .ob-table-wrap:hover::-webkit-scrollbar-thumb{background-color:var(--o-line-strong)}
        .ob-table-wrap::-webkit-scrollbar-thumb:hover{background-color:var(--o-icon)}
        .ob-table-wrap::-webkit-scrollbar-corner{background:transparent}
        @supports not selector(::-webkit-scrollbar){.ob-table-wrap{scrollbar-width:thin;scrollbar-color:var(--o-line-strong) transparent}}
        .ob-row{cursor:pointer;transition:background .14s}
        .ob-row:hover{background:var(--o-fill)}
        .ob-row.is-sel{background:var(--o-fill)}
                .ob-edit{color:${MUTED};opacity:0;transition:opacity .16s}
        .ob-row:hover .ob-edit{opacity:.7}
        /* No show : une petite carte ; le fantôme flotte au-dessus de son ombre, cligne des yeux, fait « bouh » au survol. */
        .ob-noshow{display:inline-flex;align-items:center;gap:6px;padding:2px 9px 2px 5px;border-radius:8px;background:light-dark(#fdeeee, var(--o-red-bg-d));box-shadow:inset 0 0 0 1px light-dark(#f7d4d1, var(--o-red-bd-d));color:light-dark(#c5221f, var(--o-red-d));font-size:11px;font-weight:500;white-space:nowrap;transition:background .18s,box-shadow .18s}
        .ob-noshow:hover{background:light-dark(#fbe2e0, var(--o-red-bg-d));box-shadow:inset 0 0 0 1px light-dark(#f1bdb8, var(--o-red-bd-d))}
        @keyframes obGhostFloat{0%,100%{transform:translateY(.4px) rotate(-4deg)}50%{transform:translateY(-2.4px) rotate(4deg)}}
        @keyframes obGhostShadow{0%,100%{transform:scaleX(1);opacity:.22}50%{transform:scaleX(.6);opacity:.09}}
        @keyframes obGhostBlink{0%,91%,100%{transform:scaleY(1)}94%{transform:scaleY(.12)}}
        @keyframes obGhostBoo{0%{transform:translateY(0) scale(1)}30%{transform:translateY(-3.5px) scale(1.28) rotate(-7deg)}55%{transform:translateY(-1px) scale(.94) rotate(5deg)}78%{transform:translateY(-1.6px) scale(1.04) rotate(-2deg)}100%{transform:translateY(0) scale(1)}}
        /* Le fantôme flotte au survol de sa ligne ou de son bouton : en boucle sur chaque ligne, ces animations SVG
           faisaient recalculer toute la page à chaque image, même au repos (mesuré le 29/10/2026). */
        .ob-ghost-body{transform-box:fill-box;transform-origin:50% 85%}
        .ob-ghost-shadow{transform-box:fill-box;transform-origin:center;opacity:.2}
        .ob-ghost-eye{transform-box:fill-box;transform-origin:center}
        :is(.ob-row,button,[role="button"]):hover .ob-ghost-body{animation:obGhostFloat 3s ease-in-out var(--ob-ghost-delay,0s) infinite}
        :is(.ob-row,button,[role="button"]):hover .ob-ghost-shadow{animation:obGhostShadow 3s ease-in-out var(--ob-ghost-delay,0s) infinite}
        :is(.ob-row,button,[role="button"]):hover .ob-ghost-eye{animation:obGhostBlink 4.8s ease-in-out var(--ob-ghost-delay,0s) infinite}
        .ob-noshow:hover .ob-ghost-body{animation:obGhostBoo .75s cubic-bezier(.34,1.56,.64,1)}
        /* Météo : la tuile se soulève au survol. */
        .ob-meteo-tile{transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        .ob-meteo:not(:disabled):hover .ob-meteo-tile{transform:translateY(-1px) scale(1.08)}
        /* État : l'icône se redresse au survol et rebondit une fois quand l'état change. */
        .ob-etat-ic{display:inline-flex;transition:transform .32s cubic-bezier(.34,1.56,.64,1)}
        .ob-etat:hover .ob-etat-ic{transform:rotate(-14deg) scale(1.1)}
        @keyframes obPop{0%{transform:scale(.55);opacity:.4}60%{transform:scale(1.14);opacity:1}100%{transform:scale(1)}}
        .ob-etat-ic.is-pop{animation:obPop .45s cubic-bezier(.34,1.56,.64,1)}
        /* Secteur : l'icône se soulève au survol de la ligne. */
        .ob-sector{display:flex;align-items:center;gap:8px;min-width:0;font-size:12.5px;font-weight:500}
        .ob-sector-ic{flex-shrink:0;transition:transform .32s cubic-bezier(.34,1.56,.64,1)}
        .ob-row:hover .ob-sector-ic{transform:translateY(-1px) rotate(-6deg) scale(1.12)}
        /* Fenêtre météo : le contenu arrive en cascade après le ressort de la fenêtre ; les icônes éclosent.
           Remplissage « backwards » : une fois jouée, l'animation rend la main aux effets de survol. */
        @keyframes obWcRise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        @keyframes obWcTile{from{opacity:0;transform:translateY(12px) scale(.9)}to{opacity:1;transform:none}}
        @keyframes obWcBloom{0%{opacity:0;transform:scale(.3) rotate(-20deg)}60%{opacity:1;transform:scale(1.18) rotate(5deg)}100%{opacity:1;transform:none}}
        .ob-meteo-dialog .wc-heading{animation:obWcRise .42s cubic-bezier(.16,1,.3,1) .05s backwards}
        .ob-meteo-dialog .wc-symbol svg{animation:obWcBloom .55s cubic-bezier(.34,1.56,.64,1) .1s backwards}
        .ob-meteo-dialog .wc-choices>button{animation:obWcTile .5s cubic-bezier(.34,1.4,.64,1) backwards;transition:transform .25s cubic-bezier(.34,1.56,.64,1),background .18s,border-color .18s,box-shadow .18s}
        .ob-meteo-dialog .wc-choices>button>svg{animation:obWcBloom .6s cubic-bezier(.34,1.56,.64,1) backwards;transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
        ${[1, 2, 3, 4, 5].map((i) => `.ob-meteo-dialog .wc-choices>button:nth-child(${i}){animation-delay:${0.09 + i * 0.045}s}.ob-meteo-dialog .wc-choices>button:nth-child(${i})>svg{animation-delay:${0.16 + i * 0.045}s}`).join("")}
        .ob-meteo-dialog .wc-choices>button:hover{transform:translateY(-2px)}
        .ob-meteo-dialog .wc-choices>button:hover>svg{transform:scale(1.14) rotate(-6deg)}
        .ob-meteo-dialog .wc-choices>button:active{transform:translateY(0) scale(.97)}
        .ob-meteo-dialog footer{animation:obWcRise .4s cubic-bezier(.16,1,.3,1) .34s backwards}
        .ob-meteo-dialog .wc-description,.ob-meteo-dialog .wc-form,.ob-meteo-dialog .wc-note,.ob-meteo-dialog .wc-recipients,.ob-meteo-dialog .wc-delivery{animation:obWcRise .36s cubic-bezier(.16,1,.3,1) backwards}
        @media (prefers-reduced-motion: reduce){.ob-meteo-dialog *{animation:none!important;transition:none!important}}
        @media (prefers-reduced-motion: reduce){.ob-chip-ic,.ob-trigger>svg:first-child,.ob-caret,.ob-seg-btn,.ob-chip,.ob-trigger,.ob-etat-ic,.ob-row,.ob-edit,.ob-meteo-tile,.ob-ghost-body,.ob-ghost-shadow,.ob-ghost-eye,.ob-noshow,.ob-sector-ic,.ob-tab-ic,.ob-tab-ic *{transition:none!important;animation:none!important}}
      `}</style>
      {/* Échec d'enregistrement : l'UI a été restaurée (rollback), on le DIT clairement. */}
      <AnimatePresence>
        {saveError && (
          <motion.div initial={{ opacity: 0, y: -10, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: -10, x: "-50%" }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="alert" style={{ maxWidth: "min(620px, calc(100vw - 32px))", lineHeight: 1.5, position: "fixed", top: 16, left: "50%", zIndex: 10060, background: "#c5221f", color: "#fff", padding: "9px 16px", borderRadius: 10, fontSize: 12.5, fontWeight: 500, boxShadow: "0 8px 24px rgba(180,35,24,0.32)", display: "flex", alignItems: "center", gap: 8 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{saveError}</span>
            <button type="button" aria-label="Fermer le message" onClick={() => setSaveError("")} style={{ background: "none", border: 0, color: "inherit", fontSize: 20, cursor: "pointer" }}>×</button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="ob-head">
        <div style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", color: NAVY }}>Board Cabinet partenaire</div>
        {pageView === 'stats' && <StatisticsPeriod {...statsPeriod} />}
      </div>
      <div className="fst-root fst-embed ob-views">
        <Segmented value={pageView} onChange={setPageView} label="Vue" options={VIEWS} />
      </div>
      {pageView === 'stats' && <BoardStatistics range={statsPeriod.range} />}
      {/* Le tableau reste monté sous l'onglet Statistiques : filtres, défilement et fiche ouverte sont retrouvés au retour. */}
      <div hidden={pageView === 'stats'}>
      {/* Barre de filtres (dev 28/10/2026 : « séparer les choses ») : trois familles nommées, chacune sa forme.
          États = contrôle segmenté (la pastille glisse d'un onglet à l'autre), Météo = puces à bascule,
          Affiner = menus. Le filtrage ne change pas : mêmes onglets, mêmes unions, mêmes menus qu'avant. */}
      <div className="ob-filters">
        <div className="ob-frow">
          <span className="ob-flabel">États</span>
          <div className="ob-seg" role="group" aria-label="États du client">
            {PRIMARY_TABS.map((t) => {
              const active = t === "Tous"
                ? (multiFilter.length === 0 && etatFilter === "Tous")
                : (multiFilter.includes(t) || (multiFilter.length === 0 && etatFilter === t));
              // Pilule animée uniquement en sélection unique : plusieurs éléments
              // partageant un layoutId feraient sauter l'animation Framer Motion.
              const soloPill = active && multiFilter.length <= 1;
              const n = t === "Tous" ? establishedCount : (counts[t] || 0);
              return (
                <motion.button key={t} type="button" onClick={() => pickTab(t)} whileTap={{ scale: 0.97 }} aria-pressed={active}
                  className={`ob-seg-btn${active ? " is-on" : ""}`}>
                  {active && (soloPill
                    ? <motion.span layoutId="obActiveTab" className="ob-seg-pill" transition={{ type: "spring", stiffness: 560, damping: 42 }} />
                    : <span className="ob-seg-pill" />)}
                  <span className="ob-seg-txt"><TabIcon tab={t} on={active} />{tabLabel(t)}<span className="ob-n">{n}</span></span>
                </motion.button>
              );
            })}
          </div>
          <FilterMenu label="Autres états" cats={SECONDARY_CATS} counts={counts} selected={multiFilter.filter((c) => SECONDARY_CATS.includes(c))}
            onToggle={toggleCat} onClear={() => setMultiFilter((p) => p.filter((c) => PRIMARY_TABS.includes(c)))} />
        </div>
        {/* Alertes (dev 29/10/2026) : les clients à traiter d'un coup d'œil. Ce sont des critères (ils se cumulent
            avec les états) sauf « En pause », qui est un état. « Impayés » n'existe que si le board envoie le retard. */}
        <div className="ob-frow ob-frow--alerts">
          <span className="ob-flabel">Alertes</span>
          <div className="ob-fgroup" role="group" aria-label="Alertes clients">
            {ALERT_FILTERS.filter((a) => a.cat !== "Impayés" || rows.some((r) => r.finance_overdue_months != null)).map((a) => {
              const on = multiFilter.includes(a.cat);
              return (
                <motion.button key={a.cat} type="button" whileTap={{ scale: 0.96 }} aria-pressed={on} title={a.hint} onClick={() => toggleCat(a.cat)}
                  className={`ob-chip ob-alert-chip${on ? " is-on" : ""}`} style={{ "--al-tile": a.tile, "--al-ink": a.ink }}>
                  <span className="ob-chip-ic"><svg className={`al al-${a.key}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{a.icon}</svg></span>
                  {a.label}
                  <span className="ob-n">{counts[a.cat] || 0}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
        {/* Météo et Affiner : une ligne chacun. */}
        <div className="ob-frows">
          <div className="ob-frow">
            {/* Météo client : puces directes (demande dev 2026-09-03), multi-sélection = union. */}
            <span className="ob-flabel">Météo</span>
            <div className="ob-fgroup" role="group" aria-label="Météo client">
              {[...WEATHER_LEVELS.map(String), "none"].map((b, i) => {
                const st = b === "none"
                  ? { label: "Non noté", bg: "var(--o-fill)", fg: MUTED, dot: "#d8d3cb" }
                  : { label: WEATHER[b].label, bg: WEATHER[b].bg, fg: WEATHER[b].color, dot: WEATHER[b].color };
                const on = meteoFilter.includes(b);
                return (
                  <motion.button key={b} type="button" whileTap={{ scale: 0.96 }} title={`Météo client : ${st.label}`} aria-pressed={on}
                    onClick={() => { navTo(10 + i); setMeteoFilter((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b])); }}
                    className={`ob-chip${on ? " is-on" : ""}`}
                    style={on ? { background: st.bg, borderColor: st.dot, color: st.fg } : undefined}>
                    <span className="ob-chip-ic">
                      {b === "none"
                        ? <span style={{ width: 12, height: 12, borderRadius: "50%", border: `1.5px dashed ${st.dot}`, display: "inline-block" }} />
                        : <MeteoIcon score={Number(b)} size={14} color={on ? st.fg : st.dot} />}
                    </span>
                    {st.label}
                    <span className="ob-n" style={on ? { color: st.fg } : undefined}>{meteoCounts[b] || 0}</span>
                  </motion.button>
                );
              })}
              {/* Clients repêchés (dev 17/11/2026) : pas un niveau de météo, une pastille de plus, en union avec les bandes. */}
              {(() => {
                const on = meteoFilter.includes(REPECHE_FILTER);
                return (
                  <motion.button type="button" whileTap={{ scale: 0.96 }} aria-pressed={on}
                    title="Clients repêchés : 2 mois après le repêchage, ou jusqu'à une météo « Satisfait » ou « À surveiller »"
                    onClick={() => { navTo(16); setMeteoFilter((prev) => (prev.includes(REPECHE_FILTER) ? prev.filter((x) => x !== REPECHE_FILTER) : [...prev, REPECHE_FILTER])); }}
                    className={`ob-chip${on ? " is-on" : ""}`}
                    style={on ? { background: ETAT_STYLE["Signé"].bg, borderColor: ETAT_STYLE["Signé"].dot, color: ETAT_STYLE["Signé"].fg } : undefined}>
                    <span className="ob-chip-ic"><LifebuoyIcon size={14} /></span>
                    Repêchés
                    <span className="ob-n" style={on ? { color: ETAT_STYLE["Signé"].fg } : undefined}>{meteoCounts[REPECHE_FILTER] || 0}</span>
                  </motion.button>
                );
              })()}
            </div>
          </div>
          {/* Affiner : dates, onboarding et programmes, chacun dans UN menu (demande dev 2026-09-03). */}
          <div className="ob-frow ob-frow--refine">
            <span className="ob-flabel">Affiner</span>
            <div className="ob-fgroup">
              <SigDateFilter from={sigRange.from} to={sigRange.to} onChange={setSigRange}
                months={dateTarget === "onboarding" ? onbMonths : sigMonths}
                target={dateTarget} onTarget={setDateTarget} />
              <ChecklistMenu label="Onboarding" title={`Onboarding Owner · ${onboardingCounts.total} client${onboardingCounts.total > 1 ? "s" : ""}`}
                icon={(c) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>}
                items={[
                  { key: "venir", label: "Onboarding à venir", count: onboardingCounts.venir,
                    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg> },
                  { key: "done", label: "Onboarding réalisé", count: onboardingCounts.done,
                    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /><path d="m9 16 2 2 4-4" /></svg> },
                  // En attente de qualification (dev 10/11/2026) : cochés sans action du Client Success, ou action du
                  // Client Success sans onboarding coché. Ni réalisé ni à faire tant qu'il n'a pas tranché sur la fiche.
                  { key: "confirm", label: "Onboarding à confirmer", hint: "en attente de qualification", count: onboardingCounts.confirm,
                    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg> },
                  { key: "todo", label: "Onboarding à faire", count: onboardingCounts.todo,
                    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /><path d="M12 14v4M12 14h.01" /></svg> },
                  { key: "noshow", label: "Onboarding no show", count: onboardingCounts.noshow,
                    icon: <span style={{ display: "inline-flex", color: MUTED }}><GhostIcon size={14} /></span> },
                  // Sous-ensemble de « à faire » et du no show (dev 10/11/2026 : les cinq cases additionnées
                  // dépassaient le nombre de clients) : affiché en retrait, « dont », jamais comme une case de plus.
                  { key: "recaler", label: "dont à recaler", sub: true, count: onboardingCounts.recaler,
                    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /></svg> },
                ]}
                selected={onboardingSel}
                onToggle={(k) => setOnboardingSel((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                onClear={() => setOnboardingSel([])} />
              <ChecklistMenu label="Programmes" title="Programmes clients"
                icon={(c) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6" /><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" /></svg>}
                items={CS_FILTERS.map((f) => ({ key: f.key, label: f.label, count: portfolioRows.filter(f.test).length,
                  icon: <span style={{ display: "inline-flex", color: MUTED }}><ProgramIcon kind={f.kind} size={14} /></span> }))}
                selected={programmeSel}
                onToggle={(k) => setProgrammeSel((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                onClear={() => setProgrammeSel([])} />
              <ChecklistMenu label="Département" title="Département du client" searchable
                icon={(c) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>}
                items={facetItems(facetCounts.dep, depSel, departementLabel)}
                selected={depSel}
                onToggle={(k) => setDepSel((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                onClear={() => setDepSel([])} />
              <ChecklistMenu label="Secteur" title="Secteur d'activité" searchable
                icon={(c) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>}
                items={facetItems(facetCounts.sector, sectorSel, secteurLabel, (k) => (k === "none" ? null : <SectorIcon secteur={k} size={16} />))}
                selected={sectorSel}
                onToggle={(k) => setSectorSel((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                onClear={() => setSectorSel([])} />
              {/* Portefeuille client (dev 13/11/2026) : un ou plusieurs CSM, ou les clients sans CSM. Nombre de clients
                  de chaque portefeuille, tous états confondus ; coché, tout le board ne montre plus que ces clients. */}
              {csmList.length > 0 && (
                <ChecklistMenu label="CSM" title="Portefeuille du CSM"
                  icon={(c) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /></svg>}
                  items={csmEntries.map((e) => ({
                    key: e.key, label: e.label, count: e.count, hint: e.csm && !e.csm.active ? "n'est plus CSM" : undefined,
                    icon: e.csm ? <CsmFace csm={e.csm} size={20} title="" />
                      : <span style={{ width: 20, height: 20, borderRadius: "50%", border: "1.5px dashed var(--o-line-strong)", flexShrink: 0 }} aria-hidden />,
                  }))}
                  selected={csmSel}
                  onToggle={(k) => setCsmSel((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}
                  onClear={() => setCsmSel([])} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Barre d'outils entre les filtres et le tableau (dev 28/10/2026) :
          à gauche, les filtres posés hors des onglets, une étiquette chacun, retirable d'un clic (le nombre de
          résultats, jugé inutile, a été retiré) ; à droite, la recherche et l'export. */}
      <div className="ob-toolbar">
        <div className="ob-active">
          <AnimatePresence initial={false}>
            {activeTags.map((tag) => (
              <motion.span key={tag.key} layout className="ob-tag"
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.14 } }}
                transition={{ type: "spring", stiffness: 520, damping: 34 }}>
                <small>{tag.group}</small>{tag.label}
                <button type="button" onClick={tag.clear} aria-label={`Retirer le filtre ${tag.group} : ${tag.label}`}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </motion.span>
            ))}
            {pickAvailable && (picked.length > 0 || pickPhase !== "idle") && (
              <CsmBulkBar key="bulk" count={pickPhase === "done" || pickPhase === "leaving" ? pickDone : picked.length} csms={pickChoices} chosenId={pickCsm}
                onChoose={setPickCsm} onAssign={assignPicked} onCancel={cancelPick} phase={pickPhase} failed={pickFailed.length} doneCount={pickDone} />
            )}
            {activeTags.length > 1 && (
              <motion.button key="clear" layout type="button" className="ob-clear" onClick={clearRefinements}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
                Tout effacer
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <div className="ob-left" title={counter.title}>
            <span className="ob-left-label">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={counter.label} className="ob-left-text"
                  initial={{ opacity: 0, y: 6, filter: "blur(2px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -6, filter: "blur(2px)" }} transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}>
                  {counter.label}
                </motion.span>
              </AnimatePresence>
            </span>
            <AirportKPI label="" value={counter.value} minDigits={3} scale={0.66} />
          </div>
          <span style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ position: "absolute", left: 11, pointerEvents: "none" }}>
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un client…"
              onFocus={(e) => { e.target.style.borderColor = "var(--o-line-strong)"; e.target.style.boxShadow = "0 0 0 4px rgba(43,41,39,.05)"; }}
              onBlur={(e) => { e.target.style.borderColor = BORDER; e.target.style.boxShadow = "none"; }}
              style={{ ...inputStyle, width: 260, padding: "9px 12px 9px 33px", borderRadius: 11, transition: "border-color 0.18s, box-shadow 0.18s" }} />
          </span>
          <motion.button type="button" className="ob-trigger" onClick={handleExportCsv} disabled={filtered.length === 0} whileTap={{ scale: 0.96 }}
            title="Exporter la vue filtrée au format CSV" style={{ padding: "8px 14px" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Exporter CSV
          </motion.button>
        </div>
      </div>

      {/* Fenêtre étroite ou zoomée (dev 27/10/2026) : le tableau garde une largeur minimale et défile horizontalement,
          au lieu d'écraser la colonne Client (noms coupés puis invisibles). */}
      <div className="ob-table-wrap" ref={tableWrapRef}>
        {loading ? (
          // Skeleton shimmer : la structure de la table se devine pendant le chargement.
          <div style={{ padding: "6px 0" }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderTop: i ? `1px solid ${BORDER}` : "none", opacity: Math.max(0.25, 1 - i * 0.11) }}>
                <span className="ob-sk" style={{ width: 30, height: 30, borderRadius: "50%" }} />
                <span className="ob-sk" style={{ width: 170 - (i % 3) * 22, height: 12, borderRadius: 6 }} />
                <span className="ob-sk" style={{ width: 96, height: 22, borderRadius: 12, marginLeft: "auto" }} />
                <span className="ob-sk" style={{ width: 110, height: 12, borderRadius: 6 }} />
                <span className="ob-sk" style={{ width: 110, height: 12, borderRadius: 6 }} />
                <span className="ob-sk" style={{ width: 64, height: 12, borderRadius: 6 }} />
              </div>
            ))}
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false} custom={view.dir}
            onExitComplete={() => { if (tableWrapRef.current) tableWrapRef.current.scrollTop = 0; }}>
            {/* Une page par vue : la clé change avec les filtres, l'ancienne page sort, la nouvelle entre. Pendant la
                glissade, le défilement horizontal est coupé (sinon la page décalée ferait apparaître l'ascenseur). */}
            <motion.div key={view.key} custom={view.dir} variants={reduceMotion ? VIEW_FADE : VIEW_SLIDE}
              initial="enter" animate="center" exit="exit"
              onAnimationStart={() => tableWrapRef.current?.classList.add("is-sliding")}
              onAnimationComplete={(def) => { if (def === "center") tableWrapRef.current?.classList.remove("is-sliding"); }}>
              <table style={{ width: "100%", minWidth: TABLE_MIN_W, borderCollapse: "collapse", tableLayout: "fixed" }}>
                <colgroup>
                  {TABLE_COLS.map((w, i) => <col key={i} style={{ width: w + colExtra }} />)}
                  <col style={{ width: TABLE_CHEVRON_W }} />
                </colgroup>
                <thead>
                  <tr>
                    <th style={th}><span style={thIn}><UserRound {...thIc} />Client</span></th>
                    <th style={th}><span style={thIn}><Store {...thIc} />Secteur</span></th>
                    <th style={th}><span style={thIn}><CloudSun {...thIc} />Météo</span></th>
                    <th style={th}><span style={thIn}><CircleDashed {...thIc} />État</span></th>
                    <th style={{ ...th, cursor: "pointer", userSelect: "none" }} onClick={() => clickSort("owner_signed")} title="Trier par date de signature">
                      <span style={thIn}><FileSignature {...thIc} />Contrat Owner<SortArrow dir={effectiveSort.col === "owner_signed" ? effectiveSort.dir : null} /></span>
                    </th>
                    <th style={th}><span style={thIn}><Scale {...thIc} />Contrat Opti'Lex</span></th>
                    <th style={{ ...th, cursor: "pointer", userSelect: "none" }} onClick={() => clickSort("onboarding")} title="Trier par date d'onboarding">
                      <span style={thIn}><RefIcon name="calendar" {...thIc} strokeWidth={1.5} />Onboarding<SortArrow dir={effectiveSort.col === "onboarding" ? effectiveSort.dir : null} /></span>
                    </th>
                    <th style={th}></th>
                  </tr>
                </thead>
                <tbody>
                  {shownRows.map((r) => {
                    const key = rowKey(r);
                    return (
                      <BoardRow key={key} r={r} rk={key} isSel={selected === key}
                        newIdx={newIdxByKey.get(key)}   // undefined = déjà vue -> pas d'animation
                        noShow={viewFilter.situationOf(r) === "noshow"} renewal={etatFilter === "Renouvellement client"}
                        onSelect={setSelected} patch={patch} changeEtat={changeEtat} recordMeteo={recordMeteo} readOnly={readOnly}
                        csm={r.csm_user_id ? csmById[r.csm_user_id] || null : null}
                        pick={pickOf(r)} picking={picked.length > 0} onPick={togglePick} />
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr style={{ animation: "obRowIn 0.3s cubic-bezier(0.16,1,0.3,1) both" }}>
                      <td colSpan={8} style={{ ...td, textAlign: "center", padding: "52px 0" }}>
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--o-faint)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 8 }}>
                          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                        </svg>
                        <div style={{ fontSize: 13.5, fontWeight: 500, color: MUTED }}>Aucun client</div>
                        <div style={{ fontSize: 12, color: "var(--o-faint)", marginTop: 3 }}>Modifiez vos filtres ou votre recherche.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {/* Au bout des lignes de la page, là où l'on arrive en défilant : la page suivante ou une autre. */}
              {pages > 1 && (
                <div style={{ position: "sticky", left: 0, width: tableW || "100%", padding: "0 0 16px" }}>
                  <Pager page={page} pages={pages} total={filtered.length} unit={["client", "clients"]} onPage={toPage}
                    C={{ border: BORDER, muted: MUTED, text: TEXT }} />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      </div>

      <BoardCsmContext.Provider value={csmContext}>
      <AnimatePresence>
        {selRow && <DetailPanel key="detail" row={selRow} onClose={closeDetail} reload={reloadBoard} reloadRatings={() => { mutSeq.current += 1; reloadBoard(); }} patch={patch} changeEtat={changeEtat} etatHistVersion={etatHistVersion} recordMeteo={recordMeteo} meteoHistVersion={meteoHistVersion} />}
      </AnimatePresence>
      </BoardCsmContext.Provider>
    </div>
    </BoardExitActContext.Provider>
  );
}

// Alerte : RDV d'intégration à venir mais contrat Opti'Lex non signé. Disparaît dès signature.
function OptilexAlertBadge() {
  return (
    <span title="RDV d'intégration à venir, mais le contrat Opti'Lex n'est pas signé"
      style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, padding: "2px 7px", borderRadius: 10, background: "light-dark(#fde9da, var(--o-peach-bg-d))", color: "light-dark(#c2500e, var(--o-peach-d))", fontSize: 10.5, fontWeight: 500, whiteSpace: "nowrap" }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
      Intégration prévue
    </span>
  );
}

// Badge "En retard" : RDV intégration dont la date est passée mais qui n'a PAS été marqué
// "effectué" (donc pas réalisé). Aide Lisa à repérer immédiatement les RDV qui ont dérapé.
function IntegrationOverdueBadge() {
  return (
    <span title="RDV d'intégration en retard : la date est passée mais il n'a pas été marqué « effectué »"
      style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, padding: "2px 7px", borderRadius: 10, background: "light-dark(#fde6e6, var(--o-red-bg-d))", color: "light-dark(#c0392b, var(--o-red-d))", fontSize: 10.5, fontWeight: 500, whiteSpace: "nowrap" }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" />
      </svg>
      Intégration en retard
    </span>
  );
}

// Badge « No show » (dev 26/10/2026) : pastille en contour (ghost) dans la colonne Onboarding, même
// pictogramme que la ligne du menu ; la bulle dit pourquoi le client est compté en no show.
// Le client ne s'est pas présenté : un petit fantôme (dev 28/10/2026, « better ghost, better animation »).
// Un drap blanc cerné de la teinte du badge, qui s'estompe vers le bas ; yeux avec reflet, joues roses,
// bouche en « o ». Au survol de sa ligne ou de son bouton, il flotte au-dessus de son ombre (qui rétrécit quand
// il monte), son ourlet ondule (morphose du tracé entre deux phases de vague), il cligne des yeux ; il fait « bouh »
// au survol de sa pastille. Immobile au repos (29/10/2026) : animé en boucle, l'ourlet faisait redessiner toute la
// page 60 fois par seconde. `phase` décale le cycle d'un fantôme à l'autre pour qu'ils ne bougent pas ensemble.
const GHOST_HEM_A = "M5 18V10a7 7 0 0 1 14 0v8c-.78 1.9-3.89 1.9-4.67 0c-.78-1.4-3.89-1.4-4.67 0c-.78 1.9-3.89 1.9-4.66 0Z";
const GHOST_HEM_B = "M5 18V10a7 7 0 0 1 14 0v8c-.78-1.4-3.89-1.4-4.67 0c-.78 1.9-3.89 1.9-4.67 0c-.78-1.4-3.89-1.4-4.66 0Z";
// Bouée des clients repêchés (dev 17/11/2026) : anneau blanc à quatre bandes rouges et un reflet, cerclé de l'encre du
// texte. Elle arrive en tanguant dans l'encart de la fenêtre météo, et tangue un peu au survol de sa pastille.
function LifebuoyIcon({ size = 18 }) {
  return (
    <svg className="ob-buoy" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, overflow: "visible" }}>
      <g className="ob-buoy-ring">
        <circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff" strokeWidth="5" />
        <circle cx="12" cy="12" r="7.2" fill="none" stroke="#e0504c" strokeWidth="5" strokeDasharray="5.655 5.655" strokeDashoffset="-2.83" />
        <circle cx="12" cy="12" r="9.7" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="12" cy="12" r="4.7" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5.6 8.4A7.2 7.2 0 0 1 8.4 5.6" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function GhostIcon({ size = 18, phase = 0 }) {
  const reduce = useReducedMotion();
  const gid = `ob-ghost-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const svgRef = useRef(null);
  const hemRef = useRef(null);
  useEffect(() => {
    const hem = hemRef.current;
    const svg = svgRef.current;
    const host = svg?.closest(".ob-row") || svg?.closest("button, [role='button'], .ob-noshow") || svg;
    if (!host || !hem?.beginElement) return undefined;
    const wave = () => hem.beginElement();
    const rest = () => hem.endElement();
    host.addEventListener("pointerenter", wave);
    host.addEventListener("pointerleave", rest);
    return () => { host.removeEventListener("pointerenter", wave); host.removeEventListener("pointerleave", rest); };
  }, [reduce]);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, overflow: "visible", "--ob-ghost-delay": `-${phase}s` }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <ellipse className="ob-ghost-shadow" cx="12" cy="22.8" rx="5" ry="1.1" fill="currentColor" opacity="0.2" />
      <g className="ob-ghost-body">
        <path d={GHOST_HEM_A} fill={`url(#${gid})`} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          {!reduce && <animate ref={hemRef} begin="indefinite" attributeName="d" dur="1.5s" repeatCount="indefinite" values={`${GHOST_HEM_A};${GHOST_HEM_B};${GHOST_HEM_A}`} calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" />}
        </path>
        <ellipse cx="7.7" cy="12.9" rx="1.05" ry=".6" fill="#f4a6a0" opacity=".75" />
        <ellipse cx="16.3" cy="12.9" rx="1.05" ry=".6" fill="#f4a6a0" opacity=".75" />
        <g className="ob-ghost-eye"><ellipse cx="9.5" cy="10.4" rx="1.15" ry="1.5" fill="currentColor" /><circle cx="9.85" cy="9.85" r=".38" fill="#fff" /></g>
        <g className="ob-ghost-eye"><ellipse cx="14.5" cy="10.4" rx="1.15" ry="1.5" fill="currentColor" /><circle cx="14.85" cy="9.85" r=".38" fill="#fff" /></g>
        <ellipse cx="12" cy="13.6" rx=".85" ry="1" fill="currentColor" />
      </g>
    </svg>
  );
}

function OnboardingNoShowBadge({ date }) {
  // Phase du fantôme tirée de la date : stable d'un rendu à l'autre, différente d'une ligne à l'autre.
  const phase = (hashStr(String(date || "")) % 30) / 10;
  return (
    <span className="ob-noshow" title={`No show : onboarding du ${fmt(date)} passé, ni coché réalisé ni noté par le Client Success`}>
      <GhostIcon size={18} phase={phase} />
      No show
    </span>
  );
}

// Sélecteur d'email de destination Opti'Lex : dropdown Owner / Opti'Lex (par SIREN) / historique.
// Pose email_ovr (via patch /board-tracking). Les 5 emails Opti'Lex + la relance contrat Yousign
// partent sur l'email sélectionné (backend). Réservé admin + ceo + optilex.
const EMAIL_SELECT_ROLES = ["admin", "ceo", "optilex", "customer_success_manager", ...FINANCE_ROLES];
const canSelectEmail = () => { try { return EMAIL_SELECT_ROLES.includes((apiClient.getUser() || {}).role); } catch { return false; } };
// Relance de la signature Opti'Lex : le cabinet (Lisa), l'admin et le CEO. Le Client Success ne
// relance jamais lui-même : il corrige l'adresse puis PRÉVIENT Lisa (règle du 24/09/2026).
const RELAUNCH_ROLES = ["admin", "ceo", "optilex"];
const ALERT_CABINET_ROLES = ["customer_success_manager", "admin", "ceo", ...FINANCE_ROLES];
const ONBOARDING_FLOW_ROLES = ["customer_success_manager", "admin", "ceo"];

// Onboarding « à confirmer, en attente de qualification » (dev 10/11/2026) : le Client Success tranche en un geste.
// « Réalisé » pose la date réelle (souvent passée) ; « Pas encore fait » le remet en « à faire ». Pur suivi : ni
// e-mail au client, ni agenda, ni facturation (même enregistrement que « Marquer l'onboarding réalisé sans le parcours »).
// « No show » (dev 17/11/2026) : sur un onboarding passé, la qualification est gardée pour toujours (historique de la
// fiche, statistique des no shows) et l'onboarding redevient « pas encore fait ».
function OnboardingToConfirm({ row, onDone, onNotDone, onNoShow }) {
  const todayParis = _todayParisISO();
  const planned = String(row.rdv_onboarding_date_manual || row.rdv_onboarding_date || "").slice(0, 10);
  const [day, setDay] = useState(() => String(row.rdv_onboarding_done_date || "").slice(0, 10)
    || (planned && planned <= todayParis ? planned : todayParis));
  const [noShow, setNoShow] = useState({ saving: false, error: "" });
  const qualify = async () => {
    setNoShow({ saving: true, error: "" });
    try { await onNoShow(planned); setNoShow({ saving: false, error: "" }); }
    catch (e) { setNoShow({ saving: false, error: typeof e?.data?.detail === "string" ? e.data.detail : "La qualification n'a pas été enregistrée. Réessayez." }); }
  };
  // Aucun blocage de date (dev 18/11/2026) : le no show se note même avant l'heure prévue.
  const canNoShow = onNoShow && !!planned;
  const ro = isBoardReadOnly() ? READ_ONLY_PROPS : {};  // lecture seule : la question se lit, les réponses sont désactivées
  // Une question, trois réponses de même poids : réalisé (avec sa date), puis, groupés, les deux « pas fait ».
  return (
    <div className="ob-confirm">
      <div className="ob-confirm-title">Onboarding à confirmer</div>
      <div className="ob-confirm-sub">
        {row.rdv_onboarding_done ? "Coché réalisé sans action du Client Success." : "Le Client Success est intervenu, l'onboarding n'est pas coché."}
      </div>
      <form className="ob-confirm-actions" onSubmit={(e) => { e.preventDefault(); if (day) onDone(day); }}>
        <label className="ob-confirm-date">
          Réalisé le
          <input type="date" required value={day} max={todayParis} onChange={(e) => setDay(e.target.value)} {...ro} />
        </label>
        <button type="submit" className="ob-composer-send ob-confirm-btn" disabled={!day} {...ro}>Réalisé</button>
        <span className="ob-confirm-sep" aria-hidden="true" />
        <button type="button" className="ob-btn-ghost ob-confirm-btn" onClick={onNotDone} {...ro}>Pas encore fait</button>
        {canNoShow && (
          <button type="button" className="ob-btn-ghost ob-confirm-btn" disabled={noShow.saving} onClick={qualify}
            title={`Le client n'est pas venu le ${fmt(planned)} : la trace reste dans l'historique, même si l'onboarding est réalisé plus tard`} {...ro}>
            {noShow.saving ? "Enregistrement…" : "No show"}
          </button>
        )}
      </form>
      {noShow.error && <div role="alert" className="ob-confirm-error">{noShow.error}</div>}
    </div>
  );
}
// Rôle selon lequel la fiche s'affiche : l'accès nominatif en lecture voit celle du Client Success (utils/boardAccess.js).
const roleOf = () => { try { return boardViewRole((apiClient.getUser() || {}).role); } catch { return undefined; } };

// Onglet Détails allégé pour le Client Success : l'état de l'onboarding en une carte et un seul
// bouton « Faire l'onboarding » ; les rendez-vous de lancement, la convention et la météo
// vivent dans le parcours. Les autres rôles gardent les lignes détaillées. Les RDV fiscal et
// social se reprogramment aussi d'ici (client absent, Vincent 29/09).
// ── Passe « Onboardé » (dev 29/10/2026 : « un petit badge quand l'onboarding est fait, comme un jeu ») ──────
// Un ticket vert à encoches (OnboardingPass.jsx), posé sur le client dans le tableau et sur la fiche une fois
// l'onboarding réalisé ; il se penche et brille au survol.
const passTitle = (r) => {
  const d = r.rdv_onboarding_done_date || r.rdv_onboarding_date_manual || r.rdv_onboarding_date;
  return `Onboardé${d ? ` le ${fmt(d)}` : ""}`;
};

// ── Carte d'onboarding en billet d'embarquement (dev 29/10/2026, réfs de billets) ────────────────────
// En haut, le trajet de la signature à l'onboarding et le bandeau (animateur, visio, lien du client, dossier) ;
// sous la perforation, la souche : les lancements, l'action, un code-barres tiré du numéro client. Mêmes
// fonctions qu'avant : Meet, lien de réservation, reprogrammer, confier, lancer le parcours, date de
// réalisation, réalisé sans le parcours. Dates lues comme la chaîne du CRM (heure-mur, pas de fuseau).
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const wallParts = (iso) => {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const day = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return { day, label: `${+m[3]} ${MONTHS_SHORT[+m[2] - 1]}`, weekday: WEEKDAYS[new Date(day).getUTCDay()], year: m[1],
    time: m[4] && (+m[4] || +m[5]) ? `${m[4]}h${m[5]}` : "" };
};
const ROCKET = <>
  <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
  <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
  <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
</>;

// Fusée de la ligne du billet (dev 08/12/2026 : « ces SVG pourraient être beaucoup mieux », puis « ça ne donne pas
// l'image épurée qu'on a tout au long ») : de profil, tournée vers le rendez-vous, au même trait que les pictos de
// l'application (une seule famille dans le billet). Fuselage, hublot, deux ailerons, poussée qui vacille au survol.
const ROCKET_LINE = <>
  <path className="ob-tk-flame" d="M5.6 10.5c-1.4.3-2.5.8-3.3 1.5.8.7 1.9 1.2 3.3 1.5" />
  <path d="M8.5 8.8h7c3.9 0 7 1.8 8.5 3.2-1.5 1.4-4.6 3.2-8.5 3.2h-7z" />
  <circle cx="16.6" cy="12" r="1.3" />
  <path d="M12.6 8.8 10 5H6.8l1.7 3.8" /><path d="M12.6 15.2 10 19H6.8l1.7-3.8" />
</>;
// État « réalisé » au centre du billet : la pastille des autres états (« Prévu », « À clôturer »…), en vert. `true`
// garde l'ancien tampon, le temps que le dev tranche sur la planche ; la branche perdante part avant le commit.
const DONE_MARK_SEAL = false;
// Pictogramme de chaque statut du billet : à clôturer = drapeau d'arrivée à damier.
const TK_STATUS_ICONS = {
  plan: <><rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M8 2.5v4M16 2.5v4M3 9.5h18" /><path d="M12 12.8v2.8l1.9 1.2" /></>,
  close: <g className="ob-tk-flag"><path d="M5 21V3.6" /><path d="M5 4h13.2l-2.4 4.5 2.4 4.5H5" /><path d="M5 4h4.4v4.5H5zM9.4 8.5h4.4V13H9.4zM13.8 4h4.4l-2.4 4.5h-2Z" fill="currentColor" stroke="none" /></g>,
  recaler: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8.2" /><path d="M3 3.2v5h5" /></>,
  done: <><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.7 2.7L16 9.6" /></>,
  idle: <><rect x="3" y="4.5" width="18" height="16" rx="2.5" strokeDasharray="3 2.6" /><path d="M8 2.5v4M16 2.5v4" /></>,
};
const capFirst = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const fullDay = (p) => (p ? `${p.label.replace(".", "")} ${p.year}` : "");

// La finance (dev 25/11/2026) a le même billet que le Client Success, no show compris, sans ce qui constate l'onboarding
// réalisé (parcours, réalisé, date de réalisation : `onStart` et `onManualDone` absents) ; elle garde ce que sa liste de
// rendez-vous lui donnait en plus : « effectué » des rendez-vous du cabinet (`onLegDone`) et lien Meet des lancements
// (`legLinks`).
function OnboardingCard({ row, holdCut = false, onStart, onManualDone, onReschedule, onCancel, onDateSaved, hostInfo, onTransfer, onNoShow, onLegDone, legLinks = false, billing = null, onBillingChanged }) {
  const reduce = useReducedMotion();
  const date = row.rdv_onboarding_date_manual || row.rdv_onboarding_date;
  const done = !!row.rdv_onboarding_done;
  // Date d'un onboarding réalisé saisie à la main (anciens clients) : elle fait foi une fois réalisé.
  const doneDate = row.rdv_onboarding_done_date || date;
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDate, setManualDate] = useState("");
  const todayParis = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const plannedDay = date ? String(date).slice(0, 10) : "";
  const pending = !!row.onboarding_reschedule_pending && !done;
  const status = done ? { label: "Onboardé", tone: "done", icon: "done" }
    : pending ? { label: "À recaler", tone: "warn", icon: "recaler", title: row.onboarding_reschedule_note || "Sans date pour le moment" }
    : !date ? { label: "Sans date", tone: "idle", icon: "idle" }
    : plannedDay < todayParis ? { label: "À clôturer", tone: "warn", icon: "close", title: "La date est passée : lancez le parcours pour le clôturer" }
    : { label: "Prévu", tone: "plan", icon: "plan" };
  const from = wallParts(row.owner_signed_at);
  const to = wallParts(done ? doneDate : date);
  const total = from && to ? Math.round((to.day - from.day) / 86400000) : null;
  // L'intégration Opti'Lex n'existe plus (dev 08/12/2026) : seuls les deux lancements restent.
  const rdv = [
    ["Lancement fiscal", launchDate(row, "fiscal"), row.rdv_fiscal_done, "fiscal", "rdv_fiscal_done", row.fiscal_rdv?.meet_link],
    ["Lancement social", launchDate(row, "social"), row.rdv_social_done, "social", "rdv_social_done", row.social_rdv?.meet_link],
  ];
  // Reprogrammable tant qu'il n'est pas réalisé, no show et « à recaler » compris (réunion du 27/11/2026).
  const host = canRescheduleOnboarding(row) ? hostInfo?.host : null;
  const sealedWhenTorn = DONE_MARK_SEAL && done;
  // No show du rendez-vous prévu : déjà noté quand le dernier no show qualifié (champ `no_show` du board) est ce jour-là.
  const canNoShow = !!onNoShow && !done && !!plannedDay;
  const noShowNoted = canNoShow && String(row.no_show?.day || "").slice(0, 10) === plannedDay;
  // Lecture seule (RH, accès nominatif en lecture) : le billet se lit en entier, chaque bouton d'écriture est désactivé.
  const readOnly = isBoardReadOnly();
  const ro = readOnly ? READ_ONLY_PROPS : {};
  // Forme du billet : dessinée en SVG derrière le contenu (fond, contour, ombre, encoches à la hauteur de la
  // perforation), à la taille mesurée du billet. Un masque CSS ombré par un filtre perdait son ombre dans Safari.
  const ticketRef = useRef(null);
  const perfRef = useRef(null);
  const [shape, setShape] = useState(null);
  // Onboarding réalisé (dev 29/10/2026 : « it should cut automatically and fall, the detail rearranged ») : quand il
  // passe à réalisé sous les yeux, les ciseaux parcourent la perforation, la souche tombe, le billet se referme sur un
  // bord déchiré et le tampon « Onboardé » prend la place du statut. Déjà réalisé à l'ouverture : billet déchiré direct.
  // Réalisé depuis le parcours « Faire l'onboarding » : la découpe attend que sa fenêtre se ferme (`holdCut`), pour
  // se jouer sous les yeux et non derrière la fenêtre.
  const [stubGone, setStubGone] = useState(done);
  const [cutting, setCutting] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const [cutDue, setCutDue] = useState(false);
  const wasDone = useRef(done);
  useEffect(() => {
    const before = wasDone.current;
    wasDone.current = done;
    if (!done) { setStubGone(false); setCutting(false); setJustDone(false); setCutDue(false); return; }
    if (!before) { if (reduce) setStubGone(true); else setCutDue(true); }
  }, [done, reduce]);
  useEffect(() => {
    if (!cutDue || holdCut) return undefined;
    setJustDone(true); setCutting(true);
    const t = setTimeout(() => { setCutting(false); setStubGone(true); setCutDue(false); }, 720);
    return () => clearTimeout(t);
  }, [cutDue, holdCut]);
  const measureRef = useRef(() => {});
  useLayoutEffect(() => {
    const ticket = ticketRef.current;
    if (!ticket) return undefined;
    const measure = () => {
      const perf = perfRef.current;
      // Perforation dans le conteneur de la souche : sa hauteur dans le billet = haut du conteneur (insensible à la chute).
      const w = ticket.offsetWidth, h = ticket.offsetHeight, cut = perf ? perf.parentElement.offsetTop + perf.offsetTop : null;
      setShape((prev) => (prev && prev.w === w && prev.h === h && prev.cut === cut ? prev : { w, h, cut }));
    };
    measureRef.current = measure;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ticket);
    return () => ro.disconnect();
  }, []);
  // Souche découpée : le billet se referme tout de suite sur la perforation (bord déchiré), la souche tombe avec sa
  // propre forme (moitiés d'encoches en haut, coins arrondis en bas).
  const tornAt = shape ? (stubGone && shape.cut != null ? shape.cut : shape.h) : 0;
  const shapePath = shape && (shape.cut != null && !stubGone
    ? ((w, h, c, r = 24, n = 20) =>
      `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${c - n}A${n} ${n} 0 0 0 ${w} ${c + n}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}`
      + `H${r}A${r} ${r} 0 0 1 0 ${h - r}V${c + n}A${n} ${n} 0 0 0 0 ${c - n}V${r}A${r} ${r} 0 0 1 ${r} 0Z`)(shape.w, shape.h, shape.cut)
    // Souche partie : le bas du billet est le bord déchiré, en dents fines.
    : ((w, h, r = 24, t = 7, step = 14) => {
      let d = `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - t}`;
      for (let x = w; x > 0; x -= step) d += `L${Math.max(0, x - step / 2)} ${h}L${Math.max(0, x - step)} ${h - t}`;
      return `${d}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
    })(shape.w, tornAt));
  const stubH = shape && shape.cut != null ? shape.h - shape.cut : 0;
  const stubFill = shape && stubH > 0 ? `M20 0H${shape.w - 20}A20 20 0 0 0 ${shape.w} 20V${stubH - 24}A24 24 0 0 1 ${shape.w - 24} ${stubH}H24A24 24 0 0 1 0 ${stubH - 24}V20A20 20 0 0 0 20 0Z` : null;
  const stubEdge = shape && stubH > 0 ? `M${shape.w} 20V${stubH - 24}A24 24 0 0 1 ${shape.w - 24} ${stubH}H24A24 24 0 0 1 0 ${stubH - 24}V20` : null;
  const shadowId = `tk-shadow-${String(row.numero_client || row.id).replace(/[^\w-]/g, "")}`;
  return (
    <div className="ob-tkw">
      <div ref={ticketRef} className={`ob-tk is-${status.tone}${done ? " is-done" : ""}`}>
        {shape && (
          <svg className="ob-tk-shape" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`} aria-hidden="true">
            <defs>
              <filter id={shadowId} x="-10%" y="-10%" width="120%" height="125%">
                <feDropShadow dx="0" dy="10" stdDeviation="11" floodColor="#1c1b19" floodOpacity="0.09" />
              </filter>
            </defs>
            <path d={shapePath} style={{ fill: "var(--o-card)", stroke: "var(--o-line-soft)" }} strokeWidth="1" filter={`url(#${shadowId})`} />
          </svg>
        )}
        <div className="ob-tk-top">
          {/* De → à : la signature du contrat, l'onboarding ; la fusée au milieu de la ligne pointillée. */}
          <div className="ob-tk-line">
            <span>Signature</span><i className="ob-tk-o" />
            <span className="ob-tk-dots" />
            <svg className="ob-tk-rocket" width="26" height="18" viewBox="1 3 26 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ROCKET_LINE}</svg>
            <span className="ob-tk-dots" />
            <i className="ob-tk-o is-full" /><span>Onboarding</span>
          </div>
          <div className="ob-tk-codes">
            <div>
              <span className="ob-tk-code-big">{from ? from.label : "—"}</span>
              <span className="ob-tk-city">Signature du<br />contrat Owner</span>
            </div>
            <div className="ob-tk-mid">
              {!(sealedWhenTorn && stubGone) && total != null && total >= 0 && <span className="ob-tk-dur">{total === 0 ? "le jour même" : `${total} jour${total > 1 ? "s" : ""}`}</span>}
              {sealedWhenTorn && stubGone ? (
                // Le tampon s'écrase sur le billet (grand, incliné, transparent → posé), puis s'enfonce un peu.
                <motion.span className="ob-tk-seal" initial={justDone ? { opacity: 0, scale: 2.1, rotate: -32 } : false}
                  animate={justDone ? { opacity: [0, 1, 1], scale: [2.1, 0.9, 1], rotate: [-32, -11, -12] } : { opacity: 1, scale: 1, rotate: -12 }}
                  transition={{ duration: 0.55, times: [0, 0.62, 1], ease: [0.2, 0.8, 0.3, 1], delay: justDone ? 0.4 : 0 }}>
                  <OnboardedSeal date={doneDate} size={96} />
                </motion.span>
              ) : (
                // La pastille d'état reste à sa place d'un état à l'autre. Réalisé sous les yeux : elle rebondit une
                // fois quand la souche est tombée (réussite rare) ; rien en mouvement réduit.
                <motion.span className={`ob-tk-status is-${status.tone}`} title={status.title} initial={false}
                  animate={done && stubGone && justDone && !reduce ? { scale: [1, 1.24, 1] } : { scale: 1 }}
                  transition={{ duration: 0.5, times: [0, 0.4, 1], ease: [0.22, 1, 0.36, 1], delay: 0.35 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TK_STATUS_ICONS[status.icon]}</svg>
                  {status.label}
                </motion.span>
              )}
              {sealedWhenTorn && stubGone && total != null && total >= 0 && <span className="ob-tk-dur">{total === 0 ? "le jour même" : `${total} jour${total > 1 ? "s" : ""}`}</span>}
            </div>
            <div className="is-right">
              <span className="ob-tk-code-big">{to ? to.label : "À fixer"}</span>
              <span className="ob-tk-city">{done ? <>Onboarding<br />réalisé</> : <>Rendez-vous<br />d'onboarding</>}</span>
            </div>
          </div>
          <div className="ob-tk-times">
            <div><strong>{from ? capFirst(from.weekday) : "—"}</strong><span>{fullDay(from)}</span></div>
            <div className="is-right"><strong>{to ? to.time || capFirst(to.weekday) : pending ? "À recaler" : "—"}</strong><span>{to ? (to.time ? `${capFirst(to.weekday)} ${fullDay(to)}` : fullDay(to)) : "pas de date"}</span></div>
          </div>
          {/* Le bandeau : qui anime, la visio, le lien que le client utilise, le dossier. Il décrit le rendez-vous
              d'onboarding à venir : sans animateur, sans visio et sans lien (onboarding réalisé, ou rien de posé), il
              n'a rien à montrer et ne s'affiche pas (dev 08/12/2026 : « les informations sont tout le temps vides ici »,
              « voire même sûrement le retirer ») ; le numéro se lit déjà en tête de la fiche. */}
          {!done && (host || row.onboarding_meet_link || row.onboarding_url) && (
            <div className="ob-tk-band">
              <div><span>Animateur</span><strong>{host ? <><HostFace name={host.name} photo={host.photo} size={18} />{host.name}</> : "—"}</strong></div>
              <div><span>Visio</span><strong>{row.onboarding_meet_link
                ? <a href={row.onboarding_meet_link} target="_blank" rel="noreferrer">Rejoindre <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg></a>
                : "—"}</strong></div>
              <div><span>Lien du client</span><strong>{row.onboarding_url
                ? <CopyButton value={row.onboarding_url} label="le lien de prise de rendez-vous du client">Copier</CopyButton>
                : "—"}</strong></div>
              <div><span>Dossier</span><strong>{row.numero_client || "—"}</strong></div>
            </div>
          )}
          {/* Qui mène la facturation (les CSM le voient) ; la finance la passe à une collègue (réunion du 27/11/2026). */}
          {!done && billing && (
            <OnboardingBilling numeroClient={row.numero_client} info={billing} onChanged={onBillingChanged} readOnly={readOnly}
              label={ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || row.numero_client} style={{ marginTop: 12 }} />
          )}
          {/* Reprogrammer, et transfert à l'équipe pour le responsable (dev 29/10/2026). No show (dev 18/11/2026) : noté
              d'ici, sans ouvrir le parcours jusqu'à sa dernière étape ; même enregistrement que cette étape. */}
          {((host && (onReschedule || (onTransfer && hostInfo.transfer_to?.length))) || canNoShow) && (
            <div className="ob-tk-actions">
              {host && onReschedule && (
                <button type="button" className="ob-tk-resched" onClick={() => onReschedule("onboarding")} {...ro}>
                  {/* Calendrier et horloge : l'aiguille fait un tour au survol. */}
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" /><path d="M16 2v4M8 2v4M3 10h5" />
                    <circle cx="16" cy="16" r="6" /><path className="ob-tk-resched-hand" d="M16 14v2.3l1.5 1.2" />
                  </svg>
                  Reprogrammer
                </button>
              )}
              {host && onTransfer && (hostInfo.transfer_to || []).map((t) => (
                <button key={t.name} type="button" className="ob-tk-chip" onClick={() => onTransfer(t)} {...ro}>
                  <HostFace name={t.name} photo={t.photo} size={18} />Transférer à {t.name}
                </button>
              ))}
              {canNoShow && (
                <button type="button" className="ob-tk-chip" onClick={onNoShow} disabled={noShowNoted}
                  title={noShowNoted ? `No show du ${fmt(plannedDay)} noté${row.no_show?.by ? ` par ${row.no_show.by}` : ""}` : `Le client n'est pas venu le ${fmt(plannedDay)}`}
                  {...ro}>
                  <GhostIcon size={18} />{noShowNoted ? "No show noté" : "No show"}
                </button>
              )}
            </div>
          )}
          {/* Les rendez-vous du cabinet : une ligne chacun, ce qu'on en fait à droite de sa date (dev 08/12/2026 : « il
              faut une meilleure organisation »). Mêmes noms, même ordre, mêmes gestes que les trois colonnes d'avant. */}
          <div className="ob-tk-legs">
            {rdv.map(([label, d, ok, kind, doneField, meet]) => {
              const canResched = !!kind && !!d && !ok && !!onReschedule;
              const canCancel = !!kind && !!onCancel && launchCancellable(d, ok);
              // Comme la liste d'avant : l'intégration se coche toujours, un lancement une fois sa date posée.
              const canMark = !!onLegDone && (!kind || !!d);
              // Le lien Meet du lancement réservé, à copier (dev 09/12/2026 : « on n'a pas besoin du lien du client, mais on
              // a besoin du lien Meet » ; le CSM le transmet aux autres adresses du client). Lancement effectué : plus de lien.
              const link = !!kind && !!meet && !ok && (legLinks || !readOnly);
              return (
                <div key={label} className="ob-tk-leg">
                  <div className="ob-tk-legwhat">
                    <span>{label}</span>
                    <strong className={d ? "" : "is-none"}>
                      {d ? fmtDT(d) : "À placer"}
                      {ok && <span title="Effectué"><StatusGlyph kind="done" color={GREEN} size={13} /></span>}
                    </strong>
                  </div>
                  {(link || canMark || canResched || canCancel) && (
                    <div className="ob-tk-legact">
                      {link && <CopyButton value={meet} label="le lien Meet du lancement">Lien Meet</CopyButton>}
                      {canMark && <button type="button" className="ob-tk-link" onClick={() => onLegDone(doneField, !ok)} {...ro}>{ok ? "Remettre à venir" : "Marquer effectué"}</button>}
                      {canResched && <button type="button" className="ob-tk-link" onClick={() => onReschedule(kind)} {...ro}>Reprogrammer</button>}
                      {canCancel && <button type="button" className="ob-tk-link is-danger" onClick={() => onCancel(kind)} {...ro}>Annuler</button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Perforation entre les deux encoches, puis la souche et son code-barres. Réalisé : les ciseaux passent,
            la souche tombe (sortie animée), le billet se referme. */}
        <AnimatePresence initial={false} onExitComplete={() => measureRef.current()}>
          {!stubGone && (
            <motion.div key="stub" className="ob-tk-stubwrap"
              exit={reduce ? { opacity: 0, height: 0 } : { y: 110, rotate: 7, opacity: 0, height: 0,
                transition: { y: { duration: 0.6, ease: [0.55, 0, 0.8, 0.4] }, rotate: { duration: 0.6, ease: "easeIn" }, opacity: { duration: 0.45, delay: 0.15 },
                  height: { duration: 0.45, delay: 0.3, ease: [0.22, 1, 0.36, 1] } } }}>
              {stubFill && (
                <svg className="ob-tk-stubshape" width={shape.w} height={stubH} viewBox={`0 0 ${shape.w} ${stubH}`} aria-hidden="true">
                  <path d={stubFill} style={{ fill: "var(--o-card)" }} />
                  <path d={stubEdge} fill="none" style={{ stroke: "var(--o-line-soft)" }} strokeWidth="1" />
                </svg>
              )}
              <div ref={perfRef} className="ob-tk-perf" aria-hidden="true">
                {cutting && (
                  <motion.svg className="ob-tk-scissors" width="24" height="24" viewBox="0 0 24 24" initial={{ left: "2%" }} animate={{ left: "94%" }}
                    transition={{ duration: 0.65, ease: [0.45, 0, 0.55, 1] }}>{TK_SCISSORS}</motion.svg>
                )}
                {cutting && <motion.span className="ob-tk-cutline" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.65, ease: [0.45, 0, 0.55, 1] }} />}
              </div>
              <div className="ob-tk-stub">
                <div className={`ob-tk-stubrow${onStart ? "" : " is-solo"}`}>
                  {onStart && <div className="ob-tk-stubact">
                    <motion.button type="button" className="ob-tk-cta" whileTap={readOnly ? undefined : { scale: 0.97 }} onClick={onStart} {...ro}>
                      {/* La fusée décolle au survol. Rien ne bouge en continu dans le billet : toute animation permanente le
                          ferait redessiner à chaque image. */}
                      <svg className="ob-tk-cta-ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {ROCKET}
                      </svg>
                      {pending ? "Reprendre l'onboarding" : "Faire l'onboarding"}
                    </motion.button>
                  </div>}
                  <div className="ob-tk-codebox">
                    <Barcode value={row.numero_client || row.id} width={260} height={52} className="ob-tk-barcode" />
                    <span className="ob-tk-num">{row.numero_client || ""}</span>
                  </div>
                </div>
                {/* Onboarding réalisé sans le parcours (anciens clients 28/09/2026, tout client 29/09/2026) :
                    date proposée = date prévue si elle est passée, sinon aujourd'hui. Pur suivi : ni agenda,
                    ni facturation (champ rdv_onboarding_done_date, distinct de la date du RDV). */}
                {!done && onManualDone && (!manualOpen ? (
                  <button type="button" className="ob-tk-manual" onClick={() => { setManualDate(plannedDay && plannedDay <= todayParis ? plannedDay : todayParis); setManualOpen(true); }} {...ro}>
                    Marquer l'onboarding réalisé sans le parcours
                  </button>
                ) : (
                  <form onSubmit={(e) => { e.preventDefault(); if (manualDate) { onManualDone(manualDate); setManualOpen(false); } }} className="ob-tk-manualform">
                    <label>
                      Date de l'onboarding réalisé
                      <input type="date" required autoFocus value={manualDate} max={todayParis} onChange={(e) => setManualDate(e.target.value)} />
                    </label>
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <button type="submit" className="ob-composer-send" disabled={!manualDate}>Marquer réalisé</button>
                      <button type="button" className="ob-btn-ghost" onClick={() => setManualOpen(false)}>Annuler</button>
                    </div>
                  </form>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {/* Sous le billet déchiré : rouvrir le parcours, corriger la date de réalisation. */}
      {done && stubGone && onStart && (
        <motion.div className="ob-tk-after" initial={justDone ? { opacity: 0, y: -6 } : false} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: justDone ? 0.75 : 0, ease: [0.22, 1, 0.36, 1] }}>
          <button type="button" className="ob-tk-link" onClick={onStart} {...ro}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ROCKET}</svg>
            Rouvrir le parcours
          </button>
          <BoardOnboardingDateCorrection key={row.numero_client} numero={row.numero_client} completed
            initialDate={toDateInput(doneDate)} onSaved={onDateSaved} readOnly={readOnly} />
        </motion.div>
      )}
    </div>
  );
}
// Ciseaux qui découpent la souche le long de la perforation.
const TK_SCISSORS = <g fill="none" stroke="#2b2927" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3" fill="#fff" /><circle cx="6" cy="18" r="3" fill="#fff" /><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" /></g>;
function EmailSelect({ row, patch, onSaved, bare = false }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [saving, setSaving] = useState(false);
  const btnRef = useRef(null);
  const [newEmail, setNewEmail] = useState("");
  const [extra, setExtra] = useState([]); // emails ajoutés à la main, affichés localement de suite
  const owner = (row.email || "").trim();
  const current = ov(row, "email_ovr", "email") || "";
  // Adresses connues (Owner, Opti'Lex par SIREN, historique, finance, ajoutées) : utils/boardContacts.js.
  const opts = useMemo(() => emailChoices(row, extra), [row, extra]);
  const canOpen = canSelectEmail(); // autorisé à choisir/ajouter (admin/ceo/optilex/client success/finance)
  const choose = async (email) => {
    setSaving(true);
    const ovr = email.toLowerCase() === owner.toLowerCase() ? null : email; // Owner = efface l'override
    try { await patch(row.numero_client, { email_ovr: ovr }); onSaved?.(); setOpen(false); }
    finally { setSaving(false); }
  };
  // Ajouter un email saisi à la main : l'enregistre dans l'historique ET le pose en destination.
  const addEmail = async () => {
    const e = newEmail.trim();
    if (!e || !e.includes("@") || saving) return;
    setSaving(true);
    try {
      await apiClient.post("/api/v1/optilex/email-history", { numero_client: row.numero_client, emails: [{ email: e, source: "owner" }] });
      const ovr = e.toLowerCase() === owner.toLowerCase() ? null : e;
      await patch(row.numero_client, { email_ovr: ovr });
      setExtra((prev) => (prev.some((x) => x.toLowerCase() === e.toLowerCase()) ? prev : [...prev, e]));
      setNewEmail("");
      onSaved?.();
      setOpen(false);
    } catch (err) { console.error("addEmail failed", err); }
    finally { setSaving(false); }
  };
  const toggle = (e) => {
    e.stopPropagation();
    if (!canOpen) return;
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    setPos({ top: r.bottom + 4, left: r.left, width: r.width });
    setOpen(true);
  };
  return (
    <div style={{ minWidth: 0 }}>
      {!bare && <div style={{ fontSize: 11, color: MUTED, marginBottom: 3 }}>Email</div>}
      <button ref={btnRef} type="button" onClick={toggle} title={canOpen ? "Choisir l'adresse des envois Opti'Lex" : undefined}
        style={{ display: "flex", alignItems: "center", gap: 6, width: bare ? "auto" : "100%", maxWidth: "100%", textAlign: "left", background: "transparent", border: "none", padding: 0, cursor: canOpen ? "pointer" : "default", fontFamily: "inherit", minWidth: 0 }}>
        <span style={{ fontSize: bare ? 13.5 : 14, fontWeight: 500, color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{current || "—"}</span>
        {canOpen && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.16s" }}><polyline points="6 9 12 15 18 9" /></svg>}
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 10050 }} />
          <div style={{ position: "fixed", top: pos.top, left: pos.left, minWidth: Math.max(pos.width, 240), zIndex: 10051, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 14px 34px rgba(28,27,25,.10), 0 2px 6px rgba(28,27,25,.04)", padding: 6, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif", animation: "obMenuIn 0.15s cubic-bezier(0.16,1,0.3,1) both" }}>
            <div style={{ fontSize: 10.5, fontWeight: 500, color: MUTED, textTransform: "uppercase", letterSpacing: "0.04em", padding: "6px 8px 4px" }}>Email des envois Opti'Lex</div>
            {opts.map((o) => {
              const on = o.email.toLowerCase() === current.toLowerCase();
              return (
                <button key={o.email} type="button" disabled={saving} onClick={() => choose(o.email)}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%", textAlign: "left", padding: "8px", borderRadius: 8, border: "none", background: on ? "var(--o-fill)" : "transparent", cursor: "pointer", fontFamily: "inherit" }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: on ? 500 : 500, color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.email}</span>
                    <span style={{ fontSize: 11, color: MUTED }}>{o.source}</span>
                  </span>
                  {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={NAVY} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><polyline points="20 6 9 17 4 12" /></svg>}
                </button>
              );
            })}
            <div style={{ borderTop: `1px solid ${BORDER}`, marginTop: 4, paddingTop: 6 }}>
              <form onSubmit={(ev) => { ev.preventDefault(); addEmail(); }} style={{ display: "flex", gap: 6, padding: "2px 4px" }}>
                <input type="email" value={newEmail} disabled={saving} onClick={(ev) => ev.stopPropagation()} onChange={(ev) => setNewEmail(ev.target.value)} placeholder="Ajouter un email…"
                  style={{ flex: 1, minWidth: 0, fontSize: 13, padding: "7px 9px", border: `1px solid ${BORDER}`, borderRadius: 8, fontFamily: "inherit", color: TEXT, outline: "none", background: CARD }} />
                <button type="submit" disabled={saving || !newEmail.trim()}
                  style={{ flexShrink: 0, fontSize: 13, fontWeight: 500, padding: "7px 12px", border: "none", borderRadius: 8, background: CHARCOAL, color: "#fff", cursor: (saving || !newEmail.trim()) ? "default" : "pointer", opacity: (saving || !newEmail.trim()) ? 0.5 : 1 }}>Ajouter</button>
              </form>
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

// Bloc "Informations client" éditable : affiche override ?? original ; l'édition écrit la
// couche cabinet (optilex_client_tracking) SANS toucher client_data (antériorité Owner préservée).
const INFO_FIELDS = [
  { ovr: "contact_name_ovr", orig: "contact_name", label: "Nom du client" },
  { ovr: "tranche_ovr", orig: "contact_tranche", label: "Tranche salariale" },
  // email_ovr retiré du crayon libre : l'email de destination Opti'Lex se change UNIQUEMENT via
  // le dropdown EmailSelect (gaté admin+ceo+optilex+client success, enforce backend). Voir EmailSelect.
  { ovr: "phone_ovr", orig: "contact_phone", label: "Téléphone" },
  { ovr: "siren_ovr", orig: "siren", label: "SIREN" },
];
// Emails et téléphones partagés avec la finance : Client Success, CEO et admin (même règle que le backend).
const CONTACT_EDIT_ROLES = ["admin", "ceo", "customer_success_manager", ...FINANCE_ROLES];

// ── Copie rapide (dev 29/10/2026, « copier vite les infos importantes ») ──────────────────────────────
// Le bouton apparaît au survol de la ligne (toujours visible sur écran tactile), copie la valeur et confirme
// d'une coche et d'une bulle « Copié ».
const copyText = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* repli ci-dessous */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch { return false; }
};
// `children` : texte cliquable (« Copier » du lien client sur le billet), l'icône après le texte.
function CopyButton({ value, label, children }) {
  const [state, setState] = useState("idle");   // idle | done | fail
  useEffect(() => {
    if (state === "idle") return undefined;
    const timer = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(timer);
  }, [state]);
  if (!value) return null;
  const copy = async (e) => { e.stopPropagation(); setState((await copyText(String(value))) ? "done" : "fail"); };
  const icon = (
    <span className="ob-copy-ic">
      <AnimatePresence mode="wait" initial={false}>
        {state === "done"
          ? <motion.svg key="ok" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: "spring", stiffness: 600, damping: 24 }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></motion.svg>
          : <motion.svg key="copy" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.12 }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" /></motion.svg>}
      </AnimatePresence>
    </span>
  );
  return (
    <button type="button" onClick={copy} aria-label={`Copier ${label}`} title={`Copier ${label}`}
      className={`ob-copy${children ? " has-text" : ""}${state !== "idle" ? ` is-${state}` : ""}`}>
      {children}{icon}
      <AnimatePresence>
        {state !== "idle" && (
          <motion.span key="tip" className="ob-copy-tip" role="status" initial={{ opacity: 0, y: 4, x: "-50%", scale: 0.92 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }} exit={{ opacity: 0, y: -2, x: "-50%" }} transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}>
            {state === "done" ? "Copié" : "Copie impossible"}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
// SIREN lisible (trois groupes de trois chiffres) ; la copie garde les chiffres seuls.
const sirenDigits = (v) => String(v || "").replace(/\s+/g, "");
const fmtSiren = (v) => { const d = sirenDigits(v); return /^\d{9}$/.test(d) ? d.replace(/(\d{3})(?=\d)/g, "$1 ") : v; };

// ── Propriétés du client (dev 29/10/2026, « détails plus clairs », réfs de fiches de tâche) ─────────────
// Une ligne par information : icône et libellé à gauche, valeur à droite. La situation, la météo, l'e-mail
// et les programmes se modifient sur leur ligne ; le crayon ouvre l'édition des champs du cabinet.
// Pictogrammes des propriétés (redessinés le 29/10/2026 d'après la réf. de filtres du dev : carnet de contact, @, immeuble,
// carte d'identité, combiné, et des pointillés « statut » pour la situation).
const PROP_ICONS = {
  situation: <path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M5.6 18.4l1.9-1.9M16.5 7.5l1.9-1.9" />,
  meteo: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>,
  secteur: <><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></>,
  contact: <><rect x="5" y="3" width="15" height="18" rx="2.5" /><circle cx="12.5" cy="10" r="2.6" /><path d="M8.5 17c.6-1.8 2.2-3 4-3s3.4 1.2 4 3M3 7.5h2M3 12h2M3 16.5h2" /></>,
  societe: <><path d="M3 21h18" /><rect x="5" y="3" width="10" height="18" rx="1.5" /><path d="M15 9h3.5a.5.5 0 0 1 .5.5V21M8.5 7h1M11 7h1M8.5 11h1M11 11h1M8.5 15h1M11 15h1" /></>,
  numero: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="8.5" cy="11" r="2" /><path d="M5.6 16c.5-1.2 1.6-2 2.9-2s2.4.8 2.9 2M14 10h4M14 13.5h3" /></>,
  siren: <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />,
  tranche: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  email: <><circle cx="12" cy="12" r="3.8" /><path d="M15.8 12v1.4a2.6 2.6 0 0 0 5.2 0V12a9 9 0 1 0-3.6 7.2" /></>,
  // Bulle et combiné : le numéro WhatsApp (dev 17/11/2026).
  whatsapp: <><path d="M3.5 20.5 5 16.3a8.5 8.5 0 1 1 3 2.9Z" /><path d="M9.3 8.7c.3-.5.7-.5 1-.2l.8.9c.2.3.2.6 0 .9l-.4.5a4.6 4.6 0 0 0 2.5 2.5l.5-.4c.3-.2.6-.2.9 0l.9.8c.3.3.3.7-.2 1a3 3 0 0 1-2.7.2 6.5 6.5 0 0 1-3.5-3.5 3 3 0 0 1 .2-2.7Z" /></>,
  phone: <path d="M8.3 3.6 6.1 3a2 2 0 0 0-2.2 1A12 12 0 0 0 20 20.1a2 2 0 0 0 1-2.2l-.6-2.2a1.5 1.5 0 0 0-1.6-1.1l-2.5.3a1.5 1.5 0 0 0-1.1.8l-.6 1.2a10 10 0 0 1-5.5-5.5l1.2-.6a1.5 1.5 0 0 0 .8-1.1l.3-2.5a1.5 1.5 0 0 0-1.1-1.6Z" />,
  integration: <><rect x="3" y="9" width="18" height="12" rx="3" /><path d="M6 9V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V9" /><path d="M8 13h8" /></>,
  contrat: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M8.5 16.5c.9-1.2 1.6-1.2 2.2 0s1.4 1.2 2.3 0" /></>,
  programmes: <><circle cx="12" cy="8" r="6" /><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11" /></>,
  creances: <><ellipse cx="9" cy="6.5" rx="6" ry="2.5" /><path d="M3 6.5v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4" /><path d="M9 13v4.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V13" /><ellipse cx="15" cy="13" rx="6" ry="2.5" /></>,
  missions: <RefIcon name="tasks" size={24} />,   // case cochée de référence (08/12/2026)
  ville: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  sales: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="m16 11 2 2 4-4" /></>,
  csm: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /></>,
  lettre: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  trustpilot: <path d="m12 3 2.6 5.9 6.4.6-4.8 4.3 1.4 6.3L12 16.8 6.4 20.1l1.4-6.3L3 9.5l6.4-.6Z" />,
  // Contacts du client et statut d'une personne (dev 08/12/2026).
  personnes: <><circle cx="9" cy="8" r="3.4" /><path d="M2.8 20c.5-3 3.1-5 6.2-5s5.7 2 6.2 5" /><path d="M15.5 4.9a3.4 3.4 0 0 1 0 6.3M17.6 15.3c2 .6 3.3 2.4 3.6 4.7" /></>,
  statut: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M9 3v2.5h6V3" /><circle cx="12" cy="11.5" r="2.4" /><path d="M8.3 17.5c.6-1.6 2-2.6 3.7-2.6s3.1 1 3.7 2.6" /></>,
  periodicite: <><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3.5V8h4.5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 20.5V16h-4.5" /></>,
};
// `top` : la valeur peut grandir (dates d'effet, alertes) ; le libellé reste en face de sa première ligne,
// décalé de `top` pixels (hauteur de la pastille ou de la ligne de texte). `wrap` : libellé long sur deux lignes.
// Prénom du client : le premier seulement ; les autres prénoms (NDA) au clic, jamais copiés ni exportés.
function FirstNameValue({ first, others }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="ob-pv-text" title={first}>
      {first}
      {others && (open
        ? <span className="ob-pv-none"> · autres prénoms : {others}</span>
        : <button type="button" className="ob-pv-more" onClick={() => setOpen(true)}>voir le détail</button>)}
    </span>
  );
}
// Secteur corrigé à la main (dev 03/12/2026, « beaucoup d'erreurs ») : un secteur de la liste ou un autre saisi.
// Il prime sur le registre et le NDA ; tout le board le reprend (tableau, filtre, export).
function SectorPicker({ value, editable, onSave }) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key, true); };
  }, [open]);
  const fold = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const typed = find.trim().replace(/\s+/g, " ");
  const choices = SECTEUR_CHOICES.filter((c) => !typed || fold(secteurLabel(c)).includes(fold(typed)));
  const exact = SECTEUR_CHOICES.some((c) => fold(secteurLabel(c)) === fold(typed) || fold(c) === fold(typed));
  const pick = (v) => { setOpen(false); setFind(""); if (v && v !== value) onSave(v); };
  const current = value
    ? <span className="ob-pv-line"><SectorIcon secteur={value} size={18} />{secteurLabel(value)}</span>
    : <span className="ob-pv-none">Non renseigné</span>;
  if (!editable) return current;
  return (
    <span ref={ref} className="ob-sector-pick">
      <button type="button" className="ob-sector-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{current}</button>
      {open && (
        <div role="dialog" aria-label="Secteur d'activité" className="ob-sector-pop">
          <input value={find} onChange={(e) => setFind(e.target.value)} autoFocus maxLength={80} placeholder="Secteur…"
            onKeyDown={(e) => { if (e.key === "Enter" && typed) { e.preventDefault(); pick(choices.length === 1 ? choices[0] : typed); } }} />
          <div className="ob-sector-list">
            {choices.map((c) => (
              <button key={c} type="button" className={c === value ? "is-on" : ""} onClick={() => pick(c)}>
                <SectorIcon secteur={c} size={16} />{secteurLabel(c)}
              </button>
            ))}
            {typed && !exact && (
              <button type="button" onClick={() => pick(typed)}><SectorIcon secteur="Générales" size={16} />« {typed} »</button>
            )}
          </div>
        </div>
      )}
    </span>
  );
}

// `lead` : un élément à la place du pictogramme (le dossier du contrat, dev 08/12/2026).
function PropRow({ icon, lead, label, children, top = 0, wrap = false, copy, copyLabel }) {
  return (
    <div className={`ob-prop${top ? " is-top" : ""}${wrap ? " is-wrap" : ""}${lead ? " has-lead" : ""}`}>
      <div className="ob-prop-k" style={top ? { paddingTop: top } : undefined}>
        {lead || <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{PROP_ICONS[icon]}</svg>}
        {label}
      </div>
      <div className="ob-prop-v">
        {copy ? <div className="ob-prop-vline">{children}<CopyButton value={copy} label={copyLabel || label.toLowerCase()} /></div> : children}
      </div>
    </div>
  );
}
// Le PDF signé d'une convention, lu par le numéro client (route des documents du board) : la ligne du board ne porte pas
// l'identifiant du contrat, sans quoi les dossiers restaient inactifs, sans survol ni ouverture (constaté le 08/12/2026).
const contractSource = (num) => (num ? (key) => `/api/v1/optilex/board-documents/${key}?numero_client=${encodeURIComponent(num)}` : null);
// Les deux conventions, pour les dossiers (ContractFolders) : l'état (même icône que le tableau), sa date,
// l'envoi en gris, et s'il y a un PDF à ouvrir. Opti'Lex inclus au contrat Owner : pas de convention séparée.
function contractFolderItems(row) {
  const grouped = row.owner_status === "done" && row.optilex_status == null;
  const make = (key, label, title, status, sentAt, signedAt, scheduledAt) => {
    const i = sigInfo(status, sentAt, signedAt, scheduledAt);
    if (!i) {
      const included = key === "optilex" && grouped;
      return { key, label, title, empty: true, available: false,
        status: included ? <><StatusGlyph kind="done" color={GREEN} /><b style={{ color: GREEN }}>Inclus</b>au contrat Owner</> : <span className="ob-pv-none">Pas de contrat</span> };
    }
    const signed = status === "done" || (!status && !!signedAt);
    const when = signed ? signedAt : status === "ongoing" ? sentAt : status === "scheduled" ? scheduledAt : null;
    const date = when ? `${status === "scheduled" ? "pour le" : "le"} ${fmt(when)}` : "";
    return { key, label, title, signed, available: true, statusText: [i.label, date].filter(Boolean).join(" "),
      status: <><StatusGlyph kind={i.kind} color={i.color} /><b style={{ color: i.color }}>{i.label}</b>{date}</>,
      sub: status === "ongoing" ? "en attente de signature" : sentAt && status !== "scheduled" ? `envoyé le ${fmt(sentAt)}` : "" };
  };
  return [
    make("owner", "Owner", "Convention Owner", row.owner_status, row.owner_sent_at, row.owner_signed_at),
    make("optilex", "Opti'Lex", "Convention Opti'Lex", row.optilex_status, row.optilex_sent_at, row.optilex_signed_at, row.optilex_scheduled_at),
  ];
}
// Programme ambassadeur ou parrainage : une puce cochable ; la bulle rappelle ce que le programme veut dire.
// Témoignage (dev 30/10/2026) : cocher ouvre une petite fenêtre, un mot facultatif pour Morgane Girard (Social Media &
// Content Manager), qui est prévenue par e-mail (Resend) ; décocher reste le simple suivi, sans e-mail.
function TemoignageChip({ row, num, editable, patch, onDone }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [localOn, setLocalOn] = useState(null);
  const [sent, setSent] = useState(null);
  const ref = useRef(null);
  useEffect(() => { setLocalOn(null); setSent(null); }, [num, row.temoignage_eligible]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key, true); };
  }, [open]);
  const on = localOn ?? !!row.temoignage_eligible;
  const confirm = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await apiClient.post("/api/v1/optilex/temoignage", { numero_client: num, note: note.trim() || null });
      setLocalOn(true); setSent(r?.already ? { already: true } : r?.notified || null); setOpen(false); setNote("");
      onDone?.();
    } catch (e) { setError(e?.message || "Le programme n'a pas pu être enregistré."); }
    finally { setBusy(false); }
  };
  return (
    <span ref={ref} className="tm-anchor">
      <ProgramChip kind="temoignage" label="Témoignage" on={on} editable={editable}
        hint={sent?.already ? "Déjà proposé à Morgane" : sent?.ok ? "Morgane a été prévenue par e-mail" : sent?.ok === false ? "Coché, mais l'e-mail à Morgane n'est pas parti" : "Client prêt à témoigner : avis, cas client ou vidéo."}
        onToggle={(v) => { if (v) setOpen(true); else { setLocalOn(false); patch(num, { temoignage_eligible: false }); } }} />
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Programme témoignage" className="tm-pop" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }} transition={{ type: "spring", stiffness: 520, damping: 34 }}>
            <div className="tm-head">
              <span className="tm-ic"><ProgramIcon kind="temoignage" size={18} /></span>
              <div><strong>Témoignage</strong><small>Morgane Girard, Social Media & Content Manager, sera prévenue par e-mail.</small></div>
            </div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} autoFocus placeholder="Un petit mot pour Morgane (facultatif)"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); confirm(); } }} />
            {error && <p role="alert" className="tm-error">{error}</p>}
            <div className="tm-actions">
              <button type="button" className="tm-ghost" onClick={() => setOpen(false)}>Annuler</button>
              <button type="button" className="tm-go" disabled={busy} onClick={confirm}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21.5 2.5 10.6 13.4" /><path d="m21.5 2.5-7 19-3.9-8.1-8.1-3.9Z" /></svg>
                {busy ? "Envoi…" : "Prévenir Morgane"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

// Puce de programme (dev 29/10/2026) : son pictogramme à la place de la case ; cochée, elle prend sa teinte pastel
// et le pictogramme « éclot » ; au survol il fait son geste (le porte-voix parle, les mains se serrent, l'étoile brille).
function ProgramChip({ kind, on, label, hint, editable, onToggle }) {
  const [tile, ink] = PROGRAM_TONES[kind];
  return (
    <button type="button" className={`ob-prog${on ? " is-on" : ""}`} disabled={!editable} aria-pressed={on} title={hint}
      style={{ "--pg-tile": `light-dark(${tile}, color-mix(in srgb, ${ink} 22%, transparent))`, "--pg-ink": `light-dark(${ink}, color-mix(in srgb, ${ink} 45%, #fff))` }} onClick={() => { if (editable) onToggle(!on); }}>
      <span className="ob-prog-ic" key={on ? "on" : "off"}><ProgramIcon kind={kind} size={16} /></span>
      {label}
    </button>
  );
}

// ── Client Success (dev 13/11/2026, remonté dans « Informations client » le 16/11/2026 : l'onglet CSM était trop bas) ──
// Deux lignes du groupe « Suivi » : le CSM attitré (portefeuille) et le suivi Client Success en puces (lettre de mission
// analysée, avis Trustpilot, témoignage, parrainage, ambassadeur). Validé d'un clic ; qui et quand dans la bulle.
// Les programmes gardent leurs droits ; lettre de mission et Trustpilot : CSM et direction (`permissions.assign_csm`).
function validatedHint(base, done, by, at) {
  if (!done) return base;
  // Juste validé : l'auteur et la date arrivent au prochain rechargement du board.
  if (!by && !at) return `${base}\nValidé à l’instant.`;
  return `${base}\nValidé${by ? ` par ${by}` : ""}${at ? `, ${timeAgo(at)}` : ""}.`;
}
function CsmRows({ row, num, patch, onChanged }) {
  const { canAssign } = useBoardCsm();
  const readOnly = isBoardReadOnly();
  if (!num) return null;
  const programmeEditable = meteoSettable() && !readOnly;
  const followEditable = canAssign && !readOnly;
  return (
    <>
      {/* Sales du client (dev 23/11/2026), servi par le serveur à Owner seulement. */}
      {row.sales_name && <PropRow icon="sales" label="Sales"><span className="ob-pv-text">{row.sales_name}</span></PropRow>}
      <PropRow icon="csm" label="CSM attitré"><CsmValue row={row} onAssign={(id) => patch(num, { csm_user_id: id })} /></PropRow>
      <PropRow icon="programmes" label="Client Success">
        <span className="ob-pv-line" style={{ gap: 6, padding: "3px 0" }}>
          <ProgramChip kind="lettre" label="Lettre de mission" on={!!row.mission_letter_analyzed} editable={followEditable}
            hint={validatedHint(row.mission_letter_analyzed ? "Lettre de mission analysée par le Client Success." : "Lettre de mission à analyser.",
              row.mission_letter_analyzed, row.mission_letter_analyzed_by, row.mission_letter_analyzed_at)}
            onToggle={(v) => patch(num, { mission_letter_analyzed: v })} />
          <ProgramChip kind="trustpilot" label="Trustpilot" on={!!row.trustpilot_review} editable={followEditable}
            hint={validatedHint(row.trustpilot_review ? "Le client a laissé un avis sur Trustpilot." : "Pas encore d'avis Trustpilot.",
              row.trustpilot_review, row.trustpilot_review_by, row.trustpilot_review_at)}
            onToggle={(v) => patch(num, { trustpilot_review: v })} />
          <TemoignageChip row={row} num={num} editable={programmeEditable} patch={patch} onDone={onChanged} />
          <ProgramChip kind="parrainage" label="Parrainage" on={!!row.parrainage_eligible} editable={programmeEditable}
            hint="Le programme vise à encourager les parrains à générer régulièrement de nouvelles opportunités commerciales qualifiées."
            onToggle={(v) => patch(num, { parrainage_eligible: v })} />
          <ProgramChip kind="ambassadeur" label="Ambassadeur" on={!!row.ambassador_eligible} editable={programmeEditable}
            hint="Client à valoriser, à solliciter pour un témoignage ou une recommandation."
            onToggle={(v) => patch(num, { ambassador_eligible: v })} />
        </span>
      </PropRow>
    </>
  );
}

function ClientInfoSection({ row, num, patch, onSheetRated, onEmailSaved, changeEtat, onContactsChanged, recordMeteo, onChanged, onHistoryChanged }) {
  const [editing, setEditing] = useState(false);
  // E-mails et téléphones par rang (primaire, secondaire…) ; l'e-mail affiché reste celui d'envoi des contrats.
  const contactEditable = !!num && CONTACT_EDIT_ROLES.includes(roleOf()) && !isBoardReadOnly();
  const mainEmail = ov(row, "email_ovr", "email");
  const [emails, localEmail] = useContactEntries("email", num, mainEmail, row.shared_contacts?.emails);
  const [phones, localPhone] = useContactEntries("phone", num, ov(row, "phone_ovr", "contact_phone"), row.shared_contacts?.phones);
  const [whatsapps, localWhatsapp] = useContactEntries("whatsapp", num, null, row.shared_contacts?.whatsapp);
  const mainEmailEntry = emails.find((e) => e.value.toLowerCase() === String(mainEmail || "").trim().toLowerCase()) || emails[0];
  const [draft, setDraft] = useState({});
  const startEdit = () => {
    const d = {};
    INFO_FIELDS.forEach((f) => { d[f.ovr] = ov(row, f.ovr, f.orig) || ""; });
    setDraft(d); setEditing(true);
  };
  const save = () => {
    // Antériorité : on ne pose un override QUE s'il diffère de l'original ; sinon null
    // (efface l'override -> retombe sur l'original Owner, et permet de réinitialiser).
    const out = {};
    INFO_FIELDS.forEach((f) => {
      const v = (draft[f.ovr] || "").trim();
      const orig = (row[f.orig] ?? "").toString();
      out[f.ovr] = v && v !== orig ? v : null;
    });
    patch(num, out);
    setEditing(false);
  };
  const name = ov(row, "contact_name_ovr", "contact_name");
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <SecTitle icon="infos" style={{ marginBottom: 0 }}>Informations client</SecTitle>
        {num && !editing && (
          <button type="button" className="ob-prop-edit" onClick={startEdit} title="Modifier le nom, la tranche, le téléphone et le SIREN" {...(isBoardReadOnly() ? READ_ONLY_PROPS : {})}>
            <PencilIcon size={13} />Modifier
          </button>
        )}
      </div>
      {editing ? (
        <div style={{ marginBottom: 22 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 16px" }}>
            {INFO_FIELDS.map((f) => (
              <div key={f.ovr} style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: MUTED, marginBottom: 3 }}>{f.label}</div>
                <input value={draft[f.ovr] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [f.ovr]: e.target.value }))}
                  style={{ ...inputStyle, width: "100%", fontSize: 13 }} />
              </div>
            ))}
          </div>
          {CONTACT_EDIT_ROLES.includes(roleOf()) && (
            <BoardContactsEditor numero={num} contacts={row.shared_contacts} onChanged={onContactsChanged} />
          )}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
            <button type="button" onClick={() => setEditing(false)}
              style={{ padding: "8px 14px", borderRadius: 8, border: `1px solid ${BORDER}`, background: CARD, color: MUTED, fontSize: 12.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>Annuler</button>
            <button type="button" onClick={save}
              style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: CHARCOAL, color: "#fff", fontSize: 12.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>Enregistrer</button>
          </div>
        </div>
      ) : (
        <div className="ob-props">
          {/* Suivi */}
          <div className="ob-props-group">
            <div className="ob-props-title">Suivi</div>
            {/* Fiche d'intégration en tête (dev 08/12/2026) : l'état et le portefeuille en icône, ouvert en bulle au clic. */}
            {/* Libellé centré sur la ligne de l'état, haute de 38 px à cause du portefeuille : (38 − 17) / 2 (dev 08/12/2026 : « meilleur alignement »). */}
            {num && <PropRow icon="integration" label="Fiche d'intégration" wrap top={10.5}><BoardIntegrationSheet key={`sheet-${num}`} numero={num} onRated={onSheetRated} mini /></PropRow>}
            <PropRow icon="situation" label="Situation" top={2}><EtatSection row={row} num={num} changeEtat={changeEtat} onConservation={onHistoryChanged} bare /></PropRow>
            <PropRow icon="meteo" label="Météo">
              <span className="ob-pv-line" title="À mettre à jour à chaque échange avec le client, avant ou après l'onboarding.">
                <MeteoPicker score={row.meteo_score} context={row.meteo_context} disabled={!num} inline readOnly={isBoardReadOnly()} repeche={row.repeche} onSave={(payload) => recordMeteo(num, payload)} />
                {row.meteo_by && row.meteo_score != null && <span className="ob-pv-sub">par {row.meteo_by}{row.meteo_at ? ` · ${timeAgo(row.meteo_at)}` : ""}</span>}
              </span>
            </PropRow>
            <PropRow icon="secteur" label="Secteur">
              <SectorPicker value={row.secteur_activite} editable={!!num && !isBoardReadOnly()}
                onSave={(v) => patch(num, { client_sector: v })} />
            </PropRow>
            {/* CSM attitré et suivi Client Success (lettre de mission, Trustpilot, programmes) : ici depuis le 16/11/2026. */}
            <CsmRows row={row} num={num} patch={patch} onChanged={onChanged} />
            {/* Missions du cabinet (dev 30/10/2026) : une ligne, les nombres par état ; le détail au clic. */}
            {num && <PropRow icon="missions" label="Missions cabinet partenaire" wrap><MissionsValue key={num} numero={num} /></PropRow>}
          </div>
          {/* Coordonnées : à copier d'un clic (bouton au survol de la ligne) */}
          <div className="ob-props-group">
            <div className="ob-props-title">Coordonnées</div>
            {/* Contacts du client (dev 08/12/2026) : le titulaire et les personnes ajoutées, en onglets ; la fiche s'ouvre
                sur le contact prioritaire. Les lignes du titulaire sont celles d'avant : nom et prénom du NDA (« à séparer »
                sans prénom et nom distincts, « à compléter » sinon), e-mails et téléphones par rang. */}
            <ContactPeople key={num || row.id} row={row} num={num} editable={contactEditable} Row={PropRow} onChanged={onContactsChanged}
              holder={{
                name: row.client_first_name || name || "", fullName: name || "",
                copyFirst: row.client_first_name || "", copyLast: row.client_last_name || name || "",
                copyEmail: mainEmail || "", copyPhone: phones[0]?.value || "",
                last: row.client_last_name
                  ? <span className="ob-pv-text" title={row.client_last_name}>{row.client_last_name}</span>
                  : name ? <span className="ob-pv-text" title={`${name} : nom complet, prénom et nom à séparer`}>{name} <span className="ob-pv-none">· à séparer</span></span>
                    : <span className="ob-pv-none">À compléter</span>,
                first: row.client_first_name ? <FirstNameValue first={row.client_first_name} others={row.client_other_first_names} /> : <span className="ob-pv-none">À compléter</span>,
                email: (
                  <span className="ob-pv-line ob-contact"><EmailSelect row={row} patch={patch} onSaved={onEmailSaved} bare />
                    {mainEmailEntry && <RankTag entry={mainEmailEntry} />}
                    {num && <ContactMore kind="email" numero={num} entries={emails} displayed={mainEmail} editable={contactEditable} onChanged={onContactsChanged} onLocal={localEmail} />}</span>
                ),
                phone: phones.length ? (
                  <span className="ob-pv-line ob-contact"><span className="ob-pv-text">{phones[0].value}</span><RankTag entry={phones[0]} />
                    {num && <ContactMore kind="phone" numero={num} entries={phones} editable={contactEditable} onChanged={onContactsChanged} onLocal={localPhone} />}</span>
                ) : (
                  <span className="ob-pv-line ob-contact"><span className="ob-pv-none">—</span>
                    {num && contactEditable && <ContactMore kind="phone" numero={num} entries={phones} editable onChanged={onContactsChanged} onLocal={localPhone} />}</span>
                ),
              }} />
            <PropRow icon="ville" label="Ville" copy={row.client_city} copyLabel="la ville">{row.client_city ? <span className="ob-pv-text" title={row.client_city}>{row.client_city}</span> : <span className="ob-pv-none">À compléter</span>}</PropRow>
            <PropRow icon="ville" label="Département" copy={row.client_postal_code || ""} copyLabel="le code postal">{row.client_department
              ? <span className="ob-pv-text">{departementLabel(row.client_department)} <span className="ob-pv-none">· {row.client_postal_code}</span></span>
              : <span className="ob-pv-none">Non renseigné</span>}</PropRow>
            <PropRow icon="societe" label="Société" copy={companyName(row)} copyLabel="la société">{companyName(row) ? <span className="ob-pv-text" title={companyName(row)}>{companyName(row)}</span> : <span className="ob-pv-none">—</span>}</PropRow>
            <PropRow icon="numero" label="N° client" copy={num} copyLabel="le numéro client">{num || <span className="ob-pv-none">Contrat en cours d'envoi</span>}</PropRow>
            <PropRow icon="siren" label="SIREN" copy={sirenDigits(ov(row, "siren_ovr", "siren"))} copyLabel="le SIREN">{fmtSiren(ov(row, "siren_ovr", "siren")) || <span className="ob-pv-none">—</span>}</PropRow>
            {row.periodicite && <PropRow icon="periodicite" label="Périodicité">{row.periodicite}</PropRow>}
            {num && RECEIVABLES_ROLES.includes(roleOf()) && <PropRow icon="creances" label="Créances"><ReceivablesValue numero={num} company={companyName(row)} person={coordName(row)} /></PropRow>}
            <PropRow icon="tranche" label="Tranche">{fmtTranche(ov(row, "tranche_ovr", "contact_tranche")) || <span className="ob-pv-none">—</span>}</PropRow>
            {/* Numéro WhatsApp (dev 17/11/2026) : pour la facturation, ajouté par le sales, un CSM ou la Finance. Jamais
                le téléphone du client ni le principal : il n'a pas de rang, son badge. */}
            <PropRow icon="whatsapp" label="WhatsApp" copy={whatsapps[0]?.value || ""} copyLabel="le numéro WhatsApp">
              <span className="ob-pv-line ob-contact">
                {whatsapps.length ? <><span className="ob-pv-text">{whatsapps[0].value}</span><WhatsAppTag /></> : <span className="ob-pv-none">—</span>}
                {num && (whatsapps.length > 0 || contactEditable) && <ContactMore kind="whatsapp" numero={num} entries={whatsapps} editable={contactEditable} onChanged={onContactsChanged} onLocal={localWhatsapp} />}</span>
            </PropRow>
          </div>
          {/* Contrats : l'état et ses dates ; le dossier (noir Owner, rose Opti'Lex) à la place du pictogramme, qui s'ouvre
              sur le PDF signé (dev 08/12/2026). */}
          <div className="ob-props-group">
            <div className="ob-props-title">Contrats</div>
            {contractFolderItems(row).map((it) => (
              <PropRow key={it.key} icon="contrat" label={`Contrat ${it.label}`}
                lead={<ContractThumb contractId={row.contract_id} source={contractSource(num)} it={it} group={`fiche-${num || row.id}`} />}
                top={it.key === "optilex" && (isIntegrationOverdue(row) || integrationAlert(row)) ? 1 : 0}>
                <div className="ob-contract-line">
                  <div style={{ minWidth: 0 }}>
                    <span className="ob-pv-line">{it.status}{it.sub && <span className="ob-pv-sub">· {it.sub}</span>}</span>
                    {it.key === "optilex" && (isIntegrationOverdue(row) ? <div><IntegrationOverdueBadge /></div> : integrationAlert(row) && <div><OptilexAlertBadge /></div>)}
                  </div>
                </div>
              </PropRow>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// Toggle segmenté animé (remplace le dropdown Oui/Non). Pastille qui glisse en
// spring (navy -> vert quand positif) + check qui pop. labels[1] = état positif.
// `disabled` (rôles en lecture seule) : la valeur reste affichée, les deux boutons sont désactivés.
function StatusToggle({ value, onChange, labels = ["Non", "Oui"], disabled = false }) {
  return (
    <div style={{ position: "relative", display: "grid", gridTemplateColumns: "1fr 1fr", background: "var(--o-fill)", borderRadius: 9, minWidth: 150, userSelect: "none", flexShrink: 0 }}
      {...(disabled ? { title: READ_ONLY_TITLE, "data-read-only": "true" } : {})}>
      <motion.div
        animate={{ x: value ? "100%" : "0%", backgroundColor: value ? GREEN : NAVY }}
        transition={{ type: "spring", stiffness: 480, damping: 34 }}
        style={{ position: "absolute", top: 0, left: 0, width: "50%", height: "100%", borderRadius: 9, zIndex: 0, boxShadow: "0 1px 3px rgba(43,41,39,.126)" }}
      />
      {labels.map((lab, i) => {
        const active = (i === 1) === !!value;
        return (
          <button key={i} type="button" onClick={() => onChange(i === 1)} disabled={disabled}
            style={{ position: "relative", zIndex: 1, border: "none", background: "transparent", cursor: "pointer",
              padding: "7px 6px", fontSize: 12.5, fontWeight: 500, fontFamily: "inherit",
              color: active ? "#fff" : MUTED, transition: "color 0.25s",
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, whiteSpace: "nowrap" }}>
            {i === 1 && (
              <motion.svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"
                initial={false} animate={{ scale: active ? 1 : 0, opacity: active ? 1 : 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }} style={{ overflow: "visible" }}>
                <path d="M20 6 9 17l-5-5" />
              </motion.svg>
            )}
            {lab}
          </button>
        );
      })}
    </div>
  );
}

// Cellule date éditable inline dans le tableau (clic = saisir/modifier la date d'onboarding).
// Stoppe la propagation pour ne PAS ouvrir la fiche ; désactivée -> texte simple (clic = ouvre la fiche).
function TableDateEdit({ value, onSave, disabled }) {
  const [editing, setEditing] = useState(false);
  const cancelRef = useRef(false);
  if (disabled) return <span style={{ color: value ? TEXT : "var(--o-faint)" }}>{fmtDT(value) || "—"}</span>;
  if (editing) {
    return (
      <input type="date" autoFocus defaultValue={toDateInput(value)}
        onClick={(e) => e.stopPropagation()}
        onBlur={(e) => { if (cancelRef.current) { cancelRef.current = false; setEditing(false); return; } onSave(e.target.value || null); setEditing(false); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { cancelRef.current = true; setEditing(false); } }}
        style={{ ...inputStyle, width: 140, padding: "4px 7px", fontSize: 12.5 }} />
    );
  }
  return (
    <button type="button" title="Saisir/modifier la date d'onboarding"
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
      style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit",
        display: "inline-flex", alignItems: "center", gap: 6, color: value ? TEXT : "var(--o-faint)" }}>
      {fmtDT(value) || "—"}
      <span className="ob-edit" style={{ display: "inline-flex", lineHeight: 0 }}><PencilIcon /></span>
    </button>
  );
}

// Ligne RDV : date (planifiée ou saisie manuellement) + toggle "effectué" + lien (optionnel).
// onDate présent -> crayon pour saisir/modifier la date à la main (antériorité).
// `readOnly` (rôles en lecture seule) : bascule, crayon, « Reprogrammer » et « Annuler » visibles, désactivés.
function RdvRow({ label, date, done, editable, onToggle, link, onDate, meetLink, onReschedule, onCancel, launch = null, readOnly = false }) {
  const [editing, setEditing] = useState(false);
  const cancelRef = useRef(false);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 12px", borderRadius: 10, border: `1px solid ${BORDER}`, background: "var(--o-fill)" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: MUTED }}>{label}</div>
        {editing ? (
          <input type="date" autoFocus defaultValue={toDateInput(date)}
            onBlur={(e) => { if (cancelRef.current) { cancelRef.current = false; setEditing(false); return; } onDate(e.target.value || null); setEditing(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { cancelRef.current = true; setEditing(false); } }}
            style={{ ...inputStyle, width: 156, padding: "6px 9px", fontSize: 13, marginTop: 2 }} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <div style={{ fontSize: 14, fontWeight: 500, color: date ? TEXT : "var(--o-faint)" }}>
              {fmtDT(date) || "—"}{launch?.end ? <span style={{ color: MUTED, fontWeight: 400 }}> – {String(launch.end).slice(11, 13)}h{String(launch.end).slice(14, 16)}</span> : null}
            </div>
            {onDate && (
              <button type="button" onClick={() => setEditing(true)} title="Saisir/modifier la date"
                style={{ border: "none", background: "transparent", padding: 2, cursor: "pointer", color: MUTED, display: "inline-flex", lineHeight: 0 }}
                {...(readOnly ? READ_ONLY_PROPS : {})}>
                <PencilIcon />
              </button>
            )}
          </div>
        )}
        {/* Lancement (dev 19/11/2026) : le juriste réel du rendez-vous, tel que la réservation le suit dans Google. */}
        {launch?.juriste && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 12, color: TEXT }}>
            <HostFace name={launch.juriste} size={18} />
            <span style={{ fontWeight: 500 }}>{launch.juriste}</span>
            <span style={{ color: MUTED }}>· {launch.minutes} min</span>
          </div>
        )}
        {link && <RdvLink url={link} />}
        {(onReschedule || onCancel) && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            {onReschedule && <button type="button" className="ob-rdv-action" onClick={onReschedule} {...(readOnly ? READ_ONLY_PROPS : {})}>Reprogrammer</button>}
            {onCancel && <button type="button" className="ob-rdv-action is-danger" onClick={onCancel} {...(readOnly ? READ_ONLY_PROPS : {})}>Annuler</button>}
          </div>
        )}
        {meetLink && (
          <a href={meetLink} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 6, padding: "4px 10px", borderRadius: 8, background: GREEN + "14", border: `1px solid ${GREEN}44`, color: GREEN, fontSize: 11.5, fontWeight: 500, textDecoration: "none" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 8-6 4 6 4V8Z" /><rect width="14" height="12" x="2" y="6" rx="2" /></svg>
            Rejoindre le Meet
          </a>
        )}
      </div>
      {editable && <StatusToggle value={!!done} onChange={onToggle} labels={["À venir", "Effectué"]} disabled={readOnly} />}
    </div>
  );
}

// Lien de prise de RDV (fiscal/social) : ouvrir dans un onglet + copier.
function RdvLink({ url }) {
  const [copied, setCopied] = useState(false);
  const copy = (e) => {
    e.preventDefault(); e.stopPropagation();
    try { navigator.clipboard.writeText(url); } catch { /* fallback: sélection manuelle */ }
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 5 }}>
      <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
        style={{ fontSize: 11.5, fontWeight: 500, color: NAVY, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
        Lien de prise de RDV
      </a>
      <button type="button" onClick={copy}
        style={{ border: "none", background: "transparent", cursor: "pointer", fontSize: 11, fontWeight: 500, color: copied ? GREEN : MUTED, padding: 0, fontFamily: "inherit" }}>
        {copied ? "copié ✓" : "copier"}
      </button>
    </div>
  );
}

// Lien de signature Opti'Lex (copier) + relance native Yousign (double-clic de confirmation).
function OptilexSignatureBlock({ email, chosenEmail, refreshKey }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [relance, setRelance] = useState(null); // null | 'sending' | 'sent' | 'error'

  useEffect(() => {
    let alive = true;
    setLoading(true); setData(null); setConfirming(false); setRelance(null);
    apiClient.get(`/api/v1/optilex/optilex-signature?email=${encodeURIComponent(email)}`)
      .then((r) => { if (alive) { setData(r); setLoading(false); } })
      .catch(() => { if (alive) { setData({ available: false }); setLoading(false); } });
    return () => { alive = false; };
  }, [email, refreshKey]);

  const link = data?.signature_link;
  const canRelaunch = RELAUNCH_ROLES.includes(roleOf());
  const canRemind = data?.can_remind && canRelaunch;

  const copy = () => {
    if (!link) return;
    try { navigator.clipboard.writeText(link); } catch { /* fallback: sélection manuelle */ }
    setCopied(true); setTimeout(() => setCopied(false), 1600);
  };

  const sendReminder = async () => {
    setRelance("sending"); setConfirming(false);
    try { await apiClient.post("/api/v1/optilex/optilex-reminder", { email }); setRelance("sent"); }
    catch { setRelance("error"); setTimeout(() => setRelance(null), 2600); }
  };

  if (loading) return <div style={{ fontSize: 13, color: MUTED }}>Chargement du lien…</div>;
  if (!data?.available || !link) return <div style={{ fontSize: 13, color: "var(--o-faint)" }}>Lien de signature indisponible.</div>;

  const done = relance === "sent";
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input readOnly value={link} onFocus={(e) => e.target.select()}
          style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: 11.5, color: MUTED, background: "var(--o-fill)" }} />
        <button onClick={copy}
          style={{ flexShrink: 0, padding: "8px 14px", borderRadius: 8, border: "none", background: copied ? GREEN : NAVY, color: "#fff", fontSize: 12.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", transition: "background 0.2s" }}>
          {copied ? "Copié ✓" : "Copier"}
        </button>
      </div>

      {canRemind && (
        <>
          <div style={{ fontSize: 11.5, color: MUTED, margin: "10px 0 6px" }}>
            Rappel Yousign à <strong style={{ color: TEXT }}>{data.recipient || chosenEmail || email}</strong>
          </div>
          <button onClick={confirming ? sendReminder : () => setConfirming(true)}
            onMouseLeave={() => { if (relance !== "sending") setConfirming(false); }}
            disabled={relance === "sending" || done}
            style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "10px 0", borderRadius: 9, border: confirming ? "none" : `1px solid ${NAVY}`, fontSize: 13, fontWeight: 500, fontFamily: "inherit",
              background: done ? GREEN : confirming ? "#c5221f" : "transparent",
              color: done || confirming ? "#fff" : NAVY, cursor: relance === "sending" || done ? "default" : "pointer", transition: "all 0.2s" }}>
            {!done && relance !== "sending" && <MailIcon />}
            {done ? "Rappel envoyé ✓" : relance === "sending" ? "Envoi…" : relance === "error" ? "Échec, réessayer" : confirming ? "Confirmer l'envoi du rappel" : "Relancer le client"}
          </button>
        </>
      )}
      {!canRemind && canRelaunch && <div style={{ fontSize: 12, color: MUTED, marginTop: 8 }}>Rappel indisponible (statut : {data.signer_status || data.optilex_status || "—"}).</div>}
      {!canRelaunch && (
        <div style={{ fontSize: 12, color: MUTED, marginTop: 8, lineHeight: 1.5 }}>
          Adresse d'envoi actuelle : <strong style={{ color: TEXT }}>{data.recipient || chosenEmail || email}</strong>.
          {" "}La relance est faite par le cabinet : utilisez « Prévenir le cabinet partenaire » en haut de la fiche.
        </div>
      )}
    </div>
  );
}

// Forcage d'envoi du contrat Opti'Lex encore PLANIFIE (cas special : RDV d'integration le
// jour meme de la signature Owner). Rejoue le dispatch existant cote api-owner (envoi immediat
// + emails) sans toucher la regle de planification ni le flux. Double-clic de confirmation.
function ForceSendBlock({ email, scheduledAt, onForced }) {
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState(null); // null | 'sending' | 'sent' | 'error'

  const doForce = async () => {
    setState("sending"); setConfirming(false);
    try {
      await apiClient.post("/api/v1/optilex/force-send-contract", { email });
      setState("sent");
      setTimeout(() => { onForced && onForced(); }, 1200);
    } catch {
      setState("error"); setTimeout(() => setState(null), 2800);
    }
  };

  const done = state === "sent";
  const sending = state === "sending";
  return (
    <>
      <SecTitle icon="signature">Contrat Opti'Lex planifie</SecTitle>
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 12, color: MUTED, marginBottom: 8, lineHeight: 1.5 }}>
          Le contrat Opti'Lex partira automatiquement{scheduledAt && <> le <strong style={{ color: TEXT }}>{fmt(scheduledAt)}</strong></>}.
          {" "}Cas special (RDV d'integration le jour meme) : force l'envoi maintenant.
        </div>
        <button onClick={confirming ? doForce : () => setConfirming(true)}
          onMouseLeave={() => { if (!sending) setConfirming(false); }}
          disabled={sending || done}
          style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "10px 0", borderRadius: 9, border: confirming ? "none" : `1px solid ${NAVY}`, fontSize: 13, fontWeight: 500, fontFamily: "inherit",
            background: done ? GREEN : confirming ? "#c5221f" : "transparent",
            color: done || confirming ? "#fff" : NAVY, cursor: sending || done ? "default" : "pointer", transition: "all 0.2s" }}>
          {!done && !sending && <MailIcon />}
          {done ? "Contrat envoye ✓" : sending ? "Envoi…" : state === "error" ? "Echec, reessayer" : confirming ? "Confirmer l'envoi immediat" : "Forcer l'envoi du contrat Opti'Lex"}
        </button>
      </div>
    </>
  );
}

// Renouvellement d'un contrat Opti'Lex EXPIRE : recree une demande de signature Yousign.
function RenewBlock({ email, sentAt, onRenewed, bare = false }) {
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState(null); // null | 'sending' | 'sent' | 'error'
  // La confirmation s'annule seule après 5 s (dev 10/11/2026). Plus d'annulation à la sortie de la souris :
  // « Confirmer » est plus court que « Renouveler » et le bouton, calé à droite, sortait de sous le curseur au
  // premier clic, ce qui annulait aussitôt la confirmation (« j'appuie sur Renouveler, rien ne se passe »).
  useEffect(() => {
    if (!confirming) return undefined;
    const t = setTimeout(() => setConfirming(false), 5000);
    return () => clearTimeout(t);
  }, [confirming]);

  const doRenew = async () => {
    setState("sending"); setConfirming(false);
    try {
      await apiClient.post("/api/v1/optilex/renew-contract", { email });
      setState("sent");
      setTimeout(() => { onRenewed && onRenewed(); }, 1200);
    } catch {
      setState("error"); setTimeout(() => setState(null), 2800);
    }
  };

  const done = state === "sent";
  const sending = state === "sending";
  // `bare` : le bouton seul, dans la barre « Convention Opti'Lex » en tête de fiche (titre et date y sont déjà).
  if (bare) {
    return (
      <button type="button" className={`ocv-btn${done ? " is-done" : confirming ? " is-confirm" : ""}`}
        onClick={confirming ? doRenew : () => setConfirming(true)} disabled={sending || done}>
        {!done && !sending && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3.5V8h4.5" /><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 20.5V16h-4.5" /></svg>}
        {done ? "Renouvelée ✓" : sending ? "Envoi…" : state === "error" ? "Échec, réessayer" : confirming ? "Confirmer" : "Renouveler"}
      </button>
    );
  }
  return (
    <>
      <SecTitle icon="signature">Contrat Opti'Lex expiré</SecTitle>
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 12, color: MUTED, marginBottom: 8, lineHeight: 1.5 }}>
          La demande de signature Opti'Lex a expiré{sentAt && <> (envoyée le <strong style={{ color: TEXT }}>{fmt(sentAt)}</strong>)</>}.
          {" "}Renouvelle-la pour renvoyer le contrat à signer au client.
        </div>
        <button onClick={confirming ? doRenew : () => setConfirming(true)}
          disabled={sending || done}
          style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "10px 0", borderRadius: 9, border: confirming ? "none" : `1px solid ${NAVY}`, fontSize: 13, fontWeight: 500, fontFamily: "inherit",
            background: done ? GREEN : confirming ? "#c5221f" : "transparent",
            color: done || confirming ? "#fff" : NAVY, cursor: sending || done ? "default" : "pointer", transition: "all 0.2s" }}>
          {!done && !sending && <MailIcon />}
          {done ? "Contrat renouvelé ✓" : sending ? "Envoi…" : state === "error" ? "Échec, réessayer" : confirming ? "Confirmer le renouvellement" : "Renouveler le contrat Opti'Lex"}
        </button>
      </div>
    </>
  );
}

// ── PANNEAU DÉTAILS (slide-in droite, façon Notion) ──────────────────────────
// Toutes les dates de situation utilisent le calendrier français partagé.
// La validation se fait en quittant le contrôle complet ou avec Entrée.
// Sans onChange (lecture seule) : le même champ, désactivé, avec la date enregistrée.
function DateRow({ label, value, onChange }) {
  const committed = toDateInput(value);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ fontSize: 13.5, fontWeight: 500, color: TEXT }}>{label}</div>
      {onChange ? (
        <BoardStateDateInput key={committed} value={committed} label={label} onChange={onChange}
          style={{ ...inputStyle, width: 168, padding: "7px 10px", fontSize: 12.5 }} />
      ) : (
        <input type="text" aria-label={label} value={fmt(committed)} placeholder="jj/mm/aaaa" readOnly
          style={{ ...inputStyle, width: 168, padding: "7px 10px", fontSize: 12.5 }} {...READ_ONLY_PROPS} />
      )}
    </div>
  );
}

// Libellé des dates d'une entrée d'historique (Pause = période, sinon date d'effet).
const etatHistDates = (h) => {
  if (h.etat === "Pause") {
    const start = h.etat_date ? `Début ${fmt(h.etat_date)}` : "Début —";
    const end = h.pause_end_date ? ` → fin ${fmt(h.pause_end_date)}`
      : h.pause_relance_date ? ` → relance ${fmt(h.pause_relance_date)}` : " → fin indéterminée";
    return start + end;
  }
  return h.etat_date ? fmt(h.etat_date) : "—";
};
// Auteur affiché d'un changement d'état : nom/prénom (users.full_name résolu côté back via
// created_by_name, Owner ET cabinet), sinon libellé pour les imports d'antériorité, sinon email.
const etatAuthor = (h) => {
  if (h.created_by_name) return h.created_by_name;
  const by = h.created_by;
  if (!by) return "";
  if (/^import/i.test(by)) return "Antériorité (import)";
  return String(by).split("@")[0];
};

// Bloc "État du client" (détail, sous le SIREN) : sélecteur d'état + date(s) selon l'état
// (fiscaliste), révélation animée. Toute pose passe par changeEtat -> trace l'historique.
// `bare` : sans libellé, pour la ligne « Situation » des propriétés de la fiche.
// `onConservation` (dev 17/11/2026) : la fiche de conservation enregistrée, la fiche relit le board et son historique.
function EtatSection({ row, num, changeEtat, compact = false, bare = false, onConservation }) {
  const readOnly = isBoardReadOnly();  // rôles en lecture seule : état affiché, dates en champs désactivés
  const [conservationOpen, setConservationOpen] = useState(false);
  const etat = row.etat_manuel || displayEtat(row);  // le détail montre l'état POSÉ (pour éditer sa date d'effet, même s'il est encore prévu)
  const cfg = ETAT_DATE_CONFIG[etat];
  // Mode fin de pause : connue (date de fin) vs indéterminée (date de relance). Dérivé des
  // données UNIQUEMENT au changement de client : le choix local du toggle ne doit pas être
  // écrasé par la MAJ optimiste qui suit (sinon snap-back visuel du toggle).
  const [pauseMode, setPauseMode] = useState("connue");
  useEffect(() => {
    setPauseMode(row.pause_relance_date && !row.pause_end_date ? "indeterminee" : "connue");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.numero_client]);
  // Applique un changement de date en conservant l'état + les autres dates courantes.
  const applyDate = readOnly ? undefined : (chg) => changeEtat(num, {
    etat, etat_date: row.etat_date, pause_end_date: row.pause_end_date,
    pause_relance_date: row.pause_relance_date, ...chg,
  });
  const dateChange = (build) => (applyDate ? (d) => applyDate(build(d)) : undefined);
  return (
    <div style={{ marginBottom: compact || bare ? 0 : 22, minWidth: 0, ...(compact && (cfg || isEtatPending(row)) ? { gridColumn: "1 / -1" } : {}) }}>
      {bare ? null : compact ? <div style={{ fontSize: 12, color: MUTED, marginBottom: 5 }}>Situation du client</div> : <SecTitle icon="etat">État du client</SecTitle>}
      <EtatPicker etat={etat} disabled={!num || readOnly} onPick={(v) => changeEtat(num, { etat: v })} />
      {/* Client « En cours de résiliation » ou « de rétractation » (dev 18/11/2026) : après son appel, le Client Success
          remplit la fiche de conservation ; « Repêché » le garde client. */}
      {num && !readOnly && CONSERVATION_STATES.includes(row.etat_manuel) && CONSERVATION_ROLES.includes(roleOf()) && (
        <button type="button" className="ob-btn-ghost" onClick={() => setConservationOpen(true)}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 9, fontSize: 12, padding: "5px 11px" }}>
          <PencilIcon size={13} />Fiche de conservation
        </button>
      )}
      {conservationOpen && <ConservationModal row={row} num={num} onClose={() => setConservationOpen(false)}
        onSaved={() => onConservation?.()} />}
      {num && row.finance_review_status === 'pending' && <div style={{marginTop:9,padding:'8px 10px',borderRadius:8,background:'light-dark(#fff8e9, var(--o-yellow-bg-d))',color:'light-dark(#866013, var(--o-yellow-d))',fontSize:12,lineHeight:1.5}}>
        Situation enregistrée dans le board. La finance doit en traiter les conséquences sur les montants ; elle ne valide pas le changement de situation.
      </div>}
      {num && isEtatPending(row) && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 9, padding: "6px 10px", borderRadius: 8, background: "light-dark(#fde9da, var(--o-peach-bg-d))", color: "light-dark(#c2500e, var(--o-peach-d))", fontSize: 12, fontWeight: 500, lineHeight: 1.45 }}>
          <span style={{ flexShrink: 0 }}>⏳</span>
          {row.etat_date
            ? `${row.etat_manuel} prévue le ${fmt(row.etat_date)} — pas encore effective.`
            : `${row.etat_manuel} : renseignez la date d'effet (obligatoire).`}
        </div>
      )}
      {/* Contrat en vol (vente pas encore déclarée -> pas de n° client) : l'état est calculé,
          en lecture seule. On le DIT au lieu de laisser un badge muet. */}
      {!num && (
        <div style={{ fontSize: 11.5, color: MUTED, marginTop: 8 }}>
          État calculé automatiquement · modifiable une fois la vente déclarée.
        </div>
      )}
      {/* Pause échue : le rappel d'action est aussi visible sur la fiche. */}
      {(() => {
        const h = etatHint(row);
        return h && h.urgent ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 9, fontSize: 12, fontWeight: 500, color: "light-dark(#c2500e, var(--o-peach-d))" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
            </svg>
            {h.text.charAt(0).toUpperCase() + h.text.slice(1)}
          </div>
        ) : null;
      })()}
      <AnimatePresence initial={false}>
        {cfg && num && (
          <motion.div key={etat} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: "visible" }}>
            <div style={{ paddingTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
              {cfg.pause ? (
                <>
                  <DateRow label="Début de pause" value={row.etat_date} onChange={dateChange((d) => ({ etat_date: d }))} />
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: TEXT }}>Fin de pause</div>
                    {/* Flip PUREMENT LOCAL : un clic exploratoire ne détruit jamais une date en
                        base ni dans l'audit. La persistance passe par la saisie de la date
                        elle-même (les DateRow nullent la contrepartie au commit). */}
                    <StatusToggle value={pauseMode === "connue"} labels={["Indéterminée", "Connue"]}
                      onChange={(v) => setPauseMode(v ? "connue" : "indeterminee")} />
                  </div>
                  {pauseMode === "connue"
                    ? <DateRow label="Fin de pause" value={row.pause_end_date} onChange={dateChange((d) => ({ pause_end_date: d, pause_relance_date: null }))} />
                    : <DateRow label="Relancer le" value={row.pause_relance_date} onChange={dateChange((d) => ({ pause_relance_date: d, pause_end_date: null }))} />}
                </>
              ) : (
                <DateRow label={cfg.label} value={row.etat_date} onChange={dateChange((d) => ({ etat_date: d }))} />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Timeline verticale de l'historique des états (audit fiscaliste), dans l'ordre du temps : le plus ancien en haut
// (dev 17/11/2026). Avec les fiches de conservation et les no shows d'onboarding du client, sur le même fil.
function EtatHistory({ num, version }) {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const prevNum = useRef(null);
  useEffect(() => {
    if (!num) return undefined;
    let alive = true;
    // changement de client : on vide d'abord (évite d'afficher l'historique du client précédent).
    if (prevNum.current !== num) { setItems([]); setLoaded(false); prevNum.current = num; }
    apiClient.get(`/api/v1/optilex/etat-history?numero_client=${encodeURIComponent(num)}`)
      .then((r) => { if (alive) setItems(historyItems(r)); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [num, version]);
  // Rien tant qu'on ne SAIT pas qu'il y a quelque chose à montrer : évite le flash du titre
  // (apparu puis retiré) sur les clients sans historique, à chaque ouverture de fiche.
  if (!num || !loaded || items.length === 0) return null;
  const line = { fontSize: 11.5, color: MUTED, marginTop: 1, overflowWrap: "anywhere" };
  const foot = { fontSize: 10.5, color: "var(--o-icon)", marginTop: 1 };
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: "hidden" }}>
    <div style={{ marginBottom: 22 }}>
      <SecTitle icon="histo" style={{ marginBottom: 12 }}>Historique des états</SecTitle>
      <div style={{ position: "relative", paddingLeft: 20 }}>
        <div style={{ position: "absolute", left: 4, top: 5, bottom: 5, width: 2, background: BORDER }} />
        {items.map((h, i) => {
          const st = ETAT_STYLE[h.etat] || {};
          const pin = (icon) => <span style={{ position: "absolute", left: -22, top: 1, padding: 1, borderRadius: "50%", background: CARD, lineHeight: 0, color: TEXT }}>{icon}</span>;
          return (
            <motion.div key={h.key} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1], delay: Math.min(i, 6) * 0.03 }}
              style={{ position: "relative", paddingBottom: i === items.length - 1 ? 0 : 15 }}>
              {h.kind === "conservation" ? (
                <>
                  {pin(h.issue === "repeche" ? <LifebuoyIcon size={12} /> : <EtatIcon etat={RESILIATION} size={12} />)}
                  <div style={{ fontSize: 13, fontWeight: 500, color: h.issue === "repeche" ? GREEN : TEXT }}>Fiche de conservation · {h.issue_label}</div>
                  <div style={line}>Motifs : {h.motifs}</div>
                  {h.actions && <div style={line}>Proposé ou fait : {h.actions}</div>}
                  {h.rdv_slot && <div style={line}>Rendez-vous de 30 min le {slotLabel(h.rdv_slot)}</div>}
                  <div style={foot}>{h.author_name ? `${h.author_name} · ` : ""}{timeAgo(h.created_at)}</div>
                </>
              ) : h.kind === "no_show" ? (
                <>
                  {pin(<GhostIcon size={12} />)}
                  <div style={{ fontSize: 13, fontWeight: 500, color: TEXT }}>{noShowLine(h)}</div>
                  {/* Retrouvé par la statistique de la Finance : sa preuve (« Déplacé au … par … »), comme sur la page Finance. */}
                  {h.proofs?.[0] && <div style={line}>{h.proofs[0]}</div>}
                  <div style={foot}>{timeAgo(h.created_at)}</div>
                </>
              ) : (
                <>
                  {/* Même icône d'état que le tableau et les onglets (dev 29/10/2026), posée sur le fil. */}
                  {pin(<EtatIcon etat={h.etat} size={12} />)}
                  <div style={{ fontSize: 13, fontWeight: 500, color: st.fg || TEXT }}>{h.etat}</div>
                  <div style={line}>{etatHistDates(h)}</div>
                  <div style={foot}>
                    {etatAuthor(h) ? `${etatAuthor(h)} · ` : ""}{timeAgo(h.created_at)}
                  </div>
                </>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
    </motion.div>
  );
}

// Pop-up "Agenda du client" : consolide les RDV standards (fiche) + les RDV
// juristes (GET /optilex/client-agenda) en une timeline, avec le juriste de
// référence (= dernier juriste "booked"). createPortal -> fontFamily Inter remise
// sur le root du portail (sort du conteneur de police sinon).
function ClientAgendaModal({ row, num, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    apiClient.get(`/api/v1/optilex/client-agenda?numero_client=${encodeURIComponent(num)}`)
      .then((r) => { if (alive) { setData(r); setLoading(false); } })
      .catch(() => { if (alive) { setData({ rdv: [], reference_jurist: null, count: 0 }); setLoading(false); } });
    return () => { alive = false; };
  }, [num]);

  const items = useMemo(() => {
    const std = [
      { key: "onb", label: "Onboarding Owner", type: "Owner", date: row.rdv_onboarding_date_manual || row.rdv_onboarding_date || row.rdv_onboarding_done_date, done: row.rdv_onboarding_done },
      { key: "fis", label: "Lancement fiscal", type: "Opti'Lex", date: launchDate(row, "fiscal"), done: row.rdv_fiscal_done },
      { key: "soc", label: "Lancement social", type: "Opti'Lex", date: launchDate(row, "social"), done: row.rdv_social_done },
    ].filter((x) => x.date).map((x) => ({ ...x, kind: "standard", when: String(x.date) }));
    const jur = ((data && data.rdv) || []).map((b, i) => ({
      key: `jur-${b.juriste_email || ""}-${b.slot_start || i}`,
      label: b.summary || `RDV juriste ${b.team || ""}`.trim(),
      juriste: `${b.juriste_name || "Juriste"}${b.team ? " · " + b.team : ""}`,
      cancelled: b.status === "cancelled",
      kind: "jurist", when: String(b.slot_start),
    }));
    return [...std, ...jur].sort((a, b) => (b.when || "").localeCompare(a.when || ""));
  }, [row, data]);

  // Heure d'un RDV. DEUX conventions cohabitent ici, ne jamais les confondre :
  //  - RDV CRM (kind 'standard') : heure-MUR déjà en heure de Paris -> on lit la
  //    chaîne telle quelle (une conversion la décalerait de 1 à 2 h) ;
  //  - RDV juristes (kind 'jurist', venus du SaaS) : vrais instants UTC -> on
  //    convertit vers Europe/Paris.
  const wallTime = (s) => { const m = String(s).match(/T(\d{2}):(\d{2})/); return m ? `${m[1]}:${m[2]}` : null; };
  const timeOf = (it) => {
    const s = String(it?.when || "");
    if (!/T\d\d:\d\d/.test(s)) return "·";
    if (it.kind === "standard") return wallTime(s) || "·";
    try { return new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }); }
    catch { return "·"; }
  };
  // Groupe les RDV par JOUR, jour le plus récent d'abord -> vue agenda.
  const days = useMemo(() => {
    const dayKey = (it) => {
      if (it.kind === "standard") return String(it.when).slice(0, 10);
      try { return new Date(it.when).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); }
      catch { return String(it.when).slice(0, 10); }
    };
    const dayLabel = (key) => {
      try { return new Date(`${key}T00:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
      catch { return key; }
    };
    const map = new Map();
    for (const it of items) {
      const k = dayKey(it);
      if (!map.has(k)) map.set(k, { key: k, label: dayLabel(k), items: [] });
      map.get(k).items.push(it);
    }
    return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
  }, [items]);

  const ref = data && data.reference_jurist;
  // Chiffres-clés : le prochain rendez-vous à venir (non annulé), le total et ceux déjà faits.
  const nowIso = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const upcoming = [...items].filter((it) => !it.cancelled && !it.done && String(it.when).slice(0, 10) >= nowIso)
    .sort((a, b) => String(a.when).localeCompare(String(b.when)))[0];
  const doneCount = items.filter((it) => it.done).length;
  const shortDay = (it) => { const k = String(it.when).slice(0, 10); try { return new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", ""); } catch { return k; } };
  const toneOf = (it) => (it.cancelled ? "#cfc9c0" : it.kind === "jurist" ? "#6c62d8" : it.type === "Owner" ? NAVY : "#3e7d5a");

  // Même mise en page que « Faire l'onboarding » et « Créances » (dev 29/10/2026, « better this pop up same way »).
  return createPortal(
    <div className="ag" style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose}
        style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)", backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)" }} />
      <motion.div className="ag-modal" role="dialog" aria-modal="true" aria-label="Agenda du client"
        initial={{ opacity: 0, scale: 0.94, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}>
        <header className="ag-head">
          <div style={{ minWidth: 0 }}>
            <h3>Agenda du client</h3>
            <p>{ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || row.numero_client}</p>
          </div>
          <button type="button" className="ag-close" onClick={onClose} aria-label="Fermer">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>
        <div className="ag-body ofd">
          <div className="ofd-stats">
            <Stat i={0} label="Juriste référent" value={ref ? String(ref.name || "").split(" ")[0] : "Aucun"}
              sub={ref ? [String(ref.name || "").split(" ").slice(1).join(" "), ref.team].filter(Boolean).join(" · ") : "pas encore de RDV"} art="person" />
            <Stat i={1} label="Prochain RDV" value={upcoming ? shortDay(upcoming) : "Aucun"} sub={upcoming ? `${timeOf(upcoming)} · ${String(upcoming.label).split(" · ")[0]}` : "rien de prévu"} art="calendar" />
            <Stat i={2} label="Rendez-vous" value={loading ? "…" : String(items.length)} sub={`dont ${doneCount} effectué${doneCount > 1 ? "s" : ""}`} art="stack" />
          </div>
          {loading ? (
            <p className="ofd-note">Chargement de l'agenda…</p>
          ) : items.length === 0 ? (
            <p className="ofd-note">Aucun rendez-vous enregistré.</p>
          ) : days.map((d, di) => (
            <Panel key={d.key} title={<span className="ag-day">{d.label}</span>}>
              <div className="ag-list">
                {d.items.map((it, ii) => (
                  <div key={it.key} className={`ag-item${it.cancelled ? " is-cancelled" : ""}`} style={{ "--ag-tone": toneOf(it), "--ag-i": di * 2 + ii }}>
                    <span className="ag-time">{timeOf(it)}</span>
                    <span className="ag-bar" />
                    <div className="ag-tx">
                      <strong>{it.label}</strong>
                      <small>{it.kind === "jurist" ? (it.juriste || "Juriste") + (it.cancelled ? " · annulé" : "") : it.type}</small>
                    </div>
                    {it.kind === "standard" && <Tag tone={it.done ? GREEN : MUTED}>{it.done ? "Effectué" : "À venir"}</Tag>}
                    {it.cancelled && <Tag tone="#c5221f">Annulé</Tag>}
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

// ── En-tête de la fiche (dev 10/11/2026) : le gabarit de la fiche Finance. Qui est le client, où il en est, et trois
//    repères lus d'un coup d'œil. Rien ne s'y règle : la situation, la météo et les coordonnées se modifient juste
//    dessous, dans les propriétés.
const ONBOARDING_TILE = { done: "Réalisé", venir: "À venir", confirm: "À confirmer", todo: "À faire", noshow: "No show" };
// Ancienneté depuis la signature du contrat Owner : « 12 jours », « 7 mois », « 1 an 2 mois ».
function sinceSigned(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = _todayParisISO().split("-").map(Number);
  let months = (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
  if (months < 1) {
    const days = Math.max(0, Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000));
    return days === 0 ? "Aujourd'hui" : `${days} jour${days > 1 ? "s" : ""}`;
  }
  const years = Math.floor(months / 12);
  months %= 12;
  if (!years) return `${months} mois`;
  return `${years} an${years > 1 ? "s" : ""}${months ? ` ${months} mois` : ""}`;
}
function FicheTile({ i, label, icon, value, note, reduce }) {
  return (
    <motion.div className="ob-fh-tile" initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.34, delay: 0.04 + i * 0.05, ease: [0.16, 1, 0.3, 1] } }}
      whileHover={reduce ? undefined : { y: -2, transition: { duration: 0.18 } }}>
      <span className="ob-fh-tile-k">{label}{icon}</span>
      <span className="ob-fh-tile-v" title={typeof value === "string" ? value : undefined}>{value}</span>
      <span className="ob-fh-tile-n" title={note}>{note}</span>
    </motion.div>
  );
}
function FicheHeader({ row, full, onToggleFull, onClose, onStartOnboarding }) {
  const reduce = useReducedMotion();
  const num = row.numero_client;
  const name = coordName(row);
  const company = companyName(row);
  const etat = displayEtat(row);
  const weather = weatherPresentation(row.meteo_score, row.meteo_context);
  const situation = onboardingSituation(row, _todayParisISO(), { exited: isOutOfOnboarding(etat) });
  const onboardingDate = onboardingDateOf(row);
  const onboardingNote = situation === "done" ? (onboardingDate ? `le ${fmt(onboardingDate)}` : "date non renseignée")
    : situation === "venir" ? `prévu le ${fmt(onboardingDate)}`
    : situation === "confirm" ? "en attente de qualification"
    : situation ? (onboardingDate ? `rendez-vous du ${fmt(onboardingDate)}` : "aucune date posée")
    : num ? "hors parcours" : "vente non déclarée";
  const signed = sigDateOf(row);
  return (
    <header className="ob-fh">
      <div className="ob-fh-top">
        <motion.div className="ob-fh-id" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}>
          <Avatar name={name} n={row.sheet_num} size={48} round />
          <div style={{ minWidth: 0 }}>
            <h1 className="ob-fh-name" title={name}>{name}</h1>
            {company && !sameName(company, name) && <div className="ob-fh-sub">{company}</div>}
          </div>
        </motion.div>
        <div className="ob-fh-actions">
          {/* « Rappel programmé » (dev 08/12/2026) : un rappel de 10 min dans l'agenda du Client Success qui clique. */}
          {/* « Faire l'onboarding » sous le rappel (dev 08/12/2026) : un onboarding à venir s'ouvre d'ici, sur le même
              parcours que le billet. */}
          {(() => {
            const reminder = num && REMINDER_ROLES.includes(roleOf()) && !isBoardReadOnly();
            const go = !!onStartOnboarding && situation === "venir" && !isBoardReadOnly();
            if (!reminder && !go) return null;
            return (
              <div className="ob-fh-stack">
                {reminder && <BoardReminder numero={num} name={name} />}
                {go && (
                  <motion.button type="button" className="ob-fh-go" whileTap={reduce ? undefined : { scale: 0.975 }} onClick={onStartOnboarding}>
                    <svg className="ob-fh-go-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ROCKET}</svg>
                    Faire l'onboarding
                  </motion.button>
                )}
              </div>
            );
          })()}
          <button type="button" className="ob-fh-ring" onClick={onToggleFull} title={full ? "Revenir au panneau" : "Afficher en plein écran"} aria-label={full ? "Revenir au panneau" : "Afficher en plein écran"}>
            {full ? <Minimize2 size={15} strokeWidth={1.9} /> : <Maximize2 size={15} strokeWidth={1.9} />}
          </button>
          {full && (
            <button type="button" className="ob-fh-ring is-close" onClick={onClose} title="Fermer" aria-label="Fermer la fiche">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      </div>
      {/* L'état et le secteur se lisent dans « Informations client » (dev 08/12/2026 : « pas besoin de le répéter »). */}
      <div className="ob-fh-meta">
        {num && <span className="ob-fh-chip">Client {clientNumber(num)}</span>}
      </div>
      <div className="ob-fh-tiles">
        <FicheTile i={0} reduce={reduce} label="Météo"
          icon={weather ? <MeteoIcon score={row.meteo_score} size={16} color={weather.color} /> : <CloudSun size={15} strokeWidth={1.9} />}
          value={weather ? weather.label : "À noter"}
          note={weather ? `${row.meteo_score}/5${row.meteo_at ? ` · ${timeAgo(row.meteo_at)}` : weather.legacy ? " · ancienne échelle" : ""}` : "aucune note posée"} />
        <FicheTile i={1} reduce={reduce} label="Onboarding" icon={<RefIcon name="calendar" size={16} strokeWidth={1.6} />}
          value={situation ? ONBOARDING_TILE[situation] : "—"} note={onboardingNote} />
        <FicheTile i={2} reduce={reduce} label="Client depuis" icon={<FileSignature size={15} strokeWidth={1.9} />}
          value={signed ? sinceSigned(signed) : "—"} note={signed ? `signé le ${fmt(signed)}` : "contrat Owner non signé"} />
      </div>
    </header>
  );
}

export function DetailPanel({ row, onClose, reload, reloadRatings, patch, changeEtat, etatHistVersion, recordMeteo, meteoHistVersion }) {
  const num = row.numero_client;
  // Plein écran : la même fiche sur toute la fenêtre, fiche à gauche et suivi à droite sur grand écran.
  const [full, setFull] = useState(false);
  // Rôles en lecture seule (RH) : la fiche se lit, aucun contrôle d'écriture (voir isBoardReadOnly).
  const readOnly = isBoardReadOnly();
  // Rafraîchit le bloc signature Opti'Lex après un changement d'email (le destinataire du
  // rappel Yousign est re-résolu côté backend) : bumpé par EmailSelect après le patch commité.
  const [sigRefresh, setSigRefresh] = useState(0);
  // Après une correction d'adresse par le Client Success : le bloc « Prévenir Lisa » se
  // positionne sur le motif « Adresse e-mail corrigée » (l'envoi reste un clic explicite).
  const [alertPrefill, setAlertPrefill] = useState(null);
  const [agendaOpen, setAgendaOpen] = useState(false); // pop-up "Agenda du client" (RDV standards + RDV juristes)
  const [reschedOpen, setReschedOpen] = useState(false); // pop-up "Recaler le RDV onboarding" (Vincent / facturation)
  const [cancelOpen, setCancelOpen] = useState(false);   // "fiscal" | "social" : annuler un RDV de lancement (30/09)
  const [apptVersion, setApptVersion] = useState(0);      // recalage fait depuis le parcours : il relit ses RDV
  const [onboardingOpen, setOnboardingOpen] = useState(false); // parcours « Faire l'onboarding » (Client Success)
  const [transferTo, setTransferTo] = useState(null);      // « Transférer à … » : animateur cible (dev 29/10/2026)
  const [noShowOpen, setNoShowOpen] = useState(false);     // « No show » depuis le billet d'onboarding (dev 18/11/2026)
  // Fiche de conservation ou no show qualifié (dev 17/11/2026) : le board se relit et l'historique de la fiche aussi.
  const [histBump, setHistBump] = useState(0);
  const afterHistory = () => { setHistBump((v) => v + 1); reload(); };
  const qualifyNoShow = async (day) => {
    await apiClient.post("/api/v1/optilex/onboarding-no-show", { numero_client: num, rdv_date: day });
    afterHistory();
  };
  // Le billet d'onboarding : le Client Success, qui mène le parcours, et la finance (dev 25/11/2026).
  const flowRole = ONBOARDING_FLOW_ROLES.includes(roleOf());
  const financeRole = FINANCE_ROLES.includes(roleOf());
  const onboardingHost = useOnboardingHost(num, (flowRole || financeRole) && canRescheduleOnboarding(row), apptVersion);
  const [onboardingBilling, reloadOnboardingBilling] = useOnboardingBilling(num, (flowRole || financeRole) && !row.rdv_onboarding_done
    && !!(row.rdv_onboarding_date_manual || row.rdv_onboarding_date), apptVersion);
  // Antériorité emails : à l'ouverture d'une fiche, on enregistre les emails vus (Owner + Opti'Lex
  // courant par SIREN) dans l'historique -> on garde la trace même quand l'email change ensuite,
  // pour pouvoir revenir à un email antérieur dans le dropdown. Best-effort (silencieux).
  // Une écriture : jamais pour les rôles en lecture seule (le serveur la refuserait).
  useEffect(() => {
    if (!num || readOnly) return;
    const emails = [];
    if (row.email) emails.push({ email: row.email, source: "owner" });
    if (row.email_optilex) emails.push({ email: row.email_optilex, source: "optilex" });
    if (emails.length) apiClient.post("/api/v1/optilex/email-history", { numero_client: num, emails }).catch(() => {});
  }, [num, row.email, row.email_optilex, readOnly]);
  // Étape du parcours e-mail Opti'Lex, sur une ligne : enveloppe grise (pas parti) ou verte (envoyé) et sa
  // date. On trace l'ENVOI (le dispatch Resend marque *_email_sent_at), pas l'ouverture.
  const emailStep = (label, trigger, sentAt) => {
    const sent = !!sentAt;
    return (
      <div className={`ob-step${sent ? " is-done" : ""}`}>
        <svg className="ob-step-ic" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ob-step-t">{label}</div>
          <div className="ob-step-s">{trigger}</div>
        </div>
        <div className="ob-step-r">
          {sent ? <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>Envoyé le {fmt(sentAt)}</> : "Non envoyé"}
        </div>
      </div>
    );
  };
  // Le parcours e-mail n'a de sens que pour un client dans le flux Opti'Lex (contrat
  // séparé) : un contrat groupé (inclus à l'Owner) n'a pas d'e-mails cabinet dédiés.
  const hasOptilexTrack = row.optilex_status != null || !!row.rdv_lancement_date || !!row.optilex_welcome_email_at || !!row.optilex_livret_email_at || !!row.optilex_docs_email_at || !!row.optilex_contract_forms_email_at;
  // Onglets (dev 29/10/2026) : le suivi du client sous les propriétés et les rendez-vous. Les panneaux restent
  // montés (cachés) : un brouillon de commentaire ou un dépliage survit au changement d'onglet. « Échanges »
  // est ouvert par défaut, ce qui garde l'ouverture directe sur le fil depuis une notification (?focus=comments).
  const [tab, setTab] = useState("echanges");
  const [echangesCount, setEchangesCount] = useState(0);
  // Dossier du client (pièces jointes, appels) : lu une fois pour les onglets Documents et Appels.
  const files = useClientFiles(num);
  const appointments = <>
          {/* RDV + statut "effectué" */}
          <div className="ob-sec" style={{ animationDelay: "0.2s" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <SecTitle icon="rdv" style={{ marginBottom: 0 }} hint="L'onboarding Owner et les rendez-vous du cabinet.">Rendez-vous</SecTitle>
            {num && (
              <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => setAgendaOpen(true)}
                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--o-hover)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = CARD; }}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 8, border: `1px solid ${BORDER}`, background: CARD, color: NAVY, fontSize: 12, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                Voir l'agenda
              </motion.button>
            )}
          </div>
          {ONBOARDING_FLOW_ROLES.includes(roleOf()) && !!num && row.onboarding_to_confirm && (
            <OnboardingToConfirm key={num} row={row}
              onDone={(d) => patch(num, { rdv_onboarding_done: true, rdv_onboarding_done_date: d })}
              onNotDone={() => patch(num, { rdv_onboarding_done: false })} onNoShow={qualifyNoShow} />
          )}
          {(flowRole || financeRole) && !!num ? (
            // Onglet Détails allégé (dev 24/09/2026) : un seul bouton, le reste vit dans le parcours.
            <OnboardingCard row={row} holdCut={onboardingOpen} onStart={flowRole ? () => setOnboardingOpen(true) : undefined} onDateSaved={reload}
              onManualDone={flowRole ? (d) => patch(num, { rdv_onboarding_done: true, rdv_onboarding_done_date: d }) : undefined}
              onReschedule={(kind) => setReschedOpen(kind)} onCancel={(kind) => setCancelOpen(kind)}
              hostInfo={onboardingHost} onTransfer={(t) => setTransferTo(t)} onNoShow={() => setNoShowOpen(true)}
              billing={onboardingBilling} onBillingChanged={() => { reloadOnboardingBilling(); afterHistory(); }}
              onLegDone={financeRole ? (field, v) => patch(num, { [field]: v }) : undefined} legLinks={financeRole} />
          ) : (
            // Liste des rendez-vous : le cabinet et les rôles en lecture seule. Le Client Success et la finance ont le billet,
            // qui reprogramme l'onboarding (le recalage et la correction de date de cette liste n'y servaient plus).
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 22 }}>
              <RdvRow label="Rendez-vous Onboarding Owner" date={row.rdv_onboarding_date_manual || row.rdv_onboarding_date || row.rdv_onboarding_done_date} done={row.rdv_onboarding_done}
                link={!row.rdv_onboarding_done ? row.onboarding_url || null : null}
                meetLink={row.onboarding_meet_link} />
              <RdvRow label="Rendez-vous lancement fiscal" date={launchDate(row, "fiscal")} done={row.rdv_fiscal_done} readOnly={readOnly} editable={!!num && !!launchDate(row, "fiscal")}
                link={row.fiscal_url || null} launch={row.fiscal_rdv} meetLink={row.fiscal_rdv?.meet_link || null}
                onReschedule={num && launchDate(row, "fiscal") ? () => setReschedOpen("fiscal") : undefined}
                onCancel={num && launchCancellable(launchDate(row, "fiscal"), row.rdv_fiscal_done) ? () => setCancelOpen("fiscal") : undefined}
                onToggle={(v) => patch(num, { rdv_fiscal_done: v })} />
              <RdvRow label="Rendez-vous lancement social" date={launchDate(row, "social")} done={row.rdv_social_done} readOnly={readOnly} editable={!!num && !!launchDate(row, "social")}
                link={row.social_url || null} launch={row.social_rdv} meetLink={row.social_rdv?.meet_link || null}
                onReschedule={num && launchDate(row, "social") ? () => setReschedOpen("social") : undefined}
                onCancel={num && launchCancellable(launchDate(row, "social"), row.rdv_social_done) ? () => setCancelOpen("social") : undefined}
                onToggle={(v) => patch(num, { rdv_social_done: v })} />
            </div>
          )}
          </div>

  </>;
  const role = (apiClient.getUser() || {}).role;
  const tabs = [
    { key: "echanges", label: "Échanges", count: echangesCount },
    files.allowed && { key: "appels", label: "Appels" },
    { key: "documents", label: "Documents", count: files.items.filter((i) => i.kind !== "call").length },
    { key: "integration", label: "Intégration" },
    { key: "facturation", label: "Facturation" },
    { key: "historique", label: "Historique" },
  ].filter(Boolean);
  const emptyNote = (text) => <div className="ob-dp-empty">{text}</div>;
  return (
    <>
      <motion.div onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
        style={{ position: "fixed", inset: 0, background: "rgba(28,27,25,.22)", zIndex: 9998 }} />
      <motion.button type="button" className={`ob-dp-close${full ? " is-hidden" : ""}`} onClick={onClose} title="Fermer" aria-hidden="true" tabIndex={-1}
        initial={{ opacity: 0, scale: 0.7, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0, transition: { delay: 0.1, type: "spring", stiffness: 520, damping: 30 } }}
        exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </motion.button>
      <motion.div
        initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
        exit={{ x: 56, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={`ob-detail-panel${full ? " is-full" : ""}`} role="dialog" aria-modal="true" aria-hidden={agendaOpen || !!reschedOpen || !!cancelOpen || undefined} aria-label="Détails du client">
        {/* En-tête revenu (dev 10/11/2026) sur le modèle de la fiche Finance ; le nom, la société et la périodicité
            restent aussi dans les propriétés. Fermeture : la croix ronde posée à gauche du panneau (décorative) et,
            pour le clavier et les lecteurs d'écran, ce bouton qui apparaît au focus. */}
        <button type="button" className="ob-dp-close-sr" onClick={onClose}>Fermer la fiche</button>
        <div className="ob-dp-scroll">
        <div className="ob-dp-body">
          <FicheHeader row={row} full={full} onToggleFull={() => setFull((v) => !v)} onClose={onClose}
            onStartOnboarding={flowRole && num ? () => setOnboardingOpen(true) : undefined} />
          <div className="ob-dp-cols">
          <div className="ob-dp-main">
          {/* Convention Opti'Lex pas signée (planifiée, envoyée, expirée) : en tête, pour que tout le monde le voie
              tout de suite ; le Client Success prévient le cabinet (jamais de relance directe), la direction et le
              cabinet renouvellent une convention expirée (dev 29/10/2026). */}
          {["scheduled", "ongoing", "expired"].includes(row.optilex_status) && (
            <div className="ob-dp-block ob-dp-convention">
              <ConventionBar status={row.optilex_status} sub={conventionSub(row)}>
                {row.optilex_status === "expired" && ["admin", "ceo", "optilex"].includes(role) && (
                  <RenewBlock bare email={row.email} sentAt={row.optilex_sent_at} onRenewed={reload} />
                )}
                {!!num && ALERT_CABINET_ROLES.includes(roleOf()) && <AlertCabinetButton numero={num} prefill={alertPrefill} readOnly={readOnly} />}
              </ConventionBar>
            </div>
          )}
          <div className="ob-sec ob-dp-block" style={{ animationDelay: "0.04s" }}>
            <ClientInfoSection row={row} num={num} patch={patch} onSheetRated={reloadRatings} recordMeteo={recordMeteo} onChanged={reload} onEmailSaved={() => { setSigRefresh((v) => v + 1); setAlertPrefill("email_changed"); }} changeEtat={changeEtat} onContactsChanged={reload} onHistoryChanged={afterHistory} />
          </div>

          {appointments}


          </div>
          <div className="ob-dp-side">
          <div className="ob-tabs" role="tablist" aria-label="Suivi du client">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" id={`ob-tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`ob-panel-${t.key}`}
                className={`ob-tab${tab === t.key ? " is-on" : ""}`} onClick={() => setTab(t.key)}>
                {t.label}
                {t.count > 0 && <span className="ob-tab-n">{t.count}</span>}
                {tab === t.key && <motion.span layoutId="obDetailTab" className="ob-tab-line" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
              </button>
            ))}
          </div>

          {/* Échanges : la météo (échelle, historique) et l'espace commun (commentaires et notations). */}
          <div role="tabpanel" id="ob-panel-echanges" aria-labelledby="ob-tab-echanges" hidden={tab !== "echanges"} className="ob-tabpanel">
            {row.numero_client
              ? <MeteoSection key={num} row={row} num={num} recordMeteo={recordMeteo} version={meteoHistVersion} onChanged={reloadRatings} onCount={setEchangesCount} />
              : emptyNote("Contrat en cours d'envoi : les échanges seront disponibles une fois la vente déclarée.")}
          </div>

          {/* Intégration : convention Opti'Lex (forçage, signature), e-mails. La carte convention et la fiche
              d'intégration sont en tête de fiche (29/10/2026), les missions dans les infos client (30/10/2026). */}
          <div role="tabpanel" id="ob-panel-integration" aria-labelledby="ob-tab-integration" hidden={tab !== "integration"} className="ob-tabpanel">
            {/* Les conventions en dossiers : au clic la feuille sort du dossier et devient le PDF. */}
            <div style={{ marginBottom: 24 }}>
              <SecTitle icon="signature" hint="Au clic, la feuille sort du dossier et s'ouvre.">Contrats</SecTitle>
              <ContractFolders contractId={row.contract_id} source={contractSource(num)} items={contractFolderItems(row)} group={`integration-${num || row.id}`} />
            </div>
            {["admin", "optilex"].includes(role) && row.owner_status === "done" && (row.optilex_status === "scheduled" || row.optilex_status === "awaiting_owner_signature") && (
              <ForceSendBlock email={row.email} scheduledAt={row.optilex_scheduled_at} onForced={reload} />
            )}
            {/* Lien de signature Opti'Lex + relance (uniquement si le contrat est envoyé) */}
            {row.optilex_status === "ongoing" && (
              <>
                <SecTitle icon="signature">Signature Opti'Lex</SecTitle>
                <div style={{ marginBottom: 22 }}><OptilexSignatureBlock email={row.email} chosenEmail={ov(row, "email_ovr", "email")} refreshKey={sigRefresh} /></div>
              </>
            )}
            {/* Parcours des 4 e-mails Opti'Lex automatisés : enveloppe grise = pas parti, verte = envoyé et sa date. */}
            {hasOptilexTrack && (
              <div style={{ marginBottom: 22 }}>
                <SecTitle icon="emails" hint="Les quatre e-mails automatiques du cabinet et leur date d'envoi.">E-mails Opti'Lex</SecTitle>
                <div className="ob-steps">
                  {emailStep("Accueil", "À l'envoi du contrat Opti'Lex", row.optilex_welcome_email_at)}
                  {emailStep("Livret", "À la signature du contrat", row.optilex_livret_email_at)}
                  {emailStep("Documents à envoyer", "Au RDV d'intégration effectué", row.optilex_docs_email_at)}
                  {emailStep("Formulaires contrats", "Au RDV d'intégration effectué", row.optilex_contract_forms_email_at)}
                </div>
              </div>
            )}
          </div>

          {/* Appels : toutes les communications téléphoniques avec le client (Allo), écoute et transcription. */}
          {files.allowed && (
            <div role="tabpanel" id="ob-panel-appels" aria-labelledby="ob-tab-appels" hidden={tab !== "appels"} className="ob-tabpanel">
              {num ? <BoardCalls files={files} active={tab === "appels"} /> : emptyNote("Contrat en cours d'envoi : les appels seront disponibles une fois la vente déclarée.")}
            </div>
          )}

          {/* Documents : les pièces jointes et e-mails partagés avec la finance. */}
          <div role="tabpanel" id="ob-panel-documents" aria-labelledby="ob-tab-documents" hidden={tab !== "documents"} className="ob-tabpanel">
            {num ? <BoardDocuments files={files} /> : emptyNote("Contrat en cours d'envoi : les documents seront disponibles une fois la vente déclarée.")}
          </div>

          {/* Facturation : jalons éditables (indisponibles tant que le client n'est pas établi) et RDV +2 mois. */}
          <div role="tabpanel" id="ob-panel-facturation" aria-labelledby="ob-tab-facturation" hidden={tab !== "facturation"} className="ob-tabpanel">
            {num ? (
              <>
                <SecTitle icon="facturation" hint="Les jalons de facturation Owner et Opti'Lex, puis le rendez-vous à deux mois.">Suivi facturation</SecTitle>
                <JalonRow label="Statut facturation Owner" readOnly={readOnly} done={row.facturation_honoraires_done} date={row.facturation_honoraires_date}
                  onToggle={(v) => patch(num, { facturation_honoraires_done: v })} onDate={(d) => patch(num, { facturation_honoraires_date: d })} />
                <JalonRow label="Statut facturation Opti'Lex" readOnly={readOnly} done={row.setup_facturation_done} date={row.setup_facturation_date}
                  onToggle={(v) => patch(num, { setup_facturation_done: v })} onDate={(d) => patch(num, { setup_facturation_date: d })} />
                {/* RDV +2 mois : RdvRow avec LIEN de prise de RDV (30 min avec le cabinet).
                    Date affichée = manuelle (rdv_plus1mois_date, prime) sinon date réservée par
                    le client (rdv_plus2mois_date, via le booking). Lien copiable tant qu'aucune
                    date n'est posée. Toggle À venir/Effectué conservé (planifiable avant). */}
                <RdvRow label="RDV +2 mois" date={row.rdv_plus1mois_date || row.rdv_plus2mois_date} done={row.rdv_plus1mois_done} editable={!!num} readOnly={readOnly}
                  link={row.plus2mois_url || null}
                  onDate={(d) => patch(num, { rdv_plus1mois_date: d })}
                  onToggle={(v) => patch(num, { rdv_plus1mois_done: v })} />
              </>
            ) : emptyNote("Contrat en cours d'envoi. Le suivi facturation et les commentaires seront disponibles une fois la vente déclarée (client rattaché).")}
          </div>

          {/* Historique de la situation (audit fiscaliste). */}
          <div role="tabpanel" id="ob-panel-historique" aria-labelledby="ob-tab-historique" hidden={tab !== "historique"} className="ob-tabpanel">
            <EtatHistory num={num} version={etatHistVersion + histBump} />
          </div>

          </div>
          </div>
          {agendaOpen && <ClientAgendaModal row={row} num={num} onClose={() => setAgendaOpen(false)} />}
          {onboardingOpen && <OnboardingFlowModal row={row} num={num} patch={patch} onClose={() => setOnboardingOpen(false)}
            canEdit={!isBoardReadOnly()} onReschedule={(kind) => setReschedOpen(kind)}
            onCancel={(kind) => setCancelOpen(kind)}
            blocked={!!reschedOpen || !!cancelOpen} refreshKey={apptVersion} onChanged={() => { afterHistory(); reloadRatings?.(); }} />}
          {reschedOpen === "onboarding" && <ReschedOnboardingModal kind={reschedOpen} row={row} num={num} onClose={() => { setReschedOpen(false); setApptVersion((v) => v + 1); reload(); }} onDone={() => { setReschedOpen(false); setApptVersion((v) => v + 1); reload(); }} />}
          {(reschedOpen === "fiscal" || reschedOpen === "social") && (
            // Lancements (dev 19/11/2026) : la semaine du juriste réel, telle que la réservation l'accepte.
            <LaunchRescheduleModal kind={reschedOpen} num={num} label={ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num}
              onClose={() => { setReschedOpen(false); setApptVersion((v) => v + 1); reload(); }}
              onDone={() => { setReschedOpen(false); setApptVersion((v) => v + 1); reload(); }} />
          )}
          {transferTo && <TransferOnboardingModal row={row} num={num} target={transferTo} current={onboardingHost?.host} slot={onboardingHost?.slot}
            onClose={() => setTransferTo(null)} onDone={() => { setTransferTo(null); setApptVersion((v) => v + 1); reload(); }} />}
          {noShowOpen && <NoShowOnboardingModal row={row} num={num} day={String(row.rdv_onboarding_date_manual || row.rdv_onboarding_date || "").slice(0, 10)}
            onSave={async (note) => {
              await apiClient.post("/api/v1/optilex/onboarding-no-show", { numero_client: num, rdv_date: String(row.rdv_onboarding_date_manual || row.rdv_onboarding_date || "").slice(0, 10) });
              await patch(num, { onboarding_reschedule_pending: true, onboarding_reschedule_note: note || null });
            }}
            onClose={() => setNoShowOpen(false)} onDone={() => { setNoShowOpen(false); afterHistory(); }} />}
          {cancelOpen && <CancelLaunchModal kind={cancelOpen} row={row} num={num} onClose={() => setCancelOpen(false)} onDone={() => { setCancelOpen(false); setApptVersion((v) => v + 1); reload(); }} />}
        </div>
        </div>
      </motion.div>
    </>
  );
}

// Recalage du RDV Onboarding Owner depuis le board (chantier Vincent 2026-08-25).
// Créneaux libres = API de la déclaration de vente (freebusy Vincent + facturation,
// heures-mur Paris). La confirmation déplace la date CRM et les événements agenda.
// ── Animateur de l'onboarding (dev 29/10/2026) : qui anime, avec sa photo, et ce que l'utilisateur peut en faire.
//    Le back décide : choisir l'animateur au recalage (responsable d'équipe) et confier ses rendez-vous à son équipe.
function useOnboardingHost(num, enabled, version = 0) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!enabled || !num) { setInfo(null); return undefined; }
    let alive = true;
    apiClient.get(`/api/v1/optilex/board-onboarding-host?numero_client=${encodeURIComponent(num)}`)
      .then((r) => { if (alive) setInfo(r || null); })
      .catch(() => { if (alive) setInfo(null); });
    return () => { alive = false; };
  }, [num, enabled, version]);
  return info;
}

function HostFace({ name, photo, size = 20, ring = false }) {
  const base = { width: size, height: size, borderRadius: "50%", flexShrink: 0, boxShadow: ring ? "0 0 0 1.5px #fff" : "none" };
  return photo ? (
    <img src={photo} alt={name || ""} draggable={false} style={{ ...base, objectFit: "cover" }} />
  ) : (
    <span aria-hidden="true" style={{ ...base, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--o-fill)", color: NAVY, fontSize: Math.round(size * 0.48), fontWeight: 500 }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

// Transférer l'onboarding à l'autre animateur de l'équipe, au même créneau : l'événement passe d'un agenda à l'autre,
// même lien Meet, même si l'autre a déjà un rendez-vous à cette heure ; ce n'est pas une reprogrammation,
// et le client ne reçoit rien (dev 29/10/2026).
// Élision devant une voyelle : « de … » devient « d’… ».
const deName = (name) => (/^[aeiouyàâéèêîïôû]/i.test(name || "") ? `d’${name}` : `de ${name}`);

function TransferOnboardingModal({ row, num, target, current, slot, onClose, onDone }) {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const label = ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num;
  const confirm = async () => {
    if (saving || done) return;
    setSaving(true); setError(null);
    try {
      await apiClient.post("/api/v1/optilex/board-transfer-onboarding", { numero_client: num, host: target.name });
      setDone(true);
      setTimeout(() => onDone(), 1400);
    } catch (e) {
      const d = e?.data?.detail;
      setError(typeof d === "string" ? d : "Le rendez-vous n’a pas pu être transféré. Rien n’a changé.");
      setSaving(false);
    }
  };
  return createPortal(
    <div className="ob-transfer-modal" role="dialog" aria-modal="true" aria-label={`Transférer le rendez-vous à ${target.name}`} style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => { if (!saving) onClose(); }} style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)" }} />
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: "relative", width: "min(440px, 100%)", background: CARD, borderRadius: 22, border: `1px solid ${BORDER}`, boxShadow: "0 24px 60px rgba(28,27,25,.14)", padding: "20px 22px" }}>
        {done ? (
          <div style={{ textAlign: "center", padding: "10px 0" }}>
            <div style={{ display: "inline-flex" }}><HostFace name={target.name} photo={target.photo} size={44} /></div>
            <div style={{ marginTop: 10, fontSize: 15, fontWeight: 500, color: GREEN }}>Rendez-vous transféré à {target.name}</div>
            <div style={{ marginTop: 4, fontSize: 12.5, color: MUTED }}>Il est dans son agenda. Le client n’a rien reçu.</div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {current && <HostFace name={current.name} photo={current.photo} size={34} />}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
              <HostFace name={target.name} photo={target.photo} size={34} />
              <div style={{ minWidth: 0, marginLeft: 4 }}>
                <div style={{ fontSize: 15, fontWeight: 500, color: NAVY }}>Transférer le rendez-vous à {target.name}</div>
                <div style={{ fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}{slot ? ` · ${fmtDT(slot)}` : ""}</div>
              </div>
            </div>
            <div style={{ marginTop: 14, fontSize: 13, color: TEXT, lineHeight: 1.55 }}>
              Le rendez-vous passe de l’agenda {current ? deName(current.name) : "de l’animateur actuel"} à celui {deName(target.name)}, au même créneau et avec le même lien Meet, même si {target.name} a déjà un rendez-vous à cette heure. La facturation ne bouge pas. Le client ne reçoit rien.
            </div>
            {error && <div role="alert" style={{ marginTop: 10, fontSize: 12, color: "light-dark(#c5221f, var(--o-red-d))", lineHeight: 1.5 }}>{error}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
              <button type="button" disabled={saving} onClick={onClose}
                style={{ padding: "9px 14px", borderRadius: 10, border: `1px solid ${BORDER}`, background: CARD, color: NAVY, fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit" }}>Annuler</button>
              <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={saving} onClick={confirm}
                style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: GREEN, color: "#fff", fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit", opacity: saving ? 0.75 : 1 }}>
                {saving ? "Transfert…" : `Transférer à ${target.name}`}
              </motion.button>
            </div>
          </>
        )}
      </motion.div>
    </div>,
    document.body
  );
}

// « No show » depuis le billet d'onboarding (dev 18/11/2026) : la même chose que « Noter le no show » à la dernière étape
// du parcours — la trace du no show (gardée pour toujours), puis la fiche « à recaler » avec la note facultative.
function NoShowOnboardingModal({ row, num, day, onSave, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const label = ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num;
  const when = row.rdv_onboarding_date_manual || row.rdv_onboarding_date;
  const confirm = async () => {
    if (saving || done) return;
    setSaving(true); setError(null);
    try {
      await onSave(note.trim());
      setDone(true);
      setTimeout(() => onDone(), 1400);
    } catch (e) {
      const d = e?.data?.detail;
      setError(typeof d === "string" ? d : "Le no show n’a pas été enregistré. Réessayez.");
      setSaving(false);
    }
  };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`No show du ${fmt(day)}`} style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => { if (!saving) onClose(); }} style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)" }} />
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: "relative", width: "min(440px, 100%)", background: CARD, borderRadius: 22, border: `1px solid ${BORDER}`, boxShadow: "0 24px 60px rgba(28,27,25,.14)", padding: "20px 22px" }}>
        {done ? (
          <div style={{ textAlign: "center", padding: "10px 0" }}>
            <div style={{ display: "inline-flex" }}><GhostIcon size={44} /></div>
            <div style={{ marginTop: 10, fontSize: 15, fontWeight: 500, color: GREEN }}>No show noté, onboarding à recaler</div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <GhostIcon size={34} />
              <div style={{ minWidth: 0, marginLeft: 4 }}>
                <div style={{ fontSize: 15, fontWeight: 500, color: NAVY }}>No show du {fmt(day)}</div>
                <div style={{ fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}{when ? ` · ${fmtDT(when)}` : ""}</div>
              </div>
            </div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} disabled={saving}
              placeholder="Note (facultatif)"
              style={{ marginTop: 14, width: "100%", boxSizing: "border-box", resize: "vertical", padding: "9px 11px", borderRadius: 10, border: `1px solid ${BORDER}`, background: CARD, color: NAVY, fontSize: 13, lineHeight: 1.5, fontFamily: "inherit", outline: "none" }} />
            {error && <div role="alert" style={{ marginTop: 10, fontSize: 12, color: "light-dark(#c5221f, var(--o-red-d))", lineHeight: 1.5 }}>{error}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" disabled={saving} onClick={onClose}
                style={{ padding: "9px 14px", borderRadius: 10, border: `1px solid ${BORDER}`, background: CARD, color: NAVY, fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit" }}>Annuler</button>
              <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={saving} onClick={confirm}
                style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: GREEN, color: "#fff", fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit", opacity: saving ? 0.75 : 1 }}>
                {saving ? "Enregistrement…" : "Noter le no show"}
              </motion.button>
            </div>
          </>
        )}
      </motion.div>
    </div>,
    document.body
  );
}

function ReschedOnboardingModal({ row, num, onClose, onDone, kind = "onboarding" }) {
  const todayIso = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const [start, setStart] = useState(todayIso());
  const [days, setDays] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState(null);           // { date, slot }
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(null);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState(null);
  // Onboarding : animateur du RDV et sa photo ; le responsable d'équipe peut en choisir un autre (dev 29/10/2026).
  const hostInfo = useOnboardingHost(num, kind === "onboarding");
  const [chosenHost, setChosenHost] = useState(null);
  const [hostPhotos, setHostPhotos] = useState({});
  const currentHost = hostInfo?.host?.name || null;
  const hostName = chosenHost || currentHost;
  const hostParam = hostInfo?.can_choose && chosenHost && chosenHost !== currentHost ? chosenHost : null;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    // Onboarding : créneaux de l'animateur du client (celui du rendez-vous, y compris un ancien relais),
    // ou de l'animateur choisi par le responsable d'équipe.
    const client = kind === "onboarding" && num ? `&numero_client=${encodeURIComponent(num)}` : "";
    const chosen = hostParam ? `&host=${encodeURIComponent(hostParam)}` : "";
    apiClient.get(`/api/v1/optilex/board-reschedule-slots?kind=${kind}&start=${start}${client}${chosen}`)
      .then((r) => { if (alive) { setDays(r.days || []); setHostPhotos(r.host_photos || {}); setLoading(false); } })
      .catch(() => { if (alive) { setDays([]); setError("Impossible de charger les disponibilités. Réessayez."); setLoading(false); } });
    return () => { alive = false; };
  }, [start, kind, num, hostParam]);

  const shiftWeek = (dir) => {
    const d = new Date(start + "T00:00:00");
    d.setDate(d.getDate() + dir * 7);
    const iso = d.toLocaleDateString("fr-CA");
    setSel(null);
    setStart(iso < todayIso() ? todayIso() : iso);
  };

  const confirm = async () => {
    if (!sel || saving || completed) return;
    setSaving(true); setError(null);
    try {
      const result = await apiClient.post("/api/v1/optilex/board-reschedule", { numero_client: num, kind, new_dt: `${sel.date}T${sel.slot}`, ...(hostParam ? { host: hostParam } : {}) });
      appointmentConfirmation(result, sel);
      setCompleted(result);
      setSaving(false);
    } catch (e) {
      const failure = appointmentFailure(e);
      setError(failure.message);
      setUncertain(failure.uncertain);
      setSaving(false);
    }
  };

  const dayLabel = (iso) => { try { return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); } catch { return iso; } };

  if (completed) return createPortal(<AppointmentConfirmation result={completed} selected={sel} label={ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num} onClose={() => onDone()} />, document.body);

  return createPortal(
    <div className="ob-reschedule-modal" role="dialog" aria-modal="true" aria-label="Reprogrammer le rendez-vous" style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => { if (!saving) onClose(); }}
        style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)" }} />
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: "relative", width: "min(640px, 100%)", maxHeight: "82vh", display: "flex", flexDirection: "column", background: CARD, borderRadius: 22, border: `1px solid ${BORDER}`, boxShadow: "0 24px 60px rgba(28,27,25,.14)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: `1px solid ${BORDER}` }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 500, color: NAVY }}>Reprogrammer le rendez-vous {kind === "onboarding" ? "onboarding" : kind}</div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num} · le client sera notifié du nouveau créneau
            </div>
          </div>
          <button type="button" aria-label="Fermer la reprogrammation" disabled={saving} onClick={() => { if (!saving) onClose(); }} style={{ border: "none", background: "none", cursor: "pointer", color: MUTED, fontSize: 17, lineHeight: 1, padding: 4, flexShrink: 0 }}>✕</button>
        </div>
        {kind === "onboarding" && hostInfo?.can_choose && (hostInfo.options || []).length > 1 && (
          // Responsable d'équipe : il choisit qui anime (dev 29/10/2026). Un autre animateur = l'événement passe
          // dans son agenda, même lien Meet ; le client n'est prévenu que du nouveau créneau.
          <div role="radiogroup" aria-label="Animateur de l'onboarding" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "10px 20px", borderBottom: `1px solid ${BORDER}` }}>
            <span style={{ fontSize: 12, color: MUTED, marginRight: 2 }}>Animateur</span>
            {hostInfo.options.map((o) => {
              const active = o.name === hostName;
              return (
                <button key={o.name} type="button" role="radio" aria-checked={active} disabled={saving || uncertain}
                  onClick={() => { if (!active) { setChosenHost(o.name); setSel(null); } }}
                  style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "4px 11px 4px 5px", borderRadius: 999, border: `1px solid ${active ? CHARCOAL : BORDER}`, background: active ? CHARCOAL : CARD, color: active ? "#fff" : NAVY, fontSize: 12.5, fontWeight: 500, cursor: active ? "default" : "pointer", fontFamily: "inherit", transition: "all .12s ease" }}>
                  <HostFace name={o.name} photo={o.photo} size={22} ring={active} />
                  {o.name}{o.name === currentHost ? <span style={{ fontWeight: 500, opacity: 0.7 }}> · actuel</span> : null}
                </button>
              );
            })}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: `1px solid ${BORDER}` }}>
          <button type="button" onClick={() => shiftWeek(-1)} disabled={saving || uncertain || start <= todayIso()}
            style={{ border: `1px solid ${BORDER}`, background: CARD, borderRadius: 8, padding: "5px 11px", fontSize: 12, fontWeight: 500, color: start <= todayIso() ? MUTED : NAVY, cursor: start <= todayIso() ? "default" : "pointer", fontFamily: "inherit" }}>← Sem. préc.</button>
          <span style={{ fontSize: 12.5, fontWeight: 500, color: NAVY }}>Créneaux libres · {kind === "onboarding" ? `${hostName || "animateur"} + facturation` : kind} · heure de Paris</span>
          <button type="button" disabled={saving || uncertain} onClick={() => shiftWeek(1)}
            style={{ border: `1px solid ${BORDER}`, background: CARD, borderRadius: 8, padding: "5px 11px", fontSize: 12, fontWeight: 500, color: NAVY, cursor: "pointer", fontFamily: "inherit" }}>Sem. suiv. →</button>
        </div>
        <div style={{ padding: "14px 20px", overflowY: "auto", flex: 1 }}>
          {loading ? (
            <div style={{ padding: 30, textAlign: "center", color: MUTED, fontSize: 13 }}>Chargement des créneaux…</div>
          ) : (() => {
            // Slots API = objets {t:'HH:MM', free:bool}. Même règle et même UX que le
            // picker de la déclaration de vente (TrackingSheet) : TOUS les créneaux
            // affichés, les occupés GRISÉS/barrés, seuls les libres sont cliquables.
            // free = Vincent dispo sur [t0, t0+50] ET facturation sur [t0+35, t0+50]
            // (calculé côté serveur via le freebusy Google, comme pour les sales).
            const shown = (days || []).filter((d) => d.slots && d.slots.length > 0);
            if (shown.length === 0) {
              return <div style={{ padding: 30, textAlign: "center", color: MUTED, fontSize: 13 }}>Aucun créneau libre sur cette semaine.</div>;
            }
            return shown.map((d) => (
              <div key={d.date} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11.5, fontWeight: 500, color: MUTED, textTransform: "capitalize", marginBottom: 7 }}>{dayLabel(d.date)}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {d.slots.map((s) => {
                    const on = sel && sel.date === d.date && sel.slot === s.t;
                    const host = s.free ? s.host : null;
                    const photo = host && hostPhotos[host];
                    return (
                      <button key={s.t} type="button" disabled={saving || uncertain || !s.free}
                        onClick={() => s.free && setSel({ date: d.date, slot: s.t })}
                        title={host || undefined}
                        style={{ padding: "6px 12px", borderRadius: 8,
                          border: `1px solid ${on ? GREEN : (s.free ? BORDER : "transparent")}`,
                          background: on ? GREEN : (s.free ? CARD : "var(--o-fill)"),
                          color: on ? "#fff" : (s.free ? NAVY : "var(--o-faint)"),
                          textDecoration: s.free ? "none" : "line-through",
                          fontSize: 12.5, fontWeight: 500, cursor: s.free ? "pointer" : "default", fontFamily: "inherit", transition: "all .12s ease" }}>
                        {s.t}
                        {/* Animateur : sa photo comme sur le calendrier du sales, sinon son prénom. */}
                        {photo ? (
                          <img src={photo} alt={host} draggable={false}
                            style={{ width: 20, height: 20, margin: "-4px 0 -4px 7px", verticalAlign: "middle", borderRadius: "50%", objectFit: "cover", boxShadow: on ? "0 0 0 1.5px #fff" : "none" }} />
                        ) : host && (
                          <span style={{ marginLeft: 6, fontSize: 11.5, fontWeight: 500, color: on ? "rgba(255,255,255,0.78)" : MUTED }}>{host}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ));
          })()}
        </div>
        <div style={{ padding: "14px 20px", borderTop: `1px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span role={error ? "alert" : undefined} style={{ fontSize: 12, color: error ? "light-dark(#c5221f, var(--o-red-d))" : MUTED, minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.5 }}>
            {error || (sel ? `Nouveau créneau : ${dayLabel(sel.date)} à ${sel.slot}` : "Sélectionne un créneau")}
          </span>
          <motion.button type="button" whileTap={sel ? { scale: 0.97 } : undefined} disabled={!sel || saving} onClick={confirm}
            style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: sel ? GREEN : "var(--o-fill)", color: sel ? "#fff" : MUTED, fontSize: 13, fontWeight: 500, cursor: sel && !saving ? "pointer" : "default", fontFamily: "inherit", flexShrink: 0 }}>
            {saving ? "Recalage…" : (uncertain ? "Vérifier ce créneau" : "Confirmer le recalage")}
          </motion.button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

// Annulation d'un RDV de lancement fiscal / social depuis le board (dev 2026-09-30). Même moteur
// que l'espace client : événement retiré de l'agenda du juriste (client prévenu par Google, juriste
// par e-mail), droit de réserver rendu au client. Pas de délai de 24 h ici ; un RDV passé reste consommé.
const CANCEL_RED = "#c5221f";
const launchCancellable = (date, done) => {
  if (!date || done) return false;
  const today = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  return String(date).slice(0, 10) >= today;   // heure-mur Paris, jamais de conversion
};

function CancelLaunchModal({ row, num, kind, onClose, onDone }) {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const date = launchDate(row, kind);
  const label = ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num;

  const confirm = async () => {
    if (saving || done) return;
    setSaving(true); setError(null);
    try {
      await apiClient.post("/api/v1/optilex/board-cancel", { numero_client: num, kind });
      setDone(true);
    } catch (e) {
      setError(!e.status || e.status >= 500
        ? "L'agenda n'a pas confirmé l'annulation. Réessayez : elle reprendra sans doublon."
        : (typeof e.data?.detail === "string" ? e.data.detail : e.message || "L'annulation a échoué."));
    }
    setSaving(false);
  };
  const close = () => { if (saving) return; if (done) onDone(); else onClose(); };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Annuler le rendez-vous de lancement" style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={close}
        style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)" }} />
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: "relative", width: "min(460px, 100%)", background: CARD, borderRadius: 22, border: `1px solid ${BORDER}`, boxShadow: "0 24px 60px rgba(28,27,25,.14)", padding: "20px 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 500, color: NAVY }}>{done ? "Rendez-vous annulé" : `Annuler le rendez-vous de lancement ${kind}`}</div>
        <div style={{ fontSize: 12, color: MUTED, marginTop: 3, overflowWrap: "anywhere" }}>{label}{date ? ` · ${fmtDT(date)}` : ""}</div>
        <p style={{ fontSize: 13, color: TEXT, lineHeight: 1.55, margin: "14px 0 0" }}>
          {done
            ? "Il est retiré de l'agenda du juriste. Le client a reçu l'annulation et peut réserver un nouveau créneau avec son lien."
            : "Le rendez-vous sera retiré de l'agenda du juriste. Le client reçoit l'annulation de Google, le juriste un e-mail, et le client pourra réserver un nouveau créneau avec son lien."}
        </p>
        {error && <div role="alert" style={{ marginTop: 12, fontSize: 12, color: CANCEL_RED, lineHeight: 1.5, overflowWrap: "anywhere" }}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
          {done ? (
            <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onDone} autoFocus
              style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: CHARCOAL, color: "#fff", fontSize: 13, fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>Fermer</motion.button>
          ) : (
            <>
              <button type="button" disabled={saving} onClick={onClose}
                style={{ padding: "9px 16px", borderRadius: 10, border: `1px solid ${BORDER}`, background: CARD, color: NAVY, fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit" }}>Garder le rendez-vous</button>
              <motion.button type="button" whileTap={saving ? undefined : { scale: 0.97 }} disabled={saving} onClick={confirm}
                style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: CANCEL_RED, color: "#fff", fontSize: 13, fontWeight: 500, cursor: saving ? "default" : "pointer", fontFamily: "inherit", opacity: saving ? 0.75 : 1 }}>
                {saving ? "Annulation…" : "Annuler le rendez-vous"}
              </motion.button>
            </>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

// Fiche de conservation (dev 17/11/2026) : après son appel avec un client « En cours de résiliation » ou « En cours de
// rétractation » (dev 18/11/2026), le Client Success
// note les motifs du départ (obligatoires), ce qui a été proposé ou fait, et l'issue. Repêché : le client repasse
// « Signé », la direction et le juriste référent sont prévenus. Problème opérationnel : un créneau de 30 min dans
// l'agenda du juriste du pôle social, choisi en pastilles, la fiche dans l'invitation. Le client part : rien d'automatique.
function ConservationModal({ row, num, onClose, onSaved }) {
  const [motifs, setMotifs] = useState("");
  const [actions, setActions] = useState("");
  const [issue, setIssue] = useState(null);
  const [slots, setSlots] = useState(null);       // { host, days } | { error }
  const [day, setDay] = useState(null);
  const [slot, setSlot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const label = ov(row, "contact_name_ovr", "contact_name") || row.crm_societe || num;
  const operational = issue === "probleme_operationnel";
  useEffect(() => {
    if (!operational || slots) return undefined;
    let alive = true;
    apiClient.get("/api/v1/optilex/conservation/rdv-slots")
      .then((r) => { if (alive) { setSlots(r); setDay((r.days || [])[0]?.date || null); } })
      .catch(() => { if (alive) setSlots({ error: "Impossible de charger l'agenda. Réessayez." }); });
    return () => { alive = false; };
  }, [operational, slots]);
  const ready = !!motifs.trim() && !!issue && (!operational || !!slot);
  const save = async () => {
    if (!ready || saving) return;
    setSaving(true); setError(null);
    try {
      const out = await apiClient.post("/api/v1/optilex/conservation", {
        numero_client: num, motifs, actions, issue, rdv_slot: operational ? `${day}T${slot}` : null });
      setDone(out.sheet);
      onSaved();
    } catch (e) {
      setError(typeof e?.data?.detail === "string" ? e.data.detail : "La fiche n'a pas été enregistrée. Réessayez.");
      // Créneau pris entre-temps : l'agenda se recharge, le reste de la fiche est gardé.
      if (e?.status === 409 && operational) { setSlots(null); setSlot(null); }
    }
    setSaving(false);
  };
  const close = () => { if (!saving) onClose(); };
  const dayLabel = (iso) => { try { return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); } catch { return iso; } };
  const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", borderRadius: 999, border: `1px solid ${on ? CHARCOAL : BORDER}`,
    background: on ? CHARCOAL : CARD, color: on ? "#fff" : NAVY, fontSize: 12.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", transition: "all .12s ease" });
  const area = { ...inputStyle, width: "100%", minHeight: 74, resize: "vertical", lineHeight: 1.5, marginTop: 6 };
  const freeDays = (slots?.days || []).filter((d) => d.slots.some((x) => x.free));

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Fiche de conservation" style={{ position: "fixed", inset: 0, zIndex: 10070, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif" }}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={close}
        style={{ position: "absolute", inset: 0, background: "rgba(28,27,25,.22)" }} />
      <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ position: "relative", width: "min(600px, 100%)", maxHeight: "86vh", display: "flex", flexDirection: "column", background: CARD, borderRadius: 22, border: `1px solid ${BORDER}`, boxShadow: "0 24px 60px rgba(28,27,25,.14)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: `1px solid ${BORDER}` }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 500, color: NAVY }}>{done ? "Fiche de conservation enregistrée" : "Fiche de conservation"}</div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label} · lue par Owner et le cabinet</div>
          </div>
          <button type="button" aria-label="Fermer la fiche de conservation" disabled={saving} onClick={close} style={{ border: "none", background: "none", cursor: "pointer", color: MUTED, fontSize: 17, lineHeight: 1, padding: 4, flexShrink: 0 }}>✕</button>
        </div>
        {done ? (
          <div style={{ padding: "18px 20px" }}>
            <p style={{ fontSize: 13, color: TEXT, lineHeight: 1.55, margin: 0 }}>
              {done.issue === "repeche" ? "Le client repasse « Signé ». La direction et le juriste référent sont prévenus."
                : done.issue === "probleme_operationnel" ? `Rendez-vous de 30 min posé le ${slotLabel(done.rdv_slot)}, la fiche dans l'invitation.`
                : `La fiche est dans l'historique du client. La ${row.etat_manuel === RETRACTATION ? "rétractation" : "résiliation"} s'acte comme d'habitude.`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
              <button type="button" className="ob-composer-send" onClick={onClose} autoFocus>Fermer</button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: TEXT }}>
                Motifs du départ <span style={{ color: MUTED, fontWeight: 400 }}>· obligatoire</span>
                <textarea value={motifs} onChange={(e) => setMotifs(e.target.value)} maxLength={4000} disabled={saving} autoFocus style={area} />
              </label>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: TEXT, marginTop: 14 }}>
                Ce qui a été proposé ou fait
                <textarea value={actions} onChange={(e) => setActions(e.target.value)} maxLength={4000} disabled={saving} style={area} />
              </label>
              <div style={{ fontSize: 13, fontWeight: 500, color: TEXT, marginTop: 14 }}>Issue</div>
              <div role="radiogroup" aria-label="Issue de l'appel" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 7 }}>
                {CONSERVATION_ISSUES.map((o) => (
                  <button key={o.key} type="button" role="radio" aria-checked={issue === o.key} disabled={saving}
                    onClick={() => setIssue(o.key)} style={pill(issue === o.key)}>
                    {o.key === "repeche" && <span style={{ display: "inline-flex", color: issue === o.key ? "#fff" : TEXT }}><LifebuoyIcon size={15} /></span>}
                    {o.label}
                  </button>
                ))}
              </div>
              {operational && (
                <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: NAVY }}>
                    Rendez-vous de 30 min{slots?.host ? ` avec ${slots.host}` : ""} · heure de Paris
                  </div>
                  {!slots ? <div style={{ padding: "14px 0", color: MUTED, fontSize: 13 }}>Chargement des créneaux…</div>
                    : slots.error ? <div role="alert" style={{ padding: "10px 0", color: "light-dark(#c5221f, var(--o-red-d))", fontSize: 12.5 }}>{slots.error}</div>
                    : freeDays.length === 0 ? <div style={{ padding: "14px 0", color: MUTED, fontSize: 13 }}>Aucun créneau libre sur les trois prochaines semaines.</div>
                    : (
                      <>
                        <div role="radiogroup" aria-label="Jour" style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 9 }}>
                          {freeDays.map((d) => (
                            <button key={d.date} type="button" role="radio" aria-checked={day === d.date} disabled={saving}
                              onClick={() => { setDay(d.date); setSlot(null); }} style={{ ...pill(day === d.date), textTransform: "capitalize" }}>{dayLabel(d.date)}</button>
                          ))}
                        </div>
                        <div role="radiogroup" aria-label="Heure" style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 10 }}>
                          {(freeDays.find((d) => d.date === day)?.slots || []).filter((x) => x.free).map((x) => {
                            const on = slot === x.t;
                            return (
                              <button key={x.t} type="button" role="radio" aria-checked={on} disabled={saving} onClick={() => setSlot(x.t)}
                                style={{ padding: "6px 12px", borderRadius: 8, border: `1px solid ${on ? GREEN : BORDER}`, background: on ? GREEN : CARD,
                                  color: on ? "#fff" : NAVY, fontSize: 12.5, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", transition: "all .12s ease" }}>{x.t}</button>
                            );
                          })}
                        </div>
                      </>
                    )}
                </div>
              )}
            </div>
            <div style={{ padding: "14px 20px", borderTop: `1px solid ${BORDER}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <span role={error ? "alert" : undefined} style={{ fontSize: 12, color: error ? "light-dark(#c5221f, var(--o-red-d))" : MUTED, minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.5 }}>
                {error || (operational ? (slot ? `Rendez-vous le ${dayLabel(day)} à ${slot}` : "Choisissez un créneau")
                  : ready ? "" : "Motifs et issue à renseigner")}
              </span>
              <motion.button type="button" whileTap={ready ? { scale: 0.97 } : undefined} disabled={!ready || saving} onClick={save}
                style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: ready ? CHARCOAL : "var(--o-fill)", color: ready ? "#fff" : MUTED, fontSize: 13, fontWeight: 500, cursor: ready && !saving ? "pointer" : "default", fontFamily: "inherit", flexShrink: 0 }}>
                {saving ? "Enregistrement…" : "Enregistrer la fiche"}
              </motion.button>
            </div>
          </>
        )}
      </motion.div>
    </div>,
    document.body
  );
}

// alwaysDate : la date est TOUJOURS saisissable (RDV à planifier), pas seulement une
// fois "effectué". Sinon (statut fait/pas-fait), la date se révèle au passage à Oui.
// `readOnly` (rôles en lecture seule) : bascule et date visibles, désactivées.
function JalonRow({ label, done, date, onToggle, onDate, alwaysDate = false, toggleLabels, editable = true, readOnly = false }) {
  const showDate = alwaysDate || done;
  const dateLabel = alwaysDate ? "Date prévue" : null;
  return (
    <div style={{ padding: "12px 0", borderBottom: `1px solid ${BORDER}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ fontSize: 13.5, fontWeight: 500, color: TEXT }}>{label}</div>
        {editable
          ? <StatusToggle value={!!done} onChange={onToggle} labels={toggleLabels} disabled={readOnly} />
          : <span style={{ fontSize: 12.5, fontWeight: 500, color: done ? GREEN : MUTED }}>{(toggleLabels || ["Non", "Oui"])[done ? 1 : 0]}</span>}
      </div>
      <AnimatePresence initial={false}>
        {showDate && (
          <motion.div key="date" initial={alwaysDate ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: dateLabel ? "space-between" : "flex-end", paddingTop: 10, gap: 10 }}>
              {dateLabel && <div style={{ fontSize: 12, color: MUTED }}>{dateLabel}</div>}
              {/* Commit au blur (cohérent avec DateRow) : pas d'écriture partielle pendant la frappe. */}
              <input key={toDateInput(date)} type="date" defaultValue={toDateInput(date)}
                onBlur={(e) => { const v = e.target.value || null; if (v !== (toDateInput(date) || null)) onDate(v); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                style={{ ...inputStyle, width: 168, padding: "7px 10px", fontSize: 12.5 }}
                {...(readOnly ? READ_ONLY_PROPS : {})} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Section météo de la fiche : note courante (badge + qui/quand), saisie inline (Owner
// et cabinet : tous les rôles autorisés sur le board), et historique des notations.
// Onglet « Échanges » de la fiche (dev 29/10/2026) : la météo courante est sur la ligne « Météo » des
// propriétés ; ici l'échelle, l'historique et l'espace commun. `onCount` = commentaires + notations.
function MeteoSection({ row, num, recordMeteo, version, onChanged, onCount }) {
  const [hist,setHist]=useState([]);
  const [loaded,setLoaded]=useState(false);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  const [commentCount,setCommentCount]=useState(0);

  useEffect(()=>{let alive=true;setError('');apiClient.get(`/api/v1/optilex/meteo-history?numero_client=${encodeURIComponent(num)}`).then(r=>{if(alive){setHist(r.history||[]);setLoaded(true);}}).catch(()=>{if(alive)setError('Impossible de charger les notations.');});return()=>{alive=false;};},[num,version,refresh]);
  useEffect(()=>{onCount?.(commentCount+hist.length);},[commentCount,hist.length,onCount]);
  const readOnly=isBoardReadOnly();  // rôles en lecture seule : météo et fil lus, saisies visibles et désactivées
  return <div>
    {error && <p role="alert" className="ob-thread-error">{error} <button type="button" onClick={()=>setRefresh(v=>v+1)}>Réessayer</button></p>}
    <CommentThread numero={num} readOnly={readOnly} messagesOpen={boardMessagesOpen()} repeche={row.repeche} onCount={setCommentCount} onAddWeather={async payload=>{const ok=await recordMeteo(num,payload);if(ok!==false)setRefresh(v=>v+1);return ok;}} ratings={hist} ratingsLoading={!loaded&&!error} onRatingEdited={updated=>{setHist(items=>items.map(item=>item.id===updated.id?updated:item));onChanged();}} onRatingDeleted={()=>{setRefresh(v=>v+1);onChanged();}} onRatingConflict={()=>setRefresh(v=>v+1)}/>
  </div>;
}

// ── Fil d'échanges de la fiche (dev 29/10/2026, réf. de fil de commentaires) ─────────────────────────────
// Chaque message : avatar, auteur, menu « ⋯ » (modifier, supprimer), texte aéré, puis « Répondre · il y a… ».
// Une notation météo est un message à part entière : sa tuile, son niveau, ses réponses en fil.
const MENU_ICONS = {
  edit: <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />,
  // Poubelle de référence du dev (08/12/2026), dessinée dans RefIcon.
  delete: <RefIcon name="trash" size={24} />,
};
const menuIcon = (k) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{MENU_ICONS[k]}</svg>;
function ItemMenu({ items, label = "Actions" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <span ref={ref} className="ob-menu">
      <button type="button" className="ob-menu-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" className="ob-menu-pop" initial={{ opacity: 0, y: -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.1 } }} transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}>
            {list.map((it) => (
              <button key={it.label} type="button" role="menuitem" className={`ob-menu-item${it.danger ? " is-danger" : ""}`}
                onClick={() => { setOpen(false); it.onClick(); }}>
                {it.icon}{it.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

// Édition et suppression d'une notation : le score et la chronologie ne bougent pas ; les droits viennent de l'API.
function useRatingEditor(rating, numero, { onEdited, onDeleted, onConflict }) {
  const [mode, setMode] = useState(null);
  const [draft, setDraft] = useState("");
  const [expectedNote, setExpectedNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const begin = (nextMode) => {
    setExpectedNote(rating.note ?? null);
    setDraft(rating.note || "");
    setError(""); setMode(nextMode);
  };
  const cancel = () => { setMode(null); setError(""); };
  const submit = async () => {
    if (busy || (mode === 'edit' && !draft.trim())) return;
    setBusy(true); setError("");
    try {
      const payload = { numero_client: numero, expected_note: expectedNote };
      if (mode === 'edit') {
        const updated = await apiClient.patch(`/api/v1/optilex/meteo/${rating.id}/comment`, { ...payload, note: draft.trim() });
        onEdited(updated);
      } else {
        await apiClient.request(`/api/v1/optilex/meteo/${rating.id}`, { method: 'DELETE', body: JSON.stringify(payload) });
        onDeleted();
      }
      setMode(null);
    } catch (e) {
      setError(typeof e.message === 'string' ? e.message : "Impossible d’enregistrer cette modification.");
      if (e.status === 409 || e.status === 404) onConflict();
    } finally { setBusy(false); }
  };
  return { mode, begin, cancel, submit, draft, setDraft, busy, error };
}
function RatingEditorForm({ rating, ed }) {
  return (
    <motion.div className="ob-msg-panel" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }}>
      {ed.mode === 'edit' ? <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: TEXT }}>
        Commentaire de la notation {rating.score}/5
        <textarea aria-label="Modifier le commentaire de notation" value={ed.draft} onChange={(e) => ed.setDraft(e.target.value)}
          maxLength={4000} rows={3} disabled={ed.busy} autoFocus
          style={{ ...inputStyle, width: "100%", marginTop: 6, resize: "vertical" }} />
      </label> : <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>
        Supprimer cette note de {rating.score}/5 et son commentaire ? La dernière notation restante deviendra la note courante, ou le client sera « non noté ». Les alertes déjà envoyées ne seront pas retirées.
      </p>}
      {ed.error && <p role="alert" style={{ color: "light-dark(#b91c1c, var(--o-red-d))", fontSize: 12, margin: "8px 0 0" }}>{ed.error}</p>}
      <div className="ob-msg-panel-bar">
        <button type="button" className="ob-btn-ghost" disabled={ed.busy} onClick={ed.cancel}>Annuler</button>
        <button type="button" className={ed.mode === 'delete' ? "ob-btn-danger" : "ob-composer-send"} disabled={ed.busy || (ed.mode === 'edit' && !ed.draft.trim())} onClick={ed.submit}>
          {ed.busy ? "Enregistrement…" : ed.mode === 'edit' ? "Enregistrer le commentaire" : "Supprimer la notation"}
        </button>
      </div>
    </motion.div>
  );
}

// Modifier un message : la même zone que la saisie, Échap annule, Cmd/Ctrl + Entrée enregistre.
function MessageEdit({ t }) {
  return (
    <div className="ob-msg-edit">
      <MentionTextarea value={t.editDraft} onChange={t.setEditDraft} people={t.editPeople} rows={2} autoFocus maxLength={4000} className="ob-composer-ta"
        aria-label="Modifier le message"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); t.saveEdit(); }
          if (e.key === "Escape") { e.stopPropagation(); t.cancelEdit(); }
        }} />
      <div className="ob-msg-panel-bar">
        <button type="button" className="ob-btn-ghost" onClick={t.cancelEdit}>Annuler</button>
        <button type="button" className="ob-composer-send" disabled={!t.editDraft.trim() || t.savingEdit} onClick={t.saveEdit}>{t.savingEdit ? "…" : "Enregistrer"}</button>
      </div>
    </div>
  );
}
function DeleteConfirm({ id, t, what }) {
  return (
    <motion.div className="ob-msg-confirm" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}>
      <span>Supprimer {what} ?</span>
      <button type="button" className="ob-btn-ghost" onClick={t.cancelDelete}>Annuler</button>
      <button type="button" className="ob-btn-danger" disabled={t.deletingId === id} onClick={() => t.deleteComment(id)}>{t.deletingId === id ? "…" : "Supprimer"}</button>
    </motion.div>
  );
}
const msgTime = (iso) => <time dateTime={iso} title={fmtDT(iso)}>{timeAgo(iso)}</time>;
const editItems = (c, t) => t.messagesReadOnly ? [] : [
  { label: "Modifier", icon: menuIcon("edit"), onClick: () => t.startEdit(c) },
  { label: "Supprimer", icon: menuIcon("delete"), danger: true, onClick: () => t.askDelete(c.id) },
];
// Échanges (dev 29/10/2026, réf. de carte de commentaire, « see more smart ») : une carte par échange, avatar rond,
// nom · ancienneté, menu ⋯. Le texte se replie à 4 lignes et le lien « Voir plus » n'apparaît que s'il dépasse
// vraiment ; le motif d'une météo se replie de même ; les réponses se regroupent derrière « N réponses de … ».
const authorOf = (c) => c.author_name || c.author_email || "—";
const CHEVRON = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
const REPLY_ICON = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>;
// Bloc replié : hauteur limitée à `max` avec un fondu, ouverture en douceur. La hauteur réelle est mesurée (et
// remesurée quand la fiche change de largeur) : pas de lien pour un texte qui tient.
function Clamp({ max, measureKey, labels = ["Voir plus", "Voir moins"], children }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setFull(el.scrollHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureKey]);
  const over = full > max + 4;
  return (
    <div className={`ob-clamp${over && !open ? " is-clamped" : ""}`}>
      <div ref={ref} className="ob-clamp-in" style={over ? { maxHeight: open ? full : max } : undefined}>{children}</div>
      {over && <button type="button" className="ob-clamp-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? labels[1] : labels[0]}{CHEVRON}</button>}
    </div>
  );
}
function AvatarStack({ names, size = 22, max = 4 }) {
  return <span className="ob-stack">{[...new Set(names)].slice(0, max).map((n) => <span key={n}><Avatar name={n} size={size} round /></span>)}</span>;
}
// « Sarah et Hugo », « Sarah, Hugo et Léa », « Sarah, Hugo, Léa et d'autres ».
const whoReplied = (names) => {
  const u = [...new Set(names.map((n) => n.split(/[\s@]/)[0]))];
  if (u.length <= 2) return u.join(" et ");
  return u.length === 3 ? `${u[0]}, ${u[1]} et ${u[2]}` : `${u.slice(0, 3).join(", ")} et d'autres`;
};
function MsgHead({ author, size = 30, small = false, time, extra, tags, menu }) {
  return (
    <header className="ob-xc-head">
      <Avatar name={author} size={size} round />
      <span className={`ob-xc-author${small ? " is-small" : ""}`}>{author}</span>
      <i className="ob-dot" /><span className="ob-xc-time">{time}{extra}</span>
      {tags}
      {menu}
    </header>
  );
}
// Réponse sous le message (dev 29/10/2026 : « les réponses vraiment en dessous du message ») : une ligne de saisie
// dans la carte ; ⌘ Entrée envoie, Échap ferme. L'auteur du message est prévenu comme une mention.
function InlineReply({ t, placeholder, onSend, people = t.people }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const ok = await onSend(body);
    setBusy(false);
    if (ok) setText("");
  };
  return (
    <motion.div className="ob-xi" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
      <div className="ob-xi-box">
        <Avatar name={t.myName} size={22} round />
        <MentionTextarea value={text} onChange={setText} people={people} rows={1} autoFocus className="ob-xi-ta" placeholder={placeholder}
          aria-label="Votre réponse" maxLength={4000}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); }
            if (e.key === "Escape") { e.stopPropagation(); t.cancelReply(); }
          }} />
        <button type="button" className="ob-xi-send" disabled={!text.trim() || busy} onClick={send} aria-label="Envoyer la réponse" title="Envoyer (⌘ Entrée)">{SEND_ICON}</button>
      </div>
    </motion.div>
  );
}
function CommentItem({ c, replies, t, openSignal }) {
  const author = authorOf(c);
  const key = `comment:${c.id}`;
  return (
    <motion.article id={`msg-${c.id}`} layout="position" className={`ob-xc${String(t.focusId) === String(c.id) ? " is-target" : ""}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1], layout: { type: "spring", stiffness: 380, damping: 36 } }}>
      <MsgHead author={author} time={msgTime(c.created_at)} extra={c.updated_at ? " · modifié" : ""} tags={<VisibilityBadge visibility={c.visibility} />}
        menu={t.canEdit(c) && t.editingId !== c.id && <ItemMenu label="Actions du message" items={editItems(c, t)} />} />
      <div className="ob-xc-in">
        {t.editingId === c.id ? <MessageEdit t={t} />
          : c.body && <Clamp max={88} measureKey={c.body}><div className="ob-xc-text"><MentionedText text={c.body} mentions={c.mentions} /></div></Clamp>}
        <MessageFiles files={c.attachments} />
        {t.confirmDeleteId === c.id && <DeleteConfirm id={c.id} t={t} what="ce message" />}
        <footer className="ob-xc-foot">
          <Reactions list={t.reactionsOf("comment", c.id)} onToggle={(e) => t.react("comment", c.id, e)} />
          <button type="button" className="ob-xc-reply" aria-expanded={t.replying === key} onClick={() => t.startReply(key)} {...(t.messagesReadOnly ? READ_ONLY_PROPS : {})}>{REPLY_ICON}Répondre</button>
        </footer>
        {replies.length > 0 && <ReplyThread replies={replies} t={t} openSignal={openSignal} />}
        <AnimatePresence initial={false}>
          {t.replying === key && <InlineReply key="reply" t={t} people={t.peopleFor(c.visibility)} placeholder={`Répondre à ${author.split(" ")[0]}…`} onSend={(body) => t.sendReply("comment", c, body)} />}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}
function ThreadReply({ c, t }) {
  const author = authorOf(c);
  return (
    <div id={`msg-${c.id}`} className={`ob-xr${c.fresh ? " is-fresh" : ""}${String(t.focusId) === String(c.id) ? " is-target" : ""}`}>
      {/* Réagir à une réponse : le bouton vit dans l'en-tête (au survol) ; les pastilles n'apparaissent que s'il y en a. */}
      <MsgHead author={author} size={22} small time={msgTime(c.created_at)}
        menu={<span className="ob-xr-tools"><EmojiPalette onPick={(e) => t.react("comment", c.id, e)} />{t.canEdit(c) && t.editingId !== c.id && <ItemMenu label="Actions de la réponse" items={editItems(c, t)} />}</span>} />
      <div className="ob-xr-in">
        {t.editingId === c.id ? <MessageEdit t={t} />
          : c.body && <Clamp max={88} measureKey={c.body}><div className="ob-xc-text"><MentionedText text={c.body} mentions={c.mentions} /></div></Clamp>}
        <MessageFiles files={c.attachments} />
        {t.confirmDeleteId === c.id && <DeleteConfirm id={c.id} t={t} what="cette réponse" />}
        {t.reactionsOf("comment", c.id).length > 0 && <Reactions list={t.reactionsOf("comment", c.id)} onToggle={(e) => t.react("comment", c.id, e)} />}
      </div>
    </div>
  );
}
// Les réponses d'un message ou d'une météo : ouvertes s'il y en a deux au plus, sinon regroupées derrière leurs
// auteurs ; elles s'ouvrent d'elles-mêmes à l'arrivée d'une réponse (`openSignal` change) ou depuis une notification.
function ReplyThread({ replies, t, openSignal }) {
  const [open, setOpen] = useState(replies.length <= 2);
  useEffect(() => { if (openSignal) setOpen(true); }, [openSignal]);
  const names = replies.map(authorOf);
  const who = whoReplied(names);
  const of = /^[aeiouyhàâäéèêëîïôöùûü]/i.test(who) ? "d’" : "de ";   // « d’Emilie », « de Paul »
  return (
    <div className="ob-xt">
      <button type="button" className="ob-xt-sum" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <AvatarStack names={names} />
        <span><b>{replies.length} réponse{replies.length > 1 ? "s" : ""}</b> {of}{who}</span>
        {CHEVRON}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="ob-xt-list" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            {replies.map((reply) => <ThreadReply key={reply.id} c={reply} t={t} />)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
function RatingItem({ r, numero, replies, t, openSignal, onEdited, onDeleted, onConflict }) {
  const ed = useRatingEditor(r, numero, { onEdited, onDeleted, onConflict });
  const w = weatherPresentation(r.score, r.weather_context);
  const qualification = r.weather_context?.qualification;
  const key = `rating:${r.id}`;
  return (
    <motion.article id={`weather-${r.id}`} layout="position" className={`ob-xc${String(t.focusRatingId) === String(r.id) ? " is-target" : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      transition={{ layout: { type: "spring", stiffness: 380, damping: 36 } }}>
      <MsgHead author={authorOf(r)} time={msgTime(r.created_at)}
        extra={r.note_updated_at ? <span title={fmtDT(r.note_updated_at)}> · commentaire modifié{r.note_updated_by_name ? ` par ${r.note_updated_by_name}` : ""}</span> : null}
        menu={!ed.mode && !t.readOnly && <ItemMenu label="Actions de la notation" items={[
          r.can_edit_note && { label: "Modifier le commentaire", icon: menuIcon("edit"), onClick: () => ed.begin('edit') },
          r.can_delete && { label: "Supprimer la notation", icon: menuIcon("delete"), danger: true, onClick: () => ed.begin('delete') },
        ]} />} />
      <div className="ob-xc-in">
        <span className="ob-xc-chip" style={{ color: w?.color, background: w?.bg }}><MeteoIcon score={r.score} size={14} color={w?.color} />{weatherRatingLabel(r.score, r.weather_context)}</span>
        {qualification
          ? <Clamp max={124} measureKey={JSON.stringify(qualification)} labels={["Voir le détail", "Réduire"]}><div className="ob-xc-qual"><WeatherQualification context={r.weather_context} /></div></Clamp>
          : r.note && <Clamp max={88} measureKey={r.note}><div className="ob-xc-text">{r.note}</div></Clamp>}
        {ed.mode && <RatingEditorForm rating={r} ed={ed} />}
        <footer className="ob-xc-foot">
          <Reactions list={t.reactionsOf("rating", r.id)} onToggle={(e) => t.react("rating", r.id, e)} />
          <button type="button" className="ob-xc-reply" aria-expanded={t.replying === key} onClick={() => t.startReply(key)} {...(t.messagesReadOnly ? READ_ONLY_PROPS : {})}>{REPLY_ICON}Répondre</button>
        </footer>
        {replies.length > 0 && <ReplyThread replies={replies} t={t} openSignal={openSignal} />}
        <AnimatePresence initial={false}>
          {t.replying === key && <InlineReply key="reply" t={t} placeholder={`Répondre à ${authorOf(r).split(" ")[0]}…`} onSend={(body) => t.sendReply("rating", r, body)} />}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}

const THREAD_STEP = 5;
const SEND_ICON = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21.5 2.5 10.6 13.4" /><path d="m21.5 2.5-7 19-3.9-8.1-8.1-3.9Z" /></svg>;
const CLIP_ICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6a4 4 0 0 1 5.6 5.7l-8.6 8.6a2 2 0 0 1-2.8-2.9l8.5-8.5" /></svg>;
const EMOJI_ICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 14.5s1.4 2 4 2 4-2 4-2" /><path d="M9 9.5h.01M15 9.5h.01" strokeWidth="2.6" /></svg>;
// `readOnly` (rôles en lecture seule, main 850b0d3) : fil, notations et réactions affichés ; saisie, pièces, météo, réponses,
// réactions, modification et suppression visibles et désactivées, et aucune écriture ne part.
function CommentThread({ numero, onAddWeather, ratings = [], ratingsLoading = false, onRatingEdited, onRatingDeleted, onRatingConflict, onCount, readOnly = false, messagesOpen = false, repeche = null }) {
  const me = useMemo(() => apiClient.getUser() || {}, []);
  // Messages du fil en lecture seule ; `messagesOpen` les ouvre à l'accès nominatif, le reste du fil restant en lecture.
  const msgReadOnly = readOnly && !messagesOpen;
  const [comments, setComments] = useState([]);
  const [reactions, setReactions] = useState({});   // « comment:<id> » | « rating:<id> » -> [{ emoji, count, mine, names }]
  const [files, setFiles] = useState([]);           // pièces jointes choisies, envoyées avec le message
  const [dragFiles, setDragFiles] = useState(false);
  const fileInput = useRef(null);
  // Compte des messages du fil (les réponses vivent sous leur message ou leur météo et ne s'ajoutent pas).
  const isTopLevel = (c) => !c.parent_id && (!c.rating_id || !ratings.some((r) => r.id === c.rating_id));
  const topLevel = comments.filter(isTopLevel).length;
  useEffect(() => { onCount?.(topLevel); }, [topLevel, onCount]);
  const [kind, setKind] = useState("all");   // filtre du fil : all | comment | rating
  const composerId = `ob-composer-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [draft, setDraft] = useState("");
  const [replying, setReplying] = useState(null);           // « comment:<id> » | « rating:<id> » : saisie ouverte sous ce message
  const [bump, setBump] = useState({ key: null, n: 0 });      // dernier fil qui a reçu une réponse : il remonte et s'ouvre
  const [limit, setLimit] = useState(THREAD_STEP);   // échanges affichés : 5, puis 5 de plus à chaque clic
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [posting, setPosting] = useState(false);
  // Édition en place (demande dev 2026-09-03 : Paul corrige un commentaire au
  // lieu d'en rempiler). Autorisé : l'AUTEUR sur le sien, admin/ceo sur tous —
  // même règle que le backend, qui reste le juge.
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  // Suppression (même règle que la modification) : confirmation sur la ligne même.
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const deleteComment = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await apiClient.delete(`/api/v1/optilex/comments/${id}`);
      setComments((prev) => prev.filter((c) => c.id !== id && c.parent_id !== id));
      setConfirmDeleteId(null);
    } catch { setError("Le commentaire n’a pas pu être supprimé. Réessayez."); }
    finally { setDeletingId(null); }
  };
  // Mentions @ (espace commun Owner / Opti'Lex / finance, demande dev 2026-09-24) : annuaire des
  // personnes taguables, confirmation « prévenu(e) » après publication, ouverture directe sur le fil
  // depuis une notification ou un e-mail (?focus=comments).
  const [people, setPeople] = useState([]);
  // Visibilité du message (dev 17/11/2026, « commentaires facturation ») : Owner choisit Interne, Board ou Sales ; le
  // cabinet écrit au board, sans choix. Hors board, l'annuaire est celui de la visibilité (jamais le cabinet), et un
  // message « Sales » attend la mention d'un sales. Une réponse suit la visibilité de son message.
  const chooser = canChooseVisibility(me.role);
  const [visibility, setVisibility] = useState("board");
  useEffect(() => { setVisibility("board"); }, [numero]);
  const directories = useMentionDirectories(numero, chooser && !msgReadOnly);
  const peopleFor = (v) => (v === "internal" || v === "sales" ? directories[v] : people);
  const composerPeople = peopleFor(visibility);
  const blocker = sendBlocker(visibility, draft, directories.sales);
  const editPeople = peopleFor(comments.find((c) => c.id === editingId)?.visibility);
  const [notice, setNotice] = useState("");
  const [searchParams] = useSearchParams();
  const focusComments = searchParams.get("focus") === "comments";
  const focusRating = searchParams.get("rating");
  // Commentaire exact d'une mention (dev 16/11/2026, « il faut que ça m'amène au commentaire exact ») : défilé jusqu'à
  // lui, fil de réponses ouvert s'il y est, et mis en évidence un instant.
  const focusComment = searchParams.get("comment");
  const rootRef = useRef(null);
  useEffect(() => {
    let alive = true;
    apiClient.get("/api/v1/optilex/comments/mentionables")
      .then((r) => { if (alive) setPeople(r.people || []); })
      .catch(() => { /* sans annuaire, le fil reste utilisable sans complétion */ });
    return () => { alive = false; };
  }, []);
  // Une seule fois par lien (dev 21/11/2026) : le rafraîchissement du fil ne ramène plus au message quelqu'un qui a
  // fait défiler ailleurs. Le message est amené au centre et gardé là tant que la fiche se construit au-dessus de lui
  // (blocs chargés après coup) ; avant, le défilé partait trop tôt et la fiche le repoussait hors de vue.
  const focusDone = useRef(null);
  // Le recalage continue quand le fil se rafraîchit pendant qu'il tourne ; il s'arrête en quittant la fiche.
  const focusStop = useRef(() => {});
  useEffect(() => () => focusStop.current(), []);
  useEffect(() => {
    if (!focusComments || loading) return undefined;
    const key = `${numero}|${focusComment || ""}|${focusRating || ""}`;
    if (focusDone.current === key) return undefined;
    focusStop.current();
    setLimit(Infinity);
    const exact = focusComment || focusRating;
    const target = () => (focusComment && document.getElementById(`msg-${focusComment}`))
      || (focusRating && document.getElementById(`weather-${focusRating}`)) || (exact ? null : rootRef.current);
    if (exact && !target() && !comments.some((c) => String(c.id) === String(focusComment)) && !ratings.some((r) => String(r.id) === String(focusRating))) {
      return undefined;   // le message n'est pas encore dans le fil chargé : on attend le prochain rendu
    }
    focusDone.current = key;
    if (!exact) { rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); return undefined; }
    // Tout de suite : le recalage suit le fil de réponses qui s'ouvre autour du message.
    focusStop.current = pinIntoView(target);
    return undefined;
  }, [focusComments, focusRating, focusComment, loading, ratings, comments, numero]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 8000);
    return () => clearTimeout(timer);
  }, [notice]);
  // finance_team écrit dans l'espace commun depuis le 25/09 (demande dev) ; le backend reste le juge.
  const canEdit = (c) => (((me.email || "").toLowerCase() === (c.author_email || "").toLowerCase())
      || ["admin", "ceo"].includes(me.role));
  const ro = readOnly ? READ_ONLY_PROPS : {};
  const mro = msgReadOnly ? READ_ONLY_PROPS : {};
  const saveEdit = async () => {
    const body = editDraft.trim();
    if (!body || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await apiClient.patch(`/api/v1/optilex/comments/${editingId}`, { body, mentions: mentionedIds(body, editPeople) });
      setComments((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
      setEditingId(null); setEditDraft("");
      setNotice(notifiedSummary(updated.notified));
    } catch (e) { setError("Le commentaire n’a pas pu être modifié. Réessayez."); }
    finally { setSavingEdit(false); }
  };

  useEffect(() => {
    let alive = true;
    setLoading(true); setError("");
    ((refresh === 0 && takeComments(numero)) || apiClient.get(commentsUrl(numero)))
      .then((r) => { if (alive) { setComments(r.comments || []); setReactions(r.reactions || {}); } })
      .catch(() => { if (alive) setError("Les commentaires n’ont pas pu être chargés."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [numero, refresh]);

  const submit = async () => {
    const body = draft.trim();
    if (msgReadOnly || (!body && !files.length) || posting || loading || blocker) return;
    setPosting(true); setError("");
    try {
      // Les pièces partent d'abord (en attente côté serveur), puis le message les rattache.
      const uploaded = [];
      for (const f of files) uploaded.push(await uploadMessageFile(numero, f.file));
      const created = await apiClient.post("/api/v1/optilex/comments", { numero_client: numero, body, visibility, mentions: mentionedIds(body, composerPeople),
        attachment_ids: uploaded.map((u) => u.id) });
      // Pièces du message : celles que renvoie le serveur, sinon celles qu'on vient de déposer (jamais une liste vide
      // qui effacerait les fichiers envoyés).
      setComments((prev) => [{ ...created, attachments: created.attachments?.length ? created.attachments : uploaded }, ...prev]);
      setDraft(""); setFiles((list) => { list.forEach((f) => f.thumb && URL.revokeObjectURL(f.thumb)); return []; });
      setNotice(notifiedSummary(created.notified));
    } catch (e) { setError(e?.status === 422 && typeof e?.data?.detail === "string" ? e.data.detail : "Le message n’a pas pu être publié. Votre texte et vos fichiers sont conservés."); }
    finally { setPosting(false); }
  };
  const addFiles = (list) => {
    if (readOnly) return;
    const next = [...(list || [])];
    const big = next.find((f) => f.size > MESSAGE_FILE_MAX);
    setError(big ? `« ${big.name} » dépasse 20 Mo.` : "");
    setFiles((prev) => [...prev, ...next.filter((f) => f.size <= MESSAGE_FILE_MAX).map((f) => ({ key: `${f.name}-${f.size}-${f.lastModified}`, file: f,
      thumb: f.type.startsWith("image/") ? URL.createObjectURL(f) : null }))]
      .filter((f, i, all) => all.findIndex((o) => o.key === f.key) === i).slice(0, 10));
  };
  // Coller une image (⌘V / Ctrl V, dev 29/10/2026) : une capture d'écran collée devient une pièce jointe, nommée avec
  // la date ; le texte collé en même temps (page web) reste collé normalement.
  const pasteFiles = (e) => {
    const items = [...(e.clipboardData?.items || [])].filter((it) => it.kind === "file");
    if (!items.length) return;
    const stamp = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
      .replace(/\//g, "-").replace(" ", " à ").replace(":", " h ");
    const pasted = items.map((it, i) => {
      const f = it.getAsFile();
      if (!f) return null;
      if (f.name && !/^image\.(png|jpe?g|gif|webp)$/i.test(f.name)) return f;
      const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
      return new File([f], `Capture du ${stamp}${i ? ` (${i + 1})` : ""}.${ext}`, { type: f.type, lastModified: Date.now() + i });
    }).filter(Boolean);
    if (!e.clipboardData.types.includes("text/plain")) e.preventDefault();
    addFiles(pasted);
  };
  const dropFile = (key) => setFiles((list) => list.filter((f) => { if (f.key === key && f.thumb) URL.revokeObjectURL(f.thumb); return f.key !== key; }));
  // Réaction : affichée tout de suite, puis remplacée par la réponse du serveur (ou annulée s'il refuse).
  const myName = me.full_name || me.email || "Moi";
  const react = async (kind, id, emoji) => {
    if (readOnly) return;
    const key = `${kind}:${id}`;
    const before = reactions[key] || [];
    setReactions((all) => ({ ...all, [key]: toggledReactions(all[key], emoji, myName) }));
    try {
      const r = await apiClient.post("/api/v1/optilex/comments/reactions", { target: kind, target_id: id, emoji });
      if (Array.isArray(r?.reactions)) setReactions((all) => ({ ...all, [key]: r.reactions }));
    } catch {
      setReactions((all) => ({ ...all, [key]: before }));
      setError("La réaction n’a pas pu être enregistrée.");
    }
  };

  // Un fil remonte quand il reçoit une réponse : ordre par dernière activité (le message ou sa réponse la plus récente).
  const repliesOf = (kind, id) => comments.filter((r) => (kind === "rating" ? r.rating_id === id : r.parent_id === id))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const activity = (e) => Math.max(+new Date(e.created_at), ...repliesOf(e.kind, e.id).map((r) => +new Date(r.created_at)));
  const entries = [
    ...comments.filter(isTopLevel).map((c) => ({ ...c, kind: "comment", key: `comment-${c.id}` })),
    ...ratings.map((c) => ({ ...c, kind: "rating", key: `rating-${c.id}` })),
  ].map((e) => ({ ...e, at: activity(e) }))
    .sort((a, b) => b.at - a.at || (a.kind === b.kind ? b.id - a.id : a.kind.localeCompare(b.kind)));
  const visible = kind === "all" ? entries : entries.filter((e) => e.kind === kind);
  const shown = visible.slice(0, limit);
  const older = visible.slice(limit);
  // Répondre sous un message ou une météo ; l'auteur d'origine est prévenu (mention), le fil s'ouvre et remonte.
  const sendReply = async (kind, parent, body) => {
    if (msgReadOnly) return false;
    setError("");
    try {
      const mail = (parent.author_email || "").toLowerCase();
      const directory = kind === "rating" ? people : peopleFor(parent.visibility);
      const author = directory.find((p) => mail && (p.email || "").toLowerCase() === mail);
      const ids = [...new Set([...mentionedIds(body, directory), ...(author && mail !== (me.email || "").toLowerCase() ? [author.id] : [])])];
      const link = kind === "rating" ? { rating_id: parent.id } : { parent_id: parent.id };
      const created = await apiClient.post("/api/v1/optilex/comments", { numero_client: numero, body, mentions: ids, ...link });
      setComments((prev) => [{ ...created, ...link, fresh: true }, ...prev]);
      setReplying(null);
      setBump((b) => ({ key: `${kind}:${parent.id}`, n: b.n + 1 }));
      setNotice(notifiedSummary(created.notified));
      return true;
    } catch {
      setError("La réponse n’a pas pu être publiée. Votre texte est conservé.");
      return false;
    }
  };
  // Le fil qui vient de remonter reste sous les yeux : on le suit une fois sa glissade terminée.
  useEffect(() => {
    if (!bump.n) return undefined;
    const [k, id] = bump.key.split(":");
    const timer = setTimeout(() => document.getElementById(k === "rating" ? `weather-${id}` : `msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 480);
    return () => clearTimeout(timer);
  }, [bump]);
  const openSignalOf = (e) => (bump.key === `${e.kind}:${e.id}` ? bump.n : 0) || (e.kind === "rating" && String(focusRating) === String(e.id) ? 1 : 0)
    || (focusComment && repliesOf(e.kind, e.id).some((r) => String(r.id) === String(focusComment)) ? 1 : 0);
  const t = {
    readOnly, messagesReadOnly: msgReadOnly, focusId: focusComment, focusRatingId: focusRating, canEdit: (c) => !msgReadOnly && canEdit(c), people, peopleFor, editPeople, editingId, editDraft, setEditDraft, saveEdit, savingEdit, confirmDeleteId, deleteComment, deletingId, react,
    myName, replying, sendReply, startReply: (key) => { if (!msgReadOnly) setReplying((k) => (k === key ? null : key)); }, cancelReply: () => setReplying(null),
    reactionsOf: (kind, id) => reactions[`${kind}:${id}`] || [],
    startEdit: (c) => { setEditingId(c.id); setEditDraft(c.body); setConfirmDeleteId(null); },
    cancelEdit: () => { setEditingId(null); setEditDraft(""); },
    askDelete: (id) => { setConfirmDeleteId(id); setEditingId(null); },
    cancelDelete: () => setConfirmDeleteId(null),
  };
  // Bouton « @ » : insère l'arobase au curseur ; la liste des personnes s'ouvre comme à la frappe.
  const insertAt = () => {
    const el = document.getElementById(composerId);
    const pos = el ? (el.selectionStart ?? draft.length) : draft.length;
    const before = draft.slice(0, pos);
    const sep = before && !/\s$/.test(before) ? " " : "";
    setDraft(`${before}${sep}@${draft.slice(pos)}`);
    requestAnimationFrame(() => { if (!el) return; el.focus(); const caret = pos + sep.length + 1; el.setSelectionRange(caret, caret); });
  };
  const insertEmoji = (emoji) => {
    const el = document.getElementById(composerId);
    const pos = el ? (el.selectionStart ?? draft.length) : draft.length;
    setDraft(`${draft.slice(0, pos)}${emoji}${draft.slice(pos)}`);
    requestAnimationFrame(() => { if (!el) return; el.focus(); const caret = pos + emoji.length; el.setSelectionRange(caret, caret); });
  };
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
  const unit = kind === "rating" ? "notation" : kind === "comment" ? "message" : "échange";

  return (
    <div ref={rootRef} id="ob-comments" style={{ scrollMarginTop: 16 }}>
      {/* Zone de saisie : toujours visible ; ouverte à tous les rôles du board, finance_team comprise (retour dev 25/09). */}
      <div className={`ob-composer${dragFiles ? " is-drag" : ""}${visibility !== "board" ? ` is-${visibility}` : ""}`}
        onDragEnter={(e) => { if (e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); setDragFiles(true); } }}
        onDragOver={(e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragFiles(false); }}
        onDrop={(e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); setDragFiles(false); addFiles(e.dataTransfer.files); }}>
        <MentionTextarea id={composerId} {...mro} value={draft} onChange={setDraft} people={composerPeople} rows={2} className="ob-composer-ta"
          aria-label="Message de l'espace commun"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }} onPaste={pasteFiles}
          placeholder={visibility === "internal" ? "Message interne Owner, le cabinet ne le verra pas…"
            : visibility === "sales" ? "Écrire au sales du client : tapez @ pour le mentionner…"
            : "Écrire à Owner, Opti'Lex et la finance… (collez une image avec ⌘ V)"} />
        <ComposerFiles files={files} disabled={posting} onRemove={dropFile} />
        <div className="ob-composer-bar">
          <button type="button" className="ob-composer-tool" onClick={insertAt} {...mro} aria-label="Mentionner quelqu'un"
            title="Mentionner quelqu'un : il reçoit un e-mail et une notification">@</button>
          <button type="button" className="ob-composer-tool" onClick={() => fileInput.current?.click()} disabled={posting} {...ro}
            aria-label="Joindre des fichiers" title="Joindre des fichiers (PDF, image, e-mail, audio · 20 Mo au plus) ou les glisser ici">{CLIP_ICON}</button>
          <EmojiPalette label="Insérer un emoji" className="ob-composer-tool" onPick={insertEmoji}>{EMOJI_ICON}</EmojiPalette>
          <input ref={fileInput} type="file" hidden multiple accept={MESSAGE_FILE_ACCEPT} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          {onAddWeather && <MeteoPicker triggerLabel="Ajouter une météo" onSave={onAddWeather} disabled={!numero} readOnly={readOnly} repeche={repeche} />}
          <span className="ob-composer-hint" aria-hidden="true">{isMac ? "⌘" : "Ctrl"} Entrée</span>
          <button type="button" className="ob-composer-send" onClick={submit} disabled={(!draft.trim() && !files.length) || posting || !!blocker} {...mro}>{posting ? "Envoi…" : "Envoyer"}</button>
        </div>
      </div>
      {/* À qui l'on écrit (dev 17/11/2026) : le choix sous la saisie, et la phrase qui dit qui lira ; en mode « Sales », ce
          qui manque pour envoyer. Le cabinet n'a pas de choix : il écrit au board. */}
      {chooser && (
        <div className="ob-audience">
          <VisibilityToggle id={composerId} value={visibility} onChange={setVisibility} extra={mro} />
          <span className={`ca-scope is-${blocker && draft.trim() ? "blocked" : visibility}`} role={blocker && draft.trim() ? "status" : undefined}>
            {blocker && draft.trim() ? blocker : scopeOf(visibility)}
          </span>
        </div>
      )}
      <AnimatePresence>
        {notice && <motion.p key="notice" role="status" className="ob-thread-notice" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{notice}</motion.p>}
      </AnimatePresence>
      {error && <p role="alert" className="ob-thread-error">{error} <button type="button" onClick={() => setRefresh(v => v + 1)}>Réessayer</button></p>}

      {(loading || ratingsLoading) ? <p className="ob-thread-empty">Chargement des échanges…</p>
        : !entries.length ? (!error && <p className="ob-thread-empty">Aucun échange pour le moment.</p>)
        : (
          <div className="ob-thread-bar">
            <span className="ob-thread-count">{visible.length} {unit}{visible.length > 1 ? "s" : ""}</span>
            <div className="ob-seg-mini" role="group" aria-label="Filtrer les échanges">
              {[["all", "Tout"], ["comment", "Messages"], ["rating", "Météo"]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? "is-on" : ""} onClick={() => { setKind(k); setLimit(THREAD_STEP); }}>
                  {kind === k && <motion.span layoutId="obThreadKind" className="ob-seg-mini-pill" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
                  <span>{l}</span>
                </button>
              ))}
            </div>
          </div>
        )}

      <div className="ob-thread">
        <AnimatePresence initial={false}>
          {shown.map((e) => e.kind === "rating"
            ? <RatingItem key={e.key} r={e} numero={numero} replies={repliesOf("rating", e.id)} t={t} openSignal={openSignalOf(e)}
                onEdited={onRatingEdited} onDeleted={onRatingDeleted} onConflict={onRatingConflict} />
            : <CommentItem key={e.key} c={e} replies={repliesOf("comment", e.id)} t={t} openSignal={openSignalOf(e)} />)}
        </AnimatePresence>
      </div>

      {/* Les plus anciens par paquets de 5, avec leurs auteurs ; « Réduire » une fois tout affiché. */}
      {older.length > 0 ? (
        <button type="button" className="ob-thread-more" onClick={() => setLimit((l) => l + THREAD_STEP)}>
          <AvatarStack names={older.slice(0, THREAD_STEP).map(authorOf)} size={20} max={3} />
          Voir {Math.min(THREAD_STEP, older.length)} {unit}{Math.min(THREAD_STEP, older.length) > 1 ? "s" : ""} plus ancien{Math.min(THREAD_STEP, older.length) > 1 ? "s" : ""}
          <span className="ob-thread-more-n">sur {older.length}</span>
        </button>
      ) : visible.length > THREAD_STEP && (
        <button type="button" className="ob-thread-more" onClick={() => { setLimit(THREAD_STEP); rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Réduire</button>
      )}
    </div>
  );
}
