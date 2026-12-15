import { confirmBoardFinanceExit } from '../../components/BoardFinanceExitDialog.jsx';
import { confirmBoardResiliation } from '../../components/BoardResiliationDialog.jsx';
import { requiresExitDecision } from '../../utils/boardFinanceExit.js';
import { createLatestRequestTracker, withConfirmedEtat } from '../../utils/boardClientState.js';
// TrackingSheetFinance/index.jsx — Tracking Finance page (production).
//
// Plugged into the new backend (Phase 1+2) :
//   GET   /api/v1/finance-periods?period=YYYY-MM
//   GET   /api/v1/finance-periods/client/{id}/timeline
//   PATCH /api/v1/finance-periods/{row_id}
//   GET   /api/v1/finance-periods/{row_id}/audit
//
// Roles allowed : admin / ceo / finance_director / finance_team. Anyone else
// is redirected to '/'. Pattern mirrors Campaigns.jsx :77.
//
// Composition (Notion-like shell, v6 refonte 2026-05-08) :
//   - Left sidebar (56px icon rail, opens to ~260px on hover, pinnable) with workspace header,
//     icon row, sections + items, footer composer. Depuis le 2026-09-03 les
//     sections sont la navigation réelle de la page (suivi, encaissements,
//     pertes, vues du tableau, export) — icônes filaires monochromes.
//   - Main area :
//       · top bar : breadcrumb, "Dernière modif", share button, share icons
//       · title block : circular green icon + page name + subtitle
//       · tab row : "Toutes les périodes / Encaissements / Pertes" + actions
//       · <TableView /> Notion-styled, <ReceiptsView />, <LossesView />
//   - <ClientDetailModal /> for timeline + audit
//
// Optimistic edits :
//   PATCH succeeds → server returns the recomputed row, we replace it.
//   PATCH fails (422 / network) → toast + rollback to the original row.

import React, { useEffect, useLayoutEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, ChevronDown, RefreshCw, Search, Calendar,
  AlertCircle, CheckCircle2, Home, MessageSquare, Mail, PanelLeft,
  Edit3, Plus, Filter, ArrowUpDown, MoreHorizontal, Share2,
  CheckCircle, Sparkles, FileText, Users, Settings, Clock,
  XCircle, CircleDot, FilterX, Eye, Check, Star, Handshake, TriangleAlert, Download, Phone,
  CircleDashed, MailCheck, PhoneOff, ChartColumn, MessageCircle,
} from 'lucide-react';

import apiClient from '../../services/apiClient.js';
import { isReadOnlyViewer, READ_ONLY_PROPS, readOnlyProps } from '../../utils/readOnlyRoles.js';
import PortalDropdown from './components/PortalDropdown.jsx';
import FilterBuilder from './components/FilterBuilder.jsx';
import { matchesSavedFilter, describeFilter } from './savedFilters.js';
import LossesView from './components/LossesView.jsx';
import ReceiptsView from './components/ReceiptsView.jsx';
import CreancesExitBanner from './components/CreancesExitBanner.jsx';
import CallsView from './components/CallsView.jsx';
import ValidationsView from './components/ValidationsView.jsx';
import { StateReviewQueue } from './components/StateReview.jsx';
import PromisesView from './components/PromisesView.jsx';
import BillingWeeksView from './components/BillingWeeksView.jsx';
import SequencesView from './components/SequencesView.jsx';
import WhatsAppView from './components/WhatsAppView.jsx';
import StatisticsView from './statistics/StatisticsView.jsx';
// Icônes de navigation dessinées pour la page (barre latérale, onglets,
// filtre responsable) : filaires, monochromes, dans l'esprit de la référence
// donnée par le dev (2026-09-03). Pas de bibliothèque : le trait est le nôtre.
import {
  TableIcon, InboxIcon, LossIcon, CheckCircleIcon, ClockIcon, OverdueIcon,
  RefundIcon, CalendarCheckIcon, CalendarClockIcon, MeteoFilterIcon, ContractPendingIcon, BankOffIcon, ExitIcon, ExportIcon, ContactIcon,
  PauseIcon, LiquidationIcon, RecoveredIcon, NoShowIcon,
} from './components/FinanceIcons.jsx';
import { loadExchanges } from './exportExchanges.js';
import { parisToday } from '../../utils/parisDates.js';
import {
  initialPeriodState, choosePeriodState, followCurrentMonth, withPeriodParam, parisCurrentPeriod,
} from './periodFollow.js';
import SharedSidebar from '../../components/shared/Sidebar/Sidebar.jsx';
import { myPages, pageMenuItem } from '../../navigation/myPages.js';
import { getColors } from '../../utils/ceoColors.js';
import '../../index.css';

import TableView from './TableView.jsx';
import { canEditPaymentDates, canEnterPayments, financeRole, loadPaymentDateAccess, paymentDateIdentity } from './paymentDateAccess.js';
import DetailPanel from './DetailPanel.jsx';
// `displayEtat` : l'état affiché sur le board Owner/Opti'Lex, calculé par le
// back (`etat_affiche`) — la même valeur que le board, jamais recalculée ici.
import { matchesLateOnboarding, matchesAnnualRenewal, isRetractedEtat } from './followupFilters.js';
import { displayEtat, ETAT_STYLE, MeteoIcon, METEO_BANDS, meteoBandOf, secteurLabel, SectorIcon } from '../OptilexBoard.jsx';
import { SECTOR_PREFIX, matchesSectors, sectorCounts, sectorSelection } from './sectorFilter.js';
import { PARRAINAGE_FILTER, isParrainage, parrainageCount } from './parrainageFilter.js';
import {
  ALLOWED_ROLES,
  formatEUR,
  formatMonthLabel,
  shiftMonth,
  currentPeriod,
  parseDateFR,
  matchesNonAutomated,
  FINANCE_AUTOMATION_FILTERS,
  financeAutomationFilter,
  TERMINATED_BOARD_ETATS,
  scopedOverdueCurrent,
  scopedOverdueCum,
  computeKpis,
  matchesPriorDebt,
  LIQUIDATION_CLAIMS,
  liquidationClaimOf,
  scopedCredit,
  normalizeSearch,
  matchesClientSearch,
  isLiquidationEtat,
  canFilterMeteo, onboardingPhaseOf, optilexIntegrationPhaseOf, hasEverPaid,
  PENDING_OPTILEX_LABEL, pendingFinanceRow,
  canUseGlobalScope,
} from './constants.js';
import { departureOf, noShowInfo, noShowOf } from './boardFollow.js';
import { recoveredInfo } from './recovered.js';

// ─────────────────────────────────────────────────────────────────────────────
// Palette de la page : toile grège chaude, cartes blanches, encre presque noire,
// étiquettes pastel. Relevée sur les captures de référence de la refonte (11/2026).
// ─────────────────────────────────────────────────────────────────────────────
const N = {
  pageBg:        '#ffffff',         // carte principale, posée sur la toile
  sideBg:        '#f4f2ef',         // toile : fond de la page et du menu de gauche
  sideHover:     '#ebe8e3',         // survol sur la toile
  sideActive:    '#ffffff',         // entrée active : tuile blanche relevée
  softHover:     '#f4f2ee',         // survol sur fond blanc
  track:         '#ebe8e3',         // rail des sélecteurs à segments
  charcoal:      '#2b2927',         // pastilles et barres pleines
  cardBorder:    '#ece9e4',
  shadowTile:    '0 1px 2px rgba(50,40,30,.07), 0 6px 14px -10px rgba(50,40,30,.22)',
  border:        '#e8e4de',         // dividers + borders
  borderSoft:    '#f1eee9',         // inline subtle borders
  text:          '#1c1b19',         // primary text (Notion's signature)
  textMuted:     '#8b867e',         // secondary text
  textFaint:     '#a8a39b',         // hint / placeholder
  accent:        '#1b6fd0',         // Notion blue (links, primary CTA)
  accentBg:      '#e4f0fd',         // blue tint
  green:         '#0b7a4b',         // "done" green
  greenBg:       '#e2f6ea',
  greenBgPill:   '#d5f0df',
  red:           '#c5221f',
  redBg:         '#fde6e6',
  yellow:        '#a8790a',
  yellowBg:      '#fbf1c2',
  purple:        '#6a45b8',
  purpleBg:      '#eee9fa',
  pink:          '#ad1a72',
  pinkBg:        '#f4dfeb',
};

// Page-level CSS (animations + scrollbar). Inline styles everywhere else.
const STYLE_BLOCK = `
  @keyframes tsfFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @keyframes tsfPageIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @keyframes tsfPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

  .tsf-page { animation: tsfPageIn 0.45s cubic-bezier(0.4,0,0.2,1) both; }

  /* ── Arrivée sur la page ────────────────────────────────────────────
     La page se composait d'un bloc : tout apparaissait au même instant,
     ce qui donne une impression de brutalité même quand c'est rapide
     (demande dev 2026-08-28). Les éléments se posent maintenant dans
     l'ordre où on les lit — titre, chiffres, onglets, filtres, tableau.

     Fait en CSS et non en JS : une animation CSS ne se rejoue pas quand
     l'état change, donc rafraîchir les données ne fait pas re-danser la
     page. Courbe expo-out : départ franc, arrivée posée. */
  @keyframes tsfRise {
    from { opacity: 0; transform: translateY(10px); }
    to   { opacity: 1; transform: none; }
  }
  @keyframes tsfSlideLeft {
    from { opacity: 0; transform: translateX(-12px); }
    to   { opacity: 1; transform: none; }
  }

  /* Seulement les trois premiers blocs (titre, onglets, filtres) : le
     tableau a déjà sa propre animation pilotée par framer-motion, et deux
     systèmes sur le même élément se marchent dessus. */
  .tsf-stage > *:nth-child(-n+3) { animation: tsfRise 0.55s cubic-bezier(0.16,1,0.3,1) both; }
  .tsf-stage > *:nth-child(1) { animation-delay: 0.04s; }
  .tsf-stage > *:nth-child(2) { animation-delay: 0.10s; }
  .tsf-stage > *:nth-child(3) { animation-delay: 0.16s; }

  /* Une animation qui translate crée un CONTEXTE D'EMPILEMENT : sans les
     rangs ci-dessous, les menus déroulants de la barre d'outils (Filtre,
     Trier, Colonnes) se retrouvaient piégés dedans et passaient DERRIÈRE le
     tableau — régression introduite avec l'animation d'arrivée, corrigée le
     2026-08-28. Les blocs du haut gardent la main sur ceux du bas. */
  .tsf-stage > *:nth-child(-n+3) { position: relative; }
  .tsf-stage > *:nth-child(1) { z-index: 30; }
  .tsf-stage > *:nth-child(2) { z-index: 25; }
  .tsf-stage > *:nth-child(3) { z-index: 20; }

  /* Le tableau (dernier bloc) est lui aussi isolé : son en-tête collant
     (z-index 20) et la cellule sélectionnée (50, point à 999) partageaient
     le contexte de la barre d'outils (rang 20) ; l'animation d'arrivée finie,
     « Date paie. » et les autres en-têtes repassaient AU-DESSUS des menus
     Filtre / Trier / Colonnes. Isolé, tout ce qu'il contient reste sous les
     blocs du haut. */
  .tsf-stage > *:last-child { isolation: isolate; }
  /* Onglets « page » : la zone entière défile, la barre d'onglets reste en haut. */
  .tsf-stage.is-doc { overscroll-behavior: contain; scroll-padding-top: calc(var(--tsf-tabs-h, 56px) + 96px); }
  .tsf-stage.is-doc > .tsf-tabrow { position: sticky; top: 0; z-index: 40; background: #ffffff; margin-top: 4px !important; padding: 10px 0 8px; }
  .tsf-stage.is-doc > .tsf-tabrow::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 10px; background: linear-gradient(#ffffff, rgba(255,255,255,0)); pointer-events: none; }
  .tsf-stage.is-doc > .tsf-toolbar:empty { display: none; }
  /* WhatsApp clients : pas d'outils de tableau, le chat monte sous les onglets. */
  .tsf-stage.is-chat > .tsf-toolbar:empty { display: none !important; }
  .tsf-stage.is-doc .fst-root { overflow: visible; min-height: 60vh; }
  .tsf-stage.is-doc .fst-head { top: var(--tsf-tabs-h, 56px); }

  /* Les compteurs du bandeau se posent un à un : c'est le moment où
     l'utilisateur voit que les chiffres ont bien été calculés. */
  .tsf-kpis > * { animation: tsfRise 0.5s cubic-bezier(0.16,1,0.3,1) both; }
  .tsf-kpis > *:nth-child(1) { animation-delay: 0.14s; }
  .tsf-kpis > *:nth-child(2) { animation-delay: 0.20s; }
  .tsf-kpis > *:nth-child(3) { animation-delay: 0.26s; }
  .tsf-kpis > *:nth-child(4) { animation-delay: 0.32s; }
  .tsf-kpis > *:nth-child(5) { animation-delay: 0.38s; }

  .tsf-sidebar-in { animation: tsfSlideLeft 0.5s cubic-bezier(0.16,1,0.3,1) both; }

  /* Respect du réglage système : personne ne doit subir le mouvement. */
  @media (prefers-reduced-motion: reduce) {
    .tsf-page, .tsf-stage > *:nth-child(-n+3), .tsf-kpis > *, .tsf-sidebar-in {
      animation: none !important;
    }
    .tsf-tab, .tsf-tab-ic, .tsf-side-item, .tsf-side-item svg, .tsf-pill-btn, .tsf-icon-btn { transition: none !important; transform: none !important; }
  }

  /* Barres de défilement : une pilule fine de 4px, sans rail, comme dans le
     board. Elle vaut pour toute la page et pour ce qui s'ouvre par-dessus
     (fiche, fenêtres, menus rendus dans le body), d'où la portée sur le body
     tant que la page Finance est affichée. La largeur reste à 10px : le
     tableau compte dessus pour caler sa dernière colonne (TableView). */
  /* Les !important répondent à ceux de la règle commune de l'application
     (index.css, barre grise à rail) : sans eux elle garde la main. */
  html body:has(.tsf-page) *::-webkit-scrollbar { width: 10px !important; height: 10px !important; }
  html body:has(.tsf-page) *::-webkit-scrollbar-track { background: transparent !important; }
  html body:has(.tsf-page) *::-webkit-scrollbar-thumb { background: #e3ded6 !important; border: 3px solid transparent !important; border-radius: 999px !important; background-clip: padding-box !important; }
  html body:has(.tsf-page) *:hover::-webkit-scrollbar-thumb { background-color: #cfc9c0 !important; }
  html body:has(.tsf-page) *::-webkit-scrollbar-thumb:hover { background-color: #a8a39b !important; }
  html body:has(.tsf-page) *::-webkit-scrollbar-thumb:active { background-color: #8b867e !important; }
  /* Coin où se croisent les deux barres : transparent, sinon un carré gris
     semble recouvrir la dernière cellule (retour dev 2026-08-18). */
  html body:has(.tsf-page) *::-webkit-scrollbar-corner { background: transparent !important; }
  /* Navigateurs sans ces pseudo-éléments (Firefox) : la barre fine standard. */
  @supports not selector(::-webkit-scrollbar) {
    body:has(.tsf-page) * { scrollbar-width: thin; scrollbar-color: #d8d3cb transparent; }
  }

  /* Ouvert au survol, le menu flotte sur la page : bord arrondi et ombre douce, le temps du passage. */
  .tsf-side { border-radius: 0; box-shadow: 0 0 0 rgba(50,40,30,0); transition: box-shadow 0.3s ease, border-radius 0.3s ease; }
  .tsf-side[data-floating] { border-radius: 0 22px 22px 0; box-shadow: 1px 0 0 ${N.cardBorder}, 0 24px 60px -24px rgba(50,40,30,.34), 0 2px 10px rgba(50,40,30,.05); }
  .tsf-side-item { transition: background 0.16s ease, box-shadow 0.2s ease, transform 0.18s cubic-bezier(.34,1.56,.64,1); }
  .tsf-side-item:not([data-active]):not(:disabled):hover { background: ${N.sideHover}; }
  .tsf-side-item:not(:disabled):active { transform: scale(0.975); }
  .tsf-side-item svg { transition: transform 0.3s cubic-bezier(.34,1.56,.64,1); }
  .tsf-side-item:not(:disabled):hover svg { transform: translateY(-1px) scale(1.08); }
  .tsf-icon-btn { transition: background 0.14s, color 0.14s, transform 0.18s cubic-bezier(.34,1.56,.64,1); }
  .tsf-icon-btn:hover { background: ${N.sideHover}; }

  /* Subtle "gallery item" hover feedback used in the main area. */
  .tsf-tab { position: relative; transition: color 0.16s, transform 0.18s cubic-bezier(.34,1.56,.64,1); white-space: nowrap; flex-shrink: 0;
    padding: 6px 11px; gap: 7px; font-size: 13px; }
  /* La ligne d'onglets tient toujours sur une ligne (dev 03/12/2026). Elle se resserre par paliers, mesurés dans la
     page : 1 = marges et texte un peu plus serrés, 2 = icône gardée sur l'onglet ouvert seulement, 3 = elle défile. */
  .tsf-tabs { flex-wrap: nowrap; min-width: 0; max-width: 100%; gap: 2px; }
  .tsf-tabs > .tsf-icon-btn { flex-shrink: 0; }
  .tsf-tabs[data-fit="1"], .tsf-tabs[data-fit="2"], .tsf-tabs[data-fit="3"] { gap: 1px; }
  .tsf-tabs:not([data-fit="0"]) .tsf-tab { padding: 6px 8px; gap: 5px; font-size: 12.5px; }
  .tsf-tabs[data-fit="2"] .tsf-tab:not([data-active="true"]) .tsf-tab-ic,
  .tsf-tabs[data-fit="3"] .tsf-tab:not([data-active="true"]) .tsf-tab-ic,
  .tsf-tabs[data-fit="2"] > .tsf-icon-btn, .tsf-tabs[data-fit="3"] > .tsf-icon-btn { display: none !important; }
  .tsf-tabs[data-fit="3"] { overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
  .tsf-tabs[data-fit="3"]::-webkit-scrollbar { display: none; }
  .tsf-tab:active { transform: scale(0.97); }
  .tsf-tab-thumb { position: absolute; inset: 0; border-radius: 10px; background: #fff; border: 1px solid #e3ded6;
    box-shadow: 0 1px 2px rgba(50,40,30,.07), 0 4px 10px -8px rgba(50,40,30,.25); }
  .tsf-tab-ic { position: relative; transition: transform 0.32s cubic-bezier(.34,1.56,.64,1), color 0.16s; }
  .tsf-tab:hover .tsf-tab-ic { transform: translateY(-1px) scale(1.1); }
  .tsf-pill-btn { transition: transform 0.18s cubic-bezier(.34,1.56,.64,1), box-shadow 0.18s, background 0.16s; }
  .tsf-pill-btn:hover { background: #faf9f7 !important; box-shadow: 0 2px 6px -2px rgba(50,40,30,.16) !important; }
  .tsf-pill-btn:active { transform: scale(0.96); }
  .tsf-icon-btn:active { transform: scale(0.92); }
  /* Onglets et outils sur deux lignes distinctes (dev 2026-09-28 : « la forme
     change d'un onglet à l'autre », puis « des onglets sont cachés »). Les
     onglets ont toute la largeur et ne sont jamais coupés ni masqués ; la
     ligne d'outils garde la même hauteur sur tous les onglets, même quand
     ses outils n'ont pas d'objet (appels, validations). */
  .tsf-toolbar > * { flex-shrink: 0; white-space: nowrap; }
  .tsf-tab:hover { color: ${N.text}; }

  /* Hide-on-collapse helper — keeps DOM but eats opacity quickly. */
  .tsf-side-collapsed-hidden { opacity: 0; pointer-events: none; }

  /* Copy-to-clipboard wrapper : reveal the Copy button at hover.
     Used in the DetailPanel (every editable value) and around any
     CopyWrapper instance. */
  .tsf-copy-wrap .tsf-copy-btn { opacity: 0; }
  .tsf-copy-wrap:hover .tsf-copy-btn { opacity: 0.6; }
  .tsf-copy-wrap .tsf-copy-btn:hover { opacity: 1; background: ${N.sideHover}; color: ${N.text}; }

  /* Flèche d'ouverture de la fiche, au survol de la ligne (celle du tableau des Statistiques).
     Posée par-dessus la cellule : elle ne pousse pas le contenu. */
  .tsf-open-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    padding: 0;
    background: #ffffff;
    border: 1px solid #e8e4de;
    border-radius: 8px;
    box-shadow: 0 1px 2px rgba(50,40,30,0.06), 0 6px 16px -10px rgba(50,40,30,0.18);
    color: #1c1b19;
    cursor: pointer;
    opacity: 0;
    transform: translate(-4px, -50%) scale(0.9);
    transition: opacity 150ms ease, transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1), background 120ms ease;
    pointer-events: none;
    z-index: 3;
  }
  .tsf-row:hover .tsf-open-btn, .tsf-open-btn:focus-visible { opacity: 1; transform: translate(0, -50%); pointer-events: auto; }
  .tsf-open-btn:hover { background: #f7f5f2; }
  .tsf-open-btn:focus-visible { outline: 2px solid #1c1b19; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .tsf-open-btn { transition: opacity 150ms ease; transform: translate(0, -50%); } }

  /* Column hide button — invisible by default, appears on sub-header hover. */
  .tsf-subheader-cell .tsf-hide-col-btn { opacity: 0; pointer-events: none; transition: opacity 0.15s ease; }
  .tsf-subheader-cell:hover .tsf-hide-col-btn { opacity: 1; pointer-events: auto; }
  .tsf-subheader-cell .tsf-hide-col-btn:hover { opacity: 1; background: #efece7 !important; }
`;

// ─────────────────────────────────────────────────────────────────────────────
// Barre latérale = navigation réelle de la page (2026-09-03). Elle remplace
// le contenu factice qui mimait le dashboard CEO : chaque entrée pilote un
// onglet, une vue du tableau ou une action. Les icônes sont filaires et
// monochromes, une seule couleur d'accent sur l'entrée active — l'esprit des
// outils de facturation que le dev a montrés en référence.
// ─────────────────────────────────────────────────────────────────────────────
const VIEW_ICONS = {
  a_jour:           CheckCircleIcon,
  retard_mois:      ClockIcon,
  creances:         OverdueIcon,
  trop_percu:       RefundIcon,
  onboarding:       CalendarCheckIcon,
  non_auto:         BankOffIcon,
  attente_optilex:  ContractPendingIcon,
  resilies:         ExitIcon,
  recuperes:        RecoveredIcon,
  no_show:          NoShowIcon,
  pause:            PauseIcon,
  liquidation:      LiquidationIcon,
};
const VIEW_MENU_ICONS = { ...VIEW_ICONS, annual_renewals: RefreshCw, a_verifier: AlertCircle };

// ─────────────────────────────────────────────────────────────────────────────
// Vision (scope) + vues-filtres — phase 2 condensation (2026-08-18).
// ─────────────────────────────────────────────────────────────────────────────
const SCOPE_LS_KEY = 'tsf-finance-scope-v2';

// Retard courant / cumulé selon la vision active : helpers factorisés dans
// constants.js depuis la phase 3 (partagés avec le DetailPanel). Les sommes
// restent calculées même si la colonne « Retard global » a été retirée du
// tableau : les vues-filtres en dépendent.

// Vues-filtres (chips au-dessus du tableau). Single-select, « Tous » = défaut.
const VIEW_FILTERS = [
  { key: 'all',         label: 'Tous' },
  { key: 'a_jour',      label: 'À jour' },
  { key: 'retard_mois', label: 'Retard du mois' },
  { key: 'annual_renewals', label: 'Renouvellements annuels du mois' },
  { key: 'creances',    label: 'Créances antérieures' },
  // Trop-perçu reporté (backend `credit_*`) : action finance à faire —
  // déduire de la prochaine échéance ou rembourser.
  { key: 'trop_percu',  label: 'Trop-perçu' },
  // Onboarding Owner, en deux phases comme sur le board (demande dev
  // 2026-09-18) : « Passés » (date passée, par mois) et « À venir » — pour
  // les seuls clients qui n'ont JAMAIS encaissé : un seul montant récupéré,
  // à n'importe quelle date, les sort des deux phases (précision dev le
  // même jour : « les très anciens clients ne nous intéressent pas »).
  { key: 'onboarding',  label: 'Onboarding' },
  // No show d'onboarding (dev 2026-11-18) : la règle du board et le no show qualifié par le Client Success ; une date à
  // venir qui suit le no show fait passer le client dans « Recalés » (boardFollow.js).
  { key: 'no_show',     label: 'No show' },
  { key: 'non_auto',    label: 'Non automatisé' },
  // Montant déclaré sans tranche dans la modalité du client : l'attendu
  // retombe sur l'effectif de la fiche. La finance tranche en fixant la
  // formule, datée, depuis la fiche (dev 2026-09-25).
  { key: 'a_verifier',  label: 'À vérifier' },
  // Owner signé, Opti'Lex pas encore : lignes venues du board, sans numéro
  // ni attendu, flaguées (demande dev 2026-09-18).
  { key: 'attente_optilex', label: PENDING_OPTILEX_LABEL },
  { key: 'resilies',    label: 'Résiliés / Rétractés' },
  // Repassés « Signé » juste après une rétractation ou une résiliation (champ `recupere` du board) : la finance
  // rétablit leur facturation (dev 2026-11-18).
  { key: 'recuperes',   label: 'Clients récupérés' },
  // Clients dont l'état affiché au board est « Pause », puis ceux en
  // liquidation (« Liquidation » et « En cours de liquidation ») : mêmes
  // règles d'état que le board et que le masquage des Créances antérieures
  // (demande dev 2026-10-22).
  { key: 'pause',       label: 'En pause' },
  { key: 'liquidation', label: 'Liquidations' },
];

// Barre à deux niveaux (demande dev 2026-12-07, à l'image du board Opti'Lex) : les vues du quotidien restent en
// puces, les autres sont rangées par famille dans un menu. Toute vue de VIEW_FILTERS doit figurer ici une fois.
const PRIMARY_VIEWS = ['all', 'a_jour', 'retard_mois', 'creances'];
const VIEW_GROUPS = [
  { key: 'controle',   label: 'À contrôler',  Icon: Eye,               views: ['annual_renewals', 'trop_percu', 'non_auto', 'a_verifier'] },
  { key: 'onboarding', label: 'Onboarding',   Icon: CalendarCheckIcon, views: ['onboarding', 'no_show', 'attente_optilex'] },
  { key: 'etats',      label: 'États client', Icon: Users,             views: ['resilies', 'recuperes', 'pause', 'liquidation'] },
];

// Les deux phases de la vue « Onboarding ».
const ONBOARDING_PHASES = [
  { key: 'past',     label: 'Passés',  Icon: CalendarCheckIcon },
  { key: 'upcoming', label: 'À venir', Icon: CalendarClockIcon },
];

// Les deux temps de la vue « No show » : le no show, puis le recalage quand une nouvelle date suit.
const NO_SHOW_PHASES = [
  { key: 'noshow', label: 'No show', Icon: NoShowIcon, hint: 'Onboarding manqué, pas encore recalé' },
  { key: 'recale', label: 'Recalés', Icon: CalendarClockIcon, hint: 'Nouvel onboarding prévu après le no show' },
];

// Sous-filtre de la vue « Attente Opti'Lex » (dev 2026-09-23) : où en est le
// rendez-vous d'intégration Opti'Lex ? « Effectué » (coché sur le board) et
// « Date passée » (pas coché) sont deux choses différentes, d'où quatre états.
const OPTILEX_INTEGRATION_PHASES = [
  { key: 'all',      label: 'Tous',        hint: 'Toute la vue « Attente Opti’Lex »' },
  { key: 'done',     label: 'Effectué',    Icon: CalendarCheckIcon, hint: 'RDV d’intégration coché « effectué » sur le board Owner / Opti’Lex' },
  { key: 'past',     label: 'Date passée', hint: 'Date du RDV dépassée, mais pas marqué effectué sur le board' },
  { key: 'upcoming', label: 'À venir',     Icon: CalendarClockIcon, hint: 'RDV d’intégration daté aujourd’hui ou plus tard' },
  { key: 'none',     label: 'Sans date',   hint: 'Aucune date de RDV d’intégration' },
];

// Bandes météo du filtre (menu Filtre). L'icône reprend celle du board,
// teintée de la bande ; « Sans météo » = aucune note posée.
const METEO_FILTER_BANDS = [
  { key: 'rouge',  score: 2 },
  { key: 'orange', score: 3 },
  { key: 'vert',   score: 4 },
];

// Tiny colored "page emblem" — Notion's signature visual cue per item.
function PageEmblem({ kind, size = 18 }) {
  const map = {
    'doc-green':    { bg: N.greenBg,  fg: N.green  },
    'doc-blue':     { bg: N.accentBg, fg: N.accent },
    'doc-yellow':   { bg: N.yellowBg, fg: N.yellow },
    'doc-grey':     { bg: '#ececeb', fg: N.textMuted },
    'folder-green': { bg: N.greenBg,  fg: N.green  },
    'folder-blue':  { bg: N.accentBg, fg: N.accent },
    'folder-purple':{ bg: N.purpleBg, fg: N.purple },
    'folder-pink':  { bg: N.pinkBg,   fg: N.pink   },
  };
  const c = map[kind] || map['doc-grey'];
  return (
    <span style={{
      width: size, height: size,
      flexShrink: 0,
      borderRadius: 4,
      background: c.bg, color: c.fg,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <FileText size={Math.round(size * 0.6)} strokeWidth={1.8} />
    </span>
  );
}

export default function TrackingSheetFinance() {
  const navigate = useNavigate();

  // ── Embed mode (CEO Dispatch wrapper) ────────────────────────────────
  // Quand `?embed=true` est présent dans la query, on masque la sidebar
  // interne TSF + désactive son toggle (la CeoSidebar de CeoDispatchView
  // prend le relais). Le CEO est aussi autorisé à passer le gate dans ce
  // mode uniquement, sans élargir ALLOWED_ROLES global.
  const embedMode = useMemo(
    () => new URLSearchParams(window.location.search).get('embed') === 'true',
    []
  );

  // ── Auth gating (mirrors Campaigns.jsx) ─────────────────────────────
  const [authChecked, setAuthChecked] = useState(false);
  const currentUser = apiClient.getUser();
  const paymentDateAccount = paymentDateIdentity(currentUser);
  const [paymentDateAccess, setPaymentDateAccess] = useState(null);
  const paymentDatesEditable = canEditPaymentDates(currentUser, paymentDateAccess);
  const paymentEntry = canEnterPayments(currentUser, paymentDateAccess);
  // Rôle tel que la page le juge : le serveur peut donner la direction
  // financière à un compte sur cette page seulement (GET /access).
  const pageRole = financeRole(currentUser, paymentDateAccess);
  useEffect(() => {
    if (!authChecked) return undefined;
    let live = true;
    let revision = 0;
    const refresh = async () => {
      const requestRevision = ++revision;
      setPaymentDateAccess(null);
      const access = await loadPaymentDateAccess(apiClient);
      if (live && requestRevision === revision) setPaymentDateAccess(access);
    };
    const onStorage = (event) => {
      if (!event.key || event.key === 'auth_user') refresh();
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [authChecked, paymentDateAccount]);
  const [canViewCalls, setCanViewCalls] = useState(false);
  // Opérateurs que le serveur autorise pour cette personne (Ismahane : les
  // deux ; Aurélie B : Lény seulement — décision dev 2026-09-18). Vide tant
  // que l'API ne les renvoie pas : la vue retombe alors sur sa liste d'usage.
  const [callsOperators, setCallsOperators] = useState([]);
  useEffect(() => {
    if (!authChecked) return;
    let live = true;
    apiClient.get('/api/v1/finance-calls/access')
      .then(data => {
        if (!live) return;
        setCanViewCalls(data?.allowed === true);
        setCallsOperators(Array.isArray(data?.operators) ? data.operators : []);
      })
      .catch(() => { if (live) { setCanViewCalls(false); setCallsOperators([]); } });
    return () => { live = false; };
  }, [authChecked]);
  // WhatsApp clients (dev 03/12/2026) : l'onglet n'existe que si le serveur répond (rôles de la finance) ; sa pastille
  // compte les messages de clients pas encore lus. Elle se met à jour sans recharger la page (dev 07/12/2026) : relue
  // toutes les 5 s quand l'onglet du navigateur est visible, et tout de suite quand on revient sur la page. Rouge plein
  // dès qu'un message attend (dev 07/12/2026 : « faut vraiment que ce soit bien rouge »).
  const [whatsappUnread, setWhatsappUnread] = useState(null);
  const [whatsappMine, setWhatsappMine] = useState(0);
  useEffect(() => {
    if (!authChecked) return;
    let live = true;
    // Une erreur passagère (réseau, bascule du serveur) garde la dernière valeur : l'onglet ne clignote pas.
    const read = () => apiClient.get('/api/v1/finance-whatsapp/unread')
      .then(data => { if (live) { setWhatsappUnread(Number(data?.unread) || 0); setWhatsappMine(Number(data?.mine) || 0); } })
      .catch(() => {});
    const onShow = () => { if (document.visibilityState === 'visible') read(); };
    read();
    const id = setInterval(onShow, 5000);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      live = false; clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, [authChecked]);
  const canViewWhatsApp = whatsappUnread !== null;
  const onWhatsappUnread = useCallback((total, mine) => { setWhatsappUnread(total); setWhatsappMine(mine || 0); }, []);

  const [pendingStateReviews, setPendingStateReviews] = useState(0);
  useEffect(() => {
    if (!authChecked) return;
    let live = true;
    const refresh = () => apiClient.get('/api/v1/finance-periods/client/state-reviews')
      .then(d => { if (live) setPendingStateReviews(d.items?.length || 0); }).catch(() => {});
    refresh();
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') refresh(); }, 30000);
    window.addEventListener('focus', refresh);
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [authChecked]);

  // ── Validations (dev 2026-09-23) : les demandes de l'équipe finance, à
  // valider par la direction. Onglet réservé à admin / finance_director / ceo ; le
  // compteur se rafraîchit toutes les 30 s et au retour sur l'onglet.
  const canValidate = ['admin', 'ceo', 'finance_director'].includes(pageRole);
  // Rôles en lecture seule (RH) : la page de la direction financière, onglet Validations
  // compris ; ses actions, la création et la suppression de filtres sont désactivées.
  const readOnly = isReadOnlyViewer(apiClient.getUser()?.role);
  const showValidations = canValidate || readOnly;
  const [pendingValidations, setPendingValidations] = useState(0);
  const refreshPendingValidations = useCallback(() => {
    if (!showValidations) return;
    apiClient.get('/api/v1/finance-periods/client/requests/pending-count')
      .then((d) => setPendingValidations(Number(d?.pending) || 0))
      .catch(() => {});
  }, [showValidations]);
  useEffect(() => {
    if (!authChecked || !showValidations) return;
    refreshPendingValidations();
    const id = setInterval(() => { if (document.visibilityState !== 'hidden') refreshPendingValidations(); }, 30000);
    const onFocus = () => refreshPendingValidations();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); };
  }, [authChecked, showValidations, refreshPendingValidations]);
  useEffect(() => {
    const token = apiClient.getToken();
    const user = apiClient.getUser();
    if (!token || !user) { navigate('/login'); return; }
    const allowed = ALLOWED_ROLES.includes(user.role);
    if (!allowed) { navigate('/'); return; }
    setAuthChecked(true);
  }, [navigate]);

  // ── State ────────────────────────────────────────────────────────────
  // Mois affiché + suivi du mois en cours (incident 01/10/2026 : un onglet
  // ouvert la veille montrait encore septembre). Règles dans periodFollow.js.
  // Mois en cours = heure de Paris, aux trois endroits (ouverture, choix,
  // contrôle) : comparés à des mois différents, un mois choisi passerait
  // pour un mois suivi.
  const [periodState, setPeriodState] = useState(() => initialPeriodState(
    new URLSearchParams(window.location.search).get('period'), parisCurrentPeriod(),
  ));
  const { period } = periodState;
  // Flèches et sélecteur : un autre mois que le mois en cours fige
  // l'affichage, revenir sur le mois en cours réactive le suivi.
  // Le contrôle du changement de mois vit après `fetchPeriod`, dont il dépend.
  const setPeriod = useCallback((p) => setPeriodState(choosePeriodState(p, parisCurrentPeriod())), []);
  // Mois affiché, lu par les réponses qui arrivent après coup (chargement,
  // synchro) : une réponse d'un mois quitté entre-temps est écartée. Mis à
  // jour par un effet déclaré AVANT celui qui charge le mois : il a donc la
  // nouvelle valeur quand ce chargement part.
  const periodRef = useRef(period);
  useEffect(() => { periodRef.current = period; }, [period]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  // Multi-select : Set des filtres actifs (vide = aucun filtre, row visible).
  // Toggle : re-click sur un filtre actif le désélectionne (demande dev 2026-05-11).
  const [tableFilters, setTableFilters] = useState(() => new Set());
  // Filtres personnels : l'état est déclaré ici car `filteredRows` le lit
  // plus bas ; les fonctions qui les créent vivent après `showToast`, dont
  // elles dépendent. Les tableaux de dépendances sont évalués au rendu :
  // une référence placée avant sa déclaration blanchit la page.
  const [savedFilters, setSavedFilters] = useState([]);
  const [hiddenColsInfo, setHiddenColsInfo] = useState({ count: 0, keys: [] });
  const showAllColsRef = useRef(null);
  const showColRef = useRef(null);
  const onHiddenColsChange = useCallback((cols, colLabels) => setHiddenColsInfo({ count: cols.size, keys: [...cols], labels: colLabels || {} }), []);

  // ── Vision Owner / Opti'lex / Global (phase 2, 2026-08-18) ───────────
  // Les trois visions sont ouvertes à tous (dev 2026-09-23 : « il faut qu'on
  // voie tous la même chose »), Globale par défaut pour tout le monde. Le
  // choix reste mémorisé par poste ; la clé a changé ce jour-là pour que
  // chacun reparte de la Globale une fois.
  const canGlobalScope = useMemo(() => canUseGlobalScope(apiClient.getUser()), []);
  const [scope, setScope] = useState(() => {
    const canGlobal = canUseGlobalScope(apiClient.getUser());
    if (new URLSearchParams(window.location.search).get('scope') === 'owner') return 'owner';
    const stored = localStorage.getItem(SCOPE_LS_KEY);
    if (stored === 'owner' || stored === 'optilex') return stored;
    if (stored === 'global' && canGlobal) return 'global';
    return canGlobal ? 'global' : 'owner';
  });
  useEffect(() => {
    try { localStorage.setItem(SCOPE_LS_KEY, scope); } catch { /* quota — silent */ }
  }, [scope]);

  // ── Board Owner/Opti'Lex : source de vérité des ÉTATS clients ─────────
  // Déclaré ici (avant les vues-filtres qui en dépendent pour « Résiliés /
  // Rétractés ») ; le fetch vit plus bas. Map numero_client → row board,
  // null = pas encore chargé.
  const [boardMap, setBoardMap] = useState(null);
  // Contrats en vol du board (Owner signé, Opti'Lex en attente) : ils n'ont
  // pas de numéro client, donc pas de ligne finance — on les synthétise.
  const [boardPending, setBoardPending] = useState([]);
  // Les lignes du board (téléphone corrigé, contacts partagés, contrats en vol) :
  // l'onglet « Tracking des appels » s'en sert pour retrouver le client d'un appel.
  const boardRows = useMemo(() => [...(boardMap ? boardMap.values() : []), ...boardPending], [boardMap, boardPending]);

  // ── Vue-filtre active (chips) — single-select, « Tous » par défaut ────
  const [viewFilter, setViewFilter] = useState('all');
  // Vue « Onboarding » : phase ('past' | 'upcoming') puis, pour les passés,
  // les mois d'onboarding cochés (aucun = tous).
  const [lateOnboarding, setLateOnboarding] = useState('all');
  const [renewals, setRenewals] = useState(() => new Map());
  const [renewalsError, setRenewalsError] = useState('');
  useEffect(() => {
    let live = true; setRenewals(new Map()); setRenewalsError('');
    apiClient.get(`/api/v1/finance-periods/annual-renewals?period=${period}`)
      .then(data => { if (live) setRenewals(new Map((data.items || []).map(item => [item.client_id, item.entities]))); })
      .catch(() => { if (live) setRenewalsError('Les renouvellements n’ont pas pu être chargés. Actualisez la page pour réessayer.'); });
    return () => { live = false; };
  }, [period, rows]);
  const [onboardingPhase, setOnboardingPhase] = useState('past');
  const [relanceMonths, setRelanceMonths] = useState(() => new Set());
  // Vue « Attente Opti'Lex » : 'all' | 'done' | 'past' | 'upcoming' | 'none'.
  const [optilexPhase, setOptilexPhase] = useState('all');
  // Vue « No show » : 'noshow' | 'recale'.
  const [noShowPhase, setNoShowPhase] = useState('noshow');
  // Sous-filtre des créances antérieures par ANCIENNETÉ (demande dev
  // 2026-09-01) : 'all' | 'old' (≥ 2 mois) | 'recent' (< 2 mois).
  // L'ancienneté vient du serveur (`overdue_*_since`) : c'est le premier mois
  // d'une dette qui n'a jamais été soldée depuis.
  const [creanceAge, setCreanceAge] = useState('all');
  // Sous-filtre des liquidations par statut de la créance (dev 10/12/2026) : 'all' ou une clé de LIQUIDATION_CLAIMS.
  const [liquidationClaim, setLiquidationClaim] = useState('all');
  // Option de suivi, limitée aux créances antérieures : les liquidations
  // sont MASQUÉES par défaut (dev 2026-09-18 : elles polluent le suivi de
  // recouvrement) ; un lien discret permet de les afficher. Les données et
  // les autres vues ne changent pas.
  const [hideLiquidations, setHideLiquidations] = useState(true);

  // État board d'une ligne — la règle d'affichage du board, jamais recopiée.
  const boardEtatOf = useCallback((r) => {
    const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
    return br ? displayEtat(br) : null;
  }, [boardMap]);

  // No show d'onboarding d'une ligne, ou son recalage (boardFollow.js) : jour de Paris figé au chargement du board.
  const noShowToday = useMemo(() => (boardMap ? parisToday() : null), [boardMap]);
  const noShowStateOf = useCallback((r) => {
    const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
    return br ? noShowOf(br, noShowToday, displayEtat(br)) : null;
  }, [boardMap, noShowToday]);

  const isHiddenInView = useCallback((r, filterKey) =>
    filterKey === 'creances' && hideLiquidations && isLiquidationEtat(boardEtatOf(r)),
  [hideLiquidations, boardEtatOf]);

  // Clients « À vérifier » (serveur, lecture seule) : client_id → détail.
  const [formulaChecks, setFormulaChecks] = useState(() => new Map());
  const loadFormulaChecks = useCallback(() => {
    apiClient.get('/api/v1/finance-periods/formula-checks')
      .then((d) => setFormulaChecks(new Map((d?.items || []).map((it) => [it.client_id, it]))))
      .catch(() => {});
  }, []);
  useEffect(() => { loadFormulaChecks(); }, [loadFormulaChecks]);
  // Paiements sans attendu en face comptés en avance (serveur, direction seule ; refusé ailleurs : liste vide).
  const [advanceChecks, setAdvanceChecks] = useState(() => new Set());
  useEffect(() => {
    apiClient.get('/api/v1/finance-periods/advance-checks')
      .then((d) => setAdvanceChecks(new Set((d?.items || []).map((it) => it.client_id))))
      .catch(() => {});
  }, []);

  // Retard sur le mois courant SEUL, tous onboardings confondus (vue « Retard du mois » et ses compteurs).
  const isLateThisMonth = useCallback((r) =>
    scopedOverdueCurrent(r, scope) > 0 && scopedOverdueCum(r, scope) <= 0 && !isRetractedEtat(boardEtatOf(r)),
  [scope, boardEtatOf]);

  // Prédicat d'une vue-filtre pour une row, dans la vision active.
  const matchesView = useCallback((r, filterKey) => {
    switch (filterKey) {
      case 'a_verifier':
        return formulaChecks.has(r.client_id) || advanceChecks.has(r.client_id);
      case 'a_jour':
        return scopedOverdueCurrent(r, scope) === 0 && scopedOverdueCum(r, scope) === 0;
      case 'retard_mois':
        // Retard sur le mois courant SEUL. Un client qui traîne des créances
        // antérieures relève de la vue « Créances antérieures », plus de
        // celle-ci : les deux vues sont disjointes (dev 2026-09-18, n°164 :
        // 2 400 € d'antérieur, sortait encore en « retard du mois »).
        // Un client rétracté ne doit rien : il n'a rien à faire ici (dev 17/11/2026).
        return isLateThisMonth(r) && matchesLateOnboarding(r, lateOnboarding);
      case 'annual_renewals': return matchesAnnualRenewal(r, scope, renewals);
      case 'creances':
        // Créances régularisées : sorties de la vue, il ne reste rien à recouvrer (dev 17/11/2026).
        return matchesPriorDebt(r, scope, creanceAge, period);
      case 'trop_percu':
        return scopedCredit(r, scope) > 0;
      case 'onboarding': {
        // Jamais payé, une seule fois dans sa vie de client, toutes entités
        // et visions confondues : un client qui a déjà réglé n'est plus un
        // onboarding à suivre, passé ou à venir.
        if (hasEverPaid(r)) return false;
        // Rétracté : il n'y aura pas d'onboarding à suivre (dev 17/11/2026).
        if (isRetractedEtat(boardEtatOf(r))) return false;
        // Deux phases, sur la seule date d'onboarding Owner (comme le board) :
        // sans date connue, la ligne n'est ni passée ni à venir.
        if (onboardingPhaseOf(r) !== onboardingPhase) return false;
        if (onboardingPhase === 'upcoming' || relanceMonths.size === 0) return true;
        // Passés : mois d'onboarding cochés (aucun = tous).
        const onboarding = parseDateFR(r.client?.rdv_onboarding);
        const m = `${onboarding.getFullYear()}-${String(onboarding.getMonth() + 1).padStart(2, '0')}`;
        return relanceMonths.has(m);
      }
      case 'no_show':
        return noShowStateOf(r)?.kind === noShowPhase;
      case 'non_auto':
        return matchesNonAutomated(r, scope);
      case 'resilies': {
        const numero = r.client?.numero_client;
        const br = (numero && boardMap) ? boardMap.get(numero) : null;
        return !!br && TERMINATED_BOARD_ETATS.has(displayEtat(br));
      }
      case 'attente_optilex': {
        // Même règle que le board : l'état affiché est « Attente Opti'Lex »
        // (Owner signé, contrat Opti'lex encore en vol), numéro client ou
        // pas. Les contrats sans numéro arrivent en plus, en lignes
        // synthétiques (`pendingRows`). Ne prendre que ces derniers faisait
        // afficher 1 client là où le board en compte 13 (2026-09-18).
        if (boardEtatOf(r) !== PENDING_OPTILEX_LABEL) return false;
        if (optilexPhase === 'all') return true;
        const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
        return optilexIntegrationPhaseOf(br) === optilexPhase;
      }
      case 'recuperes': {
        const numero = r.client?.numero_client;
        return !!(numero && boardMap && boardMap.get(numero)?.recupere);
      }
      case 'pause':
        return boardEtatOf(r) === 'Pause';
      case 'liquidation':
        return isLiquidationEtat(boardEtatOf(r))
          && (liquidationClaim === 'all' || liquidationClaimOf(r.client).key === liquidationClaim);
      default:
        return true; // 'all'
    }
  }, [scope, boardMap, boardEtatOf, relanceMonths, creanceAge, onboardingPhase, optilexPhase, period, formulaChecks, advanceChecks, lateOnboarding, renewals, noShowStateOf, noShowPhase, isLateThisMonth, liquidationClaim]);

  // Filtre « Météo client » (menu Filtre), réservé à deux personnes : les
  // bandes du board avec leur volume, plus « Sans météo ».
  const meteoFilterOptions = useMemo(() => {
    if (!canFilterMeteo(apiClient.getUser())) return [];
    const counts = { rouge: 0, orange: 0, vert: 0, none: 0 };
    for (const r of rows) {
      const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
      counts[meteoBandOf(br?.meteo_score) || 'none'] += 1;
    }
    return [
      ...METEO_FILTER_BANDS.map(({ key, score }) => ({
        value: `meteo:${key}`,
        label: `${METEO_BANDS[key].label} (${counts[key]})`,
        Icon: (p) => <MeteoIcon score={score} size={p.size} color={METEO_BANDS[key].color} strokeWidth={1.8} />,
      })),
      { value: 'meteo:none', label: `Sans météo (${counts.none})`, Icon: CircleDashed },
    ];
  }, [rows, boardMap]);

  // Filtre « Référente » : les personnes qui suivent au moins un client du
  // mois, avec leur volume, et « sans référente » (demande dev 2026-09-03 :
  // pas de colonne, mais un filtre et la fiche).
  const responsibleFilterOptions = useMemo(() => {
    const counts = new Map();
    let none = 0;
    for (const r of rows) {
      const id = r.client?.responsible_user_id;
      if (!id) { none += 1; continue; }
      const cur = counts.get(id) || { name: r.client.responsible_name || 'Sans nom', n: 0 };
      cur.n += 1;
      counts.set(id, cur);
    }
    const opts = [...counts.entries()]
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([id, { name, n }]) => ({
        value: `resp:${id}`,
        label: `Référente : ${name} (${n})`,
        Icon: ContactIcon,
      }));
    // « Sans référente » n'a de sens que lorsque le suivi a commencé.
    if (opts.length && none) {
      opts.push({ value: 'resp:none', label: `Sans référente (${none})`, Icon: ContactIcon });
    }
    return opts;
  }, [rows]);

  // États présents dans le board pour les clients affichés : le menu Filtre
  // ne propose que ce qui existe, avec son volume — un état vide n'apparaît
  // pas (demande dev 2026-08-28).
  const etatFilterOptions = useMemo(() => {
    const counts = new Map();
    for (const r of rows) {
      const br = (r.client?.numero_client && boardMap)
        ? boardMap.get(r.client.numero_client) : null;
      const etat = br ? displayEtat(br) : null;
      if (etat) counts.set(etat, (counts.get(etat) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([etat, n]) => ({
        value: `etat:${etat}`,
        label: `${etat} (${n})`,
        Icon: CircleDot,
      }));
  }, [rows, boardMap]);

  // Compteur par chip (nb de clients) — sur les rows brutes de la période,
  // indépendant de la recherche et des autres filtres (le compteur décrit la
  // vue, pas l'intersection).
  // Lignes synthétiques « Attente Opti'Lex », pour le mois affiché.
  const pendingRows = useMemo(
    () => boardPending.map((br) => pendingFinanceRow(br, `${period}-01`)),
    [boardPending, period],
  );
  // Lignes synthétiques retenues par le sous-filtre « RDV d'intégration ».
  const pendingRowsInPhase = useMemo(
    () => (optilexPhase === 'all' ? pendingRows : pendingRows.filter((r) => optilexIntegrationPhaseOf(r.board) === optilexPhase)),
    [pendingRows, optilexPhase],
  );
  // Filtre « Secteur d'activité » (dev 03/12/2026) : secteurs du board présents dans le mois, avec leur volume.
  const sectorFilterOptions = useMemo(() => {
    const boards = [
      ...pendingRows.map((r) => r.board),
      ...rows.map((r) => ((r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null)),
    ];
    return sectorCounts(boards, secteurLabel).map(({ key, label, count }) => ({
      value: `${SECTOR_PREFIX}${key}`,
      label: `${label} (${count})`,
      Icon: key === 'none'
        ? CircleDashed
        : (p) => <SectorIcon secteur={key} size={p.size} />,
    }));
  }, [rows, pendingRows, boardMap]);

  // Filtre « Parrainage » (dev 15/12/2026) : les clients du mois que le Client Success a signalés en parrainage sur le
  // board. Toujours proposé, avec son volume (0 compris), pour qu'on le retrouve même quand personne n'est signalé.
  const parrainageFilterOptions = useMemo(() => [{
    value: PARRAINAGE_FILTER,
    label: `Parrainage (${parrainageCount(rows.map((r) => ((r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null)))})`,
    Icon: Handshake,
  }], [rows, boardMap]);

  // Compteurs du sous-filtre, sur toute la vue « Attente Opti'Lex ».
  const optilexPhaseCounts = useMemo(() => {
    const counts = { all: 0, done: 0, past: 0, upcoming: 0, none: 0 };
    const tally = (br) => { counts.all += 1; counts[optilexIntegrationPhaseOf(br)] += 1; };
    for (const r of pendingRows) tally(r.board);
    for (const r of rows) {
      if (boardEtatOf(r) !== PENDING_OPTILEX_LABEL) continue;
      tally((r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null);
    }
    return counts;
  }, [pendingRows, rows, boardMap, boardEtatOf]);

  // Compteurs des sous-filtres « Créances antérieures » et « Retard du mois » (variante a), sur toute la vue.
  const creanceAgeCounts = useMemo(() => Object.fromEntries(CREANCE_AGES.map(({ key }) => [key,
    rows.filter((r) => matchesPriorDebt(r, scope, key, period) && !isHiddenInView(r, 'creances')).length])),
  [rows, scope, period, isHiddenInView]);
  const liquidationClaimCounts = useMemo(() => {
    const inLiquidation = rows.filter((r) => isLiquidationEtat(boardEtatOf(r)));
    return Object.fromEntries(LIQUIDATION_CLAIM_PHASES.map(({ key }) => [key,
      key === 'all' ? inLiquidation.length : inLiquidation.filter((r) => liquidationClaimOf(r.client).key === key).length]));
  }, [rows, boardEtatOf]);
  const lateOnboardingCounts = useMemo(() => {
    const late = rows.filter(isLateThisMonth);
    return Object.fromEntries(LATE_ONBOARDING_PHASES.map(({ key }) => [key, late.filter((r) => matchesLateOnboarding(r, key)).length]));
  }, [rows, isLateThisMonth]);

  // Compteurs de la vue « No show », par temps.
  const noShowPhaseCounts = useMemo(() => {
    const counts = { noshow: 0, recale: 0 };
    for (const r of rows) {
      const kind = noShowStateOf(r)?.kind;
      if (kind) counts[kind] += 1;
    }
    return counts;
  }, [rows, noShowStateOf]);

  const viewCounts = useMemo(() => {
    const counts = {};
    for (const v of VIEW_FILTERS) {
      const real = v.key === 'all'
        ? rows.length
        : rows.filter((r) => matchesView(r, v.key) && !isHiddenInView(r, v.key)).length;
      // Les contrats sans numéro client (lignes synthétiques) comptent dans
      // « Tous » et dans « Attente Opti'Lex », nulle part ailleurs.
      // Le chip « Attente Opti'Lex » suit le sous-filtre « RDV d'intégration ».
      counts[v.key] = real + (v.key === 'all' ? pendingRows.length : v.key === 'attente_optilex' ? pendingRowsInPhase.length : 0);
    }
    return counts;
  }, [rows, pendingRows, pendingRowsInPhase, matchesView, isHiddenInView]);

  // Apply business filters to rows : vue-filtre active (chips) PUIS filtres
  // dropdown historiques (union : un lead matche s'il satisfait AU MOINS UN
  // filtre actif). La recherche s'applique en aval dans TableView.
  const rowsBeforeLiquidationFilter = useMemo(() => {
    // « Tous » : les contrats sans numéro client en tête, flagués. La vue
    // « Attente Opti'Lex » = ces contrats + les clients que le board affiche
    // dans cet état. Les autres vues portent sur des montants que les
    // contrats sans numéro n'ont pas encore.
    const viewed = viewFilter === 'all'
      ? [...pendingRows, ...rows]
      : viewFilter === 'attente_optilex'
        ? [...pendingRowsInPhase, ...rows.filter((r) => matchesView(r, viewFilter))]
        : rows.filter((r) => matchesView(r, viewFilter));
    if (tableFilters.size === 0) return viewed;
    // Secteurs cochés : ils se cumulent entre eux et restreignent les autres filtres du menu.
    const sectors = sectorSelection(tableFilters);
    const othersActive = tableFilters.size > sectors.size;
    // Parser FR/ISO factorisé dans constants.js (`parseDateFR`).
    return viewed.filter((r) => {
      if (sectors.size > 0) {
        const board = r.pending ? r.board : ((r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null);
        if (!matchesSectors(board, sectors)) return false;
      }
      if (!othersActive) return true;
      // Sans montant ni état board posé, une ligne en attente ne peut
      // satisfaire aucun filtre du menu.
      if (r.pending) return false;
      // Helpers partagés, et SCOPÉS : ces filtres additionnaient les deux
      // entités quelle que soit la vision active — un retard Opti'lex
      // faisait donc matcher un filtre consulté en vision Owner.
      const overdueCurrent = scopedOverdueCurrent(r, scope);
      const overdueCumul = scopedOverdueCum(r, scope);
      const matchOnboarding = () => {
        const d = parseDateFR(r.client?.rdv_onboarding);
        return d !== null && d.getTime() > Date.now();
      };
      // OR logic : matche si UN des filtres actifs est vrai
      if (tableFilters.has('onboarding_upcoming') && matchOnboarding()) return true;
      if (tableFilters.has('overdue_current') && overdueCurrent > 0 && overdueCumul === 0) return true;
      if (tableFilters.has('overdue_current_and_past') && overdueCurrent > 0 && overdueCumul > 0) return true;
      if (tableFilters.has('overdue_past_only') && overdueCurrent === 0 && overdueCumul > 0) return true;
      if (tableFilters.has('payment_promise') && r.client?.payment_promise) return true;
      if (tableFilters.has('do_not_call') && r.client?.do_not_call) return true;
      if (tableFilters.has('loss') && r.client?.is_loss) return true;
      const automationFilter = financeAutomationFilter(r.auto_debit);
      if (automationFilter && tableFilters.has(automationFilter)) return true;
      // Filtres par responsable (clés « resp:<id> », « resp:none »).
      const respId = r.client?.responsible_user_id || null;
      if (respId && tableFilters.has(`resp:${respId}`)) return true;
      if (!respId && tableFilters.has('resp:none')) return true;
      // Filtres par état (clés « etat:Signé », « etat:Résiliation »…).
      const br = (r.client?.numero_client && boardMap)
        ? boardMap.get(r.client.numero_client) : null;
      const etat = br ? displayEtat(br) : null;
      if (etat && tableFilters.has(`etat:${etat}`)) return true;
      // Client signalé en parrainage par le Client Success.
      if (tableFilters.has(PARRAINAGE_FILTER) && isParrainage(br)) return true;
      // Filtres par météo client (clés « meteo:rouge », « meteo:none »…).
      if (tableFilters.has(`meteo:${meteoBandOf(br?.meteo_score) || 'none'}`)) return true;
      // Filtres personnels : chacun est une définition à évaluer.
      for (const f of savedFilters) {
        if (tableFilters.has(`saved:${f.id}`)
            && matchesSavedFilter(r, f.definition, { scope, etatOf: () => etat })) {
          return true;
        }
      }
      return false;
    });
  }, [rows, pendingRows, pendingRowsInPhase, tableFilters, viewFilter, matchesView, boardMap, savedFilters, scope]);

  // Garder le compteur avant masquage permet toujours de réafficher les
  // clients. Il suit l'ancienneté, les filtres et la recherche de cette vue.
  const liquidationCount = useMemo(() => {
    if (viewFilter !== 'creances') return 0;
    const query = normalizeSearch(searchQuery.trim());
    return rowsBeforeLiquidationFilter.filter((r) =>
      isLiquidationEtat(boardEtatOf(r)) && matchesClientSearch(r, query)).length;
  }, [rowsBeforeLiquidationFilter, viewFilter, boardEtatOf, searchQuery]);

  // Tableau, recherche, export et KPI partagent les mêmes lignes visibles.
  const [activeTab, setActiveTab] = useState('all');
  // ?vue=whatsapp ouvre la page sur l'onglet WhatsApp clients (lien direct), une fois le droit confirmé par le
  // serveur ; sans droit, la page reste sur le tableau.
  const whatsappLink = useRef(new URLSearchParams(window.location.search).get('vue') === 'whatsapp');
  useEffect(() => {
    if (!whatsappLink.current || !canViewWhatsApp) return;
    whatsappLink.current = false;
    setActiveTab('whatsapp');
  }, [canViewWhatsApp]);

  // Onglets « page » : leur contenu se lit de haut en bas, donc toute la zone défile (et pas une boîte dans la
  // boîte). Le tableau et les appels gardent leur défilement interne.
  const docTab = ['receipts', 'losses', 'promises', 'sequences', 'statistics', 'state-reviews'].includes(activeTab)
    || (activeTab === 'validations' && showValidations);
  const stageRef = useRef(null);
  // Changer d'onglet repart du haut : indispensable en revenant au tableau, dont la zone ne défile pas.
  useLayoutEffect(() => { if (stageRef.current) stageRef.current.scrollTop = 0; }, [activeTab]);
  // La barre d'onglets reste collée en haut ; l'en-tête de la vue se colle juste dessous, quelle que soit sa hauteur.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const bar = stage?.querySelector(':scope > .tsf-tabrow');
    if (!stage || !bar || typeof ResizeObserver === 'undefined') return undefined;
    const sync = () => stage.style.setProperty('--tsf-tabs-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [docTab, authChecked]);

  // Promesses en cours : le badge de l'onglet « Promesses de règlement ».
  // L'onglet lui-même liste tout l'historique (PromisesView).
  const promiseRows = useMemo(
    () => rows.filter((r) => !r.pending && r.client?.payment_promise),
    [rows],
  );

  const filteredRows = useMemo(() =>
    rowsBeforeLiquidationFilter.filter((r) => !isHiddenInView(r, viewFilter)),
  [rowsBeforeLiquidationFilter, isHiddenInView, viewFilter]);

  // Compteur de résultats de recherche — même prédicat que le filtre de
  // TableView (matchesClientSearch), appliqué APRÈS vues-filtres + filtres
  // dropdown : le compteur dit exactement ce que la table affiche.
  const searchResultCount = useMemo(() => {
    if (!searchQuery?.trim()) return null;
    const q = normalizeSearch(searchQuery.trim());
    return filteredRows.filter((r) => matchesClientSearch(r, q)).length;
  }, [filteredRows, searchQuery]);

  // ── Export Excel ────────────────────────────────────────────────────────
  // Les lignes RÉELLEMENT affichées : filtres de vue, filtres du menu, filtres
  // personnels ET recherche. La recherche est appliquée dans TableView, donc
  // on la rejoue ici avec le même prédicat — sinon l'export ne correspondrait
  // pas à l'écran dès qu'une recherche est active.
  const exportedRows = useMemo(() => {
    const q = searchQuery?.trim() ? normalizeSearch(searchQuery.trim()) : null;
    return q ? filteredRows.filter((r) => matchesClientSearch(r, q)) : filteredRows;
  }, [filteredRows, searchQuery]);

  // Toggle d'un filtre : ajoute si absent, retire si présent
  const toggleTableFilter = useCallback((filterValue) => {
    setTableFilters((prev) => {
      const next = new Set(prev);
      if (filterValue === null) {
        next.clear(); // "Aucun filtre" reset tout
      } else if (next.has(filterValue)) {
        next.delete(filterValue);
      } else {
        next.add(filterValue);
      }
      return next;
    });
  }, []);

  // DetailPanel (slide-in right) — caller-controlled
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelClientId, setPanelClientId] = useState(null);
  const [panelRowId, setPanelRowId] = useState(null);

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // L'export ajoute l'état, les tags et les trois derniers échanges de chaque client. Les échanges ne sont pas
  // dans les lignes : on les lit client par client (comme la fiche), avec un retour d'avancement ; un second
  // clic pendant la lecture est ignoré.
  const exportingRef = useRef(false);
  const exportToExcel = useCallback(async () => {
    if (!exportedRows.length || exportingRef.current) return;
    exportingRef.current = true;
    try {
      const total = exportedRows.length;
      showToast(`Lecture des échanges de ${total} client${total > 1 ? 's' : ''}…`, 'info');
      // Le moteur Excel (≈ 425 Ko) n'est chargé qu'ici, en parallèle de la lecture : la page n'en porte pas le poids.
      const excelModule = import('./exportExcel.js');
      excelModule.catch(() => {});
      // Nombre de messages du fil commun par client, relu à l'instant (le board de la page date du chargement) :
      // 0 = rien à lire. Si la relecture échoue, aucun compteur n'est utilisé et tout est lu.
      const sharedCounts = new Map();
      try {
        const fresh = await apiClient.get('/api/v1/optilex/board');
        for (const br of fresh?.clients || []) {
          if (br.numero_client && Number.isInteger(br.comment_count)) sharedCounts.set(br.numero_client, br.comment_count);
        }
      } catch (e) { console.error('[export xlsx] compteurs de messages non relus', e); }
      const exchanges = await loadExchanges(exportedRows, {
        get: (url) => apiClient.get(url),
        sharedCountOf: (r) => sharedCounts.get(r.client?.numero_client),
        onProgress: (done, all) => { if (done < all && done % 10 === 0) showToast(`Lecture des échanges… ${done}/${all}`, 'info'); },
      });
      const meteoOf = (r) => {
        const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
        const score = br?.meteo_score ?? null;
        const band = score != null ? METEO_BANDS[meteoBandOf(score)] : null;
        return band ? { label: band.label, score, bg: band.bg, fg: band.color } : null;
      };
      // Les mêmes pastilles que le tableau : départ, no show / recalé, récupéré, attente Opti'Lex (règles de la page, non recalculées).
      const boardOf = (r) => {
        const br = (r.client?.numero_client && boardMap) ? boardMap.get(r.client.numero_client) : null;
        if (!br) return {};
        const etat = displayEtat(br);
        return {
          pending: etat === PENDING_OPTILEX_LABEL,
          departure: departureOf(etat),
          noShow: noShowInfo(noShowOf(br, undefined, etat)),
          recovered: recoveredInfo(br.recupere),
        };
      };
      const { exportFinanceXlsx } = await excelModule;
      const n = exportFinanceXlsx({ rows: exportedRows, scope, period, etatOf: boardEtatOf, etatToneOf: (etat) => ETAT_STYLE[etat] || null, meteoOf, boardOf, exchanges });
      const unread = [...exchanges.values()].filter((x) => x.failed).length;
      showToast(`${n} client${n > 1 ? 's' : ''} exporté${n > 1 ? 's' : ''}${unread ? ` · échanges non lus pour ${unread}` : ''}`, unread ? 'info' : 'success');
    } catch (e) {
      console.error('[export xlsx]', e);
      showToast("L'export a échoué", 'error');
    } finally {
      exportingRef.current = false;
    }
  }, [exportedRows, scope, period, showToast, boardEtatOf, boardMap]);
  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  // ── Filtres personnels (« Mes filtres ») ────────────────────────────
  // Composés par l'utilisateur, rangés côté serveur pour le suivre d'un
  // poste à l'autre (demande dev 2026-08-28).
  const reloadSavedFilters = useCallback(() => {
    apiClient.get('/api/v1/finance-periods/saved-filters')
      .then((d) => setSavedFilters(Array.isArray(d) ? d : []))
      .catch(() => setSavedFilters([]));
  }, []);
  useEffect(() => { reloadSavedFilters(); }, [reloadSavedFilters]);

  const createSavedFilter = useCallback(async (payload) => {
    try {
      await apiClient.post('/api/v1/finance-periods/saved-filters', payload);
      reloadSavedFilters();
      showToast('Filtre enregistré', 'success');
    } catch (e) {
      showToast(e?.data?.detail || 'Filtre non enregistré', 'error');
      throw e;
    }
  }, [reloadSavedFilters, showToast]);

  const removeSavedFilter = useCallback(async (id) => {
    try {
      await apiClient.delete(`/api/v1/finance-periods/saved-filters/${id}`);
      setTableFilters((prev) => {
        const next = new Set(prev); next.delete(`saved:${id}`); return next;
      });
      reloadSavedFilters();
    } catch (e) {
      showToast(e?.data?.detail || 'Suppression impossible', 'error');
    }
  }, [reloadSavedFilters, showToast]);

  // ── Fetch period rows ───────────────────────────────────────────────
  // Seule la DERNIÈRE demande, faite pour le mois affiché, écrit le tableau.
  // Sans ça, une réponse en retard d'un mois quitté entre-temps (synchro de
  // l'onglet réveillé le 1er du mois, flèches cliquées vite) poserait les
  // lignes de l'ancien mois sous l'en-tête du nouveau.
  const fetchSeqRef = useRef(0);
  const fetchPeriod = useCallback(async (p, { soft = false } = {}) => {
    if (p !== periodRef.current) return;   // mois déjà quitté : rien à charger
    const seq = ++fetchSeqRef.current;
    const latest = () => seq === fetchSeqRef.current;
    if (soft) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get(`/api/v1/finance-periods?period=${encodeURIComponent(p)}`);
      if (latest()) setRows(Array.isArray(data?.periods) ? data.periods : []);
    } catch (e) {
      if (latest()) {
        setError(e?.data?.detail || e?.message || 'Erreur lors du chargement');
        setRows([]);
      }
    } finally {
      // Une demande dépassée laisse les indicateurs à la suivante, encore en vol.
      if (latest()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    fetchPeriod(period);
  }, [authChecked, period, fetchPeriod]);

  // Onglet resté ouvert (incident 01/10/2026), contrôle toutes les minutes et
  // au retour sur l'onglet :
  //   · nouveau mois et page sur le mois en cours : on passe au nouveau mois
  //     (l'effet ci-dessus le charge) ;
  //   · nouveau jour (Paris) : on recharge le mois en douceur. Ce que le
  //     serveur calcule selon la date (attendu visible dès la veille de
  //     l'onboarding, exigibilité, retards) ne passe pas par le delta de
  //     synchronisation, qui ne renvoie que les lignes modifiées.
  useEffect(() => {
    if (!authChecked) return;
    let day = parisToday();
    const check = () => {
      const next = followCurrentMonth(periodState, parisCurrentPeriod());
      if (next !== periodState) {
        setPeriodState(next);
        // Un `?period=` resté dans l'URL suit lui aussi : un rechargement
        // montre le mois affiché.
        const search = withPeriodParam(window.location.search, next.period);
        if (search !== null) {
          window.history.replaceState(window.history.state, '', `${window.location.pathname}${search}${window.location.hash}`);
        }
        return;
      }
      const today = parisToday();
      if (today === day) return;
      day = today;
      fetchPeriod(periodState.period, { soft: true });
    };
    const id = setInterval(check, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [authChecked, periodState, fetchPeriod]);

  // Fetch du board Owner/Opti'Lex (state `boardMap` déclaré plus haut).
  // La colonne « État » du tableau n'édite plus `clients.etat` (champ retiré
  // du PATCH backend) : elle affiche et pose l'état du board via
  // GET /optilex/board + POST /optilex/etat-change. Fetch UNE fois au
  // chargement (pas de polling : la page finance n'est pas un board temps réel).
  useEffect(() => {
    if (!authChecked) return;
    let alive = true;
    apiClient.get('/api/v1/optilex/board')
      .then((r) => {
        if (!alive) return;
        const list = r?.clients || [];
        const map = new Map();
        for (const br of list) if (br.numero_client) map.set(br.numero_client, br);
        setBoardMap(map);
        setBoardPending(list.filter((br) => br.is_pending_contract && displayEtat(br) === PENDING_OPTILEX_LABEL));
      })
      .catch((e) => console.error('[TrackingFinance] board load failed', e));
    return () => { alive = false; };
  }, [authChecked]);

  // Poser un état board (ou corriger ses dates d'effet). Même sémantique que
  // `changeEtat` d'OptilexBoard : optimiste + ROLLBACK si le POST échoue, les
  // dates de pause ne valent que pour « Pause ». L'historique (auteur inclus)
  // est écrit côté backend par l'endpoint — rien à faire ici. L'état AFFICHÉ
  // n'est pas deviné : il vient de la réponse du serveur (`etat_affiche`), et
  // seule la réponse de la dernière pose sur ce client fait foi.
  const [etatRequests] = useState(createLatestRequestTracker);
  const onBoardEtatChange = useCallback(async (numero, payload) => {
    if (requiresExitDecision(pageRole, payload.etat)) {
      payload = await confirmBoardFinanceExit(numero, payload);
      if (!payload) return { cancelled: true };
    }
    // Passage « En cours de résiliation » (dev 17/11/2026) : comme sur le board, le mail de résiliation du client est
    // demandé d'abord (facultatif).
    if (payload.etat === 'En cours de résiliation' && !payload.attachment_ids) {
      payload = await confirmBoardResiliation(numero, payload);
      if (!payload) return { cancelled: true };
    }
    const { etat = null, etat_date = null, pause_end_date = null, pause_relance_date = null, finance_decision = null, attachment_ids = [] } = payload;
    if (!numero) return;
    const isLatest = etatRequests.start(numero);
    const pe = etat === 'Pause' ? pause_end_date : null;
    const pr = etat === 'Pause' ? pause_relance_date : null;
    let snapshot = null;
    setBoardMap((prev) => {
      if (!prev) return prev;
      const cur = prev.get(numero);
      if (!cur) return prev;
      snapshot = cur;
      const next = new Map(prev);
      next.set(numero, { ...cur, etat_manuel: etat, etat_date, pause_end_date: pe, pause_relance_date: pr });
      return next;
    });
    try {
      const response = await apiClient.post('/api/v1/optilex/etat-change', {
        numero_client: numero, etat, etat_date, pause_end_date: pe, pause_relance_date: pr, finance_decision, attachment_ids,
      });
      if (isLatest()) {
        setBoardMap((prev) => {
          const next = new Map(prev || []);
          next.set(numero, withConfirmedEtat(next.get(numero) || {}, response));
          return next;
        });
      }
      return response;
    } catch (e) {
      // Un état qui « a l'air posé » mais ne l'est pas est inacceptable → rollback visible.
      if (snapshot && isLatest()) {
        setBoardMap((prev) => {
          if (!prev) return prev;
          const next = new Map(prev);
          next.set(numero, snapshot);
          return next;
        });
      }
      const msg = e?.data?.detail || e?.message || "Erreur lors du changement d'état";
      showToast(typeof msg === 'string' ? msg : "Erreur lors du changement d'état", 'error');
      return { error: typeof msg === 'string' ? msg : "Erreur lors du changement d’état" };
    }
  }, [showToast, etatRequests, pageRole]);

  // ── Patch a row (optimistic + reconcile) ─────────────────────────────
  const onPatchRow = useCallback(async (rowId, patch) => {
    if (Object.keys(patch).some((field) => ['payment_date_owner', 'payment_date_optilex'].includes(field))
      && !canEditPaymentDates(apiClient.getUser(), paymentDateAccess)) {
      throw new Error('Modification des dates de paiement non autorisée.');
    }
    const prev = rows.find((r) => r.id === rowId);
    if (!prev) return;

    setRows((rs) => rs.map((r) => r.id === rowId ? { ...r, ...patch } : r));

    try {
      const updated = await apiClient.patch(`/api/v1/finance-periods/${rowId}`, patch);
      setRows((rs) => rs.map((r) => r.id === rowId ? { ...r, ...updated } : r));
    } catch (e) {
      setRows((rs) => rs.map((r) => r.id === rowId ? prev : r));
      const msg = e?.data?.detail || e?.message || 'Erreur lors de la sauvegarde';
      showToast(typeof msg === 'string' ? msg : 'Erreur 422 — valeur refusée par le serveur', 'error');
      throw e;
    }
  }, [rows, showToast, paymentDateAccess]);

  // ── KPI summary ─────────────────────────────────────────────────────
  // Brief dev 2026-08-24 : les totaux du bandeau suivent la vision active,
  // comme les colonnes et les tuiles du panneau — en vision Owner on ne veut
  // pas voir l'argent Opti'lex dans le total. En Globale, l'attendu est la
  // somme des deux entités (identique à expected_global_ttc côté backend).
  // 2026-09-01 (demande dev) : les totaux suivent aussi le FILTRE actif. En
  // sélectionnant « Retard du mois », on veut le poids de ces 129 clients-là,
  // pas celui des 730. On somme donc les lignes RÉELLEMENT affichées —
  // vue-filtre, filtres du menu, filtres personnels et recherche compris.
  const kpis = useMemo(
    () => computeKpis(exportedRows.filter((r) => !r.pending), scope, rows.length),
    [exportedRows, rows.length, scope],
  );

  // ── DetailPanel handlers ──────────────────────────────────────────────
  // The panel is opened *only* via the explicit "OUVRIR" button on the
  // Nom + entreprise cell. Generic row clicks no longer open the panel —
  // editable cells stay clickable (they stopPropagation internally).
  // Toggle : re-cliquer OUVRIR sur la même row alors que le panel est déjà
  // ouvert ferme le panel (demande dev 2026-05-11).
  const onOpenRow = useCallback((row) => {
    setPanelOpen((wasOpen) => {
      // Si déjà ouvert SUR LA MÊME row → ferme. Sinon ouvre / change de row.
      if (wasOpen && panelRowId === row.id) {
        return false;
      }
      setPanelClientId(row.client_id);
      setPanelRowId(row.id);
      return true;
    });
  }, [panelRowId]);
  // Lien direct vers la fiche d'un client (notification d'une mention dans une note interne) :
  // /tracking-finance?client=<id>&onglet=echanges[&note=<id>]. Traité une fois par lien, quand les lignes du mois sont là.
  // La note exacte d'une mention (21/11/2026) : le fil des Échanges défile jusqu'à elle.
  // Ouverte tout de suite (21/11/2026, « il faut qu'il soit plus rapide ») : la fiche se charge seule à partir du client
  // (frise, profil, échanges) ; la liste du mois (plusieurs secondes) n'est plus attendue. La ligne du mois rejoint la
  // fiche quand la liste arrive.
  const { search: linkSearch } = useLocation();
  const linkDone = useRef(null);
  // Fermer la fiche retire aussi le lien qui l'a ouverte (audit du 23/11/2026) : sans cela, ouvrir une seconde fois la même
  // notification ne faisait rien (même adresse, déjà traitée).
  const closePanel = useCallback(() => {
    setPanelOpen(false);
    const params = new URLSearchParams(window.location.search);
    if (!params.has('client')) return;
    ['client', 'onglet', 'note'].forEach((k) => params.delete(k));
    const search = params.toString() ? `?${params}` : '';
    linkDone.current = search;
    navigate({ pathname: window.location.pathname, search, hash: window.location.hash }, { replace: true });
  }, [navigate]);
  const linkClient = useRef(null);
  const [panelTab, setPanelTab] = useState(null);
  useEffect(() => {
    if (linkDone.current === linkSearch) return;
    linkDone.current = linkSearch;
    const params = new URLSearchParams(linkSearch);
    const wanted = Number(params.get('client'));
    if (!wanted) return;
    linkClient.current = wanted;
    setPanelClientId(wanted);
    setPanelRowId(null);
    setPanelOpen(true);
    if (params.get('onglet') === 'echanges') setPanelTab({ tab: 'exchanges', n: Date.now(), note: params.get('note') || null });
  }, [linkSearch]);
  useEffect(() => {
    const wanted = linkClient.current;
    if (!wanted || !rows.length) return;
    const row = rows.find((r) => r.client?.id === wanted || r.client_id === wanted);
    linkClient.current = null;
    if (row) setPanelRowId((current) => current ?? row.id);
  }, [rows]);
  const onSelectPanelRow = useCallback((rowId) => setPanelRowId(rowId), []);
  // Ouvrir la fiche depuis une vue qui ne connaît que le client (pertes,
  // encaissements) : on retrouve sa ligne du mois.
  const openClientById = useCallback((clientId) => {
    const row = rows.find((r) => r.client?.id === clientId);
    if (row) onOpenRow(row);
  }, [rows, onOpenRow]);
  // Les Statistiques listent des clients de plusieurs mois : seule une fiche présente dans le mois affiché s'ouvre.
  const openableClientIds = useMemo(() => new Set(rows.map((r) => r.client?.id).filter(Boolean)), [rows]);
  const canOpenClient = useCallback((clientId) => openableClientIds.has(clientId), [openableClientIds]);

  // ── Refresh ─────────────────────────────────────────────────────────
  const onRefresh = useCallback(() => {
    fetchPeriod(period, { soft: true });
    apiClient.get('/api/v1/optilex/board').then((r) => {
      setBoardMap(new Map((r?.clients || []).filter(br => br.numero_client).map(br => [br.numero_client, br])));
    }).catch((e) => console.error('[TrackingFinance] board refresh failed', e));
  }, [period, fetchPeriod]);

  // ── Synchronisation vivante ─────────────────────────────────────────
  // Plusieurs personnes travaillent sur la page en même temps : ce qu'une
  // saisit doit apparaître chez les autres sans qu'ils rechargent (demande
  // dev 2026-08-28).
  //
  // On interroge un endpoint de DELTA — « qu'est-ce qui a bougé depuis ce
  // jeton d'horloge » — et non la liste complète : la réponse est vide la
  // plupart du temps, donc le coût est proche de zéro et la page ne
  // clignote jamais. Le jeton vient du SERVEUR, ce qui évite tout décalage
  // d'horloge entre les postes.
  const syncTokenRef = useRef(null);
  const [lastSync, setLastSync] = useState(null);
  const [syncTick, setSyncTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSyncTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);
  const syncedLabel = useMemo(() => {
    if (!lastSync) return null;
    const s = Math.max(0, Math.round((Date.now() - lastSync.getTime()) / 1000));
    if (s < 45) return 'à jour';
    const m = Math.round(s / 60);
    return m < 60 ? `à jour il y a ${m} min` : 'à jour';
  }, [lastSync, syncTick]);

  const syncNow = useCallback(async () => {
    // Onglet en arrière-plan : inutile de sonder, on rattrapera au retour.
    if (document.visibilityState === 'hidden') return;
    try {
      const params = new URLSearchParams({ period });
      if (syncTokenRef.current) params.set('since', syncTokenRef.current);
      const d = await apiClient.get(`/api/v1/finance-periods/updates?${params}`);
      // Mois quitté pendant l'appel : la réponse ne vaut plus rien, ni pour le
      // tableau ni pour l'horloge, qui appartient désormais au nouveau mois.
      if (periodRef.current !== period) return;
      const first = !syncTokenRef.current;
      syncTokenRef.current = d?.now || syncTokenRef.current;
      if (first) return;                 // premier passage : on amorce l'horloge

      const changed = Array.isArray(d?.rows) ? d.rows : [];
      if (changed.length) {
        setRows((rs) => {
          const byId = new Map(changed.map((r) => [r.id, r]));
          const merged = rs.map((r) => byId.get(r.id) || r);
          // Une ligne inconnue (client ajouté au périmètre) : on ne bricole
          // pas l'ordre de tri à la main, on recharge proprement.
          const unknown = changed.some((r) => !rs.some((x) => x.id === r.id));
          if (unknown) fetchPeriod(period, { soft: true });
          return merged;
        });
        setLastSync(new Date());
      } else if (d?.client_changed) {
        // Promesse, contact, société, commentaire : ça ne touche pas les
        // lignes du mois, mais bien ce qu'on affiche dessus.
        fetchPeriod(period, { soft: true });
        setLastSync(new Date());
      }
    } catch {
      /* réseau instable : on retentera au tour suivant, sans bruit */
    }
  }, [period, fetchPeriod]);

  useEffect(() => {
    syncTokenRef.current = null;         // changement de mois : nouvelle horloge
    syncNow();
    const id = setInterval(syncNow, 12000);
    // Retour sur l'onglet : on rattrape immédiatement plutôt que d'attendre.
    const onVisible = () => { if (document.visibilityState === 'visible') syncNow(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [syncNow]);

  // Last-modif label : derived from rows (max updated_at). Falls back to "—".
  const lastModif = useMemo(() => {
    if (!rows.length) return null;
    let max = 0;
    rows.forEach((r) => {
      const t = r.updated_at ? new Date(r.updated_at).getTime() : 0;
      if (t > max) max = t;
    });
    if (!max) return null;
    return new Date(max).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }, [rows]);

  // ── Barre latérale : la navigation de la page ───────────────────────────
  const sidebarSections = useMemo(() => {
    const onTable = activeTab === 'all';
    const goTable = (filter) => () => { setActiveTab('all'); setViewFilter(filter); };
    return [
      {
        key: 'suivi', label: 'Suivi',
        items: [
          { id: 'table',    label: 'Suivi mensuel', Icon: TableIcon,   active: onTable && viewFilter === 'all', action: goTable('all') },
          { id: 'receipts', label: 'Encaissements', Icon: InboxIcon,   active: activeTab === 'receipts', action: () => setActiveTab('receipts') },
          { id: 'losses',   label: 'Pertes',        Icon: LossIcon,    active: activeTab === 'losses',   action: () => setActiveTab('losses') },
          { id: 'promises', label: 'Promesses de règlement', Icon: Handshake, active: activeTab === 'promises', action: () => setActiveTab('promises'), count: promiseRows.length || undefined },
          { id: 'sequences', label: 'Suivi des séquences', Icon: MailCheck, active: activeTab === 'sequences', action: () => setActiveTab('sequences') },
          ...(canViewWhatsApp ? [{ id: 'whatsapp', label: 'WhatsApp clients', Icon: MessageCircle, active: activeTab === 'whatsapp', action: () => setActiveTab('whatsapp'), count: whatsappUnread || undefined, alert: whatsappUnread > 0 }] : []),
          { id: 'billing-weeks', label: 'Onboardings par semaine', Icon: CalendarClockIcon, active: activeTab === 'billing-weeks', action: () => setActiveTab('billing-weeks') },
          { id: 'statistics', label: 'Statistiques', Icon: ChartColumn, active: activeTab === 'statistics', action: () => setActiveTab('statistics') },
          ...(canViewCalls ? [{ id: 'calls', label: 'Tracking des appels', Icon: Phone, active: activeTab === 'calls', action: () => setActiveTab('calls') }] : []),
          { id: 'state-reviews', label: 'États à traiter', Icon: CheckCircle2, count: pendingStateReviews || undefined, active: activeTab === 'state-reviews', action: () => setActiveTab('state-reviews') },
          ...(showValidations ? [{ id: 'validations', label: 'Validations', Icon: CheckCircle2, active: activeTab === 'validations', action: () => setActiveTab('validations'), count: pendingValidations || undefined }] : []),
        ],
      },
      {
        key: 'vues', label: 'Vues du tableau',
        items: VIEW_FILTERS.filter((v) => v.key !== 'all').map((v) => ({
          id: `view-${v.key}`,
          label: v.label,
          Icon: VIEW_ICONS[v.key] || CheckCircleIcon,
          active: onTable && viewFilter === v.key,
          action: goTable(v.key),
          count: viewCounts[v.key],
        })),
      },
      {
        key: 'outils', label: 'Outils',
        items: [
          {
            id: 'export', label: 'Exporter en Excel', Icon: ExportIcon,
            action: exportToExcel, disabled: !exportedRows.length,
          },
        ],
      },
    ];
  }, [activeTab, viewFilter, viewCounts, exportToExcel, exportedRows.length, canViewCalls, canViewWhatsApp, whatsappUnread, whatsappMine, showValidations, pendingValidations, pendingStateReviews, promiseRows.length]);

  if (!authChecked) {
    return null;
  }

  return (
    <div className="tsf-page" style={{
      height: '100vh',
      overflow: 'hidden',
      background: N.sideBg,
      color: N.text,
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
      MozOsxFontSmoothing: 'grayscale',
      display: 'flex',
    }}>
      <style>{STYLE_BLOCK}</style>

      {/* ═══ LEFT SIDEBAR (Notion-style) ═══════════════════════════════
          En mode embed (CEO Dispatch), la sidebar interne est masquée :
          la CeoSidebar de CeoDispatchView prend le relais à gauche. */}
      {!embedMode && <FinanceMenu sections={sidebarSections} />}

      {/* ═══ MAIN AREA ═════════════════════════════════════════════════
          When the DetailPanel slide-in is open, we reserve space on the right
          via marginRight so the main area "shrinks" visually to ~60% (cf.
          split-view spec). The DetailPanel itself is `position: fixed`. */}
      <div style={{
        flex: 1,
        minWidth: 0,
        background: N.pageBg,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        ...(embedMode ? null : {
          margin: '10px 10px 10px 0',
          border: `1px solid ${N.cardBorder}`,
          borderRadius: 22,
          boxShadow: '0 1px 2px rgba(50,40,30,.04), 0 10px 30px -22px rgba(50,40,30,.25)',
        }),
        // Pas de marginRight quand panel ouvert : panel devient un vrai overlay
        // (position: fixed dans DetailPanel.jsx) → tableau reste pleine largeur
        // en background. Click hors panel ou ESC pour fermer.
      }}>
        {/* Top bar : breadcrumb + last-modif + share */}
        <TopBar
          period={period}
          lastModif={lastModif}
          syncedLabel={syncedLabel}
          showSidebarToggle={false}
        />

        {/* Main content area — flex column pour que le tableau prenne tout
            l'espace vertical restant (refonte 2026-05-11 : tableau pleine
            hauteur comme Google Sheets, scrollbar horizontale en bas écran). */}
        <div ref={stageRef} className={`tsf-scroll tsf-stage${docTab ? ' is-doc' : ''}${activeTab === 'whatsapp' ? ' is-chat' : ''}`} style={{
          flex: 1,
          // Tableau et appels : la vue occupe la hauteur et défile en elle-même. Les autres onglets sont des
          // pages : c'est toute la zone qui défile, titre compris, où que soit le pointeur.
          display: docTab ? 'block' : 'flex',
          flexDirection: 'column',
          overflowX: 'hidden',
          overflowY: docTab ? 'auto' : 'hidden',
          padding: docTab ? '0 16px 16px' : '0 16px 8px',
          minHeight: 0,
        }}>
          {/* Title block */}
          <TitleBlock
            kpis={kpis}
            loading={loading}
            showKpis={activeTab !== 'calls' && activeTab !== 'whatsapp' && activeTab !== 'validations' && activeTab !== 'promises' && activeTab !== 'sequences' && activeTab !== 'statistics'}
            view={activeTab === 'all' ? viewFilter : 'all'}
            pendingCount={exportedRows.filter((r) => r.pending).length}
          />

          {/* Tab row + actions */}
          <TabRow
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            canViewCalls={canViewCalls}
            canViewWhatsApp={canViewWhatsApp}
            whatsappUnread={whatsappUnread || 0}
            whatsappMine={whatsappMine}
            canValidate={showValidations}
            pendingValidations={pendingValidations}
            pendingStateReviews={pendingStateReviews}
            promiseCount={promiseRows.length}
            period={period}
            setPeriod={setPeriod}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            searchResultCount={searchResultCount}
            onRefresh={onRefresh}
            refreshing={refreshing}
            onExport={exportToExcel}
            exportCount={exportedRows.length}
            tableFilters={tableFilters}
            onToggleFilter={toggleTableFilter}
            etatFilterOptions={etatFilterOptions}
            savedFilters={savedFilters}
            onCreateSavedFilter={createSavedFilter}
            onRemoveSavedFilter={removeSavedFilter}
            readOnly={readOnly}
            responsibleOptions={responsibleFilterOptions}
            meteoOptions={meteoFilterOptions}
            sectorOptions={sectorFilterOptions}
            parrainageOptions={parrainageFilterOptions}
            hiddenColsInfo={hiddenColsInfo}
            onShowAllCols={() => showAllColsRef.current?.()}
            onShowCol={(key) => showColRef.current?.(key)}
            scope={scope}
            setScope={setScope}
            canGlobalScope={canGlobalScope}
          />

          {/* Vues-filtres (chips) — combinables avec la recherche ; les
              compteurs et calculs de retard suivent la vision active. Elles
              filtrent le tableau : sur les autres onglets elles n'ont pas
              d'objet. */}
          {activeTab === 'all' && (
            <>
              <ViewChips
                active={viewFilter}
                onChange={setViewFilter}
                counts={viewCounts}
                lateOnboarding={lateOnboarding} onLateOnboardingChange={setLateOnboarding}
                onboardingPhase={onboardingPhase}
                onOnboardingPhaseChange={setOnboardingPhase}
                relanceMonths={relanceMonths}
                creanceAge={creanceAge}
                creanceAgeCounts={creanceAgeCounts}
                lateOnboardingCounts={lateOnboardingCounts}
                onCreanceAgeChange={setCreanceAge}
                onRelanceMonthsChange={setRelanceMonths}
                optilexPhase={optilexPhase}
                onOptilexPhaseChange={setOptilexPhase}
                optilexPhaseCounts={optilexPhaseCounts}
                noShowPhase={noShowPhase}
                onNoShowPhaseChange={setNoShowPhase}
                noShowPhaseCounts={noShowPhaseCounts}
                liquidationClaim={liquidationClaim}
                onLiquidationClaimChange={setLiquidationClaim}
                liquidationClaimCounts={liquidationClaimCounts}
              />
              {viewFilter === 'annual_renewals' && renewalsError && <p role="alert">{renewalsError}</p>}
              {viewFilter === 'creances' && (
                <CreancesExitBanner
                  count={liquidationCount}
                  hidden={hideLiquidations}
                  onToggle={() => setHideLiquidations((v) => !v)}
                />
              )}
            </>
          )}

          {error && activeTab !== 'calls' && activeTab !== 'validations' && (
            <div style={{
              margin: '12px 0',
              padding: 14,
              background: N.redBg,
              border: `1px solid ${N.red}33`,
              color: N.red,
              borderRadius: 6,
              fontSize: 13,
              display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <AlertCircle size={14} />
              {error}
            </div>
          )}

          {/* Table — flex: 1 pour prendre toute la hauteur restante */}
          <AnimatePresence mode="wait">
            <motion.div
              // Keyed par PÉRIODE seule. La vision en faisait partie jusqu'au
              // 2026-08-27 : changer d'entité reconstruisait toute la table,
              // donc un nouveau conteneur de défilement, donc un retour en
              // haut de liste. La finance saisit client par client et perdait
              // sa place à chaque bascule Owner ↔ Opti'lex. Le fondu de
              // bascule n'a pas disparu pour autant : TableView le rejoue sur
              // son contenu, sans se démonter (cf. `scopeFading`).
              key={period}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              // Dernier à se poser : le regard descend du titre au tableau.
              transition={{ duration: 0.4, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              style={docTab ? { marginTop: 12 } : { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
            >
              {activeTab === 'calls' && canViewCalls ? (
                <CallsView operators={callsOperators} clients={rows} board={boardRows} />
              ) : activeTab === 'state-reviews' ? (<StateReviewQueue onOpenClient={openClientById}/>) : activeTab === 'validations' && showValidations ? (
                <ValidationsView
                  readOnly={readOnly}
                  onOpenClient={openClientById}
                  onChanged={() => { refreshPendingValidations(); onRefresh?.(); }}
                  showToast={showToast}
                />
              ) : activeTab === 'losses' ? (
                <LossesView
                  boardMap={boardMap}
                  scope={scope}
                  onOpenClient={openClientById}
                />
              ) : activeTab === 'receipts' ? (
                <ReceiptsView scope={scope} onOpenClient={openClientById} />
              ) : activeTab === 'promises' ? (
                <PromisesView scope={scope} onOpenClient={openClientById} />
              ) : activeTab === 'billing-weeks' ? (
                <BillingWeeksView readOnly={readOnly} />
              ) : activeTab === 'sequences' ? (
                <SequencesView onOpenClient={openClientById} readOnly={readOnly} />
              ) : activeTab === 'whatsapp' && canViewWhatsApp ? (
                <WhatsAppView onOpenClient={openClientById} canOpenClient={canOpenClient} onUnread={onWhatsappUnread} />
              ) : activeTab === 'statistics' ? (
                <StatisticsView onOpenClient={openClientById} canOpenClient={canOpenClient} />
              ) : (
              <TableView
                rows={filteredRows}
                onPatchRow={onPatchRow}
                paymentDatesEditable={paymentDatesEditable}
                paymentEntry={paymentEntry}
                financeRole={pageRole}
                boardMap={boardMap}
                onOpenRow={onOpenRow}
                activeRowId={panelOpen ? panelRowId : null}
                splitActive={false}
                scope={scope}
                loading={loading}
                searchQuery={searchQuery}
                onShowToast={showToast}
                onHiddenColsChange={onHiddenColsChange}
                showAllColsRef={showAllColsRef}
                showColRef={showColRef}
              />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <DetailPanel
        canViewCalls={canViewCalls}
        open={panelOpen}
        clientId={panelClientId}
        rowId={panelRowId}
        onClose={closePanel}
        onSelectRow={onSelectPanelRow}
        openOnTab={panelTab}
        boardMap={boardMap}
        onBoardEtatChange={onBoardEtatChange}
        financeRole={pageRole}
        paymentEntry={paymentEntry}
        onShowToast={showToast}
        rows={rows}
        scope={scope}
        onPromiseChanged={onRefresh}
        formulaCheck={formulaChecks.get(panelClientId) || null}
        onContractSaved={loadFormulaChecks}
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }}
            style={{
              position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
              background: toast.type === 'error' ? N.red : N.text,
              color: '#fff', padding: '11px 18px', borderRadius: 8,
              fontSize: 13, fontWeight: 500,
              boxShadow: '0 12px 32px rgba(15,15,15,0.15)',
              zIndex: 10000,
              display: 'inline-flex', alignItems: 'center', gap: 8,
              maxWidth: 'min(560px, 90vw)',
            }}
          >
            {toast.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// SIDEBAR
// ════════════════════════════════════════════════════════════════════════════
// Réduit à ses icônes, le menu s'ouvre au survol PAR-DESSUS la page : le tableau ne bouge pas et ses colonnes
// ne sont pas recalculées. Épinglé (bouton du bas), il prend sa place dans la page.
const SIDE_RAIL = 56;
const SIDE_FULL = 260;
const SIDE_OPEN_DELAY = 70;    // un passage rapide vers le bord de l'écran ne l'ouvre pas
const SIDE_CLOSE_DELAY = 200;  // un écart d'un instant hors du menu ne le referme pas
const SIDE_MOVE_MS = 300;

// Menu de gauche de la page Finance seule (audit du 22/11/2026) : le menu partagé de la plateforme, avec la cloche des
// notifications (la facturation n'en avait pas sur sa page de travail) et « Mes pages », plus les vues de la Finance
// comme avant (Suivi, Vues du tableau, Outils) et leurs compteurs.
function FinanceMenu({ sections }) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => {
    try { const v = localStorage.getItem('ceoSideCollapsed_v2'); return v === null ? true : v === 'true'; } catch { return true; }
  });
  useEffect(() => { try { localStorage.setItem('ceoSideCollapsed_v2', String(collapsed)); } catch { /* stockage indisponible */ } }, [collapsed]);
  const pages = useMemo(() => myPages(), []);
  const shared = useMemo(() => [
    ...sections.map((sec) => ({ key: `finance-${sec.key}`, label: sec.label, items: sec.items.map((it) => ({
      id: it.id, label: it.label, icon: it.Icon ? <it.Icon size={16} strokeWidth={1.9} /> : null, disabled: !!it.disabled,
      badge: it.count ? { value: it.count, tone: it.alert ? 'alert' : 'muted' } : undefined,
    })) })),
    ...(pages.length ? [{ key: 'pages', label: 'Mes pages', items: pages.map(pageMenuItem) }] : []),
  ], [sections, pages]);
  const all = sections.flatMap((sec) => sec.items);
  const active = all.find((it) => it.active)?.id || null;
  const open = (id) => {
    const item = all.find((it) => it.id === id);
    if (item) { if (!item.disabled) item.action?.(); return; }
    const page = pages.find((p) => p.id === id);
    if (page) navigate(page.path);
  };
  // Mode sombre du menu (audit du 23/11/2026) : un vrai état, que le bouton du menu change (avant, le bouton ne changeait
  // rien à l'écran et un second clic repartait de l'ancienne valeur).
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.body.classList.contains('dark-mode'));
  return (
    <SharedSidebar width={collapsed ? 56 : 260} collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)}
      sections={shared} activeTab={active} setActiveTab={open} C={getColors(dark)} darkMode={dark} setDarkMode={setDark} />
  );
}

function TopBar({ period, lastModif, syncedLabel, onShowSidebar, showSidebarToggle }) {
  return (
    <div style={{
      height: 54,
      flexShrink: 0,
      display: 'flex', alignItems: 'center',
      padding: '0 18px 0 22px',
      background: N.pageBg,
      gap: 10,
    }}>
      {/* When sidebar is collapsed, expose a re-open button on the canvas */}
      {showSidebarToggle && (
        <button
          onClick={onShowSidebar}
          className="tsf-icon-btn"
          title="Étendre la barre latérale"
          style={{
            width: 26, height: 26,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: 'none', background: 'transparent', cursor: 'pointer',
            borderRadius: 4, color: N.textMuted,
          }}
        >
          <PanelLeft size={15} />
        </button>
      )}

      {/* Breadcrumb */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        fontSize: 13, color: N.textMuted,
        minWidth: 0,
      }}>
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          Finance
        </span>
        <ChevronRight size={12} style={{ color: N.textFaint }} />
        <span style={{ color: N.text, fontWeight: 500 }}>
          Tracking
        </span>
      </div>

      <div style={{ flex: 1 }} />

      {/* Last modif */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontSize: 12.5, color: N.textMuted,
        padding: '5px 11px', borderRadius: 999, background: N.softHover,
      }}>
        <Clock size={12} />
        <span>Dernière modif{lastModif ? ` : ${lastModif}` : ''}</span>
        {/* Preuve visible que la page se tient à jour toute seule : sans ça,
            l'utilisateur ne sait pas si ce qu'il voit est frais. */}
        {syncedLabel && (
          <span
            title="La page se met à jour automatiquement"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              marginLeft: 10, color: N.textFaint, fontSize: 11.5,
            }}
          >
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: '#15a34a', display: 'inline-block',
            }} />
            {syncedLabel}
          </span>
        )}
      </div>

      {/* Share button */}
      <button
        className="tsf-pill-btn"
        style={{
          padding: '6px 13px',
          fontSize: 13, fontWeight: 500,
          color: N.text,
          border: `1px solid ${N.border}`, background: '#fff', cursor: 'pointer',
          borderRadius: 999,
          boxShadow: '0 1px 2px rgba(50,40,30,.06)',
          fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', gap: 4,
        }}
      >
        Partager
      </button>

      {/* Share icons : comment, star, more */}
      <button
        className="tsf-icon-btn"
        title="Commentaires"
        style={iconBtnStyle}
      >
        <MessageSquare size={15} />
      </button>
      <button
        className="tsf-icon-btn"
        title="Plus"
        style={iconBtnStyle}
      >
        <MoreHorizontal size={15} />
      </button>
    </div>
  );
}

const iconBtnStyle = {
  width: 28, height: 28,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  border: 'none', background: 'transparent', cursor: 'pointer',
  borderRadius: 9,
  color: N.textMuted,
};

// ════════════════════════════════════════════════════════════════════════════
// TITLE BLOCK (icon + title + subtitle + KPI strip)
// ════════════════════════════════════════════════════════════════════════════
// Tuiles du bandeau. Deux lectures :
//  · par défaut, le MOIS affiché (attendu, reçu, retard du mois + antérieur) ;
//  · dans la vue « Créances antérieures », les CRÉANCES ANTÉRIEURES elles-mêmes
//    (demande dev 2026-09-18) : dues en début de mois, recouvrées, restantes.
//    Les montants viennent des mêmes soldes serveur, seule la lecture change.
function kpiTiles(kpis, loading, view, pendingCount = 0) {
  const clients = {
    label: 'Clients',
    value: loading ? '…' : kpis.total,
    color: N.text,
    dot: kpis.filtered ? N.accent : N.textFaint,
    // Sélection active : on rappelle sur combien de clients portent
    // TOUS les montants du bandeau. Sans ça, « 153 956 € de retard »
    // se lit comme le total du mois alors qu'il ne couvre qu'un
    // filtre — le genre de malentendu qui coûte cher en finance.
    sub: loading || !kpis.filtered ? null : `sur ${kpis.totalAll}`,
    subColor: N.accent,
    subTitle: `Totaux calculés sur les ${kpis.total} clients affichés, `
      + `pas sur les ${kpis.totalAll} du mois`,
  };
  if (view === 'creances') {
    return [
      clients,
      { label: 'Attendu créances', value: loading ? '…' : formatEUR(kpis.openingDebt), color: N.text, dot: N.textFaint,
        sub: loading ? null : 'retard des mois précédents',
        subColor: N.textMuted,
        subTitle: 'Créances des mois précédents encore dues au début du mois affiché, pour les clients listés.',
      },
      { label: 'Reçu', value: loading ? '…' : formatEUR(kpis.recoveredPrior), color: N.green, dot: N.green,
        sub: loading || !kpis.overdueRecoveredPct ? null : `${kpis.overdueRecoveredPct} recouvrées`,
        subColor: N.green,
        subTitle: 'Montant récupéré ce mois sur les créances des mois précédents ÷ créances dues au début du mois.',
      },
      // Ce bandeau ne parle QUE des créances antérieures : créance au 1er,
      // récupéré pendant le mois, reste. Le retard du mois courant a sa
      // propre vue ; le mélanger ici brouillait la lecture (dev 2026-09-18).
      { label: 'Retard', value: loading ? '…' : formatEUR(kpis.overdueCumTotal),
        color: kpis.overdueCumTotal > 0 ? N.red : N.text,
        dot: kpis.overdueCumTotal > 0 ? N.red : N.textFaint,
        sub: loading ? null : 'créances restantes',
        subColor: N.textMuted,
        subTitle: 'Créances des mois précédents toujours dues après les règlements du mois.',
      },
    ];
  }
  const standard = [
    { label: 'Attendu', value: loading ? '…' : formatEUR(kpis.expectedGlobal), color: N.text, dot: N.textFaint,
      sub: loading || !kpis.notDue ? null : `${formatEUR(kpis.notDue)} non exigibles`,
      subColor: N.textMuted,
      subTitle: 'Reste du mois dont la date de paiement n’est pas encore passée, ou qui est en pause. Les clients dont le rendez-vous d’onboarding n’a pas eu lieu n’ont pas d’attendu.',
    },
    {
      label: 'Reçu',
      value: loading ? '…' : formatEUR(kpis.receivedTotal),
      color: N.green, dot: N.green,
      // Taux de récupération du classeur finance : reçu ÷ attendu.
      sub: loading ? null : kpis.receivedPct,
      subColor: N.green,
      // Un trop-perçu compte dans le mois qu'il paie : il solde d'abord un
      // retard, puis paie les mensualités suivantes (dev 2026-11-06).
      subTitle: `Reçu affecté au mois ÷ attendu du mois, avances des mois précédents comprises (${formatEUR(kpis.advanceTotal || 0)}). Encaissé sur le mois : ${formatEUR(kpis.cashTotal || 0)} ; un trop-perçu solde d’abord un retard, puis paie les mensualités suivantes. Les règlements des anciennes créances sont suivis séparément.`,
    },
    {
      // Retard du MOIS seul : la part de l'attendu du mois dont la date de
      // paiement est passée et qui n'est pas réglée. Les créances des mois
      // précédents ont leur propre tuile ; les additionner ici les comptait
      // deux fois dans le bandeau (demande dev 2026-09-23).
      label: 'Retard',
      value: loading ? '…' : formatEUR(kpis.overdueTotal),
      color: kpis.overdueTotal > 0 ? N.red : N.text,
      dot: kpis.overdueTotal > 0 ? N.red : N.textFaint,
      sub: loading ? null : `sur ${formatEUR(Math.max(kpis.expectedGlobal - kpis.notDue, 0))} exigibles`,
      subColor: N.textMuted,
      subTitle: 'Reste dû sur les échéances du mois dont la date de paiement est passée. Les créances des mois précédents sont dans la tuile suivante, les trop-perçus restent séparés.',
    },
    {
      // « Retard de paiement sur les mois précédents » du classeur.
      label: 'Créances ant.',
      value: loading ? '…' : formatEUR(kpis.overdueCumTotal),
      color: kpis.overdueCumTotal > 0 ? N.red : N.text,
      dot: kpis.overdueCumTotal > 0 ? N.red : N.textFaint,
      // Récupération sur les créances des mois précédents.
      sub: loading || !kpis.overdueRecoveredPct ? null : `${kpis.overdueRecoveredPct} recouvrées`,
      subColor: N.textMuted,
      subTitle: `${formatEUR(kpis.recoveredPrior)} recouvrés sur ${formatEUR(kpis.openingDebt)} dus au début du mois. Le montant au-dessus est le solde restant.`,
    },
  ];
  if (view === 'attente_optilex') {
    // Même population que le board (13 le 2026-09-18) : les clients avec
    // numéro portent déjà leurs montants ; ceux sans numéro n'en ont pas
    // encore et ne sont que comptés.
    return [
      {
        ...clients,
        label: 'En attente',
        value: loading ? '…' : kpis.total + pendingCount,
        sub: loading || !pendingCount ? null : `dont ${pendingCount} sans numéro client`,
        subColor: N.textMuted,
        subTitle: 'Clients dont le contrat Opti’lex n’est pas encore signé, comme sur le board. Les montants du bandeau portent sur ceux qui ont déjà un numéro client.',
      },
      ...standard,
    ];
  }
  // « Tous » : le chip compte aussi les contrats sans numéro client (lignes
  // synthétiques en tête) ; la tuile ne compte que les clients facturés.
  // Dire l'écart évite de lire « 763 » d'un côté et « 762 » de l'autre.
  if (view === 'all' && pendingCount > 0 && !loading && !kpis.filtered) {
    return [{
      ...clients,
      // « sans numéro client », pas « en attente Opti'lex » : les clients en
      // attente qui ont déjà un numéro sont comptés dans les clients ; seul
      // le contrat sans numéro s'ajoute (dev 2026-09-18 : « + 1 » vs 14).
      sub: `+ ${pendingCount} contrat${pendingCount > 1 ? 's' : ''} sans numéro client`,
      subColor: '#c2500e',
      subTitle: `${pendingCount} contrat${pendingCount > 1 ? 's' : ''} Owner signé${pendingCount > 1 ? 's' : ''} sans numéro client encore (Opti’lex en attente) : affiché${pendingCount > 1 ? 's' : ''} en tête, sans montant. Les autres clients en attente Opti’lex ont un numéro et comptent dans les clients.`,
    }, ...standard];
  }
  return [clients, ...standard];
}

function TitleBlock({ kpis, loading, showKpis = true, view = 'all', pendingCount = 0 }) {
  // Compactage 2026-05-11 : titre 40 → 22, KPIs inline avec le titre,
  // padding vertical réduit → max d'espace vertical pour le tableau.
  const tiles = kpiTiles(kpis, loading, view, pendingCount);
  const creancesView = view === 'creances';
  return (
    <div style={{
      paddingTop: 8, paddingBottom: 12,
      display: 'flex', alignItems: 'center', gap: 14,
      flexWrap: 'wrap',
    }}>
      {/* Icon emblem compact */}
      <div style={{
        width: 38, height: 38,
        borderRadius: 12,
        background: N.greenBg,
        color: N.green,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <CheckCircle size={19} strokeWidth={1.9} />
      </div>

      {/* Title */}
      <h1 style={{
        fontSize: 26, fontWeight: 500, color: N.text,
        margin: 0,
        letterSpacing: '-0.025em',
        lineHeight: 1.15,
      }}>
        Tracking Finance
      </h1>

      {/* KPI mini-table — la lecture bascule avec la vue (mois ⇄ créances
          antérieures) ; un fondu court marque le changement de sens. */}
      {/* Toujours rendues : masquées (et non retirées) là où elles n'ont pas de
          sens, pour que la barre d'onglets reste au même endroit sur tous les
          onglets (dev 2026-09-28 : « la forme change d'un onglet à l'autre »). */}
      <motion.div
        key={creancesView ? 'creances' : 'mois'}
        className="tsf-kpis"
        aria-hidden={!showKpis}
        initial={{ opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{
          visibility: showKpis ? 'visible' : 'hidden',
          display: 'grid',
          gridTemplateColumns: `repeat(${tiles.length}, auto)`,
          marginLeft: 12,
          border: `1px solid ${creancesView ? N.red : N.border}`,
          borderRadius: 14,
          overflow: 'hidden',
          background: '#fff',
          boxShadow: '0 1px 2px rgba(50,40,30,.04)',
        }}
        title={creancesView ? 'Lecture « Créances antérieures » : les montants portent sur les créances des mois précédents.' : undefined}
      >
        {tiles.map((kpi, i) => (
          <div key={i} style={{
            padding: '8px 18px',
            borderRight: i < tiles.length - 1 ? `1px solid ${N.borderSoft}` : 'none',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            minWidth: 96,
          }}>
            <span style={{ fontSize: 10.5, fontWeight: 500, color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              {kpi.label}
            </span>
            <span style={{ fontSize: 16, fontWeight: 500, color: kpi.color, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' }}>
              {kpi.value}
            </span>
            {/* Ratio discret sous le montant — masqué si dénominateur 0 */}
            {kpi.sub && (
              <span
                title={kpi.subTitle}
                style={{
                  fontSize: 10.5, fontWeight: 500, color: kpi.subColor,
                  fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                }}
              >
                {kpi.sub}
              </span>
            )}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

function KpiInline({ label, value, tone = 'neutral' }) {
  const palette = {
    neutral: { fg: N.text,  dotBg: N.textFaint },
    green:   { fg: N.green, dotBg: N.green },
    red:     { fg: N.red,   dotBg: N.red },
  }[tone];
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px',
      borderRadius: 4,
      fontSize: 13,
      color: N.textMuted,
      background: 'transparent',
      transition: 'background 0.12s',
    }}
      onMouseEnter={(e) => e.currentTarget.style.background = N.sideHover}
      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
    >
      <span style={{
        width: 6, height: 6, borderRadius: '50%',
        background: palette.dotBg,
      }} />
      <span style={{ fontWeight: 500 }}>{label}</span>
      <span style={{ color: palette.fg, fontWeight: 500 }}>{value}</span>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// VIEW CHIPS (vues-filtres au-dessus du tableau — phase 2 2026-08-18)
// ════════════════════════════════════════════════════════════════════════════
// Single-select : « Tous » par défaut. Le pill actif glisse d'un chip à
// l'autre (layoutId framer-motion) — même langage de mouvement que le reste
// de la page (spring doux, pas de teleport).
// Sous-filtre du lot « Onboarding passé » : sur quels mois d'onboarding.
// N'apparaît que quand le filtre est actif — un réglage sans objet le reste
// du temps encombrerait la barre.
//
// Menu à cocher plutôt que segments exclusifs (demande dev 2026-08-27) : les
// mois s'additionnent, on peut demander « août + juillet + juin ». Aucun mois
// coché = tous les onboardings passés.
const RELANCE_MONTH_COUNT = 12;

// Sous-filtre d'ancienneté des créances antérieures.
//
// Demande dev 2026-09-01 : « quand on clique sur Créances antérieures, on a un
// petit drop-down : les créances à plus de 2 mois, et celles à moins de
// 2 mois. » Deux populations qui n'appellent pas la même action — une relance
// pour les récentes, une escalade pour les anciennes.
const CREANCE_AGES = [
  { key: 'all',    label: 'Toutes' },
  { key: 'old',    label: 'Plus de 2 mois' },
  { key: 'recent', label: 'Moins de 2 mois' },
  // Mise en demeure envoyée (dev 10/12/2026, réunion finance) : sortis des créances antérieures, suivis ici.
  { key: 'pre_contentieux', label: 'Pré-contentieux' },
];
const LIQUIDATION_CLAIM_PHASES = [{ key: 'all', label: 'Toutes' }, ...LIQUIDATION_CLAIMS];

const LATE_ONBOARDING_PHASES = [
  { key: 'all',      label: 'Tous' },
  { key: 'past',     label: 'Onboarding passé' },
  { key: 'not_past', label: 'Onboarding à venir ou sans date' },
];

// Phase de la vue « Onboarding » : deux segments, une pastille sombre qui
// glisse de l'un à l'autre (layoutId) — le même mouvement que les chips.
function OnboardingPhasePicker({ value, onChange }) {
  return (
    <div
      role="radiogroup"
      aria-label="Phase de l’onboarding"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 4,
        padding: 2, border: `1px solid ${N.border}`, borderRadius: 999, background: '#fff',
      }}
    >
      {ONBOARDING_PHASES.map((o) => {
        const actif = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(o.key)}
            style={{
              position: 'relative',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              height: 22, padding: '0 10px',
              border: 'none', borderRadius: 999, background: 'transparent',
              color: actif ? '#fff' : N.textMuted,
              fontSize: 12, fontWeight: actif ? 600 : 500,
              fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
              transition: 'color 0.18s ease',
            }}
          >
            {actif && (
              <motion.span
                layoutId="tsf-onboarding-phase-pill"
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                style={{ position: 'absolute', inset: 0, background: N.text, borderRadius: 999 }}
              />
            )}
            <o.Icon size={13} strokeWidth={1.8} style={{ position: 'relative', zIndex: 1 }} />
            <span style={{ position: 'relative', zIndex: 1 }}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function RelanceMonthPicker({ selected, onChange }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const months = useMemo(() => {
    const base = currentPeriod();
    return Array.from({ length: RELANCE_MONTH_COUNT }, (_, i) => shiftMonth(base, -i));
  }, []);

  const toggle = useCallback((m) => {
    const next = new Set(selected);
    if (next.has(m)) next.delete(m); else next.add(m);
    onChange(next);
  }, [selected, onChange]);

  const resume = selected.size === 0
    ? 'Tous'
    : [...selected].sort().reverse().map((m) => formatMonthLabel(m)).join(', ');

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Choisir les mois d’onboarding"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          height: 28, padding: '0 12px', marginLeft: 4,
          border: `1px solid ${N.border}`, borderRadius: 999,
          background: selected.size ? N.sideBg : 'transparent',
          color: N.textMuted, cursor: 'pointer',
          fontFamily: 'inherit', fontSize: 12.5, fontWeight: 500,
          maxWidth: 320, whiteSpace: 'nowrap',
        }}
      >
        <Calendar size={13} />
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 230,
          color: selected.size ? N.text : N.textMuted,
          fontWeight: selected.size ? 600 : 500,
        }}>
          Mois : {resume}
        </span>
        <ChevronDown size={13} />
      </button>
      <PortalDropdown
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        minWidth={190}
        maxHeight={300}
      >
        <button
          type="button"
          onClick={() => { onChange(new Set()); setOpen(false); }}
          style={{
            display: 'block', width: '100%', textAlign: 'left',
            border: 'none', background: 'transparent', cursor: 'pointer',
            padding: '7px 12px', fontSize: 12.5, fontFamily: 'inherit',
            color: selected.size ? N.textMuted : N.text,
            fontWeight: selected.size ? 500 : 600,
            borderBottom: `1px solid ${N.borderSoft}`,
          }}
        >
          Tous les onboardings passés
        </button>
        {months.map((m) => {
          const on = selected.has(m);
          return (
            <button
              key={m}
              type="button"
              onClick={() => toggle(m)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                border: 'none', background: 'transparent', cursor: 'pointer',
                padding: '6px 12px', fontSize: 12.5, fontFamily: 'inherit',
                color: N.text, textAlign: 'left',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = N.sideHover; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{
                width: 14, height: 14, borderRadius: 3, flexShrink: 0,
                border: `1.5px solid ${on ? N.text : N.border}`,
                background: on ? N.text : '#fff',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {on && <Check size={10} color="#fff" strokeWidth={3} />}
              </span>
              {formatMonthLabel(m)}
            </button>
          );
        })}
      </PortalDropdown>
    </>
  );
}

// Puce d'une vue-filtre : la pastille sombre glisse jusqu'à la puce (ou au menu) qui porte la vue active.
// `menu` : bouton qui ouvre d'autres filtres, reconnaissable à sa forme (coins arrondis, fond teinté) et à sa flèche.
function ViewChip({ active, menu = false, label, count, children, ...rest }) {
  const radius = menu ? 10 : 999;
  const restBg = menu && !active ? N.softHover : 'transparent';
  const open = rest['aria-expanded'] === true;
  return (
    <button
      type="button"
      {...rest}
      style={{
        position: 'relative',
        display: 'inline-flex', alignItems: 'center', gap: 6,
        height: menu ? 30 : 28, padding: menu ? '0 4px 0 10px' : '0 12px',
        border: `1px solid ${active ? 'transparent' : open ? N.text : menu ? '#dcd7cf' : N.border}`,
        borderRadius: radius,
        background: restBg,
        cursor: 'pointer',
        fontFamily: 'inherit',
        fontSize: 12.5,
        fontWeight: active ? 600 : 500,
        color: active ? '#ffffff' : menu ? N.text : N.textMuted,
        transition: 'color 0.18s ease, border-color 0.18s ease',
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = N.sideHover; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = restBg; }}
    >
      {active && (
        <motion.span
          layoutId="tsf-view-chip-pill"
          transition={{ type: 'spring', stiffness: 480, damping: 38 }}
          style={{
            position: 'absolute', inset: -1,
            background: N.text,
            borderRadius: radius,
          }}
        />
      )}
      <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
      {count !== undefined && (
        <span style={{
          position: 'relative', zIndex: 1,
          fontSize: 11, fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
          color: active ? 'rgba(255,255,255,0.72)' : N.textFaint,
        }}>
          {count}
        </span>
      )}
      {children}
    </button>
  );
}

// Menu d'une famille de vues. Fermé sur une de ses vues, il la nomme avec son compteur.
function ViewGroupMenu({ group, active, onChange, counts }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const current = group.views.includes(active) ? VIEW_FILTERS.find((v) => v.key === active) : null;
  const GroupIcon = group.Icon;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      anchorRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <span ref={anchorRef} style={{ display: 'inline-flex' }}>
      <ViewChip
        menu
        active={!!current}
        label={(
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <GroupIcon size={13} style={{ flexShrink: 0, color: current ? '#ffffff' : N.textMuted }} />
            {!current || current.label === group.label ? group.label : `${group.label} · ${current.label}`}
          </span>
        )}
        count={current ? counts?.[current.key] : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true" style={{
          position: 'relative', zIndex: 1,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 20, height: 20, borderRadius: 6,
          background: current ? 'rgba(255,255,255,0.18)' : '#ffffff',
          boxShadow: current ? 'none' : '0 1px 2px rgba(50,40,30,.14)',
        }}>
          <ChevronDown size={13} strokeWidth={2.4} style={{
            transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease',
          }} />
        </span>
      </ViewChip>
      <PortalDropdown open={open} anchorRef={anchorRef} onClose={close} minWidth={250}
        panelStyle={{ borderRadius: 14, padding: 5 }}>
        <div role="menu" aria-label={group.label}>
          {group.views.map((key) => {
            const view = VIEW_FILTERS.find((v) => v.key === key);
            const on = active === key;
            const Icon = VIEW_MENU_ICONS[key];
            return (
              <button
                key={key}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                // Un second clic sur la vue cochée la retire (demande du 11/12/2026) : retour à « Tous ».
                onClick={() => { onChange(on ? 'all' : key); setOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 9, width: '100%',
                  border: 'none', borderRadius: 9, cursor: 'pointer',
                  background: on ? N.sideHover : 'transparent',
                  padding: '8px 10px', fontFamily: 'inherit', fontSize: 12.5,
                  fontWeight: on ? 600 : 500, color: N.text,
                  textAlign: 'left', whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = N.sideHover; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = on ? N.sideHover : 'transparent'; }}
              >
                {Icon && <Icon size={14} style={{ flexShrink: 0, color: on ? N.text : N.textMuted }} />}
                <span style={{ flex: 1 }}>{view.label}</span>
                <span style={{ fontSize: 11, fontWeight: 500, color: N.textFaint, fontVariantNumeric: 'tabular-nums' }}>
                  {counts?.[key]}
                </span>
                <Check size={13} strokeWidth={2.4} style={{ flexShrink: 0, visibility: on ? 'visible' : 'hidden' }} />
              </button>
            );
          })}
        </div>
      </PortalDropdown>
    </span>
  );
}

function ViewChips({ active, onChange, counts, lateOnboarding, onLateOnboardingChange, onboardingPhase, onOnboardingPhaseChange,
  relanceMonths, onRelanceMonthsChange, creanceAge, onCreanceAgeChange, creanceAgeCounts, lateOnboardingCounts,
  optilexPhase = 'all', onOptilexPhaseChange, optilexPhaseCounts, noShowPhase = 'noshow', onNoShowPhaseChange, noShowPhaseCounts,
  liquidationClaim = 'all', onLiquidationClaimChange, liquidationClaimCounts }) {
  const hasSubFilter = ['onboarding', 'retard_mois', 'creances', 'attente_optilex', 'no_show', 'liquidation'].includes(active);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6,
      padding: '10px 0 2px',
      flexWrap: 'wrap',
    }}>
      {PRIMARY_VIEWS.map((key) => (
        <ViewChip
          key={key}
          active={active === key}
          label={VIEW_FILTERS.find((v) => v.key === key).label}
          count={counts?.[key]}
          aria-pressed={active === key}
          onClick={() => onChange(key)}
        />
      ))}
      <span aria-hidden="true" style={{ width: 1, height: 18, margin: '0 4px', background: N.border }} />
      {VIEW_GROUPS.map((group) => (
        <ViewGroupMenu key={group.key} group={group} active={active} onChange={onChange} counts={counts} />
      ))}
      {/* Sous-filtres propres à la vue active. */}
      {hasSubFilter && (
        <span aria-hidden="true" style={{ width: 1, height: 18, marginLeft: 4, background: N.border }} />
      )}
      <AnimatePresence initial={false}>
        {active === 'onboarding' && (
          <motion.div
            key="onboarding-phase"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <OnboardingPhasePicker value={onboardingPhase} onChange={onOnboardingPhaseChange} />
            {onboardingPhase === 'past' && (
              <RelanceMonthPicker selected={relanceMonths} onChange={onRelanceMonthsChange} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {active === 'retard_mois' && (
        <OptilexIntegrationPicker value={lateOnboarding} onChange={onLateOnboardingChange} counts={lateOnboardingCounts}
          phases={LATE_ONBOARDING_PHASES} layoutId="tsf-late-onboarding" ariaLabel="Onboarding des clients en retard" />
      )}
      {active === 'creances' && (
        <OptilexIntegrationPicker value={creanceAge} onChange={onCreanceAgeChange} counts={creanceAgeCounts}
          phases={CREANCE_AGES} layoutId="tsf-creance-age" ariaLabel="Ancienneté des créances" />
      )}
      {active === 'liquidation' && (
        <OptilexIntegrationPicker value={liquidationClaim} onChange={onLiquidationClaimChange} counts={liquidationClaimCounts}
          phases={LIQUIDATION_CLAIM_PHASES} layoutId="tsf-liquidation-claim" ariaLabel="Statut de la créance" />
      )}
      <AnimatePresence initial={false}>
        {active === 'attente_optilex' && (
          <motion.div
            key="optilex-integration-phase"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <OptilexIntegrationPicker value={optilexPhase} onChange={onOptilexPhaseChange} counts={optilexPhaseCounts} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {active === 'no_show' && (
          <motion.div
            key="no-show-phase"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <OptilexIntegrationPicker value={noShowPhase} onChange={onNoShowPhaseChange} counts={noShowPhaseCounts}
              phases={NO_SHOW_PHASES} layoutId="tsf-no-show-phase" ariaLabel="No show d’onboarding" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Sous-filtre « Attente Opti'Lex » : où en est le RDV d'intégration ?
// Même forme que le sélecteur de phase de l'onboarding, pilule propre.
// Sert aussi à la vue « No show » (`phases`, `layoutId`, `ariaLabel`).
function OptilexIntegrationPicker({ value, onChange, counts, phases = OPTILEX_INTEGRATION_PHASES,
  layoutId = 'tsf-optilex-integration-phase', ariaLabel = 'Rendez-vous d’intégration Opti’Lex' }) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 4,
        padding: 2, border: `1px solid ${N.border}`, borderRadius: 999, background: '#fff',
      }}
    >
      {phases.map((o) => {
        const actif = value === o.key;
        const count = counts?.[o.key];
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={actif}
            title={o.hint}
            onClick={() => onChange?.(o.key)}
            style={{
              position: 'relative',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              height: 22, padding: '0 10px',
              border: 'none', borderRadius: 999, background: 'transparent',
              color: actif ? '#fff' : N.textMuted,
              fontSize: 12, fontWeight: actif ? 600 : 500,
              fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
              transition: 'color 0.18s ease',
            }}
          >
            {actif && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                style={{ position: 'absolute', inset: 0, background: N.text, borderRadius: 999 }}
              />
            )}
            {o.Icon && <o.Icon size={12} style={{ position: 'relative', zIndex: 1, color: actif ? '#fff' : N.textFaint }} />}
            <span style={{ position: 'relative', zIndex: 1 }}>{o.label}</span>
            {count !== undefined && (
              <span style={{ position: 'relative', zIndex: 1, fontSize: 11, fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: actif ? 'rgba(255,255,255,0.72)' : N.textFaint }}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// SCOPE SELECTOR (segmented control Owner / Opti'lex / Global)
// ════════════════════════════════════════════════════════════════════════════
// Le thumb blanc glisse entre les segments (layoutId). L'option « Global »
// n'existe pas pour finance_team (droits gérés dans index — `canGlobal`).
function ScopeSelector({ scope, setScope, canGlobal }) {
  const options = [
    { key: 'owner',   label: 'Owner' },
    { key: 'optilex', label: "Opti'lex" },
    ...(canGlobal ? [{ key: 'global', label: 'Global' }] : []),
  ];
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center',
      background: N.track,
      borderRadius: 12,
      padding: 3,
      gap: 2,
      marginRight: 8,
    }}>
      {options.map((opt) => {
        const isActive = scope === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => setScope(opt.key)}
            title={`Vision ${opt.label}`}
            style={{
              position: 'relative',
              height: 26, padding: '0 13px',
              border: 'none',
              borderRadius: 9,
              background: 'transparent',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: 12.5,
              fontWeight: isActive ? 500 : 400,
              color: isActive ? N.text : N.textMuted,
              transition: 'color 0.18s ease',
              whiteSpace: 'nowrap',
            }}
          >
            {isActive && (
              <motion.span
                layoutId="tsf-scope-thumb"
                transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                style={{
                  position: 'absolute', inset: 0,
                  background: '#faf9f8',
                  borderRadius: 9,
                  boxShadow: 'inset 0 0 0 1px #fff, 0 1px 2px rgba(50,40,30,.10), 0 4px 10px -6px rgba(50,40,30,.22)',
                }}
              />
            )}
            <span style={{ position: 'relative', zIndex: 1 }}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// TAB ROW (period nav + tabs + actions + new)
// ════════════════════════════════════════════════════════════════════════════
const FILTER_OPTIONS = [
  { value: null,                       label: 'Aucun filtre',                     Icon: FilterX     },
  { value: 'onboarding_upcoming',      label: 'RDV onboarding à venir',           Icon: Calendar    },
  { value: 'overdue_current',          label: 'Retard mois courant',              Icon: CircleDot   },
  { value: 'overdue_current_and_past', label: 'Retard mois courant + précédents', Icon: AlertCircle },
  { value: 'overdue_past_only',        label: 'Retard mois précédents seulement', Icon: Clock       },
  // Clients qui se sont engagés à régler : la liste qu'on rappelle en
  // priorité, et qu'on n'a pas besoin de relancer comme les autres.
  { value: 'payment_promise',          label: 'Promesse de règlement',            Icon: Handshake   },
  { value: 'do_not_call',              label: 'Client à ne pas rappeler',          Icon: PhoneOff    },
  // Clients sortis des attendus : ils restent dans la liste, sans montant.
  // Le filtre sert à les retrouver — et à les exclure du reste d'un coup d'œil.
  { value: 'loss',                     label: 'Perte actée',                      Icon: TriangleAlert },
];

function FilterDropdown({
  values, onToggle, etatOptions = [], responsibleOptions = [], meteoOptions = [], sectorOptions = [], parrainageOptions = [],
  savedFilters = [], onCreateSavedFilter, onRemoveSavedFilter,
  readOnly = false,   // rôles en lecture seule : créer / supprimer un filtre visibles, désactivés
}) {
  const [building, setBuilding] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [open]);

  // Reset search at close
  useEffect(() => { if (!open) setSearch(''); }, [open]);

  const active = values && values.size > 0;
  const activeCount = values ? values.size : 0;

  // Les états viennent du board et changent avec lui : on les ajoute à la
  // volée plutôt que de figer une liste qui finirait par diverger
  // (demande dev 2026-08-28). Ils se croisent avec les autres filtres,
  // comme eux en union.
  // Idem pour les responsables : la liste suit ce qui est réellement posé.
  const allOptions = useMemo(
    () => [...FILTER_OPTIONS, ...parrainageOptions, ...etatOptions, ...responsibleOptions],
    [parrainageOptions, etatOptions, responsibleOptions],
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [search, allOptions]);
  // Météo client : un groupe à part, titré, comme « Mes filtres » — visible
  // seulement pour les personnes autorisées (la liste arrive vide sinon).
  const filteredMeteo = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? meteoOptions.filter((o) => o.label.toLowerCase().includes(q)) : meteoOptions;
  }, [search, meteoOptions]);

  // Secteur d'activité : un groupe titré, comme la météo ; tout le monde le voit.
  const filteredSectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q && !"secteur d'activité".includes(q) ? sectorOptions.filter((o) => o.label.toLowerCase().includes(q)) : sectorOptions;
  }, [search, sectorOptions]);

  const filteredFinances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return !q || 'finances'.includes(q)
      ? FINANCE_AUTOMATION_FILTERS
      : FINANCE_AUTOMATION_FILTERS.filter((o) => o.label.toLowerCase().includes(q));
  }, [search]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        className="tsf-icon-btn"
        title={active ? `${activeCount} filtre${activeCount > 1 ? 's' : ''} actif${activeCount > 1 ? 's' : ''}` : 'Filtrer'}
        onClick={() => setOpen((v) => !v)}
        style={{
          ...iconBtnStyle,
          background: active ? N.sideHover : iconBtnStyle.background,
          color: active ? N.text : iconBtnStyle.color,
          position: 'relative',
        }}
      >
        <Filter size={14} />
        {active && (
          <span style={{
            position: 'absolute', top: 2, right: 2,
            minWidth: 14, height: 14, padding: '0 3px',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            borderRadius: 7,
            background: N.accent,
            color: '#fff',
            fontSize: 9,
            fontWeight: 600,
            fontFamily: 'inherit',
          }}>{activeCount}</span>
        )}
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%', right: 0,
            marginTop: 4,
            width: 320,
            background: '#fff',
            border: `1px solid ${N.border}`,
            borderRadius: 8,
            boxShadow: '0 6px 24px rgba(15,15,15,0.12), 0 1px 3px rgba(15,15,15,0.06)',
            zIndex: 100,
            padding: '8px 6px',
            // La liste s'est allongée (états, mes filtres) et repoussait
            // « Créer un filtre » hors de l'écran : on borne la hauteur et
            // on épingle l'action en bas (retour dev 2026-08-28).
            display: 'flex', flexDirection: 'column',
            maxHeight: 'min(70vh, 520px)',
            fontFamily: 'inherit',
          }}
        >
          {/* Champ recherche (style Notion capture #37) */}
          <div style={{ padding: '4px 6px 8px' }}>
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder="Filtrer par…"
              style={{
                width: '100%',
                padding: '9px 12px',
                fontSize: 14,
                border: `2px solid ${N.accent}`,
                borderRadius: 6,
                outline: 'none',
                fontFamily: 'inherit',
                color: N.text,
                background: '#faf9f7',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Liste options */}
          <div style={{ overflowY: 'auto', flex: 1, minHeight: 0 }}>
          {filtered.length === 0 && filteredFinances.length === 0 && filteredSectors.length === 0 && filteredMeteo.length === 0 && (
            <div style={{ padding: '12px 14px', fontSize: 13, color: N.textMuted, textAlign: 'center' }}>
              Aucun filtre trouvé
            </div>
          )}
          {filteredFinances.length > 0 && (
            <div role="group" aria-label="Finances" style={{ marginBottom: 4, paddingBottom: 4, borderBottom: `1px solid ${N.borderSoft}` }}>
              <div style={{ padding: '6px 14px 2px', fontSize: 10.5, fontWeight: 500, color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Finances
              </div>
              {filteredFinances.map((opt) => {
                const isActive = values?.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.hint}
                    aria-pressed={!!isActive}
                    onClick={() => onToggle(opt.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      width: '100%', padding: '10px 14px', border: 'none',
                      background: isActive ? N.sideHover : 'transparent',
                      borderRadius: 6, fontSize: 14, color: N.text,
                      textAlign: 'left', cursor: 'pointer',
                      fontWeight: isActive ? 600 : 400, fontFamily: 'inherit',
                    }}
                    onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = N.sideHover; }}
                    onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <CheckCircle size={18} strokeWidth={1.8} style={{ flexShrink: 0, color: N.textMuted }} />
                    <span style={{ flex: 1 }}>{opt.label}</span>
                    {isActive && <span style={{ color: N.accent, fontSize: 14 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          {filtered.map((opt) => {
            // "Aucun filtre" (value = null) : actif si Set vide. Click → clear tout.
            // Autres options : actif si dans le Set. Click → toggle (add/remove).
            const isAucun = opt.value === null;
            const isActive = isAucun ? !active : values && values.has(opt.value);
            const Icon = opt.Icon;
            return (
              <button
                key={String(opt.value)}
                onClick={() => {
                  onToggle(opt.value);
                  // Ne PAS fermer la dropdown : multi-select, dev peut continuer à toggler
                  // Exception : si on click "Aucun filtre", on ferme (action terminée)
                  if (isAucun) setOpen(false);
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  width: '100%', padding: '10px 14px',
                  border: 'none',
                  background: isActive ? N.sideHover : 'transparent',
                  borderRadius: 6,
                  fontSize: 14,
                  color: N.text,
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontWeight: isActive ? 600 : 400,
                  fontFamily: 'inherit',
                }}
                onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = N.sideHover; }}
                onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <Icon size={18} strokeWidth={1.8} style={{ flexShrink: 0, color: N.textMuted }} />
                <span style={{ flex: 1 }}>{opt.label}</span>
                {isActive && !isAucun && <span style={{ color: N.accent, fontSize: 14 }}>✓</span>}
              </button>
            );
          })}

          {filteredMeteo.length > 0 && (
            <div style={{ marginTop: 4, paddingTop: 4, borderTop: `1px solid ${N.borderSoft}` }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 14px 2px', fontSize: 10.5, fontWeight: 500,
                color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>
                <MeteoFilterIcon size={13} strokeWidth={1.7} />
                Météo client
              </div>
              {filteredMeteo.map((opt) => {
                const isActive = values && values.has(opt.value);
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.value}
                    onClick={() => onToggle(opt.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      width: '100%', padding: '10px 14px',
                      border: 'none',
                      background: isActive ? N.sideHover : 'transparent',
                      borderRadius: 6, fontSize: 14, color: N.text,
                      textAlign: 'left', cursor: 'pointer',
                      fontWeight: isActive ? 600 : 400, fontFamily: 'inherit',
                    }}
                    onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = N.sideHover; }}
                    onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <Icon size={18} strokeWidth={1.8} style={{ flexShrink: 0, color: N.textMuted }} />
                    <span style={{ flex: 1 }}>{opt.label}</span>
                    {isActive && <span style={{ color: N.accent, fontSize: 14 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          )}

          {filteredSectors.length > 0 && (
            <div role="group" aria-label="Secteur d'activité" style={{ marginTop: 4, paddingTop: 4, borderTop: `1px solid ${N.borderSoft}` }}>
              <div style={{
                padding: '6px 14px 2px', fontSize: 10.5, fontWeight: 500,
                color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>
                Secteur d’activité
              </div>
              {filteredSectors.map((opt) => {
                const isActive = values && values.has(opt.value);
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={!!isActive}
                    onClick={() => onToggle(opt.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      width: '100%', padding: '10px 14px',
                      border: 'none',
                      background: isActive ? N.sideHover : 'transparent',
                      borderRadius: 6, fontSize: 14, color: N.text,
                      textAlign: 'left', cursor: 'pointer',
                      fontWeight: isActive ? 600 : 400, fontFamily: 'inherit',
                    }}
                    onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = N.sideHover; }}
                    onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <Icon size={18} strokeWidth={1.8} style={{ flexShrink: 0, color: N.textMuted }} />
                    <span style={{ flex: 1 }}>{opt.label}</span>
                    {isActive && <span style={{ color: N.accent, fontSize: 14 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Mes filtres — ceux que l'utilisateur a composés lui-même
              (demande dev 2026-08-28). Séparés des filtres fournis pour
              qu'on voie tout de suite ce qui vient de soi. */}
          {savedFilters.length > 0 && (
            <div style={{ marginTop: 4, paddingTop: 4, borderTop: `1px solid ${N.borderSoft}` }}>
              <div style={{
                padding: '6px 14px 2px', fontSize: 10.5, fontWeight: 500,
                color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>
                Mes filtres
              </div>
              {savedFilters.map((f) => {
                const on = values?.has(`saved:${f.id}`);
                return (
                  <div
                    key={f.id}
                    style={{ display: 'flex', alignItems: 'center' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = N.sideHover; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <button
                      type="button"
                      onClick={() => onToggle(`saved:${f.id}`)}
                      title={describeFilter(f.definition)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12, flex: 1,
                        padding: '9px 4px 9px 14px', border: 'none', background: 'transparent',
                        borderRadius: 6, fontSize: 14, textAlign: 'left', cursor: 'pointer',
                        fontFamily: 'inherit',
                        color: on ? N.text : N.textMuted, fontWeight: on ? 600 : 400,
                      }}
                    >
                      <Star size={16} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {f.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSavedFilter?.(f.id)}
                      title="Supprimer ce filtre"
                      style={{
                        border: 'none', background: 'transparent', cursor: 'pointer',
                        color: N.textFaint, padding: '0 12px 0 4px',
                        display: 'inline-flex', alignItems: 'center',
                      }}
                      {...(readOnly ? READ_ONLY_PROPS : {})}
                    >
                      <XCircle size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          </div>

          <div style={{
            marginTop: 4,
            paddingTop: 4,
            borderTop: `1px solid ${N.borderSoft}`,
            flexShrink: 0,
          }}>
            {building && !readOnly ? (
              <FilterBuilder
                etatValues={etatOptions.map((o) => String(o.value).replace(/^etat:/, ''))}
                onCancel={() => setBuilding(false)}
                onSave={async (payload) => {
                  await onCreateSavedFilter?.(payload);
                  setBuilding(false);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setBuilding(true)}
                {...(readOnly ? READ_ONLY_PROPS : {})}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  width: '100%', padding: '10px 14px',
                  border: 'none',
                  background: 'transparent',
                  borderRadius: 6,
                  fontSize: 14,
                  color: N.textMuted,
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = N.sideHover; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <Plus size={18} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                <span style={{ flex: 1 }}>Créer un filtre</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function HiddenColsPill({ hiddenKeys, labels, onShowCol, onShowAll }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const count = hiddenKeys.length;
  return (
    <div ref={ref} style={{ position: 'relative', marginRight: 8 }}>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          height: 26, padding: '0 12px',
          background: open ? '#c9e0fa' : '#e4f0fd', color: '#1b6fd0',
          border: '1px solid #bdd8ef', borderRadius: 6,
          fontSize: 12, fontWeight: 500, cursor: 'pointer',
          fontFamily: 'inherit', whiteSpace: 'nowrap',
          transition: 'background 0.15s',
        }}
        onMouseEnter={(e) => { if (!open) e.currentTarget.style.background = '#c9e0fa'; }}
        onMouseLeave={(e) => { if (!open) e.currentTarget.style.background = '#e4f0fd'; }}
      >
        <Eye size={13} strokeWidth={1.8} />
        <span>{count} masquée{count > 1 ? 's' : ''}</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', right: 0, marginTop: 6,
          minWidth: 220, background: '#fff',
          border: '1px solid #e8e4de', borderRadius: 10,
          boxShadow: '0 8px 24px rgba(15,15,15,0.12), 0 2px 6px rgba(15,15,15,0.06)',
          padding: '6px 0', zIndex: 200,
        }}>
          <div style={{ padding: '6px 14px 4px', fontSize: 11, fontWeight: 500, color: '#a8a39b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Colonnes masquées
          </div>
          {hiddenKeys.map((key) => (
            <button
              key={key}
              onClick={() => { onShowCol(key); if (count <= 1) setOpen(false); }}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                padding: '7px 14px', border: 'none', background: 'transparent',
                color: '#1c1b19', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
                transition: 'background 0.1s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f4f2ee'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <Eye size={14} strokeWidth={1.8} style={{ color: '#1b6fd0', flexShrink: 0 }} />
              <span>{labels[key] || key}</span>
            </button>
          ))}
          {count > 1 && (
            <>
              <div style={{ height: 1, background: '#f1eee9', margin: '4px 0' }} />
              <button
                onClick={() => { onShowAll(); setOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                  padding: '7px 14px', border: 'none', background: 'transparent',
                  color: '#8b867e', fontSize: 12.5, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
                  fontStyle: 'italic', transition: 'background 0.1s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f4f2ee'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                Tout réafficher
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TabRow({
  activeTab, setActiveTab, canViewCalls = false, canViewWhatsApp = false, whatsappUnread = 0, whatsappMine = 0, canValidate = false, pendingValidations = 0, pendingStateReviews = 0,
  promiseCount = 0,
  period, setPeriod,
  searchQuery, setSearchQuery, searchResultCount,
  onRefresh, refreshing, onExport, exportCount = 0,
  hiddenColsInfo = { count: 0, keys: [] }, onShowAllCols, onShowCol,
  tableFilters, onToggleFilter, etatFilterOptions = [],
  savedFilters = [], onCreateSavedFilter, onRemoveSavedFilter, readOnly = false,
  responsibleOptions = [],
  meteoOptions = [],
  sectorOptions = [],
  parrainageOptions = [],
  scope, setScope, canGlobalScope,
}) {
  // Trois onglets, trois contenus. « Par état » et « Mes clients » ne
  // pilotaient rien : retirés (dev 2026-09-03), remplacés par le journal des
  // encaissements.
  const tabs = [
    { key: 'all',      label: 'Toutes les périodes', Icon: TableIcon },
    { key: 'receipts', label: 'Encaissements',       Icon: InboxIcon },
    // Quantifier ce qui a été abandonné (demande dev 2026-09-01).
    { key: 'losses',   label: 'Pertes',              Icon: LossIcon },
    // Les clients qui ont promis de régler (dev 2026-09-28).
    { key: 'promises', label: 'Promesses de règlement', Icon: Handshake, count: promiseCount,
      countTitle: `${promiseCount} client${promiseCount > 1 ? 's' : ''} avec une promesse de règlement` },
    // Les emails et SMS envoyés par la finance : remise, ouvertures (dev 2026-09-29).
    { key: 'sequences', label: 'Séquences', Icon: MailCheck },
    // Les échanges WhatsApp avec les clients (dev 03/12/2026).
    ...(canViewWhatsApp ? [{ key: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle, count: whatsappUnread, alert: whatsappUnread > 0,
      countTitle: whatsappMine > 0 ? `${whatsappMine} réponse${whatsappMine > 1 ? 's' : ''} de vos clients`
        : `${whatsappUnread} message${whatsappUnread > 1 ? 's' : ''} non lu${whatsappUnread > 1 ? 's' : ''}` }] : []),
    // Ce que paie un client, les ventes et leur paiement, rétractations et no show (dev 2026-11-10).
    { key: 'statistics', label: 'Statistiques', Icon: ChartColumn },
    ...(canViewCalls ? [{ key: 'calls', label: 'Tracking des appels', Icon: Phone }] : []),
    // Les demandes de l'équipe finance à valider (dev 2026-09-23).
    { key: 'state-reviews', label: 'États à traiter', Icon: CheckCircle2, count: pendingStateReviews },
    ...(canValidate ? [{ key: 'validations', label: 'Validations', Icon: CheckCircle2, count: pendingValidations }] : []),
  ];

  // Toujours sur une ligne : on essaie le palier le plus large, puis on resserre tant que ça déborde. Tout se
  // mesure dans le même passage, avant l'affichage : rien ne saute à l'écran.
  const tabsRef = useRef(null);
  const [fit, setFit] = useState(0);
  const tabsSignature = tabs.map((t) => `${t.key}:${t.count || 0}`).join('|');
  useLayoutEffect(() => {
    const el = tabsRef.current;
    if (!el) return undefined;
    // Largeur voulue = somme des onglets visibles, espaces et marges. Pas scrollWidth : la pastille de l'onglet
    // ouvert, en glissant d'un onglet à l'autre, le fausse le temps de l'animation.
    const overflows = () => {
      const css = getComputedStyle(el);
      const shown = [...el.children].filter((child) => child.offsetWidth > 0);
      const wanted = shown.reduce((sum, child) => sum + child.offsetWidth, 0)
        + (parseFloat(css.columnGap) || 0) * Math.max(0, shown.length - 1)
        + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight)
        + parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth);
      return wanted > el.parentElement.clientWidth + 0.5;
    };
    const settle = () => {
      let level = 0;
      el.dataset.fit = '0';
      while (level < 3 && overflows()) { level += 1; el.dataset.fit = String(level); }
      setFit(level);
      if (level === 3) el.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    settle();
    const observer = new ResizeObserver(settle);
    observer.observe(el.parentElement);
    document.fonts?.ready.then(settle).catch(() => {});
    return () => observer.disconnect();
  }, [tabsSignature, activeTab]);

  // Scope, mois, recherche, filtres, export : sans objet sur les appels, les
  // validations et les séquences. Leur ligne reste là, vide, pour que rien ne bouge.
  const showTools = activeTab !== 'calls' && activeTab !== 'whatsapp' && activeTab !== 'validations' && activeTab !== 'sequences' && activeTab !== 'statistics';

  return (
    <>
    <div className="tsf-tabrow" style={{
      marginTop: 14,
      display: 'flex', alignItems: 'center',
      gap: 6,
    }}>
      {/* Tabs */}
      <div ref={tabsRef} data-fit={fit} className="tsf-tabs" role="tablist" aria-label="Vues de la page Finance" style={{
        display: 'flex', alignItems: 'center',
        padding: 3, borderRadius: 13,
        background: N.softHover, border: `1px solid ${N.border}`,
      }}>
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              data-active={active}
              className="tsf-tab"
              onClick={() => setActiveTab(t.key)}
              style={{
                position: 'relative',
                display: 'inline-flex', alignItems: 'center',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontWeight: active ? 500 : 400,
                color: active ? N.text : N.textMuted,
                borderRadius: 10,
              }}
            >
              {active && (
                <motion.span
                  layoutId="tsf-tab-thumb"
                  className="tsf-tab-thumb"
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                />
              )}
              <t.Icon className="tsf-tab-ic" size={14} strokeWidth={1.75} style={{ color: active ? N.text : N.textFaint }} />
              <span style={{ position: 'relative' }}>{t.label}</span>
              {t.count > 0 && (
                // Pastille d'alerte (WhatsApp, dev 07/12/2026) : rouge plein, chiffre blanc et gras, petit halo ; elle
                // rebondit quand le nombre change, pour qu'un nouveau message se voie sans recharger.
                <motion.span key={t.alert ? t.count : 'calm'} title={t.countTitle || `${t.count} demande${t.count > 1 ? 's' : ''} en attente`}
                  initial={t.alert ? { scale: 0.6 } : false} animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 620, damping: 22 }} style={{
                  position: 'relative',
                  minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999,
                  ...(t.alert ? { background: '#e5484d', color: '#fff', border: '1px solid #d93d42', fontWeight: 650,
                    minWidth: 20, height: 20, padding: '0 6px', fontSize: 11.5, boxShadow: '0 0 0 3px rgba(229, 72, 77, 0.16)' }
                    : { background: '#fdf1e6', color: '#c2500e', border: '1px solid #f8d4ba', fontWeight: 500, fontSize: 11 }),
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  {t.count}
                </motion.span>
              )}
            </button>
          );
        })}

        {/* Add view "+" */}
        <button
          className="tsf-icon-btn"
          title="Ajouter une vue"
          style={{
            width: 24, height: 24,
            border: 'none', background: 'transparent', cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            color: N.textFaint,
            borderRadius: 9,
          }}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>

    <div className="tsf-toolbar" style={{
      display: 'flex', alignItems: 'center', gap: 8,
      minHeight: 40, marginTop: 10,
    }}>
      {/* Vision Owner / Opti'lex / Global (segmented control) */}
      {showTools && <>
      <ScopeSelector scope={scope} setScope={setScope} canGlobal={canGlobalScope} />

      {/* Hidden columns dropdown — left of month nav */}
      {hiddenColsInfo.count > 0 && (
        <HiddenColsPill
          hiddenKeys={hiddenColsInfo.keys}
          labels={hiddenColsInfo.labels || {}}
          onShowCol={onShowCol}
          onShowAll={onShowAllCols}
        />
      )}

      {/* Period navigator (compact) */}
      <MonthNavigator period={period} setPeriod={setPeriod} />

      <div style={{ flex: 1 }} />

      {/* Action icons row */}
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 4 }}>
        <SearchInline value={searchQuery} onChange={setSearchQuery} resultCount={searchResultCount} />
        <FilterDropdown
          values={tableFilters}
          onToggle={onToggleFilter}
          etatOptions={etatFilterOptions}
          responsibleOptions={responsibleOptions}
          meteoOptions={meteoOptions}
          sectorOptions={sectorOptions}
          parrainageOptions={parrainageOptions}
          savedFilters={savedFilters}
          onCreateSavedFilter={onCreateSavedFilter}
          onRemoveSavedFilter={onRemoveSavedFilter}
          readOnly={readOnly}
        />
        <button
          className="tsf-icon-btn"
          title="Trier"
          style={iconBtnStyle}
        >
          <ArrowUpDown size={14} />
        </button>
        {/* Export Excel — reprend EXACTEMENT les lignes affichées (filtres,
            filtres personnels et recherche compris) dans la vision active.
            Demande dev 2026-08-28 : liste de relance prête à l'emploi. */}
        <button
          className="tsf-icon-btn"
          title={`Exporter ${exportCount} client${exportCount > 1 ? 's' : ''} vers Excel`}
          onClick={onExport}
          disabled={!exportCount}
          style={{ ...iconBtnStyle, cursor: exportCount ? 'pointer' : 'default',
            opacity: exportCount ? 1 : 0.4 }}
        >
          <Download size={14} />
        </button>
        <button
          className="tsf-icon-btn"
          title="Recharger"
          onClick={onRefresh}
          disabled={refreshing}
          style={{ ...iconBtnStyle, cursor: refreshing ? 'wait' : 'pointer' }}
        >
          <motion.span
            animate={{ rotate: refreshing ? 360 : 0 }}
            transition={refreshing ? { duration: 1, repeat: Infinity, ease: 'linear' } : { duration: 0 }}
            style={{ display: 'inline-flex' }}
          >
            <RefreshCw size={14} />
          </motion.span>
        </button>
        <button
          className="tsf-icon-btn"
          title="Réglages"
          style={iconBtnStyle}
        >
          <Settings size={14} />
        </button>

        {/* Primary CTA — Notion blue ; marqué « Lecture seule » pour ces rôles. */}
        <button
          {...readOnlyProps(apiClient.getUser()?.role)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            background: N.charcoal, color: '#fff',
            border: 'none', cursor: 'pointer',
            padding: '6px 13px',
            borderRadius: 999,
            fontSize: 13, fontWeight: 500,
            fontFamily: 'inherit',
            marginLeft: 6,
            transition: 'background 0.16s',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = N.text}
          onMouseLeave={(e) => e.currentTarget.style.background = N.charcoal}
        >
          Nouveau
          <ChevronDown size={13} />
        </button>
      </div>
      </>}
    </div>
    </>
  );
}

// ── Search inline (loupe → champ animé) ──────────────────────────────────────
// Recherche client 2026-08-21 : numéro, société, représentant, email —
// insensible casse/accents (normalizeSearch/matchesClientSearch, source
// unique avec le filtre de TableView). Échap : vide le texte, puis ferme ;
// croix pour vider/fermer ; compteur de résultats discret dans le champ.
function SearchInline({ value, onChange, resultCount = null }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const close = () => { onChange(''); setOpen(false); };

  if (!open && !value) {
    return (
      <button
        className="tsf-icon-btn"
        title="Rechercher un client"
        onClick={() => setOpen(true)}
        style={iconBtnStyle}
      >
        <Search size={14} />
      </button>
    );
  }

  return (
    <motion.div
      initial={{ width: 34, opacity: 0.6 }}
      animate={{ width: 230, opacity: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        background: '#fff',
        border: `1px solid ${N.border}`,
        borderRadius: 999,
        padding: '4px 10px',
        overflow: 'hidden',
      }}
    >
      <Search size={13} style={{ color: N.textMuted, flexShrink: 0 }} />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        onBlur={() => { if (!value) setOpen(false); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            if (value) onChange('');
            else { setOpen(false); e.currentTarget.blur(); }
          }
        }}
        placeholder="N°, société, nom, email, téléphone…"
        style={{
          border: 'none', outline: 'none', background: 'transparent',
          fontSize: 13, fontFamily: 'inherit',
          color: N.text,
          flex: 1, minWidth: 0,
        }}
      />
      {/* Compteur de résultats discret (aligné sur ce que la table affiche) */}
      {value && resultCount !== null && (
        <span style={{
          flexShrink: 0,
          fontSize: 11, fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
          color: resultCount === 0 ? N.red : N.textFaint,
          whiteSpace: 'nowrap',
        }}>
          {resultCount}
        </span>
      )}
      {/* Croix : vide et ferme */}
      <button
        type="button"
        title="Effacer et fermer (Échap)"
        onMouseDown={(e) => e.preventDefault() /* garde le focus input jusqu'au click */}
        onClick={close}
        style={{
          flexShrink: 0,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 18, height: 18, padding: 0,
          border: 'none', background: 'transparent',
          color: N.textFaint, cursor: 'pointer',
          borderRadius: 3,
          transition: 'color 0.12s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = N.text; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = N.textFaint; }}
      >
        <XCircle size={13} strokeWidth={2} />
      </button>
    </motion.div>
  );
}

// ── Month navigator ──────────────────────────────────────────────────────────
function MonthNavigator({ period, setPeriod }) {
  const dateInputRef = useRef(null);
  const onPickDate = (e) => {
    const v = e.currentTarget.value;
    if (!v) return;
    setPeriod(v.slice(0, 7));
  };
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 2,
      marginRight: 4,
    }}>
      <button
        onClick={() => setPeriod(shiftMonth(period, -1))}
        title="Mois précédent"
        className="tsf-icon-btn"
        style={iconBtnStyle}
      >
        <ChevronLeft size={14} />
      </button>

      <button
        onClick={() => dateInputRef.current?.showPicker?.()}
        title="Choisir un mois"
        className="tsf-icon-btn"
        style={{
          border: 'none', outline: 'none', cursor: 'pointer',
          background: 'transparent',
          padding: '4px 8px', borderRadius: 4,
          fontSize: 13, fontWeight: 500, color: N.text,
          fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', gap: 4,
        }}
      >
        <Calendar size={12} style={{ color: N.textMuted }} />
        <motion.span
          key={period}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
        >
          {formatMonthLabel(period)}
        </motion.span>
      </button>

      <button
        onClick={() => setPeriod(shiftMonth(period, 1))}
        title="Mois suivant"
        className="tsf-icon-btn"
        style={iconBtnStyle}
      >
        <ChevronRight size={14} />
      </button>

      <input
        ref={dateInputRef}
        type="month"
        value={period}
        onChange={(e) => e.currentTarget.value && setPeriod(e.currentTarget.value)}
        onInput={onPickDate}
        style={{
          position: 'absolute',
          width: 0, height: 0,
          opacity: 0, pointerEvents: 'none',
          border: 'none', padding: 0, margin: 0,
        }}
      />
    </div>
  );
}
