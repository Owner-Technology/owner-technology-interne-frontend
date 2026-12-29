import DetailDisclosure from './components/DetailDisclosure.jsx';
import './components/DetailSummary.css';
import './components/DetailLayout.css';
import {formatDateLongFR} from './constants.js';
import {installmentSubline} from './installmentLabel.js';
import ModeChangeConfirm from './components/ModeChangeConfirm.jsx';
// DetailPanel.jsx — Notion-style slide-in right panel for a client + period.
//
// Spec (2026-05-08, dev brief 3e passe) :
//   - Slide-in from the right (Framer x: 100% → 0, 250ms cubic-bezier)
//   - Width ~40% viewport (min 520px). Caller controls the main-area shrink.
//   - All values are EDITABLE inline (sauf calculés overdue_*) — réutilise
//     les mêmes EditableCell/EditableSelect/EditableNumber que la TableView.
//   - Every value gets a <CopyButton /> revealed at hover.
//   - Layout 2 cols Owner | Opti'lex pour toutes les paires (Attendu, Récupéré,
//     Retard cumul, Récupéré créances passées, Check PSP, Date paiement).
//   - Same PATCH endpoint as the table (/api/v1/finance-periods/{row_id}).
//
// Refonte phase 3 (2026-08-19, maquette dev + principe Ismahane « hyper
// synthétique, mais accès au détail via un dérouler ») :
//
// Sections (ordre vertical) :
//   1. Header barre            (existant : breadcrumb + icônes + X)
//   2. ClientHeader            (avatar initiales pastel + nom + « Client n°X ·
//                               Dossier ouvert le … » + badge statut paiement
//                               scope-aware + bouton Modifier → ouvre le
//                               détail. État board juste dessous : action
//                               fréquente, jamais dans l'accordéon)
//   3. KpiTiles                (Total contrat / Encaissé / Restant dû —
//                               dérivés de la timeline, scope-aware)
//   4. Informations contractuelles (liste compacte icône + libellé / valeur)
//   5. État de compte          (échéancier ligne par ligne : Encaissée /
//                               Partielle / En retard / À venir, 6 dernières
//                               + « Tout afficher »)
//   6. Timeline mensuelle      (EXISTANTE, telle quelle)
//   7. « Voir le détail complet » (accordéon fermé par défaut : TOUT le
//                               contenu historique du panneau — TitleBlock,
//                               MetaRow, Identité, Modalités, Owner|Opti'lex,
//                               Historique — déplacé tel quel, rien supprimé)
//
// Endpoints :
//   GET    /api/v1/finance-periods/client/{id}/timeline
//   GET    /api/v1/finance-periods/client/{id}/profile
//   GET    /api/v1/finance-periods/client/{id}/audit
//   GET    /api/v1/optilex/client-agenda?numero_client=…
//   POST   /api/v1/finance-periods/client/{id}/contract(/cancel)  (formule, modalité datées)
//   Échanges (espace commun du board, météos, notes internes finance) : components/ExchangeThread.jsx

import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCountUp } from '../../components/perfSales/motion.jsx';
import {
  X, Maximize2, Minimize2,
  Copy as CopyIcon, ReceiptText, IdCard, MessagesSquare, Paperclip,
  Calendar, History, Lock, FileSignature,
  Pencil, Download, Plus, Check, Phone,
  Scale, CalendarClock, CalendarCheck2, Handshake, TriangleAlert, LogOut,
  SlidersHorizontal, ChevronDown, ChevronUp, CalendarRange, Gift,
} from 'lucide-react';

import apiClient from '../../services/apiClient.js';
import { isReadOnlyViewer, READ_ONLY_PROPS } from '../../utils/readOnlyRoles.js';
import {
  formatEUR, formatDateFR, formatMonthLabel, periodFromDate, splitClientIdentity, ndaPersonLabel, distinctCrmName,
  ETAT_COLORS, ETAT_FALLBACK, TERMINATED_BOARD_ETATS,
  PAYMENT_SPECIFICITIES, PAYMENT_SPECIFICITY_COLORS, PAYMENT_SPECIFICITY_FALLBACK,
  AUTO_DEBIT_OPTIONS, AUTO_DEBIT_COLORS, AUTO_DEBIT_FALLBACK,
  PSP_OPTIONS, PSP_COLORS, PSP_FALLBACK,
  EMPLOYEE_RANGES, normalizeEmployeeRange, employeeRangeLabel,
  AUDIT_FIELD_LABELS,
  PROFILE_CHANGE_LABELS,
  ALLOWED_ROLES,
  canEditAmounts,
  canEditContract,
  canProposeAmounts,
  toNumber,
  currentPeriod,
  parseDateFR,

  paymentModeLabel,
  normalizePaymentMode,
  PAYMENT_MODES, PAYMENT_MODE_LABELS,
  shiftMonth,
  scopedOverdueCurrent,
  scopedCredit,
  entityCredit,
  scopedOverdueCum,
  scopedPeriodAmounts,
  scopedAdvance,
  advanceNote,
  surplusNote,
  isExitCandidate,
  deferralsByMonth,
  reportsByMonth,
  hasEverPaid,
  isLiquidationEtat,
  liquidationClaimOf,
} from './constants.js';
import { statementRows, statementOptions, statementRecipient, statementAllocationRows, loadStatementData } from './pdf/statementRows.js';
import { describeAction } from './actionLabel.js';
import {
  EditableNumber, EditableDate, EditableSelect, EditableText, CopyButton,
} from './EditableCell.jsx';
import ContactList from './ContactList.jsx';
import ResponsibleSelect from './components/ResponsibleSelect.jsx';
// État board Owner/Opti'Lex : briques exportées par le board (source de
// vérité des états) + cellule picker partagée avec la TableView.
import { ETAT_STYLE, displayEtat, secteurLabel, SectorIcon } from '../OptilexBoard.jsx';
import BoardEtatCell from './components/BoardEtatCell.jsx';
import ExitClientDialog from './components/ExitClientDialog.jsx';
import FreeMonthDialog from './components/FreeMonthDialog.jsx';
import { freeMonthsFromOps } from './freeMonth.js';
import { contractTermTotals } from './contractEnd.js';
import { modeAtMonth, optilexKeptMode } from './modeSchedule.js';
import StateReview from './components/StateReview.jsx';
import { CalendarClockIcon, NoShowIcon, RecoveredIcon } from './components/FinanceIcons.jsx';
import { noShowInfo, noShowOf } from './boardFollow.js';
import { recoveredInfo } from './recovered.js';
import { reviewedInstallment, statementRegularization } from './installmentFollowup.js';
import InstallmentFollowup from './components/InstallmentFollowup.jsx';
// Documents, e-mails et appels : le dossier du board, le même des deux côtés.
import { ClientCalls, ClientDocuments } from './components/ClientFiles.jsx';
import { useClientFiles } from '../../components/BoardClientFiles.jsx';
import useUnreadClientMentions from './useUnreadClientMentions.js';
import ClientFlagControl from './components/ClientFlagControl.jsx';
import LiquidationClaimControl from './components/LiquidationClaimControl.jsx';
import PromiseDialog from './components/PromiseDialog.jsx';
import BillingStopDialog from './components/BillingStopDialog.jsx';
import StructureSplits from './components/StructureSplits.jsx';
import ExpectedManager from './components/ExpectedManager.jsx';
import PortalDropdown from './components/PortalDropdown.jsx';
import OnboardingFacturation, { OnboardingRescheduleButton } from './components/OnboardingFacturation.jsx';
import SignedContracts from './components/SignedContracts.jsx';
// Tous les échanges du client au même endroit : espace commun du board, météos et notes internes finance.
import ExchangeThread from './components/ExchangeThread.jsx';
import { LatestSalesComment } from '../../components/clientComments/CommentAudience.jsx';
import {
  NumeroIcon, CompanyIcon, ClientIcon, PeopleIcon, SignatureIcon, PersonIcon,
  CalendarCheckIcon, ClockIcon, FormulaIcon, CycleIcon,
} from './components/PropertyIcons.jsx';

// Notion palette (sync with index.jsx N).
const N = {
  pageBg:    '#ffffff',
  sideBg:    '#f7f5f2',
  sideHover: '#efece7',
  border:    '#e8e4de',
  borderSft: '#f1eee9',
  text:      '#1c1b19',
  textMuted: '#8b867e',
  textFaint: '#a8a39b',
  green:     '#0b7a4b',
  greenBg:   '#d5f0df',
  red:       '#c5221f',
  redBg:     '#fde6e6',
};

const PANEL_MIN_WIDTH = 520;
const PANEL_INSET = 10;

export default function DetailPanel({
  open,
  clientId,
  rowId,           // currently focused period row (the one user clicked)
  onClose,
  onSelectRow,     // (rowId) → caller updates rowId
  openOnTab = null, // { tab, n, note } : rubrique à ouvrir (lien direct d'une notification) ; `n` change à chaque demande ; `note` : la note interne à montrer
  boardMap,        // Map numero_client → row board Owner/Opti'Lex (états)
  onBoardEtatChange, // (numero_client, payload) → POST /optilex/etat-change
  financeRole = apiClient.getUser()?.role, // rôle de la page Finance servi par l'API
  paymentEntry = true, // faux si le serveur retire la saisie des paiements à ce compte
  onShowToast,     // (msg, type?) → reuses page-level toast
  onPromiseChanged, // () → le parent recharge la ligne (promesse de règlement)
  rows,            // current period rows (so we can find focused row immediately)
  scope = 'global', // vision active du tableau : 'owner' | 'optilex' | 'global'
  canViewCalls = false,
  formulaCheck = null, // client « À vérifier » : montant déclaré sans tranche dans sa modalité
  onContractSaved,     // () → le parent recharge la liste « À vérifier »
}) {
  const [timeline, setTimeline] = useState(null);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  // 2026-08-21 : l'audit PAR ROW (states audit/loadingAudit + GET
  // /finance-periods/{row_id}/audit) est retiré — doublon strict de l'audit
  // client-level (`clientAudit`, toutes périodes avec badge période) qui
  // alimente désormais la ligne « Dernière action » ET l'historique de
  // l'accordéon. Une requête de moins par changement de row.
  const [error, setError] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  // Rubrique ouverte, gardée d'un client à l'autre : on relit souvent la même rubrique sur plusieurs fiches.
  // Détails s'ouvre d'abord (dev 17/11/2026), Paiements vient ensuite.
  const [tab, setTab] = useState('details');
  // Un recalage fait depuis la fiche relit la ligne « Facturation menée par » (nouvel horaire, nouvelle personne).
  const [onboardingVersion, setOnboardingVersion] = useState(0);
  // Résumé du fil d'échanges (nombre, derniers messages), remonté par ExchangeThread : pastille de l'onglet et
  // rappel dans « Paiements ». `null` tant que le fil charge.
  const [exchangeSummary, setExchangeSummary] = useState(null);
  // Message à ouvrir dans les Échanges (dernier commentaire du sales, sous « Sales », dev 17/11/2026) : { id, n }.
  const [exchangeFocus, setExchangeFocus] = useState(null);
  // Lien direct d'une notification : la rubrique demandée, et la note interne mentionnée s'il y en a une.
  useEffect(() => {
    if (!openOnTab?.tab) return;
    setTab(openOnTab.tab);
    if (openOnTab.note) setExchangeFocus((f) => ({ note: openOnTab.note, n: (f?.n || 0) + 1 }));
  }, [openOnTab]);
  const scrollRef = useRef(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsAnchor = useRef(null);
  useEffect(() => setActionsOpen(false), [clientId, open]);
  // Fiche client (profil) : SIREN, contacts typés, effectif courant, état
  // hérité du board, fin de contrat, journal des changements de la fiche.
  const [profile, setProfile] = useState(null);
  const [stateReview, setStateReview] = useState(null);
  // Historique des actions client (vue synthétique, demande Ismahane) —
  // endpoint en cours de déploiement côté backend : toute erreur (404…)
  // masque simplement la section, jamais de crash.
  const [clientAudit, setClientAudit] = useState(null);
  // Gestes de la direction (attendu, reçu, report, pause…) et leur annulation.
  const [clientOps, setClientOps] = useState(null);
  // Historique des états du board (résiliations, pauses…) : fondu dans la
  // frise des actions, pour qu'acter une résiliation se relise ici.
  const [etatHistory, setEtatHistory] = useState(null);
  const [exitOpen, setExitOpen] = useState(false);
  // État choisi depuis le badge (Résiliation, Liquidation…) : le dialogue de
  // sortie s'ouvre dessus au lieu de poser l'état à la volée.
  const [exitPreset, setExitPreset] = useState(null);
  // Remboursement d'un trop-perçu : null = fermé, sinon { entity, amount }.
  const [refund, setRefund] = useState(null);
  // Poste de pilotage des attendus (direction) : modifier, réduire, reporter,
  // mettre en pause. Distinct d'une perte — rien n'est abandonné ici.
  const [expectedOpen, setExpectedOpen] = useState(false);
  // Mois offert au client qui a parrainé (dev 2026-11-19) : l'Owner du mois à 0 €, l'Opti'Lex reste dû (dev 2026-11-27).
  const [freeMonthOpen, setFreeMonthOpen] = useState(false);
  // Structures payantes et ventilation — servent l'état de compte par société.
  const [structures, setStructures] = useState([]);
  const [structureSplits, setStructureSplits] = useState([]);
  // Écriture réservée à l'équipe finance + admin (le CEO lit).
  // Deux niveaux de droits (dev 2026-08-27) : l'équipe finance entretient la
  // fiche (modalités, sociétés, associés, contacts) mais ne touche ni aux
  // encaissements, ni à la formule, ni au SIREN, ni à l'état board.
  const role = financeRole;
  const canEdit = canEditContract(role);
  const canEditMoney = canEditAmounts(role);
  // Équipe finance : le même poste de pilotage, mais chaque geste part en
  // demande à valider par la direction (dev 2026-09-23).
  const canProposeMoney = canProposeAmounts(role);
  // Rôles en lecture seule (RH) : la fiche de la direction financière, chaque
  // contrôle d'écriture visible et désactivé (aucun dialogue ne s'ouvre).
  const readOnly = isReadOnlyViewer(role);
  const ro = readOnly ? READ_ONLY_PROPS : {};

  // Reset on close
  useEffect(() => {
    if (!open) {
      setTimeline(null);
      setError(null);
      setFullscreen(false);
      setProfile(null);
      setClientAudit(null);
      setClientOps(null);
      setEtatHistory(null);
      setExitOpen(false);
      setExitPreset(null);
      setRefund(null);
      setStructures([]);
      setStructureSplits([]);
      setExpectedOpen(false);
    }
  }, [open]);

  // Historique des actions : l'audit (toutes périodes confondues) et les
  // opérations de la direction (annulables). Rechargé après chaque geste,
  // sinon la « Dernière action » resterait celle d'avant. Défensif sur la
  // forme de la réponse d'audit ({entries} ou tableau nu). Une réponse
  // arrivée après un changement de client est ignorée.
  const historyClientRef = useRef(null);
  const refreshHistory = useCallback(() => {
    if (!clientId) return;
    historyClientRef.current = clientId;
    apiClient.get(`/api/v1/finance-periods/client/${clientId}/audit`)
      .then((data) => {
        if (historyClientRef.current !== clientId) return;
        const entries = Array.isArray(data?.entries) ? data.entries
          : Array.isArray(data) ? data : [];
        setClientAudit(entries);
      })
      .catch(() => { if (historyClientRef.current === clientId) setClientAudit(null); });
    apiClient.get(`/api/v1/finance-periods/client/${clientId}/operations`)
      .then((d) => {
        if (historyClientRef.current !== clientId) return;
        setClientOps(Array.isArray(d?.items) ? d.items : []);
      })
      .catch(() => { if (historyClientRef.current === clientId) setClientOps(null); });
  }, [clientId]);

  useEffect(() => {
    if (!open || !clientId) return;
    setClientAudit(null);
    setClientOps(null);
    refreshHistory();
  }, [open, clientId, refreshHistory]);

  // Historique des états posés sur le board — même client, même fil d'actions.
  // Sans ça, acter une résiliation depuis la finance n'aurait laissé aucune
  // trace visible ici, alors que c'est l'action la plus engageante de la page.
  // La clé vient du PROFIL (chargé plus haut) et non de `client`, qui n'est
  // dérivé qu'après : lire une variable avant sa déclaration rend la page
  // blanche, sans que le build ni ESLint ne le voient.
  const refreshEtatHistory = useCallback(() => {
    const num = profile?.numero_client;
    if (!num) { setEtatHistory(null); return; }
    apiClient.get(`/api/v1/optilex/etat-history?numero_client=${encodeURIComponent(num)}`)
      .then((d) => setEtatHistory(d?.history || []))
      .catch(() => setEtatHistory(null));
  }, [profile?.numero_client]);

  useEffect(() => {
    if (!open) return;
    refreshEtatHistory();
  }, [open, refreshEtatHistory]);

  // Structures et ventilation : chargées avec la fiche pour que le bouton
  // « état de compte » puisse proposer une société sans attendre.
  useEffect(() => {
    if (!open || !clientId) return undefined;
    let cancelled = false;
    Promise.all([
      apiClient.get(`/api/v1/finance-periods/client/${clientId}/structures`).catch(() => null),
      apiClient.get(`/api/v1/finance-periods/client/${clientId}/splits`).catch(() => null),
    ]).then(([st, sp]) => {
      if (cancelled) return;
      setStructures(st?.items || []);
      setStructureSplits(sp?.items || []);
    });
    return () => { cancelled = true; };
  }, [open, clientId]);

  // Profil client — rechargeable après chaque édition (SIREN, contacts,
  // effectif) pour que la fiche et son journal restent d'accord.
  const refreshProfile = useCallback(() => {
    if (!clientId) return;
    apiClient.get(`/api/v1/finance-periods/client/${clientId}/profile`)
      .then(setProfile)
      .catch((e) => console.error('[DetailPanel profile]', e));
  }, [clientId]);

  // Une édition de la fiche (contact, société rattachée, associé…) change
  // aussi ce que la TABLE affiche et cherche : les emails et téléphones
  // secondaires font partie de la ligne. On recharge donc les lignes du mois
  // tout de suite, sans attendre la synchro (incident 2026-09-18, n°81 :
  // un email ajouté restait introuvable dans la recherche).
  const refreshProfileAndRows = useCallback(() => {
    refreshProfile();
    onPromiseChanged?.();
  }, [refreshProfile, onPromiseChanged]);

  useEffect(() => {
    if (!open || !clientId) return;
    setProfile(null);
    refreshProfile();
  }, [open, clientId, refreshProfile]);

  // Fetch timeline whenever clientId changes
  useEffect(() => {
    if (!open || !clientId) return;
    let cancelled = false;
    setLoadingTimeline(true);
    apiClient.get(`/api/v1/finance-periods/client/${clientId}/timeline`)
      .then((data) => { if (!cancelled) { setTimeline(data); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e.message || 'Erreur de chargement'); })
      .finally(() => { if (!cancelled) setLoadingTimeline(false); });
    return () => { cancelled = true; };
  }, [open, clientId]);

  // ESC handler
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Focused row : prefer the row coming from the table's `rows` prop (fresh
  // optimistic state) before falling back to the timeline payload (less fresh).
  // This guarantees the panel reflects edits made elsewhere immediately.
  const focusedRow = useMemo(() => {
    if (rowId && Array.isArray(rows)) {
      const fromTable = rows.find((r) => r.id === rowId);
      if (fromTable) return fromTable;
    }
    return (timeline?.periods || []).find((p) => p.id === rowId) || null;
  }, [rowId, rows, timeline]);

  // Mémoïsé : référence stable pour les useMemo dérivés (kpis, échéancier).
  const periods = useMemo(() => timeline?.periods || [], [timeline]);

  // Mois de signature 'YYYY-MM' — MÊME source/parsing que le header
  // (« Dossier ouvert le … ») : profile.date_signature via parseDateFR,
  // qui gère les formats mixtes ISO et DD/MM/YYYY. Null si absente ou
  // illisible → aucun filtrage (comportement historique, pas de crash).
  const signatureMonth = useMemo(() => {
    const d = parseDateFR(profile?.date_signature);
    if (!d) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [profile]);

  // Règle Ismahane 2026-08-19 : la timeline (et l'échéancier) COMMENCE au
  // mois de signature — les mois à 0,00 € antérieurs n'existent pas pour le
  // client. Signature antérieure au premier mois de données → le filtre ne
  // retire rien (comparaison lexicale 'YYYY-MM'). Les KPIs restent calculés
  // sur `periods` complet (les mois pré-signature sont à 0 de toute façon).
  const visiblePeriods = useMemo(() => {
    if (!signatureMonth) return periods;
    return periods.filter((p) => String(p.period).slice(0, 7) >= signatureMonth);
  }, [periods, signatureMonth]);

  // 2026-08-25 : le marqueur « Signature » vivait dans la timeline mensuelle,
  // supprimée depuis. L'information reste portée par le header du panneau
  // (« Dossier ouvert le {date longue} ») — rien de perdu.

  const client = focusedRow?.client || periods[0]?.client || null;
  // État du client = celui du board Owner/Opti'Lex (source de vérité depuis
  // 2026-08-18). Fallbacks conservés pour les clients hors board : état
  // hérité (résiliation/rétractation actée) puis `clients.etat` legacy.
  const boardRow = (client?.numero_client && boardMap?.get(client.numero_client)) || null;
  const boardEtat = boardRow ? displayEtat(boardRow) : null;
  // Client en liquidation (dev 10/12/2026) : le statut de sa créance se lit sous son nom et se change dans « Actions ».
  const inLiquidation = isLiquidationEtat(boardEtat);
  const claim = liquidationClaimOf(profile);

  // ── Agenda client (RDV + juriste de référence) — retour dev 2026-08-21 ──
  // Même endpoint que la modale agenda du board (GET /optilex/client-agenda,
  // accessible aux rôles finance). Fetch seulement si le client est au board
  // (numero_client résolu) ; toute erreur → section masquée, jamais de crash.
  const numeroClient = client?.numero_client || null;
  // La base stocke le numéro avec son « n° » : on l’ôte pour ne pas l’écrire deux fois.
  const numeroCourt = String(numeroClient || '').replace(/^n°\s*/i, '');
  const [clientAgenda, setClientAgenda] = useState(null);
  useEffect(() => {
    if (!open || !numeroClient) { setClientAgenda(null); return undefined; }
    let alive = true;
    apiClient.get(`/api/v1/optilex/client-agenda?numero_client=${encodeURIComponent(numeroClient)}`)
      .then((r) => { if (alive) setClientAgenda(r); })
      .catch(() => { if (alive) setClientAgenda(null); });
    return () => { alive = false; };
  }, [open, numeroClient]);
  const inheritedEtat = profile?.etat_inherited || null;

  // ── Dérivés phase 3 (synthèse scope-aware) ─────────────────────────────

  // Client en fin de relation (liquidation, résiliation…) qui a encore des
  // créances antérieures dues : la sortie client est à acter, on le dit.
  const exitDue = !!focusedRow && isExitCandidate(focusedRow, boardEtat, scope);

  // KPIs contrat — dérivés de la timeline déjà chargée (aucun nouvel appel).
  //
  // Total contrat = engagement de 12 mois, décompté depuis le début de la
  // facturation, c'est-à-dire le RDV d'onboarding Owner (règle dev
  // 2026-08-26). Sommer les lignes présentes ne marchait pas : notre
  // historique s'arrête en janvier 2027, donc l'engagement d'un client
  // récent était tronqué (L'EMAN n°722 : 1 695 € sur cinq mois au lieu de
  // 4 068 €) et celui d'un ancien gonflé, cumulé sur seize mois.
  //
  // Encaissé et Restant dû portent sur la MÊME fenêtre : sinon un client
  // entré dans sa deuxième année afficherait un faux trop-perçu, son
  // encaissé cumulé dépassant l'engagement d'une seule année.
  // Une fin de contrat déplacée (créances reportées à la fin, date choisie) change la durée : le serveur la donne.
  const contractTerm = profile?.contract_term || null;
  const kpis = useMemo(() => {
    const byMonth = new Map();
    for (const p of periods) {
      const key = periodFromDate(p.period);
      if (key) byMonth.set(key, scopedPeriodAmounts(p, scope));
    }

    // Départ : mois de l'onboarding Owner, avec repli sur le premier mois
    // facturé — deux tiers des fiches n'ont pas de date d'onboarding.
    const onboarding = parseDateFR(client?.rdv_onboarding);
    const firstBilled = periods.find((p) => scopedPeriodAmounts(p, scope).expected > 0);
    let start = onboarding
      ? `${onboarding.getFullYear()}-${String(onboarding.getMonth() + 1).padStart(2, '0')}`
      : periodFromDate(firstBilled?.period || periods[0]?.period || '');
    if (!start) return { total: 0, encaisse: 0, restant: 0 };

    // Année d'engagement en cours : la fenêtre avance d'un an à chaque
    // anniversaire, sans quoi elle resterait figée sur la première année.
    const [sy, sm] = start.split('-').map(Number);
    const [cy, cm] = currentPeriod().split('-').map(Number);
    const elapsed = (cy - sy) * 12 + (cm - sm);
    if (elapsed >= 12) start = shiftMonth(start, Math.floor(elapsed / 12) * 12);

    const yearly = normalizePaymentMode(
      focusedRow?.payment_mode || client?.payment_mode,
    ) === 'YEARLY';
    if (contractTerm && !yearly) return contractTermTotals(periods, scope, contractTerm);

    let total = 0;
    let encaisse = 0;
    let monthly = 0;  // mensualité de référence pour les mois hors horizon
    for (let i = 0; i < 12; i += 1) {
      const a = byMonth.get(shiftMonth(start, i));
      if (a) {
        total += a.expected;
        encaisse += a.received + a.receivedOverdue;
        if (!yearly && a.expected > 0) monthly = a.expected;
      } else if (!yearly) {
        total += monthly;
      }
    }
    return { total, encaisse, restant: total - encaisse };
  }, [periods, scope, client, focusedRow, contractTerm]);

  // Échéancier « État de compte » — une entrée par période à montant
  // (attendu ou reçu), triée chronologiquement et numérotée. Statuts :
  //   reçu ≥ attendu            → Encaissée
  //   0 < reçu < attendu        → Partielle
  //   mois futur                → À venir
  //   mois courant              → En retard si retard courant calculé, sinon À venir
  //   mois passé sans paiement  → En retard
  // Reports de créance (« reporter ne change pas l'attendu, il change la
  // créance », dev 2026-09-07) : le mois déchargé n'est plus en retard, le
  // mois receveur porte la créance en plus de son attendu.
  const deferred = useMemo(() => deferralsByMonth(profile?.deferrals, scope), [profile?.deferrals, scope]);
  // Reports d'attendu (dev 2026-09-28) : le mois reporté n'attend plus rien
  // mais reste dans l'échéancier pour dire où son attendu est parti ; le mois
  // qui reçoit dit d'où vient ce qu'il porte en plus.
  const reported = useMemo(() => reportsByMonth(profile?.reports, scope), [profile?.reports, scope]);

  // Mois offerts pour parrainage (dev 2026-11-19) : lus dans le journal des gestes.
  const freeMonths = useMemo(() => freeMonthsFromOps(clientOps), [clientOps]);

  const statement = timeline?.statement || null;
  const installments = useMemo(() => {
    const nowMonth = currentPeriod();
    // `visiblePeriods` : une échéance ne peut pas précéder la signature.
    const sorted = [...visiblePeriods].sort((a, b) => String(a.period).localeCompare(String(b.period)));
    const list = [];
    for (const p of sorted) {
      const a = scopedPeriodAmounts(p, scope);
      const month = String(p.period).slice(0, 7);
      const deferredOut = deferred[month]?.out || 0;
      const deferredIn = deferred[month]?.in || 0;
      const reportedTo = reported[month]?.to || [];
      const reportedFrom = reported[month]?.from || [];
      // Un mois offert reste dans l'échéancier, même à 0 € : il dit pourquoi rien n'est demandé.
      const free = freeMonths.has(month) && a.expected <= 0;
      if (!free && a.expected <= 0 && a.received <= 0 && deferredIn <= 0 && !p.expected_pause_active && !reportedTo.length) continue;
      const due = a.expected + deferredIn - deferredOut;
      // Un trop-perçu antérieur paie déjà le mois, en partie ou en totalité
      // (dev 2026-11-06) : l'échéance est réglée sans encaissement ce mois-ci.
      const settled = a.received + scopedAdvance(p, scope);
      let status;
      if (free) status = 'free';
      else if (reportedTo.length && a.expected <= 0 && a.received <= 0) status = 'deferred';
      else if (settled >= due && settled > 0) status = 'paid';
      else if (settled > 0) status = 'partial';
      else if (deferredOut > 0 && due <= 0) status = 'deferred';
      // Mois en pause : compté, pas exigible — ni « en retard » ni « à venir ».
      else if (p.expected_pause_active) status = 'paused';
      else if (month > nowMonth) status = 'upcoming';
      else if (month === nowMonth) status = scopedOverdueCurrent(p, scope) > 0 ? 'late' : 'upcoming';
      else status = 'late';
      const extraDue = Object.fromEntries(['owner', 'optilex'].map(entity => {
        const d = deferralsByMonth(profile?.deferrals, entity)[month];
        return [entity, (d?.in || 0) - (d?.out || 0)];
      }));
      // Régularisée par les mois suivants (facturation, 27/11/2026) : le relevé
      // du serveur dit que tout son manque a été payé depuis. La confirmation
      // manuelle garde la priorité.
      const confirmed = !free && reviewedInstallment(p, scope, profile?.installment_followups, extraDue);
      const regularizedOn = !confirmed && (status === 'partial' || status === 'late') && month < nowMonth
        ? statementRegularization(statement, scope, month) : null;
      if (confirmed || regularizedOn) status = 'regularized';
      list.push({
        id: p.id, n: list.length + 1, month, status, ...a, regularizedOn,
        settled, advance: advanceNote(p, scope), surplus: surplusNote(p, scope),
        deferredOut, deferredIn,
        reportedTo, reportedFrom,
        manual: !!p.expected_manual,
        pauseUntil: p.expected_paused_until || null,
      });
    }
    return list;
  }, [visiblePeriods, scope, deferred, reported, profile?.installment_followups, profile?.deferrals, freeMonths, statement]);

  // (Le forfait mensuel dérivé des échéances a été retiré avec le « N × … »
  // de la modalité — 2026-08-25. La Formule affiche la tranche seule.)

  // ── État de compte PDF (phase 4) ───────────────────────────────────────
  // L'état de compte suit la VISION active (dev 2026-08-25) : Owner et
  // Opti'lex sont deux entités juridiques → deux documents distincts (jamais
  // de fusion). En vision Globale, les deux sont proposés séparément.
  // Le bouton est TOUJOURS actif : un client sans échéance facturée obtient
  // quand même son document (en-tête + bloc client + tableau vide).
  // Génération frontend après relecture des données et ventilations, module PDF
  // chargé en lazy (dynamic import → chunk séparé pour @react-pdf/renderer).

  // `entity` : 'owner' | 'optilex' — pilote émetteur ET champs de montants.
  const [pdfGenerating, setPdfGenerating] = useState(null); // null | 'owner' | 'optilex'
  const [statementDownload, setStatementDownload] = useState(null);
  useEffect(() => () => {
    if (statementDownload?.url) URL.revokeObjectURL(statementDownload.url);
  }, [statementDownload]);
  useEffect(() => { setStatementDownload(null); }, [clientId, open]);
  // `structure` (optionnel) : n'inclut que ce qui a été ventilé sur cette
  // société, et le dit dans le document. Demande dev 2026-09-01 — un client
  // qui règle pour cinq structures a besoin d'un état de compte par société.
  const downloadStatement = useCallback(async (entity = 'owner', structure = null) => {
    if (pdfGenerating) return;
    setPdfGenerating(structure ? `st-${structure.id}` : entity);
    try {
      const { timeline: statementTimeline, profile: statementProfile, splits: statementSplits,
        structures: statementStructures, structure: selectedStructure, billingCompanies } = await loadStatementData(
        url => apiClient.get(url), clientId, structure?.id,
      );
      const statementPeriods = statementTimeline.periods;
      const { generateEtatDeCompte } = await import('./pdf/EtatDeComptePdf.jsx');

      // Société découpée + personne(s) (source unique splitSocieteRep) ;
      // numero_client arrive préfixé « n° » en base → strip (le PDF pose
      // son propre « n° »).
      const link = billingCompanies?.[entity];
      const billingStructure = link ? statementStructures.find(s => String(s.id) === String(link.structure_id)) : null;
      if (!selectedStructure && link && (!billingStructure || link.unavailable)) throw new Error('La société de facturation a été retirée. Choisissez son nouveau rattachement avant de générer le PDF.');
      const recipient = statementRecipient({ client, profile: statementProfile, structure: selectedStructure || billingStructure });

      const nowMonth = currentPeriod();
      const latestExpected = [...statementPeriods].sort((a,b) => String(b.period).localeCompare(String(a.period)))
        .filter(p => String(p.period).slice(0,7) <= nowMonth)
        .map(p => scopedPeriodAmounts(p, entity).expected).find(amount => amount > 0);

      // Offre = libellé de la Formule : tranche, sinon forfait (tarif client
      // prioritaire côté Owner, sinon dernier attendu de l'entité).
      const range = statementProfile?.employee_range || focusedRow?.employee_range || client?.employee_range;
      const tarif = entity === 'owner' ? toNumber(client?.tarif) : null;
      const price = (tarif && tarif > 0) ? tarif : latestExpected;
      const offre = range ? `${range} salariés` : (price ? formatEUR(price) : '—');

      const rows = statementRows({ periods: statementPeriods, entity, month: nowMonth, offer: offre,
        structure: selectedStructure, splits: statementSplits, refunds: statementProfile?.refunds || [],
        priorDebts: statementProfile?.prior_debts || [], statement: statementTimeline.statement?.[entity] || null,
        freeMonths: [...freeMonths] });
      const allocations = !selectedStructure && (statementStructures.length > 1 || statementSplits.length > 0)
        ? statementAllocationRows({ periods: statementPeriods, entity, month: nowMonth,
          splits: statementSplits, structures: statementStructures }) : [];

      const blob = await generateEtatDeCompte({
        entity,
        paymentsOnly: !!selectedStructure,
        recipient,
        rows, allocations,
        // Date courte DD/MM/YY — format de la référence.
        issueDate: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (recipient.company || 'Client').replace(/[\\/:*?"<>|]/g, '-').trim();
      const entityLabel = entity === 'optilex' ? "Opti'lex" : 'Owner';
      a.href = url;
      a.download = `${selectedStructure ? 'Releve des reglements' : 'Etat de compte'} ${entityLabel} - ${safeName} - ${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatementDownload({ url, filename: a.download, clientId });
      onShowToast?.('État de compte prêt. Le lien reste disponible sous le bouton.', 'success');
    } catch (e) {
      console.error('[DetailPanel pdf]', e);
      onShowToast?.(e.message || 'Impossible de télécharger l’état de compte. Réessayez après avoir actualisé la page.', 'error');
    } finally {
      setPdfGenerating(null);
    }
  }, [pdfGenerating, clientId, focusedRow, client, onShowToast, freeMonths]);

  // Promesse de règlement. Noter ouvre une fenêtre (date promise +
  // commentaire obligatoire, dev 2026-09-28) ; retirer est immédiat. La ligne
  // et le fil de commentaires, où l'action vient de s'écrire, sont rechargés.
  const [promiseOpen, setPromiseOpen] = useState(false);
  // Fin de facturation d'un client qui sort (dev 2026-09-28) : direction seule.
  const [billingOpen, setBillingOpen] = useState(false);
  const promiseUrl = clientId ? `/api/v1/finance-periods/client/${clientId}/payment-promise` : null;
  const togglePromise = useCallback(async () => {
    if (!promiseUrl) return;
    if (!focusedRow?.client?.payment_promise) { setPromiseOpen(true); return; }
    try {
      await apiClient.delete(promiseUrl);
      onShowToast?.('Promesse retirée', 'success');
      onPromiseChanged?.();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Action impossible', 'error');
    }
  }, [promiseUrl, focusedRow, onShowToast, onPromiseChanged]);
  const submitPromise = useCallback(async ({ promised_for, note }) => {
    await apiClient.post(promiseUrl, { promised_for, note });  // l'erreur remonte à la fenêtre
    setPromiseOpen(false);
    onShowToast?.(`Promesse de règlement notée pour le ${formatDateFR(promised_for)}`, 'success');
    onPromiseChanged?.();
  }, [promiseUrl, onShowToast, onPromiseChanged]);

  // ── Sortie client (état acté, perte) ────────────────────────────────────
  // Après une perte, tout bouge d'un coup : l'attendu de la fiche, les tuiles,
  // et la ligne du tableau derrière. On recharge les trois — la page n'a pas
  // à deviner ce qui a changé.
  const reloadAfterExit = useCallback(() => {
    refreshProfile();
    refreshEtatHistory();
    refreshHistory();
    if (clientId) {
      apiClient.get(`/api/v1/finance-periods/client/${clientId}/timeline`)
        .then(setTimeline)
        .catch(() => {});
    }
    onPromiseChanged?.();
  }, [clientId, refreshProfile, refreshEtatHistory, refreshHistory, onPromiseChanged]);

  // `payload` porte le motif ET le périmètre choisi (créances antérieures /
  // mois en cours / reste du contrat) — la finance décide de chaque bloc.
  // Le trop-perçu vit sur UNE entité : en vision Owner ou Opti'lex on la
  // connaît, en Globale on prend celle qui porte réellement le crédit.
  const openRefund = useCallback(() => {
    // Ce qu'on doit RÉELLEMENT au client, par entité : le solde du mois en
    // cours ET le cumul des mois antérieurs. `credit_*` seul ne reprend que
    // le cumul — sur un changement de formule rétroactif, il manquerait le
    // mois courant, et le montant proposé au remboursement serait faux.
    const co = focusedRow ? entityCredit(focusedRow, 'owner') : 0;
    const cp = focusedRow ? entityCredit(focusedRow, 'optilex') : 0;
    let entity = scope;
    if (scope === 'global') entity = co >= cp ? 'owner' : 'optilex';
    setRefund({
      entity,
      amount: Math.round((entity === 'owner' ? co : cp) * 100) / 100,
      reason: '',
    });
  }, [focusedRow, scope]);

  const submitRefund = useCallback(async ({ entity, amount, reason }) => {
    if (!clientId) return;
    try {
      await apiClient.post(`/api/v1/finance-periods/client/${clientId}/refund`, {
        entity, amount, reason,
      });
      onShowToast?.('Remboursement enregistré — trop-perçu soldé', 'success');
      setRefund(null);
      reloadAfterExit();
    } catch (e) {
      onShowToast?.(e?.data?.detail || "Enregistrement impossible", 'error');
    }
  }, [clientId, onShowToast, reloadAfterExit]);

  // Ouvrir la sortie client — depuis le bouton (sans état pré-choisi) ou
  // depuis le badge d'état (avec l'état acté à confirmer).
  const openExit = useCallback((etat = null) => {
    setExitPreset(etat);
    setExitOpen(true);
  }, []);

  // Référente désignée : la fiche se rafraîchit, et la page recharge ses
  // lignes pour que le filtre « Référente » suive.
  const onResponsibleChanged = useCallback(() => {
    refreshProfile();
    onPromiseChanged?.();
  }, [refreshProfile, onPromiseChanged]);

  const declareLoss = useCallback(async (payload) => {
    if (!clientId) return;
    try {
      await apiClient.post(`/api/v1/finance-periods/client/${clientId}/loss`, payload);
      onShowToast?.('Perte enregistrée', 'success');
      reloadAfterExit();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Déclaration impossible', 'error');
    }
  }, [clientId, onShowToast, reloadAfterExit]);

  const revertLoss = useCallback(async () => {
    if (!clientId) return;
    try {
      await apiClient.delete(`/api/v1/finance-periods/client/${clientId}/loss`);
      onShowToast?.('Perte annulée — attendu restauré', 'success');
      reloadAfterExit();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Annulation impossible', 'error');
    }
  }, [clientId, onShowToast, reloadAfterExit]);

  const onCopied = useCallback(() => {
    onShowToast?.('Copié dans le presse-papiers', 'info');
  }, [onShowToast]);

  // Rubriques de la fiche. Le nombre d'échéances en retard se lit sur l'onglet, sans l'ouvrir ; le point signale une
  // revue d'état en attente ou une erreur de chargement.
  const lateCount = useMemo(() => installments.filter((inst) => inst.status === 'late').length, [installments]);
  // Échanges : le compteur passe au rouge tant que la personne a une notification non lue sur ce client (mention du
  // board ou d'une note interne) ; ouvrir l'onglet les lit, comme un clic sur la notification (dev 17/11/2026).
  const unreadMentions = useUnreadClientMentions({ clientId, numero: numeroClient, enabled: open && !!clientId,
    reading: open && tab === 'exchanges' });
  const exchangeCount = exchangeSummary?.count || 0;
  // Le dossier du client, lu une fois pour les rubriques Documents et Appels.
  const clientFiles = useClientFiles(numeroClient, { clientId, viewers: true });
  const tabs = [
    { key: 'details', label: 'Détails' },
    { key: 'payments', label: 'Paiements', count: lateCount, tone: 'red',
      dot: stateReview?.status === 'pending' || !!error,
      title: lateCount ? `${lateCount} échéance${lateCount > 1 ? 's' : ''} en retard` : undefined },
    // « Contrats » devient « Documents » (dev 17/11/2026) : les contrats, la fiche d'intégration et les documents.
    { key: 'files', label: 'Documents' },
    { key: 'exchanges', label: 'Échanges', count: exchangeCount || unreadMentions, tone: unreadMentions ? 'red' : undefined,
      title: [
        exchangeCount ? `${exchangeCount} échange${exchangeCount > 1 ? 's' : ''}` : null,
        unreadMentions ? `${unreadMentions} notification${unreadMentions > 1 ? 's' : ''} non lue${unreadMentions > 1 ? 's' : ''}` : null,
      ].filter(Boolean).join(' · ') || undefined },
    { key: 'calls', label: 'Appels' },
    { key: 'history', label: 'Historique' },
  ];
  const changeTab = useCallback((key) => {
    setTab(key);
    // La barre d'onglets reste collée en haut de la fiche : en changeant de rubrique on repart de son début,
    // sans remonter si la fiche était moins descendue que la barre.
    const scroller = scrollRef.current;
    const anchor = scroller?.querySelector('.fd-tabs-anchor');
    if (!scroller || !anchor) return;
    const top = anchor.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    if (scroller.scrollTop > top) scroller.scrollTop = top;
  }, []);

  return (
    <AnimatePresence>
      {/* Croix ronde posée hors de la fiche, à sa gauche, comme sur le board : elle arrive avec un léger rebond
          et reste au même endroit quelle que soit la rubrique ou la position de défilement. */}
      {open && !fullscreen && (
        <motion.button
          key="detail-close"
          type="button"
          className="fd-close"
          onClick={onClose}
          title="Fermer (Esc)"
          aria-label="Fermer la fiche"
          initial={{ opacity: 0, scale: 0.7, x: 12 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: 0.7, x: 12, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }}
          transition={{ type: 'spring', stiffness: 520, damping: 30, delay: 0.1 }}
          style={{ right: `calc(clamp(${PANEL_MIN_WIDTH}px, 40vw, 720px) + ${PANEL_INSET + 12}px)` }}
        >
          <X size={17} strokeWidth={2} />
        </motion.button>
      )}
      {open && (
        <motion.aside
          key="detail-panel"
          initial={{ x: 36, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 56, opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            // Panneau posé sur le fond, détaché des bords ; plein écran : bord à bord.
            top: fullscreen ? 0 : PANEL_INSET,
            right: fullscreen ? 0 : PANEL_INSET,
            height: fullscreen ? '100vh' : `calc(100vh - ${PANEL_INSET * 2}px)`,
            width: fullscreen ? '100vw' : `clamp(${PANEL_MIN_WIDTH}px, 40vw, 720px)`,
            background: N.pageBg,
            border: fullscreen ? 'none' : `1px solid ${N.borderSft}`,
            borderRadius: fullscreen ? 0 : 22,
            boxShadow: fullscreen ? 'none'
              : '0 0 0 5px rgba(255,255,255,0.5), -24px 0 60px rgba(43,41,39,0.13), 0 10px 30px rgba(43,41,39,0.08)',
            zIndex: 50,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
          }}
        >
          {/* Pas de barre d'en-tête, comme la fiche du board : la croix flotte hors du panneau et le nom du client
              ouvre directement la fiche. Dessous : les chiffres, le suivi, puis les rubriques en onglets. */}
          <div ref={scrollRef} className="tsf-scroll fd-scroll" data-wide={fullscreen ? 'true' : undefined}>
            <div className="fd-wrap">
            {/* Nom du client et actions. */}
            <div className="fd-top">
              <ClientHeader key={clientId || 'client'} client={client} onCopied={onCopied} />
              <div className="fd-top-actions">
                {(canEdit || canEditMoney || canProposeMoney || readOnly) && <button type="button" ref={actionsAnchor} aria-expanded={actionsOpen} onClick={() => setActionsOpen(v => !v)} className="fd-pill-btn" {...ro}><SlidersHorizontal size={14}/> Actions <ChevronDown size={12}/></button>}
                <button type="button" onClick={() => setFullscreen((v) => !v)} className="fd-icon-btn fd-icon-btn--ring"
                  title={fullscreen ? 'Réduire la fiche' : 'Étendre en plein écran'} aria-label={fullscreen ? 'Réduire la fiche' : 'Étendre en plein écran'}>
                  {fullscreen ? <Minimize2 size={15} strokeWidth={1.8} /> : <Maximize2 size={15} strokeWidth={1.8} />}
                </button>
                {/* En plein écran il n'y a plus de bord où poser la croix flottante : elle rentre dans la fiche. */}
                {fullscreen && (
                  <button type="button" onClick={onClose} title="Fermer (Esc)" aria-label="Fermer la fiche" className="fd-icon-btn fd-icon-btn--close">
                    <X size={15} strokeWidth={1.9} />
                  </button>
                )}
              </div>
            </div>
            <PortalDropdown open={actionsOpen} anchorRef={actionsAnchor} onClose={() => setActionsOpen(false)} align="right" minWidth={260}>
              <div style={{padding:10}}>
            <ActionsBar compact
              canManageMoney={canEditMoney}
              canProposeMoney={canProposeMoney}
              canEdit={canEdit}
              promise={!!focusedRow?.client?.payment_promise}
              onTogglePromise={() => { setActionsOpen(false); togglePromise(); }}
              onOpenExpected={() => { setActionsOpen(false); setExpectedOpen(true); }}
              onOpenFreeMonth={() => { setActionsOpen(false); setFreeMonthOpen(true); }}
              exitDue={exitDue}
              onOpenExit={() => { setActionsOpen(false); openExit(null); }}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {['do_not_call', 'formal_notice'].map((flag) => (
                <ClientFlagControl key={`${flag}-${clientId}`} flag={flag} clientId={clientId}
                  value={!!profile?.[flag]} loaded={String(profile?.client_id) === String(clientId)} canEdit={canEdit}
                  onChanged={(value) => {
                    setProfile(previous => previous ? { ...previous, [flag]: value } : previous);
                    reloadAfterExit();
                  }}/>
              ))}
              {inLiquidation && (
                <LiquidationClaimControl key={`claim-${clientId}`} clientId={clientId} value={claim.key}
                  loaded={String(profile?.client_id) === String(clientId)} canEdit={canEdit}
                  onChanged={(value) => {
                    setProfile(previous => previous ? { ...previous, liquidation_claim: value } : previous);
                    reloadAfterExit();
                  }}/>
              )}
            </div>
              </div>
            </PortalDropdown>

            <div className="fd-meta">
              {client?.numero_client && (
                <HeaderCopy key={`num-${clientId}`} className="fd-meta-chip" label="le numéro client" onCopied={onCopied}
                  value={numeroCourt}>Client n°{numeroCourt}</HeaderCopy>
              )}
              {client?.email && <HeaderCopy key={`mail-${clientId}`} value={client.email} label="l’e-mail" onCopied={onCopied} />}
              {client?.phone && <HeaderCopy key={`tel-${clientId}`} value={client.phone} label="le téléphone" onCopied={onCopied} />}
              {profile?.do_not_call && <span className="fd-meta-chip" data-tone="warn">Client à ne pas rappeler</span>}
              {profile?.formal_notice && <span className="fd-meta-chip" data-tone="danger">Mise en demeure envoyée</span>}
              {inLiquidation && <span className="fd-meta-chip" data-tone={claim.tone || undefined}>{claim.label}</span>}
            </div>

            {/* Juste sous le numéro client : l'état (board, modifiable ici) puis les faits datés du dossier
                (récupéré, renouvellement, sortie, fin de facturation, perte, promesse). */}
            <StatusStrip
              boardRow={boardRow}
              client={client}
              inheritedEtat={inheritedEtat}
              // L'état du client (Signé, résiliation…) est une décision
              // engageante : direction financière et direction seulement.
              canEditEtat={canEditMoney}
              onBoardEtatChange={async (...args) => {
                const result = await onBoardEtatChange?.(...args);
                if (result && !result.error && !result.cancelled) reloadAfterExit();
                return result;
              }}
              onActedEtat={openExit}
              profile={profile}
            >
              <FactsRow
                stateReview={stateReview}
                profile={profile}
                boardRow={boardRow}
                loss={profile?.loss || null}
                promise={!!focusedRow?.client?.payment_promise}
                billingLastMonth={profile?.billing_last_month || null}
                onEditBilling={(canEditMoney || readOnly) ? () => setBillingOpen(true) : null}
                readOnly={readOnly}
              />
            </StatusStrip>

            {/* Synthèse financière toujours visible dès l’ouverture de la fiche. */}
            <section className="finance-detail-summary" aria-label="Synthèse financière">
              {/* 4 tuiles KPI contrat (scope-aware, dérivées de la timeline).
                  « Restant dû » = tout ce que le contrat doit encore
                  rapporter (mois à venir inclus) ; « Retard à date » = ce qui
                  est réellement en retard aujourd'hui (mois courant + créances
                  antérieures) — deux notions distinctes, à ne pas confondre. */}
              <KpiTiles
                kpis={kpis}
                overdueCurrent={focusedRow ? scopedOverdueCurrent(focusedRow, scope) : 0}
                overdueCum={focusedRow ? scopedOverdueCum(focusedRow, scope) : 0}
                credit={focusedRow ? scopedCredit(focusedRow, scope) : 0}
                loading={loadingTimeline}
                onRefund={(canEditMoney || readOnly) ? openRefund : null}
                readOnly={readOnly}
              />

              {/* Remboursement d'un trop-perçu — l'encaissement reste intact,
                  un ajustement daté vient l'éteindre. Direction seulement. */}
              {refund && (
                <RefundPrompt
                  value={refund}
                  onChange={setRefund}
                  onCancel={() => setRefund(null)}
                  onSubmit={submitRefund}
                />
              )}
            </section>

            {/* ── Rubriques en onglets (refonte 10/11/2026, sur le modèle de la fiche du board) ──
                Même contenu, mêmes composants, mêmes clés et mêmes chargements qu'avant : seul le regroupement
                change. Un onglet masqué garde son contenu monté (attribut `hidden`) : aucun chargement ne dépend
                de l'onglet ouvert, aucun brouillon n'est perdu en changeant d'onglet, et l'onglet choisi reste
                le même d'un client à l'autre. */}
            <DetailTabs tabs={tabs} value={tab} onChange={changeTab} />
            <div className="fd-body">

              {/* 1 · Paiements : ce que la Finance vient lire en ouvrant une fiche */}
              <TabPanel id="payments" active={tab} className="fd-pay">
                <div className="fd-stack">
                  <StateReview clientId={clientId} version={profile} canProcess={canEditMoney} readOnly={readOnly} onReview={setStateReview} onChanged={reloadAfterExit}/>
                  {/* Error state */}
                  {error && (
                    <div style={{
                      padding: 12, background: N.redBg,
                      color: N.red, borderRadius: 12, fontSize: 13,
                    }}>
                      {error}
                    </div>
                  )}
                  <Section
                    variant="block"
                    Icon={ReceiptText}
                    title="État de compte"
                    delay={0.04}
                    action={(
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                      <StatementMenu
                        scope={scope}
                        structures={structures}
                        busy={pdfGenerating}
                        onDownload={downloadStatement}
                      />
                      {statementDownload?.clientId === clientId && (
                        <a href={statementDownload.url} download={statementDownload.filename} style={{ fontSize: 12, color: N.text }}>
                          PDF prêt · Télécharger à nouveau
                        </a>
                      )}
                      </div>
                    )}
                  >
                    <InstallmentsList
                      installments={installments}
                      loading={loadingTimeline}
                      focusedRowId={rowId}
                      onSelectRow={onSelectRow}
                      visible={tab === 'payments'}
                    />
                    {(canEdit || readOnly) && focusedRow?.id && String(profile?.client_id) === String(clientId) &&
                      <div className="fd-followup">
                        <InstallmentFollowup key={`${clientId}-${focusedRow.id}-${scope}`} clientId={clientId} period={focusedRow}
                          scope={scope} readOnly={readOnly} reviews={profile.installment_followups || []}
                          statement={statement} onChanged={reviews => {
                            setProfile(previous => ({ ...previous, installment_followups: reviews })); reloadAfterExit();
                          }}/>
                      </div>
                    }
                  </Section>
                </div>
              </TabPanel>

              {/* 2 · Détails : identité, contacts et contrat, puis les rendez-vous et interlocuteurs */}
              <TabPanel id="details" active={tab}>
                <div className="fd-stack">
                <Section
                  variant="block"
                  Icon={IdCard}
                  title="Identité, contacts et contrat"
                  delay={0.04}
                >
                  <ContractInfoList
                    client={client}
                    profile={profile}
                    focusedRow={focusedRow}
                    boardRow={boardRow}
                    periods={periods}

                    canEdit={canEdit}
                    canEditMoney={canEditMoney}
                    canAssignReferent={role === 'finance_director'}
                    readOnly={readOnly}
                    clientId={clientId}
                    onProfileChanged={refreshProfileAndRows}
                    onOnboardingRescheduled={() => setOnboardingVersion((v) => v + 1)}
                    onContractChanged={reloadAfterExit}
                    onContractSaved={onContractSaved}
                    formulaCheck={formulaCheck}
                    onShowToast={onShowToast}
                    onCopied={onCopied}
                    onResponsibleChanged={onResponsibleChanged}
                    wide={fullscreen}
                    salesNote={exchangeSummary?.latestSales}
                    onOpenSalesNote={(id) => { changeTab('exchanges'); setExchangeFocus((f) => ({ id, n: (f?.n || 0) + 1 })); }}
                  />
                </Section>
                <Section key={`appointments-${clientId}`} variant="block" Icon={CalendarClock} title="Rendez-vous et interlocuteurs"
                  hint="Onboarding, cabinet et juriste référent" delay={0.08}>
                  {boardRow && (clientAgenda?.reference_jurist || (clientAgenda?.rdv?.length || 0) > 0
                    || boardRow.rdv_onboarding_date || boardRow.rdv_lancement_date
                    || boardRow.rdv_fiscal_date || boardRow.rdv_social_date) ? (
                    <>
                      <RdvJuristeSection boardRow={boardRow} agenda={clientAgenda} onCopied={onCopied} />
                      {/* Validation FACTURATION du RDV d'onboarding + recalage (finance).
                          Statut propre à la finance, indépendant de celui de Vincent ;
                          le recalage, lui, déplace le RDV partagé (agendas liés). */}
                      <OnboardingFacturation numeroClient={numeroClient} boardRow={boardRow} readOnly={readOnly} version={onboardingVersion}
                        alreadyPaid={!!focusedRow && hasEverPaid(focusedRow)} />
                    </>
                  ) : <p className="fd-empty">Aucun rendez-vous renseigné pour ce dossier.</p>}
                </Section>
                </div>
              </TabPanel>

              {/* 3 · Documents (dev 17/11/2026, l'ancien onglet « Contrats ») : les contrats signés, la fiche d'intégration,
                  puis les documents du dossier s'il y en a. Le bloc « Sociétés de facturation » est retiré. La
                  ventilation des règlements reste ici, ouverte d'emblée. */}
              <TabPanel id="files" active={tab}>
                <div className="fd-stack">
                  <Section variant="block" Icon={FileSignature} title="Contrats signés" hint="Un clic ouvre le contrat signé sur Yousign" delay={0.04}>
                    <SignedContracts clientId={clientId} />
                  </Section>
                  <Section key={`files-${clientId}`} variant="block" Icon={Paperclip} title="Fiche d’intégration et documents"
                    hint="La fiche d’intégration du client, puis son dossier, le même que dans le board" delay={0.08}>
                    <ClientDocuments key={`dossier-${clientId}`} files={clientFiles} numero={numeroClient} />
                  </Section>
                  <DetailDisclosure key={`billing-${clientId}`} defaultOpen title="Ventilation des règlements" description="Répartir les encaissements entre les sociétés, mois par mois">
                  <Section title="Structures & ventilation" delay={0.12}>
                    <StructureSplits
                      clientId={clientId}
                      periods={periods}
                      scope={scope}
                      canEdit={canEdit}
                      canEditMoney={canEditMoney && paymentEntry}
                      readOnly={readOnly}
                      onShowToast={onShowToast}
                      reloadKey={profile?.companies?.length || 0}
                      onReceiptsChanged={reloadAfterExit}
                    />
                  </Section>
                  </DetailDisclosure>
                </div>
              </TabPanel>

              {/* 4 · Échanges avec Owner et Opti'Lex */}
              <TabPanel id="exchanges" active={tab}>
                <Section key={`shared-${clientId}`} variant="block" Icon={MessagesSquare} title="Échanges"
                  hint="Toute la communication du client au même endroit : Owner, le cabinet Opti’Lex et la finance" delay={0.04}>
                  <ExchangeThread numero={client?.numero_client} onShowToast={onShowToast} onSummary={setExchangeSummary} focus={exchangeFocus}
                    internal={clientId ? { clientId, canPin: ['admin', 'ceo', 'finance_director'].includes(role) } : null} />
                </Section>
              </TabPanel>

              {/* 5 · Appels */}
              <TabPanel id="calls" active={tab}>
                <Section key={`calls-${clientId}`} variant="block" Icon={Phone} title="Appels"
                  hint="Les appels du client, du plus récent au plus ancien" delay={0.04}>
                  <ClientCalls key={`calls-${clientId}`} files={clientFiles} clientId={clientId} active={tab === 'calls'} canViewCalls={canViewCalls} />
                </Section>
              </TabPanel>

              {/* 6 · Historique des actions */}
              <TabPanel id="history" active={tab}>
                <Section key={`audit-${clientId}`} variant="block" Icon={History} title="Historique des actions"
                  hint="Modifications de la fiche et opérations financières datées" delay={0.04}>
                  <ActionsTimeline
                    hideTitle
                    audit={clientAudit}
                    operations={clientOps}
                    changes={profile?.changes}
                    etatHistory={etatHistory}
                  />
                </Section>
              </TabPanel>
            </div>
            </div>
          </div>

          {/* Sortie client — acter un état daté, ou déclarer une perte.
              Direction financière et direction seulement (demande dev
              2026-08-28). Le dialogue est portalisé : il passe au-dessus du
              panneau, pas dedans. */}
          <ExpectedManager
            open={expectedOpen && (canEditMoney || canProposeMoney)}
            canApply={canEditMoney}
            canEnterPayments={paymentEntry}
            currentUserId={apiClient.getUser()?.id || null}
            onClose={() => setExpectedOpen(false)}
            clientId={clientId}
            client={client}
            periods={periods}
            deferrals={profile?.deferrals || []}
            outstanding={profile?.outstanding_corrections || []}
            reports={profile?.reports || []}
            contractEndSlots={profile?.contract_end_slots || null}
            contractLastMonths={profile?.contract_last_months || null}
            billingStart={profile?.billing_start || null}
            billingLastMonth={profile?.billing_last_month || null}
            loss={profile?.loss || null}
            statement={timeline?.statement || null}
            scope={scope}
            onDone={reloadAfterExit}
            onShowToast={onShowToast}
          />

          <FreeMonthDialog
            open={freeMonthOpen && (canEditMoney || canProposeMoney)}
            client={client}
            clientId={clientId}
            periods={periods}
            clientMode={focusedRow?.payment_mode || client?.payment_mode}
            onClose={() => setFreeMonthOpen(false)}
            onSubmit={async (body, month) => {
              const r = await apiClient.post(`/api/v1/finance-periods/client/${clientId}/free-month`, body);
              setFreeMonthOpen(false);
              const refunded = Number(r?.refunds?.owner || 0); // seul l'Owner est remboursé (dev 2026-11-27)
              const settled = refunded ? ` · ${formatEUR(refunded)} remboursés`
                : body.settle === 'refund' ? ' · rien à rembourser' : '';
              onShowToast?.(r?.pending ? 'Demande envoyée à la direction'
                : `${formatMonthLabel(month.key)} offert${settled}`, 'success');
              reloadAfterExit();
            }}
          />

          <BillingStopDialog
            open={billingOpen && canEditMoney}
            onClose={() => setBillingOpen(false)}
            clientId={clientId}
            client={client}
            etat={TERMINATED_BOARD_ETATS.has(boardRow?.etat_manuel) ? boardRow.etat_manuel : null}
            etatDate={isoDay(boardRow?.etat_date)}
            billingLastMonth={profile?.billing_last_month || null}
            onSaved={reloadAfterExit}
            onShowToast={onShowToast}
          />
          <PromiseDialog
            open={promiseOpen}
            client={client}
            onClose={() => setPromiseOpen(false)}
            onSubmit={submitPromise}
          />
          <ExitClientDialog
            open={exitOpen && canEditMoney}
            canActe={!!profile?.can_act_exit}
            onClose={() => setExitOpen(false)}
            client={client}
            boardRow={boardRow}
            // Ce que la perte abandonnerait, chiffré par le serveur.
            lossAmounts={profile?.loss_preview || null}
            contractEnd={profile?.contract_end || null}
            loss={profile?.loss || null}
            initialEtat={exitPreset}
            signatureDate={profile?.date_signature}
            billingLastMonth={profile?.billing_last_month || null}
            onBillingStop={async (lastMonth) => {
              try {
                await apiClient.put(`/api/v1/finance-periods/client/${clientId}/billing-stop`, { last_month: lastMonth });
                reloadAfterExit();
              } catch (e) {
                onShowToast?.(e?.data?.detail || 'Fin de facturation non enregistrée', 'error');
                throw e;
              }
            }}
            onEtatChange={async (chg) => {
              // Signature du parent : (numero_client, payload) — la même que
              // celle du badge d'état de la fiche.
              const result = await onBoardEtatChange?.(client?.numero_client, chg);
              if (result?.error) throw new Error(result.error);
              reloadAfterExit();
              return result;
            }}
            onDeclareLoss={declareLoss}
            onRevertLoss={revertLoss}
          />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

// ── Onglets de la fiche ─────────────────────────────────────────────────────
// Même lecture que la fiche du board : libellés soulignés, compteur en pastille, trait qui glisse d'un onglet à
// l'autre. Flèches gauche/droite au clavier.
function DetailTabs({ tabs, value, onChange }) {
  const onKeyDown = (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = tabs.findIndex((t) => t.key === value);
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.key);
    event.currentTarget.querySelector(`#fd-tab-${next.key}`)?.focus();
  };
  return (
    <>
      <div className="fd-tabs-anchor" aria-hidden="true" />
      <div className="fd-tabs" role="tablist" aria-label="Rubriques de la fiche" onKeyDown={onKeyDown}>
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <button key={t.key} type="button" role="tab" id={`fd-tab-${t.key}`} aria-selected={active}
              aria-controls={`fd-panel-${t.key}`} tabIndex={active ? 0 : -1} title={t.title}
              className={`fd-tab${active ? ' is-active' : ''}`} onClick={() => onChange(t.key)}>
              {t.label}
              {t.count > 0 && <span className="fd-tab-n" data-tone={t.tone}>{t.count}</span>}
              {t.dot && <span className="fd-tab-dot" aria-label="à traiter" />}
              {active && (
                <motion.span layoutId="fdDetailTab" className="fd-tab-line"
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }} />
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

// Une rubrique : masquée par l'attribut `hidden`, donc toujours montée (chargements et brouillons conservés).
function TabPanel({ id, active, className = '', children }) {
  return (
    <div role="tabpanel" id={`fd-panel-${id}`} aria-labelledby={`fd-tab-${id}`} hidden={active !== id}
      className={`fd-tabpanel ${className}`.trim()}>
      {children}
    </div>
  );
}



// ════════════════════════════════════════════════════════════════════════════
// PHASE 3 — vue synthétique (maquette 2026-08-19)
// ════════════════════════════════════════════════════════════════════════════

// Avatar initiales : pastel déterministe dérivé du nom (mêmes familles de
// couleurs que ETAT_STYLE du board — finition homogène avec EtatBadge).
const AVATAR_PASTELS = [
  { bg: '#e2f6ea', fg: '#0b7a4b' },
  { bg: '#eaf1fd', fg: '#1b6fd0' },
  { bg: '#fde9da', fg: '#c2500e' },
  { bg: '#eee9fa', fg: '#6a45b8' },
  { bg: '#e0f2fe', fg: '#0f7286' },
  { bg: '#fdf2f8', fg: '#ad1a72' },
];

function avatarMeta(name) {
  const str = String(name || '?').trim();
  const words = str.split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0][0] + words[1][0]).toUpperCase()
    : str.slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return { initials, ...AVATAR_PASTELS[hash % AVATAR_PASTELS.length] };
}

// « Dossier ouvert le 12 mars 2026 » — date de signature en format long FR.

// ── Valeur copiable d'un clic ───────────────────────────────────────────────
// Tout le texte est la cible ; l'icône reste discrète et passe en coche verte.
function HeaderCopy({ value, label, onCopied, className = '', children }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      onCopied?.();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 900);
    } catch (err) {
      console.warn('[DetailPanel] copie impossible', err);
    }
  };
  return (
    <button type="button" className={`fd-copy ${className}`.trim()} data-copied={copied ? 'true' : undefined}
      onClick={copy} title={`Copier ${label} : ${value}`}>
      <span className="fd-copy-t">{children ?? value}</span>
      {copied ? <Check size={12} strokeWidth={2.4} aria-hidden="true" /> : <CopyIcon size={12} strokeWidth={1.8} aria-hidden="true" />}
    </button>
  );
}

// ── Header client synthétique ───────────────────────────────────────────────
function ClientHeader({ client, onCopied }) {
  // Séparation nom du client / société (2026-08-21) : la ligne principale
  // porte la/les personne(s), la société passe en sous-ligne. Pas de
  // personne détectée (181 cas en base) → société seule, pas de ligne vide.
  // L'avatar reste sur la SOCIÉTÉ (identité visuelle stable). Le numéro et
  // la date de signature ne sont pas répétés ici : ils vivent dans
  // « Informations contractuelles » (retour dev 2026-09-03).
  // Nom très long (retour dev 2026-11-03) : la ligne se coupe avec « … » au
  // lieu de pousser le bouton « Actions » hors du panneau (`minWidth: 0` sur le
  // conteneur, sinon il garde la largeur du texte entier) ; le nom complet
  // s'affiche au survol (`title`), comme dans les cellules du tableau.
  const { societeName, representant: repFromSociete } = splitClientIdentity(client);
  const personne = client?.representative_name || repFromSociete;
  const av = avatarMeta(societeName);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}
    >
      {/* Avatar initiales */}
      <div style={{
        width: 48, height: 48,
        borderRadius: '50%',
        background: av.bg, color: av.fg,
        flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15.5, fontWeight: 500, letterSpacing: '0.03em',
        userSelect: 'none',
      }}>
        {av.initials}
      </div>

      {/* Nom du client (personne) + société */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{
          fontSize: 22, fontWeight: 500, color: N.text,
          margin: 0, letterSpacing: '-0.02em', lineHeight: 1.25,
          display: 'flex', minWidth: 0,
        }}>
          {personne || societeName ? (
            <HeaderCopy className="is-quiet is-name" value={personne || societeName} label="le nom" onCopied={onCopied} />
          ) : '—'}
        </h1>
        {personne && societeName && (
          <div style={{ marginTop: 3, fontSize: 13.5, fontWeight: 400, color: N.textMuted, display: 'flex', minWidth: 0 }}>
            <HeaderCopy className="is-quiet is-line" value={societeName} label="la société" onCopied={onCopied} />
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ── Situation du client, sous son numéro ───────────────────────────────────
// Une seule ligne, sans titre : l'état du board (source de vérité) puis les
// faits datés (`children`). La référente vit dans les Détails.
function StatusStrip({
  boardRow, client, inheritedEtat, canEditEtat, onBoardEtatChange, onActedEtat, profile, children = null,
}) {
  const etatFallback = inheritedEtat || client?.etat || null;
  const etatMeta = etatFallback ? (ETAT_COLORS[etatFallback] || ETAT_FALLBACK) : null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="fd-status"
      role="group"
      aria-label="État du client"
    >
      <span className="fd-status-etat">
        {boardRow ? (
          <BoardEtatCell
            boardRow={boardRow}
            disabled={!canEditEtat}
            canActe={canEditEtat && !!profile?.can_act_exit}
            onEtatChange={(payload) => onBoardEtatChange?.(client?.numero_client, payload)}
            onActedEtat={onActedEtat}
          />
        ) : etatMeta ? (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '3px 10px', borderRadius: 7,
            background: etatMeta.bg, color: etatMeta.fg,
            fontSize: 12.5, fontWeight: 500,
          }}>
            {inheritedEtat && <Lock size={11} />}
            {etatMeta.label || etatFallback}
          </span>
        ) : (
          <span style={{ color: '#c9c4bc', fontSize: 13 }}>—</span>
        )}
      </span>
      {children}
    </motion.div>
  );
}

// ── Bouton de téléchargement d'un état de compte ────────────────────────────
// Un bouton par entité juridique (Owner / Opti'lex). Toujours cliquable :
// un client sans échéance facturée obtient un document au tableau vide.
function StatementMenu({ scope, structures = [], busy = null, onDownload }) {
  const anchorRef = useRef(null);
  const [open, setOpen] = useState(false);

  // Un document par entité (jamais fusionnées), et un par société pour les
  // clients multi-structures (demande dev 2026-09-01). Tout dans UN menu :
  // aligner cinq boutons sur la ligne du titre débordait et cachait les
  // structures (retour dev 2026-09-03).
  const items = statementOptions(scope, structures).map(option => ({ ...option,
    run: () => onDownload(option.entity, option.structure),
  }));
  const single = items.length === 1;
  const generating = !!busy;

  const trigger = (
    <button
      ref={anchorRef}
      type="button"
      onClick={() => (single ? items[0].run() : setOpen((v) => !v))}
      disabled={generating}
      title={single ? `Télécharger l'${items[0].label.toLowerCase()} (PDF)` : "Télécharger un état de compte (PDF)"}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        height: 26, padding: '0 10px',
        background: '#fff', color: N.text,
        border: `1px solid ${N.border}`, borderRadius: 6,
        fontSize: 12, fontWeight: 500,
        cursor: generating ? 'wait' : 'pointer',
        fontFamily: 'inherit', whiteSpace: 'nowrap',
        boxShadow: '0 1px 2px rgba(15,15,15,0.04)',
        opacity: generating ? 0.6 : 1,
        transition: 'background 0.12s, opacity 0.15s',
      }}
      onMouseEnter={(e) => { if (!generating) e.currentTarget.style.background = N.sideBg; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
    >
      <motion.span
        animate={generating ? { y: [0, 2, 0] } : { y: 0 }}
        transition={generating ? { duration: 0.7, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}
        style={{ display: 'inline-flex' }}
      >
        <Download size={12} strokeWidth={2} />
      </motion.span>
      {generating ? 'Génération…' : (single ? "Télécharger l'état de compte" : 'Télécharger')}
      {!single && !generating && <ChevronDown size={12} style={{ color: N.textFaint }} />}
    </button>
  );

  if (single) return trigger;
  return (
    <>
      {trigger}
      <PortalDropdown open={open} anchorRef={anchorRef} onClose={() => setOpen(false)} align="right" minWidth={240}
        maxHeight="min(420px, calc(100vh - 16px))" panelStyle={{ maxWidth: 'calc(100vw - 16px)' }}>
        <div style={{ padding: 4 }}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              onClick={() => { setOpen(false); it.run(); }}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1,
                width: '100%', textAlign: 'left', border: 'none', background: 'transparent',
                borderRadius: 6, padding: '7px 10px', cursor: 'pointer', fontFamily: 'inherit',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = N.sideBg; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 500, color: N.text }}>{it.label}</span>
              {it.hint && <span style={{ fontSize: 11, color: N.textFaint }}>{it.hint}</span>}
            </button>
          ))}
        </div>
      </PortalDropdown>
    </>
  );
}

// Montant qui défile jusqu'à sa valeur, puis de l'ancienne à la nouvelle quand on passe d'un client à l'autre.
function Amount({ value }) {
  const shown = useCountUp(Number(value) || 0, { duration: 700 });
  return formatEUR(shown);
}

// ── 4 tuiles KPI (Total contrat / Encaissé / Restant dû / Retard à date) ────
// Distinction métier à respecter (dev 2026-08-25) :
//   « Restant dû »   = tout ce que le contrat doit encore rapporter, mois à
//                      VENIR inclus (total − encaissé).
//   « Retard à date » = ce qui est en retard AUJOURD'HUI, soit le retard du
//                      mois courant + les créances antérieures.
// `overdueCurrent` / `overdueCum` arrivent scope-aware du parent.
// `readOnly` (rôles en lecture seule) : le lien de remboursement reste visible, désactivé.
function KpiTiles({ kpis, overdueCurrent = 0, overdueCum = 0, credit = 0, loading, onRefund, readOnly = false }) {
  const surplus = kpis.restant < 0 ? -kpis.restant : 0;
  const overdueToDate = overdueCurrent + overdueCum;
  // Trop-perçu reporté (backend `credit_*`) : un solde créditeur n'est pas
  // un retard. Sans retard, il PREND LA PLACE de la valeur de la tuile (en
  // vert) pour rendre l'action visible ; avec un retard (possible entre
  // entités en vision Globale), le retard reste la valeur principale et le
  // crédit passe en sous-ligne.
  // Le trop-perçu du MOIS EN COURS ne passe pas par `credit_*`, qui ne
  // reprend que le cumul des mois antérieurs. Sur un changement de formule
  // rétroactif, la différence du mois courant s'ajoute pourtant à ce qu'on
  // doit au client : la tuile affichait « retard −610,20 » d'un côté et
  // « +406,80 de trop-perçu » de l'autre, deux chiffres pour une seule
  // réalité (vérifié 2026-08-28). On retient le solde réellement dû.
  // `credit` vient du helper partagé (`scopedCredit`) : il porte DÉJÀ le mois
  // en cours et les créances antérieures. La tuile ne refait aucun calcul —
  // c'est la duplication de cette règle qui avait fait diverger le tableau et
  // la fiche (incident n°454, 2026-08-29).
  const creditShown = credit;
  const creditOnly = creditShown > 0 && overdueToDate <= 0;
  const tiles = [
    { label: 'Total contrat', value: kpis.total, color: N.text },
    { label: 'Encaissé', value: kpis.encaisse, color: N.green },
    {
      label: 'Restant dû',
      value: Math.max(0, kpis.restant), // plancher 0 — le trop-perçu est restitué en sous-note
      color: kpis.restant > 0 ? '#c5221f' : N.green,
      notes: [
        surplus > 0 ? { text: `+${formatEUR(surplus)} trop-perçu`, color: N.green } : null,
      ].filter(Boolean),
    },
    {
      label: 'Retard à date',
      value: overdueToDate,
      display: creditOnly ? `Trop-perçu · ${formatEUR(creditShown)}` : null,
      color: creditOnly ? N.green : (overdueToDate > 0 ? '#c5221f' : N.text),
      notes: [
        creditOnly
          ? { text: 'à déduire ou à rembourser', color: N.green, action: onRefund }
          : null,
        // La ventilation des créances antérieures a davantage de sens ici
        // que sous « Restant dû » (déplacée le 2026-08-25).
        !creditOnly && overdueCum > 0
          ? { text: `dont ${formatEUR(overdueCum)} de créances antérieures`, color: '#c5221f' }
          : null,
        // Retard ET crédit coexistent (entités différentes en Globale).
        !creditOnly && creditShown > 0
          ? { text: `+${formatEUR(creditShown)} de trop-perçu`, color: N.green, action: onRefund }
          : null,
      ].filter(Boolean),
    },
  ];
  return (
    <div className="finance-detail-kpis">
      {tiles.map((t, i) => (
        <motion.div
          key={t.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.04 + i * 0.05, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -2, transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] } }}
          className="fd-kpi"
          style={{
            border: `1px solid ${N.borderSft}`,
            borderRadius: 16,
            // padding resserré depuis la 4e tuile : garde ~130px utiles pour
            // les montants à 6 chiffres sans troncature.
            padding: '14px 14px 13px',
            background: '#fff',
            display: 'flex', flexDirection: 'column', gap: 6,
            minWidth: 0,
          }}
        >
          <span style={{
            fontSize: 12.5, fontWeight: 400, color: N.textMuted,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {t.label}
          </span>
          {loading ? (
            <div style={{
              height: 20, width: '70%', background: '#f4f2ee', borderRadius: 4,
              animation: 'tsfPulse 1.4s ease-in-out infinite',
            }} />
          ) : (
            <>
              <span style={{
                // 19 → 17 px avec la 4e tuile : un montant à 6 chiffres
                // (« 264 770,18 € ») tient sans ellipse en colonne étroite.
                // `display` (libellé + montant, ex. trop-perçu) est plus long
                // qu'un montant seul : légèrement réduit et autorisé à passer
                // sur 2 lignes plutôt que d'être tronqué.
                fontSize: t.display ? 13.5 : 20,
                fontWeight: 500, color: t.color,
                fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.015em',
                lineHeight: t.display ? 1.25 : undefined,
                whiteSpace: t.display ? 'normal' : 'nowrap',
                overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {t.display || <Amount value={t.value} />}
              </span>
              {(t.notes || []).map((note, j) => (note.action ? (
                // Le trop-perçu appelle un geste : une fois l'argent rendu, il
                // faut pouvoir l'éteindre. La note devient donc le bouton
                // (retour Ismahane 2026-08-28 : « je n'ai pas la possibilité
                // d'annuler le trop-perçu une fois remboursé »).
                <button
                  key={j}
                  type="button"
                  onClick={note.action}
                  title="Enregistrer le remboursement et solder le trop-perçu"
                  {...(readOnly ? READ_ONLY_PROPS : {})}
                  style={{
                    alignSelf: 'flex-start', border: 'none', background: 'transparent',
                    padding: 0, cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 10.5, fontWeight: 500, color: note.color,
                    textDecoration: 'underline', textUnderlineOffset: 2,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {note.text}
                </button>
              ) : (
                <span key={j} style={{
                  fontSize: 10.5, fontWeight: 500, color: note.color,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {note.text}
                </span>
              )))}
            </>
          )}
        </motion.div>
      ))}
    </div>
  );
}

// ── Remboursement d'un trop-perçu ───────────────────────────────────────────
// Un trop-perçu est de l'argent réellement encaissé. Le rendre ne s'écrit donc
// pas en diminuant l'encaissement — ce serait effacer un mouvement qui a eu
// lieu — mais en enregistrant un ajustement daté qui ramène le solde à zéro.
// L'historique des encaissements reste intact, et le geste est traçable.
function RefundPrompt({ value, onChange, onCancel, onSubmit }) {
  const [busy, setBusy] = useState(false);
  const ok = Number(value.amount) > 0;
  const label = value.entity === 'optilex' ? "Opti'lex" : 'Owner';
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      style={{
        marginTop: 12, padding: '12px 14px', borderRadius: 10,
        border: `1px solid ${N.borderSft}`, background: '#f6fbf8',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}
    >
      <div style={{ fontSize: 12.5, fontWeight: 600, color: N.text }}>
        Enregistrer un remboursement {label}
      </div>
      <div style={{ fontSize: 11.5, color: N.textMuted, lineHeight: 1.5 }}>
        Le solde repart à zéro. Les encaissements déjà saisis ne bougent pas :
        l’argent a bien été reçu, puis rendu — ce sont deux mouvements.
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="number"
          min={0}
          step="0.01"
          value={value.amount}
          onChange={(e) => onChange({ ...value, amount: Number(e.target.value) || 0 })}
          style={{
            width: 110, border: `1px solid ${N.border}`, borderRadius: 6,
            padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit',
            fontWeight: 500, textAlign: 'right', outline: 'none', color: N.text,
          }}
        />
        <span style={{ color: N.textMuted, fontSize: 12 }}>€</span>
        <input
          value={value.reason}
          onChange={(e) => onChange({ ...value, reason: e.target.value })}
          placeholder="Motif (virement du 28/08, geste commercial…)"
          style={{
            flex: '1 1 180px', border: `1px solid ${N.border}`, borderRadius: 6,
            padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit',
            outline: 'none', color: N.text, minWidth: 0,
          }}
        />
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={onCancel}
          style={{
            border: 'none', background: 'transparent', cursor: 'pointer',
            color: N.textMuted, fontSize: 12.5, fontFamily: 'inherit', padding: '6px 8px',
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true);
            try { await onSubmit(value); } finally { setBusy(false); }
          }}
          style={{
            border: 'none', borderRadius: 6, padding: '6px 12px',
            fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit',
            cursor: ok && !busy ? 'pointer' : 'default',
            background: ok && !busy ? N.green : N.sideBg,
            color: ok && !busy ? '#fff' : N.textFaint,
          }}
        >
          {busy ? 'Enregistrement…' : 'Solder le trop-perçu'}
        </button>
      </div>
    </motion.div>
  );
}

// ── Informations contractuelles (liste compacte icône + libellé / valeur) ───
// Groupes d'affichage (présentation seulement, 2026-10-16) : les lignes gardent
// leur ordre et leurs valeurs ; chacune est rangée sous « Identité » ou
// « Contrat » d'après son libellé. Une ligne non listée comme identité va sous
// « Contrat » : aucune ne peut disparaître.
const CONTRACT_GROUPS = [
  { key: 'identity', label: 'Identité' },
  { key: 'contract', label: 'Contrat' },
];
const IDENTITY_ROW_LABELS = new Set(['Client n°', 'Société', 'Secteur', 'Nom du client', 'Personnes du NDA', 'Sales', 'Référente']);

function ContractInfoList({
  client, profile, focusedRow, boardRow, canEdit, canEditMoney, onCopied, readOnly = false,
  canAssignReferent = false,       // la référente ne se change que par la direction finance (dev 10/12/2026)
  clientId, onProfileChanged, onContractChanged, onShowToast, periods = [],
  formulaCheck = null, onContractSaved,
  wide = false,   // fiche en plein écran : la carte se répartit en colonnes (présentation seulement)
  salesNote = null, onOpenSalesNote, // dernier commentaire du sales (Échanges) et son ouverture, sous « Sales »
  onOnboardingRescheduled,           // après un recalage depuis la ligne : la facturation de l'onboarding se relit
  onResponsibleChanged,
}) {
  // Séparation nom du client / société (2026-08-21) : « Nom du client » =
  // la/les personne(s), la société a sa propre ligne. Pas de personne
  // détectée → « Nom du client » = société, pas de ligne Société en doublon.
  const { societeName, representant: repFromSociete } = splitClientIdentity(client);
  const personne = client?.representative_name || repFromSociete;
  // Édition champ par champ (dev 17/11/2026, « comme dans le board ») : un crayon (ou un « + ») à côté de chaque champ
  // modifiable ouvre ce champ seulement ; plus de mode « Modifier » qui ouvrait toute la fiche, nom du client compris.
  const [editKey, setEditKey] = useState(null);
  const toggleEdit = useCallback((key) => setEditKey((current) => (current === key ? null : key)), []);
  useEffect(() => { setEditKey(null); }, [clientId]);
  // Fin du contrat modifiable : client au mois, et pas de créance déjà reportée à la fin (elle fixe la date).
  const endEditable = Boolean(profile?.contract_end_slots?.owner && profile.contract_end_slots.optilex
    && (profile.contract_end_manual || profile.contract_end === profile.contract_end_auto));
  // numero_client contient déjà le préfixe « n° » en base (ex. « n°691 »).
  const numeroValue = client?.numero_client
    ? String(client.numero_client).replace(/^n°\s*/i, '')
    : null;

  // Formule = TRANCHE SEULE, éditable (retour dev 2026-08-21) — plus de
  // montant accolé (le prix vit dans les tuiles KPI et le PDF). Snapshot de
  // la period focus prioritaire : l'édition PATCHe `employee_range` sur la
  // period (champ accepté par le backend, historisé automatiquement dans
  // l'audit → visible dans l'historique des actions).
  const range = normalizeEmployeeRange(
    focusedRow?.employee_range || profile?.employee_range || client?.employee_range,
  );
  const rangeLabels = EMPLOYEE_RANGES.reduce((acc, v) => {
    acc[v] = employeeRangeLabel(v); return acc;
  }, {});
  // Une tranche hors grille (saisie ancienne : « 3-4 », « 20+ ») garde son
  // libellé, sinon elle s'affichait nue à côté des autres.
  if (range && !rangeLabels[range]) rangeLabels[range] = employeeRangeLabel(range);

  // Modalité : le rythme de paiement, rien d'autre — Mensuel / Annuel /
  // Trimestriel. Le « N × {montant} » dérivé de `payment_specificity` a été
  // retiré (demande dev 2026-08-25) : cette colonne du classeur est souvent
  // périmée et annonçait des échéanciers que le client n'a jamais eus.
  let modalite = null;
  {
    // Chaîne de fallback (2026-08-21) : mode de la period → mode normalisé
    // du client (backend, MONTHLY/YEARLY/QUARTERLY) → `periodicite` du board
    // (libellés FR, ~27 % des clients — ex. client n°1 Shake'N OUT :
    // « Annuel »). paymentModeLabel canonicalise les deux formats.
    modalite = paymentModeLabel(focusedRow?.payment_mode)
      || paymentModeLabel(client?.payment_mode)
      || paymentModeLabel(boardRow?.periodicite);
  }

  // Formule et modalité commandent toutes deux l'attendu : on demande à
  // quel mois le changement s'applique avant d'écrire (demande dev
  // 2026-08-27). `pending` porte la saisie en attente de ce choix.
  const [pending, setPending] = useState(null);
  // Mois affiché, pour lire la modalité en vigueur ce mois-là sur le calendrier.
  const focusedMonth = String(focusedRow?.period || '').slice(0, 7) || currentPeriod();
  const askEffective = useCallback((field, value, label, entity = null) => {
    setPending({ field, value, label, entity });
  }, []);

  // Calendrier des modalités (dev 2026-09-25) : « mensuel jusqu'à telle
  // date, puis annuel à partir de ce moment-là ». Le serveur dit aussi
  // jusqu'où l'annuel en cours est déjà facturé, pour ne pas le refacturer.
  const [modeSchedule, setModeSchedule] = useState(null);
  const loadModeSchedule = useCallback(() => {
    if (!clientId) return;
    apiClient.get(`/api/v1/finance-periods/client/${clientId}/payment-mode-schedule`)
      .then(setModeSchedule)
      .catch(() => setModeSchedule(null));
  }, [clientId]);
  useEffect(() => { loadModeSchedule(); }, [loadModeSchedule]);
  // La direction applique ; l'équipe finance envoie une demande que la
  // direction valide dans « Validations » (dev 2026-09-25). Même geste,
  // le serveur décide selon le rôle.
  const afterContract = useCallback((res, doneMessage) => {
    if (res?.pending) {
      onShowToast?.(`Demande envoyée à la direction : ${res.label}`, 'success');
      return;
    }
    if (res?.entities) setModeSchedule(res);
    else loadModeSchedule();
    // Une formule ou une modalité recalcule PLUSIEURS mois côté serveur :
    // sans rechargement, « Gérer les attendus » montrait encore les anciens
    // montants (retour dev 2026-09-10 : « changer ne change pas les attendus »).
    onContractChanged?.();
    onContractSaved?.();
    if (doneMessage) onShowToast?.(doneMessage, 'success');
  }, [loadModeSchedule, onContractChanged, onContractSaved, onShowToast]);

  const cancelContractChange = useCallback(async (kind, entryId) => {
    try {
      const res = await apiClient.post(`/api/v1/finance-periods/client/${clientId}/contract/cancel`,
        { kind, entry_id: entryId });
      afterContract(res, 'Changement annulé');
    } catch (e) {
      onShowToast?.(e?.message || 'Annulation impossible', 'error');
    }
  }, [clientId, afterContract, onShowToast]);

  // Deuxième temps (dev 2026-12-02) : le mois choisi, on montre ce qui change mois par mois et, pour un passage
  // en mensuel, la mensualité à saisir ; rien n'est écrit avant « Valider ».
  const [confirmStep, setConfirmStep] = useState(null);
  const applyPending = useCallback((effective, { keepOptilex = null } = {}) => {
    if (!pending) return;
    const { field, value } = pending;
    // Opti'Lex qui suit Owner : le garder à son rythme le date à part (dev 2026-11-23).
    const body = keepOptilex ? { [field]: value, payment_mode_optilex: keepOptilex, effective } : { [field]: value, effective };
    setConfirmStep({ body, pending, effective });
    setPending(null);
  }, [pending]);
  const submitContract = useCallback(async (body) => {
    try {
      const res = await apiClient.post(`/api/v1/finance-periods/client/${clientId}/contract`, body);
      setConfirmStep(null);
      afterContract(res, null);
    } catch (e) {
      onShowToast?.(e?.message || 'Changement impossible', 'error');
    }
  }, [clientId, afterContract, onShowToast]);
  const confirmTitle = useMemo(() => {
    if (!confirmStep) return '';
    const { effective, pending: p } = confirmStep;
    const when = effective === 'current' ? 'dès ce mois-ci'
      : effective === 'next' ? 'à partir du mois prochain'
        : `à partir de ${(formatMonthLabel(effective) || effective).toLowerCase()}`;
    return `Passer à « ${p.label} » ${when}`;
  }, [confirmStep]);

  const [paymentDaySaving, setPaymentDaySaving] = useState(false);

  // Deux rendez-vous d'onboarding (dev 2026-11-10) : celui que la Finance retient pour facturer, et
  // celui de la plateforme, que tient le CSM. La fiche ne montre le second que s'il diffère.
  const platformDiffers = !!profile?.platform_onboarding
    && String(profile.platform_onboarding).slice(0, 10) !== String(profile.rdv_onboarding || '').slice(0, 10);
  // Reprogrammer depuis la ligne (dev 2026-10-29) : le recalage déplace les agendas de l'animateur et
  // de la facturation ; la fiche est relue ensuite. Le bouton suit le rendez-vous de la plateforme.
  const rescheduleButton = (
    <OnboardingRescheduleButton numeroClient={client?.numero_client || profile?.numero_client} boardRow={boardRow}
      readOnly={readOnly} onDone={() => { onProfileChanged?.(); onContractChanged?.(); onOnboardingRescheduled?.(); }} />
  );

  const rows = [
    { Icon: NumeroIcon, label: 'Client n°',            value: numeroValue, mono: true },
      {
        Icon: CompanyIcon,
        label: 'Société',
        copyValue: profile?.company_name || societeName,
        node: (
          <CompanyList
            clientId={clientId}
            principalName={profile?.company_name || societeName}
            principalSiren={profile?.siren}
            principalSirenSource={profile?.siren_source}
            companies={profile?.companies || []}
            editing={editKey === 'societe'}
            canEditSiren={Boolean(editKey === 'societe' && canEditMoney && profile)}
            onChanged={() => { onProfileChanged?.(); onContractChanged?.(); }}
            onShowToast={onShowToast}
            onCopied={onCopied}
          />
        ),
        edit: { key: 'societe', allowed: canEdit, label: 'Modifier les sociétés' },
      },
    // Secteur d'activité du board Owner / Opti'Lex, en lecture : sous « Société », plus dans le tableau.
    { Icon: CompanyIcon, label: 'Secteur',
      value: boardRow?.secteur_activite ? secteurLabel(boardRow.secteur_activite) : undefined,
      node: boardRow?.secteur_activite ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 500, color: N.text }}>
          <SectorIcon secteur={boardRow.secteur_activite} size={17} />
          {secteurLabel(boardRow.secteur_activite)}
        </span>
      ) : undefined },
    {
      Icon: profile?.representatives?.length > 1 ? PeopleIcon : ClientIcon,
      label: profile?.representatives?.length > 1 ? 'Personnes du NDA' : 'Nom du client',
      copyValue: profile?.representatives?.length ? [...profile.representatives.map(ndaPersonLabel), distinctCrmName(profile)].filter(Boolean).join(" / ") : personne || societeName,
      node: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
          {profile?.representatives?.length ? profile.representatives.map((person, index) => (
            <div key={index} style={{ textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.5 }}>
              <span>{ndaPersonLabel(person)}</span>
              {person.role && <span style={{ display: 'block', fontSize: 11, color: N.textFaint }}>{person.role}</span>}
            </div>
          )) : <span>{profile?.crm_name || personne || societeName}</span>}
          {!!profile?.representatives?.length && distinctCrmName(profile) && (
            <span style={{ fontSize: 11.5, color: N.textMuted, whiteSpace: 'normal', textAlign: 'left' }}>
              Fiche commerciale : {distinctCrmName(profile)}
            </span>
          )}
          <RelatedEntityList
            items={profile?.partners || []}
            kind="associe"
            clientId={clientId}
            editing={editKey === 'associes'}
            onChanged={onProfileChanged}
            onShowToast={onShowToast}
          />
        </div>
      ),
      edit: { key: 'associes', allowed: canEdit, add: true, label: 'Ajouter un associé' },
    },
    // Date de signature EFFECTIVE pour la finance : la date d'effet posée par
    // les sales sur le contrat prime (dev 2026-09-18) ; on le dit quand c'est
    // le cas, pour que personne ne cherche pourquoi elle diffère du CRM.
    { Icon: SignatureIcon, label: 'Date de signature',
      value: formatDateLongFR(profile?.date_signature),
      node: profile?.date_signature ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span>{formatDateLongFR(profile.date_signature)}</span>
          {profile.date_signature_source === 'contrat' && (
            <span title="Date d’effet posée par les sales sur le contrat : la finance la prend pour signature (grille, départ, anniversaire)."
              style={{ fontSize: 10.5, color: N.textFaint }}>
              date d’effet du contrat
            </span>
          )}
        </span>
      ) : undefined,
    },
    // Anniversaire de la signature, sauf créances reportées à la fin ou date choisie (direction finance, 23/12/2026).
    // Vider la date rend l'automatique. Un client à l'année renouvelle à son échéance : pas de date à choisir.
    ...(profile?.contract_end ? [{
      Icon: CalendarCheckIcon,
      label: 'Fin du contrat',
      copyValue: formatDateLongFR(profile.contract_end),
      node: (editKey === 'contractEnd' && canEditMoney && endEditable) ? (
        <EditableDate
          value={profile.contract_end}
          onCommit={async (value) => {
            try {
              await apiClient.put(`/api/v1/finance-periods/client/${clientId}/contract-end`, { end: value });
              await onProfileChanged?.();
              onContractChanged?.();
            } catch (e) {
              onShowToast?.(e?.data?.detail || 'Modification de la date impossible', 'error');
              throw e;
            }
          }}
          width="auto"
        />
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ whiteSpace: 'nowrap' }}>{formatDateLongFR(profile.contract_end)}</span>
          {profile.contract_end !== profile.contract_end_auto && (
            <span title={`Sans changement : ${formatDateLongFR(profile.contract_end_auto)}`}
              style={{ fontSize: 10.5, color: N.textFaint }}>
              {profile.contract_end_manual ? 'modifiée' : 'créances reportées'}
            </span>
          )}
        </span>
      ),
      edit: endEditable ? { key: 'contractEnd', allowed: canEditMoney, label: 'Modifier la fin du contrat' } : null,
    }] : []),
    // Sous le sales, son dernier commentaire facturation (dev 17/11/2026) : extrait et date ; un clic ouvre les Échanges dessus.
    { Icon: PersonIcon, label: 'Sales',                value: profile?.sales_name,
      node: salesNote ? (
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, minWidth: 0 }}>
          {profile?.sales_name
            ? <span style={{ fontSize: 13.5, fontWeight: 500, color: N.text }}>{profile.sales_name}</span>
            : <span style={{ color: '#c9c4bc', fontStyle: 'italic', fontSize: 12.5 }}>Vide</span>}
          <LatestSalesComment note={salesNote} onOpen={() => onOpenSalesNote?.(salesNote.id)} />
        </span>
      ) : undefined },
    // La personne de la finance qui suit le dossier (ex-« Responsable » du haut de fiche), avec « désignée par ». Depuis le
    // 10/12/2026, seule la direction finance la change ; les autres la lisent.
    { Icon: PersonIcon, label: 'Référente', copyValue: profile?.responsible_name,
      node: (
        <ResponsibleSelect
          clientId={clientId}
          value={profile}
          canEdit={canEdit && canAssignReferent}
          readOnly={readOnly}
          onChanged={onResponsibleChanged}
          onShowToast={onShowToast}
        />
      ) },
    // RDV d'onboarding : c'est lui qui déclenche la facturation — premier
    // mois facturé, départ de l'engagement 12 mois, et bascule en retard
    // (demande dev 2026-08-26). C'est le rendez-vous RETENU PAR LA FINANCE,
    // posé à la vente : un onboarding de la plateforme tenu plus tard par le
    // CSM ne le déplace pas (dev 2026-11-10) et s'affiche sur sa propre ligne,
    // juste dessous. Servi par /profile ; le payload de liste ne le porte pas.
    {
      Icon: CalendarCheckIcon,
      label: "RDV d'onboarding",
      // Lecture seule quand la date existe (arbitrage dev 2026-08-27 : elle
      // vient de la déclaration de vente). Quand elle MANQUE, la finance peut
      // la saisir (retour dev 2026-09-19) : elle est écrite sur la date de la
      // Finance, plus sur la date manuelle du board, qui appartient au CSM.
      copyValue: formatDateLongFR(profile?.rdv_onboarding),
      node: (editKey === 'onboarding' && canEdit && profile && !profile.rdv_onboarding) ? (
        <EditableDate
          value={null}
          placeholder="Saisir la date"
          onCommit={async (value) => {
            if (!value) return;
            try {
              await apiClient.put(`/api/v1/finance-periods/client/${clientId}/onboarding-date`, { date: value });
              onProfileChanged?.();
              onContractChanged?.();
            } catch (e) {
              onShowToast?.(e?.data?.detail || 'Saisie impossible', 'error');
              throw e;
            }
          }}
          width="auto"
        />
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>{formatDateLongFR(profile?.rdv_onboarding) || <span style={{ color: '#c9c4bc', fontStyle: 'italic', fontSize: 12.5 }}>Vide</span>}</span>
            {platformDiffers && profile?.rdv_onboarding && (
              <span title="Rendez-vous posé à la vente : c’est lui qui fixe le départ de la facturation."
                style={{ fontSize: 10.5, color: N.textFaint }}>
                départ de facturation
              </span>
            )}
          </span>
          {!platformDiffers && rescheduleButton}
        </span>
      ),
      // Saisie seulement quand la date manque ; une date posée vient de la vente.
      edit: profile && !profile.rdv_onboarding ? { key: 'onboarding', allowed: canEdit, add: true, label: 'Saisir le RDV d’onboarding' } : null,
    },
    // Onboarding de la plateforme : le rendez-vous que tient le CSM. Montré
    // seulement quand il diffère du rendez-vous retenu par la Finance (client
    // ancien que le CSM onboarde après coup, ou rendez-vous reprogrammé une
    // fois la facturation commencée). Il ne change aucun attendu.
    ...(platformDiffers ? [{
      Icon: CalendarCheckIcon,
      label: 'Onboarding plateforme (CSM)',
      copyValue: formatDateLongFR(profile.platform_onboarding),
      node: (
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>{formatDateLongFR(profile.platform_onboarding)}</span>
            <span title="Présentation de la plateforme par le CSM. La facturation suit le RDV d’onboarding ci-dessus."
              style={{ fontSize: 10.5, color: N.textFaint }}>
              sans effet sur la facturation
            </span>
          </span>
          {rescheduleButton}
        </span>
      ),
    }] : []),
    // Premier paiement réel, puis jour modifiable par la direction financière.
    {
      Icon: ClockIcon,
      label: 'Date de paiement',
      copyValue: profile?.payment_day_effective ? `le ${profile.payment_day_effective} du mois` : '',
      node: (editKey === 'payday' && canEditMoney) ? (
        <select
          aria-label="Jour de paiement attendu"
          disabled={paymentDaySaving}
          value={profile?.payment_day ? String(profile.payment_day) : ''}
          onChange={async (event) => {
            const day = event.target.value;
            setPaymentDaySaving(true);
            try {
              await apiClient.put(`/api/v1/finance-periods/client/${clientId}/payment-day`, { day: day ? Number(day) : null });
              await onProfileChanged?.();
              onContractChanged?.();
            } catch (error) {
              onShowToast?.(error?.data?.detail || 'Modification du jour impossible', 'error');
            } finally { setPaymentDaySaving(false); }
          }}
          style={{ border: `1px solid ${N.border}`, borderRadius: 6, padding: '6px 8px',
            maxWidth: '100%', fontFamily: 'inherit', color: N.text, background: '#fff' }}
        >
          {PAYMENT_DAY_OPTIONS.map((day) => <option key={day} value={day}>
            {day ? PAYMENT_DAY_LABELS[day] : profile?.payment_day_source === 'last_payment' && profile?.payment_day_effective
              ? `Dernier paiement (le ${profile.payment_day_effective})`
              : 'Automatique : jour du dernier paiement'}
          </option>)}
        </select>
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {profile?.payment_day_effective ? (
            <span style={{ fontSize: 13, fontWeight: 500, color: N.text }}>
              le {profile.payment_day_effective} de chaque mois
            </span>
          ) : (
            <span style={{ color: '#c9c4bc', fontStyle: 'italic', fontSize: 12.5 }} title="Sans jour connu, le mois est dû dès le 1er. Le jour suivra la date du dernier paiement saisi, ou sera fixé à la main.">Dès le 1er, jusqu'au premier paiement</span>
          )}
          {profile?.payment_day_source === 'finance' && (
            <span title={profile.payment_day_by ? `fixé par ${profile.payment_day_by}` : undefined} style={{ fontSize: 10.5, color: N.textFaint }}>
              fixé par la finance
            </span>
          )}
          {profile?.payment_day_source === 'last_payment' && (
            <span style={{ fontSize: 10.5, color: N.textFaint }} title="Le jour du dernier paiement saisi : il suit le client de mois en mois.">dernier paiement réel</span>
          )}
        </span>
      ),
      edit: { key: 'payday', allowed: canEditMoney, label: 'Modifier le jour de paiement' },
    },
    // Formule = tranche seule, datée : POST /client/{id}/contract (la
    // direction applique, l'équipe propose).
    {
      Icon: FormulaIcon,
      label: 'Formule',
      copyValue: employeeRangeLabel(range),
      node: (
        <ModeWithTimeline
          // Formule décidée par la finance, datée : elle prime sur le montant
          // déclaré à la vente à partir de son mois (dev 2026-09-25).
          timeline={(modeSchedule?.formula?.timeline || []).map((f) => ({
            id: f.id, mode: f.employee_band, effective_from: f.effective_from,
          }))}
          labelOf={employeeRangeLabel}
          canEdit={canEdit}
          readOnly={readOnly}
          onCancel={(id) => cancelContractChange('formula', id)}
          notice={formulaCheck ? formulaCheckNotice(formulaCheck) : null}
        >
          <EditableSelect
            value={range}
            options={EMPLOYEE_RANGES}
            optionLabels={rangeLabels}
            onCommit={(v) => askEffective('employee_range', v, employeeRangeLabel(v))}
            // La formule commande le montant facturé : la direction l'applique,
            // l'équipe la propose (demande à valider par la direction).
            disabled={!canEdit}
            chip
            placeholderItalic
            width="auto"
          />
        </ModeWithTimeline>
      ),
    },
    // Modalité éditable (demande dev 2026-08-27) : passer d'annuel à mensuel
    // change le rythme de facturation, donc l'attendu — même traitement que
    // la formule, mois d'effet demandé avant écriture.
    // Une ligne PAR ENTITÉ (dev 2026-09-10) : « il est possible d'être annuel
    // pour Opti'lex et mensuel pour Owner ». Sans rythme Opti'lex propre, la
    // ligne Opti'lex reflète celui d'Owner.
    {
      Icon: CycleIcon,
      label: 'Modalité Owner',
      copyValue: modalite,
      node: (
        <ModeWithTimeline
          timeline={modeSchedule?.entities?.owner?.timeline}
          canEdit={canEdit}
          readOnly={readOnly}
          onCancel={(id) => cancelContractChange('mode', id)}
        >
          <EditableSelect
            value={modeAtMonth(modeSchedule, 'owner', focusedMonth)
              || normalizePaymentMode(focusedRow?.payment_mode || client?.payment_mode)}
            options={PAYMENT_MODES}
            optionLabels={PAYMENT_MODE_LABELS}
            onCommit={(v) => askEffective('payment_mode', v, `Owner ${paymentModeLabel(v)}`, 'owner')}
            disabled={!canEdit}
            chip
            placeholderItalic
            width="auto"
          />
        </ModeWithTimeline>
      ),
    },
    {
      Icon: CycleIcon,
      label: "Modalité Opti'lex",
      copyValue: paymentModeLabel(focusedRow?.payment_mode_optilex || client?.payment_mode_optilex || focusedRow?.payment_mode || client?.payment_mode),
      node: (
        <ModeWithTimeline
          // Un Opti'lex qui suit Owner n'a pas de calendrier propre : ses
          // changements sont ceux d'Owner, affichés (et annulables) une fois.
          timeline={modeSchedule?.follows_owner ? null : modeSchedule?.entities?.optilex?.timeline}
          canEdit={canEdit}
          readOnly={readOnly}
          onCancel={(id) => cancelContractChange('mode', id)}
        >
          <EditableSelect
            value={modeAtMonth(modeSchedule, 'optilex', focusedMonth)
              || normalizePaymentMode(focusedRow?.payment_mode_optilex || client?.payment_mode_optilex || focusedRow?.payment_mode || client?.payment_mode)}
            options={PAYMENT_MODES}
            optionLabels={PAYMENT_MODE_LABELS}
            onCommit={(v) => askEffective('payment_mode_optilex', v, `Opti'lex ${paymentModeLabel(v)}`, 'optilex')}
            disabled={!canEdit}
            chip
            placeholderItalic
            width="auto"
          />
        </ModeWithTimeline>
      ),
    },
  ];

  // Répartition des lignes par groupe. `i` garde l'index d'origine dans `rows`
  // (le décalage d'apparition de chaque ligne n'a donc pas changé).
  const GROUPED = CONTRACT_GROUPS.map((group) => ({
    group,
    items: rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => (IDENTITY_ROW_LABELS.has(r.label) ? 'identity' : 'contract') === group.key),
  }));

  return (
    <div className="fd-identity-card" data-wide={wide ? 'true' : undefined} style={{
      position: 'relative',
    }}>
      {pending && (
        <EffectiveMonthPrompt
          label={pending.label}
          onPick={applyPending}
          onCancel={() => setPending(null)}
          periods={periods}
          // Passage d'un annuel à un autre rythme : on propose la fin de
          // l'année déjà facturée plutôt que de la refacturer.
          coverage={pending.entity && normalizePaymentMode(pending.value) !== 'YEARLY'
            ? modeSchedule?.entities?.[pending.entity]?.annual_coverage || null
            : null}
          optilexMode={optilexKeptMode(modeSchedule, pending.field, normalizePaymentMode(pending.value))}
          newMode={normalizePaymentMode(pending.value)}
        />
      )}
      {confirmStep && (
        <ModeChangeConfirm
          clientId={clientId}
          base={confirmStep.body}
          title={confirmTitle}
          monthly={confirmStep.pending.field !== 'employee_range'
            && normalizePaymentMode(confirmStep.pending.value) === 'MONTHLY'}
          onConfirm={submitContract}
          onBack={() => { setPending(confirmStep.pending); setConfirmStep(null); }}
          onCancel={() => setConfirmStep(null)}
        />
      )}
      {GROUPED.map(({ group, items }) => (
        <div className="fd-group" data-group={group.key} key={group.key}>
        <div className="fd-group-title">{group.label}</div>
        {items.map(({ r, i }) => (
        <motion.div
          key={r.label}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06 + i * 0.03, ease: [0.16, 1, 0.3, 1] }}
          className="fd-prop tsf-copy-wrap"
        >
          <span className="fd-prop-k" title={r.label}>
            <r.Icon className="fd-prop-ic" size={15} strokeWidth={1.7} />
            <span>{r.label}</span>
          </span>
          <span className="fd-prop-v">
            {r.node ? (
              r.node
            ) : r.value ? (
              <span style={{
                fontSize: 13.5, fontWeight: 500, color: N.text,
                fontFamily: r.mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit',
                fontVariantNumeric: 'tabular-nums',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {r.value}
              </span>
            ) : (
              <span style={{ color: '#c9c4bc', fontStyle: 'italic', fontSize: 12.5 }}>Vide</span>
            )}
            {(r.value || r.copyValue) && (
              <CopyButton value={r.copyValue || r.value} onCopied={onCopied} size={12} />
            )}
            {r.edit && (r.edit.allowed || readOnly) && (
              <FieldEditButton active={editKey === r.edit.key} add={r.edit.add} label={r.edit.label} readOnly={readOnly}
                onToggle={() => toggleEdit(r.edit.key)} />
            )}
          </span>
        </motion.div>
        ))}
        </div>
      ))}

      {/* Emails et téléphones, en bas de la fiche (demande dev 2026-08-27) :
          copiables en un clic à tout moment, typés (pro, perso, comptable…)
          et enrichissables. Chaque liste a son crayon (dev 17/11/2026) : il
          ouvre l'ajout et les réglages de cette liste seulement. Composant
          partagé avec le board, donc une seule vérité. */}
      {clientId && (
        <div className="fd-group">
        <div className="fd-group-title">Coordonnées</div>
        <div style={{
          padding: '0 10px 4px',
        }}>
          {CONTACT_FIELDS.map(({ kind, label, inherited, fallback }) => (
            <div key={kind} className="fd-contact-field">
              <ContactList
                clientId={clientId}
                kind={kind}
                contacts={profile?.contacts}
                inheritedValue={inherited ? client?.[inherited] : undefined}
                phoneFallback={fallback ? client?.[fallback] : undefined}
                canEdit={canEdit && editKey === kind}
                onChanged={onProfileChanged}
                onShowToast={onShowToast}
                onCopied={onCopied}
              />
              {(canEdit || readOnly) && (
                <FieldEditButton active={editKey === kind} label={label} readOnly={readOnly} onToggle={() => toggleEdit(kind)} />
              )}
            </div>
          ))}
        </div>
        </div>
      )}
    </div>
  );
}

// Listes de coordonnées de la fiche, chacune avec son crayon ; `inherited` : valeur de la fiche CRM montrée tant que la
// liste est vide.
const CONTACT_FIELDS = [
  { kind: 'email', label: 'Modifier les e-mails', inherited: 'email' },
  { kind: 'phone', label: 'Modifier les téléphones', inherited: 'phone' },
  // Numéros WhatsApp (dev 17/11/2026) : pour les relances de paiement et campagnes à venir ; le raccourci « même
  // numéro » reprend le téléphone de la fiche.
  { kind: 'whatsapp', label: 'Modifier les numéros WhatsApp', fallback: 'phone' },
];

// Crayon d'un champ de la fiche (« + » quand on ajoute) ; une coche le referme. Rôles en lecture seule : visible, désactivé.
function FieldEditButton({ active, add = false, label, readOnly = false, onToggle }) {
  return (
    <button type="button" className="fd-field-edit" data-on={active ? 'true' : undefined} aria-pressed={active}
      onClick={onToggle} title={active ? 'Terminer' : label} aria-label={active ? `Terminer : ${label.toLowerCase()}` : label}
      {...(readOnly ? READ_ONLY_PROPS : {})}>
      {active ? <Check size={13} strokeWidth={2.2} /> : add ? <Plus size={13} strokeWidth={2} /> : <Pencil size={12} strokeWidth={1.9} />}
    </button>
  );
}

// Jour de paiement : '' = automatique (jour du dernier paiement réel), sinon 1 à 31.
const PAYMENT_DAY_OPTIONS = ['', ...Array.from({ length: 31 }, (_, i) => String(i + 1))];
const PAYMENT_DAY_LABELS = Object.fromEntries(
  Array.from({ length: 31 }, (_, i) => [String(i + 1), `le ${i + 1}${i === 0 ? 'er' : ''} du mois`]),
);

// ── État de compte (échéancier) ─────────────────────────────────────────────
const INSTALLMENT_BADGES = {
  regularized: { label: 'Encaissée', bg: '#e2f6ea', fg: '#0b7a4b' },
  paid:     { label: 'Encaissée', bg: '#e2f6ea', fg: '#0b7a4b' },
  partial:  { label: 'Partielle', bg: '#fde9da', fg: '#c2500e' },
  late:     { label: 'En retard', bg: '#fde6e6', fg: '#c5221f' },
  upcoming: { label: 'À venir',   bg: '#fbf5d9', fg: '#7a5a05' },
  paused:   { label: 'En pause',  bg: '#f1eee9', fg: '#6f6a63' },
  deferred: { label: 'Reportée',  bg: '#e4f0fd', fg: '#1b6fd0' },
  free:     { label: 'Offerte',   bg: '#efeafc', fg: '#5b3cc4' },
};

// Échéancier : TOUT l'historique visible d'emblée (retour dev 2026-09-03 —
// « elle n'a pas accès à toute l'antériorité des clients »). Une directrice
// financière qui ouvre une fiche veut la voir en entier, pas six mois et un
// bouton. Le repli ne s'active qu'au-delà de deux ans, là où la liste devient
// réellement encombrante.
// Hauteur du volet d'échéances. Toute l'antériorité reste présente — un
// directeur financier veut pouvoir remonter au premier mois — mais elle défile
// au lieu de pousser le reste de la fiche vers le bas (retour dev 2026-09-03 :
// « pas besoin d'en afficher autant, tu peux faire un scroll »). Environ six
// lignes visibles, la liste s'ouvre sur les mois récents.
const INSTALLMENTS_VIEWPORT = 268;


function InstallmentsList({ installments, loading, focusedRowId, onSelectRow, visible = true }) {
  const scrollRef = React.useRef(null);
  const total = installments.length;

  // Ouvrir sur le MOIS COURANT, en haut du volet : on lit d'abord l'échéance
  // du mois, puis ce qui vient ; l'antériorité encaissée se remonte à la
  // molette (retour dev 2026-09-03). Sans mois courant, sur la première
  // échéance non encaissée ; sinon en bas.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const anchor = el.querySelector('[data-anchor="1"]');
    el.scrollTop = anchor ? Math.max(anchor.offsetTop - el.offsetTop, 0) : el.scrollHeight;
    // `visible` : une liste masquée ne se mesure pas ; elle se recale en revenant sur l'onglet Paiements.
  }, [total, visible]);

  const nowMonth = currentPeriod();
  let anchorIdx = installments.findIndex((inst) => inst.month >= nowMonth);
  if (anchorIdx < 0) anchorIdx = installments.findIndex((inst) => inst.status !== 'paid');

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} style={{
            height: 40, background: '#f4f2ee', borderRadius: 6,
            animation: 'tsfPulse 1.4s ease-in-out infinite', opacity: 1 - i * 0.12,
          }} />
        ))}
      </div>
    );
  }
  if (!installments.length) return <Empty text="Aucune échéance sur la période." />;

  const renderRow = (inst, i, first = false) => {
    const badge = INSTALLMENT_BADGES[inst.status];
    const isActive = focusedRowId === inst.id;
    return (
      <motion.button
        key={inst.id}
        type="button"
        data-anchor={i === anchorIdx ? '1' : undefined}
        onClick={() => onSelectRow?.(inst.id)}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: Math.min(i, 6) * 0.025, ease: [0.4, 0, 0.2, 1] }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, width: '100%',
          padding: '9px 14px',
          border: 'none',
          borderTop: first ? 'none' : `1px solid ${N.borderSft}`,
          background: isActive ? N.sideHover : 'transparent',
          cursor: 'pointer',
          fontFamily: 'inherit', textAlign: 'left',
          transition: 'background 0.12s',
          minWidth: 0,
        }}
        onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = N.sideBg; }}
        onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
      >
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span style={{
            fontSize: 13, fontWeight: 500, color: N.text,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            Échéance {inst.n} · {formatEUR(inst.expected > 0 ? inst.expected : inst.received)}
          </span>
          <span style={{
            fontSize: 11.5, color: N.textMuted,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {installmentSubline(inst)}
          </span>
        </span>
        <span style={{
          padding: '2px 9px', borderRadius: 999,
          background: badge.bg, color: badge.fg,
          fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
        }}>
          {badge.label}
        </span>
      </motion.button>
    );
  };

  return (
    <div style={{
      border: `1px solid ${N.borderSft}`,
      borderRadius: 10,
      overflow: 'hidden',
    }}>
      <div
        ref={scrollRef}
        style={{ maxHeight: INSTALLMENTS_VIEWPORT, overflowY: 'auto' }}
      >
        {installments.map((inst, i) => renderRow(inst, i, i === 0))}
      </div>
      {total > 6 && (
        <div style={{
          padding: '6px 14px', borderTop: `1px solid ${N.borderSft}`,
          background: N.sideBg, fontSize: 11.5, color: N.textMuted,
          textAlign: 'center',
        }}>
          {total} échéances depuis {formatMonthLabel(installments[0].month)}
        </div>
      )}
    </div>
  );
}

// ── Dernière action + historique des actions (vue synthétique) ──────────────
// Demande Ismahane 2026-08-19 : la traçabilité (ex. effectif modifié → les
// attendus changent) doit être visible SANS ouvrir l'accordéon détail.
// Source : GET /finance-periods/client/{id}/audit (toutes périodes). La
// section est absente si l'endpoint ne répond pas ou n'a rien.

// « il y a 2 h », « hier », « il y a 3 j », sinon date longue FR.
function formatRelativeFR(iso) {
  const d = parseDateFR(iso) || (iso ? new Date(iso) : null);
  if (!d || Number.isNaN(d.getTime())) return '—';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'à l\'instant';
  if (diffMin < 60) return `il y a ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `il y a ${h} h`;
  const days = Math.floor(h / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days} j`;
  return formatDateLongFR(iso) || '—';
}

const auditEntryDate = (e) => e.changed_at || e.created_at || null;

// Ligne « Dernière action » SEULE dans la vue synthétique (demande Ismahane) ;
// la liste complète vit dans l'accordéon Détails (ClientAuditList) depuis le
// retour dev 2026-08-21.
// Historique des actions : la plus récente est TOUJOURS visible — c'est celle
// qu'on vient chercher — et les précédentes se déplient d'un bouton (retour
// dev 2026-08-28). Les trois sources (audit des lignes, journal de la fiche,
// états posés au board) sont fondues en une seule frise : pour l'utilisateur
// il n'y a qu'une histoire, pas trois tables.
//
// Chaque action est dite en une phrase (« Ismahane a saisi 450,00 € reçus
// Owner pour août 2026 ») plutôt qu'en « champ : avant → après » — retour dev
// 2026-09-03 : « on ne comprend pas trop quelle était vraiment la dernière
// action ». Les phrases vivent dans actionLabel.js, testées.
function ActionsTimeline({ audit, operations, changes, etatHistory, hideTitle = false }) {
  const [open, setOpen] = useState(false);

  const entries = useMemo(() => {
    // Une opération de la direction résume ses lignes d'audit : on montre la
    // phrase de l'opération, pas chaque champ qu'elle a touché. Annulée, elle
    // reste visible mais barrée, et son annulation est une action à part.
    const fromOps = (operations || []).flatMap((o) => {
      const items = [{ when: o.created_at, who: o.author_name || null, sentence: o.label, reverted: !!o.reverted_at }];
      if (o.reverted_at) {
        items.push({
          when: o.reverted_at, who: o.reverted_by || null,
          sentence: `a annulé l'opération « ${String(o.label || '').replace(/^a /, '')} »`,
        });
      }
      return items;
    });
    const fromAudit = (audit || []).filter((e) => !e.operation_id).map((e) => ({
      when: auditEntryDate(e),
      who: e.changed_by_name || null,
      sentence: describeAction({
        field: e.field_name, from: e.old_value, to: e.new_value, period: e.period || null,
      }),
    }));
    // Le report d'attendu est déjà raconté par son opération.
    const fromChanges = (changes || []).filter((c) => c.field !== 'expected_correction').map((c) => ({
      when: c.changed_at,
      who: c.changed_by || null,
      sentence: describeAction({ field: c.field, from: c.old_value, to: c.new_value }),
    }));
    // États posés au board (résiliation, rétractation, pause…). La date
    // d'effet est portée par la valeur, pas par l'horodatage : « posé le 12,
    // effectif le 30 » sont deux dates différentes, et c'est la seconde qui
    // fait basculer le client.
    const fromEtats = (etatHistory || []).map((h) => ({
      when: h.created_at,
      who: h.created_by_name || h.created_by || null,
      sentence: describeAction({
        field: 'etat', from: null, to: h.etat, effectiveOn: h.etat_date || null,
      }),
    }));
    return [...fromOps, ...fromAudit, ...fromChanges, ...fromEtats].sort((a, b) =>
      String(b.when || '').localeCompare(String(a.when || '')));
  }, [audit, operations, changes, etatHistory]);

  const [last, ...previous] = entries;
  const shown = open ? previous.slice(0, 40) : [];

  return (
    <Section title="Historique des actions" delay={0.14} hideTitle={hideTitle}>
      {entries.length === 0 ? (
        <Empty text="Aucune action enregistrée pour ce client." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* La dernière action, en clair : qui, quoi, quand. */}
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            padding: '11px 14px', borderRadius: 10,
            border: `1px solid ${N.borderSft}`, background: N.sideBg,
          }}>
            <History size={14} style={{ color: N.textFaint, flexShrink: 0, marginTop: 2 }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{
                fontSize: 10.5, fontWeight: 600, color: N.textFaint,
                textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>
                Dernière action · {formatRelativeFR(last.when)}
              </div>
              <div style={{
                fontSize: 13, color: last.reverted ? N.textFaint : N.text, marginTop: 3, lineHeight: 1.5,
                textDecoration: last.reverted ? 'line-through' : 'none',
              }}>
                <strong>{last.who || 'Quelqu’un'}</strong> {last.sentence}.
              </div>
              <div style={{ fontSize: 11, color: N.textFaint, marginTop: 2 }}>
                {formatAuditDate(last.when)}
              </div>
            </div>
          </div>

          {shown.length > 0 && (
            <div style={{
              border: `1px solid ${N.borderSft}`, borderRadius: 10, overflow: 'hidden',
            }}>
              {shown.map((e, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
                  gap: 12, padding: '9px 14px', fontSize: 12, minWidth: 0,
                  borderTop: i === 0 ? 'none' : `1px solid ${N.borderSft}`,
                }}>
                  <span style={{
                    minWidth: 0, color: e.reverted ? N.textFaint : N.text, lineHeight: 1.45,
                    textDecoration: e.reverted ? 'line-through' : 'none',
                  }}>
                    <strong>{e.who || 'Quelqu’un'}</strong> {e.sentence}.
                  </span>
                  <span style={{
                    color: N.textFaint, fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0,
                    marginTop: 1,
                  }}>
                    {formatAuditDate(e.when)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {previous.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              style={{
                alignSelf: 'flex-start', border: 'none', background: 'transparent',
                cursor: 'pointer', padding: '2px 0', fontFamily: 'inherit',
                fontSize: 12, fontWeight: 500, color: N.textMuted,
              }}
            >
              {open ? 'Réduire' : `Voir les ${previous.length} action${previous.length > 1 ? 's' : ''} précédente${previous.length > 1 ? 's' : ''}`}
            </button>
          )}
        </div>
      )}
    </Section>
  );
}


// ── Rendez-vous & juriste référent (vue synthétique) ────────────────────────
// Réplique inline de la modale « Agenda du client » du board Owner/Opti'Lex
// (OptilexBoard.jsx → ClientAgendaModal — non réutilisable telle quelle :
// c'est une modale portalisée plein écran). Mêmes données : RDV standards de
// la row board + RDV juristes et juriste de référence de client-agenda.
// Présentée en lignes de propriétés comme le reste de la fiche (dev 17/11/2026).

function RdvJuristeSection({ boardRow, agenda, onCopied }) {
  // Consolidation identique à ClientAgendaModal (board) : 4 RDV standards de
  // la fiche + RDV juristes, triés du plus récent au plus ancien.
  const items = useMemo(() => {
    if (!boardRow) return [];
    const std = [
      { key: 'onb', label: 'Onboarding Owner', type: 'Owner', date: boardRow.rdv_onboarding_date_manual || boardRow.rdv_onboarding_date, done: boardRow.rdv_onboarding_done },
      { key: 'int', label: "Intégration Opti'Lex", type: "Opti'Lex", date: boardRow.rdv_lancement_date, done: boardRow.rdv_lancement_done },
      { key: 'fis', label: 'Lancement fiscal', type: "Opti'Lex", date: boardRow.rdv_fiscal_date_manual || boardRow.rdv_fiscal_date, done: boardRow.rdv_fiscal_done },
      { key: 'soc', label: 'Lancement social', type: "Opti'Lex", date: boardRow.rdv_social_date_manual || boardRow.rdv_social_date, done: boardRow.rdv_social_done },
    ].filter((x) => x.date).map((x) => ({ ...x, kind: 'standard', when: String(x.date) }));
    const jur = ((agenda && agenda.rdv) || []).map((b, i) => ({
      key: `jur-${b.juriste_email || ''}-${b.slot_start || i}`,
      label: b.summary || `RDV juriste ${b.team || ''}`.trim(),
      juriste: `${b.juriste_name || 'Juriste'}${b.team ? ' · ' + b.team : ''}`,
      cancelled: b.status === 'cancelled',
      kind: 'jurist',
      when: String(b.slot_start),
    }));
    return [...std, ...jur].sort((a, b) => (b.when || '').localeCompare(a.when || ''));
  }, [boardRow, agenda]);
  // Un client suivi depuis un an cumule les RDV juristes : la liste entière
  // n'apprend rien à la finance (retour dev 2026-09-03). On montre ce qui
  // vient et les trois derniers passés ; le reste se déplie.
  const [showAllRdv, setShowAllRdv] = useState(false);

  const ref = agenda?.reference_jurist || null;
  // Email du juriste de référence — nom de champ défensif : la réponse
  // client-agenda expose `juriste_email` sur les RDV ; sur reference_jurist
  // on tolère les deux variantes plausibles.
  const refEmail = ref ? (ref.juriste_email || ref.email || null) : null;

  // Client absent du board ET rien à montrer → section masquée proprement.
  if (!boardRow || (!ref && items.length === 0)) return null;

  // Date + heure Paris ; date seule pour les RDV standards sans heure.
  const whenLabel = (iso) => {
    const s = String(iso || '');
    try {
      const d = new Date(iso);
      const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
      if (!/T\d\d:\d\d/.test(s)) return day;
      const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
      return `${day} · ${time}`;
    } catch {
      return s.slice(0, 10);
    }
  };

  // RDV « à venir » : non annulé, non effectué, jour (Paris) >= aujourd'hui.
  const todayParis = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const isUpcoming = (it) => {
    if (it.cancelled) return false;
    if (it.kind === 'standard' && it.done) return false;
    try {
      return new Date(it.when).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }) >= todayParis;
    } catch {
      return String(it.when).slice(0, 10) >= todayParis;
    }
  };

  // Les RDV à venir en entier (ils sont rares et c'est l'agenda), puis les
  // derniers passés — `items` est trié du plus récent au plus ancien.
  const RECENT_PAST = 3;
  const upcomingItems = items.filter(isUpcoming);
  const pastItems = items.filter((it) => !isUpcoming(it));
  const visibleItems = showAllRdv
    ? items
    : [...upcomingItems, ...pastItems.slice(0, RECENT_PAST)];
  const hiddenRdv = items.length - visibleItems.length;
  const canToggleRdv = pastItems.length > RECENT_PAST;

  // Présentation (dev 17/11/2026, « le même style que le board ») : des lignes de propriétés comme le reste de la
  // fiche (icône, libellé, valeur), plus de cartes encadrées. Mêmes données, même ordre, même « voir plus ».
  const status = (it) => {
    if (it.cancelled) return 'annulé';
    if (it.kind === 'standard') return it.done ? 'effectué' : isUpcoming(it) ? 'à venir' : 'non coché';
    return isUpcoming(it) ? 'à venir' : null;
  };
  return (
    <div className="fd-identity-card">
      <div className="fd-group">
        <div className="fd-group-title">Interlocuteur</div>
        <div className="fd-prop tsf-copy-wrap">
          <span className="fd-prop-k"><Scale className="fd-prop-ic" size={15} strokeWidth={1.7} /><span>Juriste de référence</span></span>
          <span className="fd-prop-v">
            {ref ? (
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 13.5, fontWeight: 500, color: N.text }}>{ref.name}{ref.team ? ` · ${ref.team}` : ''}</span>
                {refEmail && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, maxWidth: '100%' }}>
                    <a href={`mailto:${refEmail}`} style={{ fontSize: 12, color: N.textMuted, textDecoration: 'none',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{refEmail}</a>
                    <CopyButton value={refEmail} onCopied={onCopied} size={11} />
                  </span>
                )}
              </span>
            ) : <span style={{ color: '#c9c4bc', fontStyle: 'italic', fontSize: 12.5 }}>Aucun rendez-vous juriste pour l’instant</span>}
          </span>
        </div>
      </div>
      {visibleItems.length > 0 && (
        <div className="fd-group">
          <div className="fd-group-title">Rendez-vous</div>
          {visibleItems.map((it, i) => {
            const upcoming = isUpcoming(it);
            const tag = status(it);
            return (
              <motion.div key={it.key} className="fd-prop"
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: i * 0.03, ease: [0.4, 0, 0.2, 1] }}>
                <span className="fd-prop-k" title={it.label}>
                  {upcoming
                    ? <CalendarClock className="fd-prop-ic" size={15} strokeWidth={1.7} />
                    : <CalendarCheck2 className="fd-prop-ic" size={15} strokeWidth={1.7} />}
                  <span style={{ textDecoration: it.cancelled ? 'line-through' : 'none' }}>{it.label}</span>
                </span>
                <span className="fd-prop-v">
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 500, color: it.cancelled ? N.textMuted : N.text }}>{whenLabel(it.when)}</span>
                    <span style={{ fontSize: 11, color: N.textFaint }}>
                      {[it.kind === 'jurist' ? (it.juriste || 'Juriste') : it.type, tag].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </span>
              </motion.div>
            );
          })}
          {canToggleRdv && (
            <button type="button" className="fd-link-btn" style={{ marginTop: 4 }} onClick={() => setShowAllRdv((v) => !v)}>
              {showAllRdv ? 'Réduire' : `Voir les ${hiddenRdv} rendez-vous plus ancien${hiddenRdv > 1 ? 's' : ''}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}


// ── Meta row (pills) ────────────────────────────────────────────────────────
// ── Sociétés couvertes / associés ──────────────────────────────────────────
// Un client couvre parfois plusieurs sociétés, et son dossier porte plusieurs
// associés (demande dev 2026-08-27). Rien ne pouvait les stocker : la table
// des sociétés de convention est rattachée au lead, celle des contacts ne
// gère que des emails. Backend : `client_related_entity`, archivage logique.
// ── Sociétés du client : liste ordonnée, principale en tête ─────────────────
// Demande dev 2026-09-18/19 : « structure 1, 2, 3 = société 1, 2, 3 ; pouvoir
// mettre une société en premier, changer l'ordre, tout supprimer » et « qu'on
// repère bien chaque structure avec son SIREN, un SVG, la principale… et que
// l'ajout soit clair ». Chaque société est une carte numérotée (icône, nom,
// SIREN) ; en édition : flèches pour réordonner (la première devient la
// principale), ✕ pour retirer (la suivante prend la place), nom et SIREN
// modifiables en ligne, bouton « Ajouter une société » qui ouvre le formulaire.
const SIREN_FMT = (v) => (v ? String(v).replace(/\D/g, '').replace(/(\d{3})(?=\d)/g, '$1 ') : '');

function BuildingIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16" />
      <path d="M15 9h4a1 1 0 0 1 1 1v11" />
      <path d="M2 21h20" />
      <path d="M8 8h2M8 12h2M8 16h2M12 8h-1M12 12h-1M12 16h-1M17 13h1M17 17h1" />
    </svg>
  );
}

function CompanyList({
  clientId, principalName, principalSiren, principalSirenSource,
  companies, editing, canEditSiren, onChanged, onShowToast, onCopied,
}) {
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSiren, setNewSiren] = useState('');
  const items = useMemo(() => [
    { id: 'principal', name: principalName || '', siren: principalSiren || null, principal: true },
    ...(companies || []).map((c) => ({ id: c.id, name: c.name, siren: c.siren || null, principal: false })),
  ], [principalName, principalSiren, companies]);

  useEffect(() => { if (!editing) { setAdding(false); setNewName(''); setNewSiren(''); } }, [editing]);

  const run = useCallback(async (fn, failMsg) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      onChanged?.();
      return true;
    } catch (e) {
      onShowToast?.(e?.data?.detail || failMsg, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, onChanged, onShowToast]);

  const move = useCallback((index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const order = items.map((it) => it.id);
    [order[index], order[target]] = [order[target], order[index]];
    return run(
      () => apiClient.put(`/api/v1/finance-periods/client/${clientId}/companies/order`, { order }),
      'Réordonnancement impossible',
    );
  }, [items, clientId, run]);

  const remove = useCallback((it) => run(
    () => (it.principal
      ? apiClient.delete(`/api/v1/finance-periods/client/${clientId}/companies/principal`)
      : apiClient.delete(`/api/v1/finance-periods/client/${clientId}/entities/${it.id}`)),
    'Retrait impossible',
  ), [clientId, run]);

  const rename = useCallback((it, value) => run(
    () => (it.principal
      ? apiClient.patch(`/api/v1/finance-periods/client/${clientId}/profile`, { societe: value || '' })
      : apiClient.patch(`/api/v1/finance-periods/client/${clientId}/entities/${it.id}`, { name: value || '' })),
    'Modification impossible',
  ), [clientId, run]);

  const setSiren = useCallback((it, value) => run(
    () => (it.principal
      ? apiClient.patch(`/api/v1/finance-periods/client/${clientId}/profile`, { siren: value || '' })
      : apiClient.patch(`/api/v1/finance-periods/client/${clientId}/entities/${it.id}`, { siren: value || '' })),
    'Modification impossible',
  ), [clientId, run]);

  const add = useCallback(async () => {
    const name = newName.trim();
    if (name.length < 2) return;
    const ok = await run(
      () => apiClient.post(`/api/v1/finance-periods/client/${clientId}/entities`, { kind: 'societe', name, siren: newSiren.trim() || null }),
      'Ajout impossible',
    );
    if (ok) { setNewName(''); setNewSiren(''); setAdding(false); }
  }, [newName, newSiren, clientId, run]);

  const iconBtn = (disabled) => ({
    border: 'none', background: 'transparent', padding: 2, display: 'inline-flex', borderRadius: 4,
    color: disabled ? '#d8d3cb' : N.textFaint, cursor: disabled ? 'default' : 'pointer',
  });
  const inputStyle = { border: `1px solid ${N.border}`, borderRadius: 6, padding: '5px 8px', fontSize: 12.5, fontFamily: 'inherit', outline: 'none', background: '#fff' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch', minWidth: 0, width: '100%' }}>
      <AnimatePresence initial={false}>
        {items.map((it, index) => (
          <motion.div
            key={it.id}
            layout
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '7px 10px', borderRadius: 8,
              border: `1px solid ${it.principal ? '#c9d7cf' : N.border}`,
              background: it.principal ? '#f1f6f3' : N.sideBg,
              minWidth: 0,
            }}
          >
            {/* Numéro de structure + icône : « 1 », « 2 »… la principale en tête */}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, color: it.principal ? '#3e7d5a' : N.textMuted }}>
              <span style={{
                width: 18, height: 18, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 10.5, fontWeight: 600, background: it.principal ? '#3e7d5a' : '#e5e4e0', color: it.principal ? '#fff' : N.textMuted,
              }}>{index + 1}</span>
              <BuildingIcon size={15} />
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {editing ? (
                  <EditableText value={it.name} placeholder="Nom de la société" onCommit={(value) => rename(it, value)} width="auto" />
                ) : (
                  <span style={{ fontWeight: 500, color: N.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={it.name}>{it.name}</span>
                )}
                {it.principal && (
                  <span style={{ fontSize: 10, fontWeight: 600, color: '#3e7d5a', background: '#dcebe2', borderRadius: 4, padding: '1px 6px', letterSpacing: '0.04em', textTransform: 'uppercase', flexShrink: 0 }}>
                    Principale
                  </span>
                )}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: N.textFaint }}>
                <span style={{ letterSpacing: '0.04em', fontWeight: 500, fontSize: 10.5 }}>SIREN</span>
                {(canEditSiren && editing) ? (
                  <EditableText value={it.siren} placeholder="9 chiffres" onCommit={(value) => setSiren(it, value)} width="auto" />
                ) : (
                  <span style={{ color: it.siren ? N.text : N.textFaint, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontStyle: it.siren ? 'normal' : 'italic' }}>
                    {it.siren ? (
                      <HeaderCopy value={it.siren} label="le SIREN" onCopied={onCopied}>{SIREN_FMT(it.siren)}</HeaderCopy>
                    ) : 'non renseigné'}
                  </span>
                )}
                {it.principal && it.siren && principalSirenSource === 'backfill' && <span style={{ fontSize: 10.5 }}>source interne</span>}
              </span>
            </span>
            {editing && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                <span style={{ display: 'inline-flex', flexDirection: 'column' }}>
                  <button type="button" title="Monter" disabled={index === 0 || busy} onClick={() => move(index, -1)} style={iconBtn(index === 0 || busy)}>
                    <ChevronUp size={13} />
                  </button>
                  <button type="button" title="Descendre" disabled={index === items.length - 1 || busy} onClick={() => move(index, 1)} style={iconBtn(index === items.length - 1 || busy)}>
                    <ChevronDown size={13} />
                  </button>
                </span>
                <button
                  type="button"
                  onClick={() => remove(it)}
                  disabled={busy}
                  title={it.principal ? 'Retirer la principale (la suivante prend sa place)' : 'Retirer cette société'}
                  style={iconBtn(busy)}
                >
                  <X size={13} />
                </button>
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
      {editing && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          style={{
            alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6,
            border: `1px dashed ${N.border}`, background: 'transparent', borderRadius: 8,
            padding: '6px 10px', fontSize: 12.5, fontWeight: 500, color: N.textMuted, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          <span style={{ fontSize: 15, lineHeight: 1 }}>+</span> Ajouter une société
        </button>
      )}
      {editing && adding && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 8, border: `1px dashed ${N.border}`, background: '#fff' }}>
          <BuildingIcon size={15} color={N.textFaint} />
          <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(false); }} placeholder="Nom de la société" style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
          <input value={newSiren} onChange={(e) => setNewSiren(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(false); }} placeholder="SIREN (9 chiffres)" style={{ ...inputStyle, width: 130 }} />
          <button type="button" onClick={add} disabled={busy || newName.trim().length < 2} style={{ border: 'none', borderRadius: 6, padding: '6px 10px', fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit', cursor: newName.trim().length < 2 ? 'default' : 'pointer', background: newName.trim().length < 2 ? N.sideBg : N.text, color: newName.trim().length < 2 ? N.textFaint : '#fff' }}>
            Ajouter
          </button>
          <button type="button" onClick={() => setAdding(false)} style={{ border: 'none', background: 'transparent', color: N.textFaint, cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit' }}>Annuler</button>
        </div>
      )}
    </div>
  );
}

function RelatedEntityList({ items, kind, clientId, editing, onChanged, onShowToast }) {
  const [name, setName] = useState('');
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const societe = kind === 'societe';

  const add = useCallback(async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || busy) return;
    setBusy(true);
    try {
      await apiClient.post(`/api/v1/finance-periods/client/${clientId}/entities`, {
        kind,
        name: trimmed,
        ...(societe ? { siren: extra.trim() || null } : { role: extra.trim() || null }),
      });
      setName(''); setExtra('');
      onChanged?.();
    } catch (e) {
      onShowToast?.(e?.data?.detail || "Ajout impossible", 'error');
    } finally {
      setBusy(false);
    }
  }, [name, extra, busy, clientId, kind, societe, onChanged, onShowToast]);

  const remove = useCallback(async (id) => {
    try {
      await apiClient.delete(`/api/v1/finance-periods/client/${clientId}/entities/${id}`);
      onChanged?.();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Retrait impossible', 'error');
    }
  }, [clientId, onChanged, onShowToast]);

  if (!items.length && !editing) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start', maxWidth: '100%' }}>
      {items.map((it) => (
        <span key={it.id} style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          background: N.sideBg, borderRadius: 5, padding: '2px 6px 2px 8px',
          fontSize: 12.5, color: N.text,
        }}>
          {it.name}
          {(it.siren || it.role) && (
            <span style={{ color: N.textFaint }}>· {it.siren || it.role}</span>
          )}
          {editing && (
            <button
              type="button"
              onClick={() => remove(it.id)}
              title="Retirer"
              style={{
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: N.textFaint, display: 'inline-flex', padding: 0,
              }}
            >
              <X size={12} />
            </button>
          )}
        </span>
      ))}
      {editing && (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-start', flexWrap: 'wrap', maxWidth: '100%' }}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') add(); }}
            placeholder={societe ? 'Autre société' : 'Nom de l’associé'}
            style={{
              border: `1px solid ${N.border}`, borderRadius: 5,
              padding: '3px 7px', fontSize: 12.5, width: 140,
              fontFamily: 'inherit', outline: 'none',
            }}
          />
          <input
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') add(); }}
            placeholder={societe ? 'SIREN' : 'Rôle'}
            style={{
              border: `1px solid ${N.border}`, borderRadius: 5,
              padding: '3px 7px', fontSize: 12.5, width: 90,
              fontFamily: 'inherit', outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={add}
            disabled={busy || name.trim().length < 2}
            style={{
              border: 'none', borderRadius: 5, padding: '3px 9px',
              fontSize: 12.5, fontWeight: 500,
              cursor: name.trim().length < 2 ? 'default' : 'pointer',
              background: name.trim().length < 2 ? N.sideBg : N.text,
              color: name.trim().length < 2 ? N.textFaint : '#fff',
            }}
          >
            Ajouter
          </button>
        </div>
      )}
    </div>
  );
}

// ── Mois d'effet d'un changement de formule ou de modalité ─────────────────
// Les deux commandent l'attendu : appliqués au mois en cours, ils réécrivent
// la ligne que la finance est peut-être en train de rapprocher ; appliqués au
// mois suivant, l'historique reste intact. Personne ne peut trancher à notre
// place — d'où la question, posée une fois, au moment de la saisie.
// Choix du mois d'effet d'un changement de formule ou de modalité.
//
// Demande dev 2026-08-28 : « si on change la formule au rabais d'un client il
// faut que ça fasse un trop-perçu par rapport à la date, donc qu'elle puisse
// sélectionner le mois où ça avait pris effet. »
//
// Un effet RÉTROACTIF recalcule l'attendu depuis ce mois-là. Les
// encaissements, eux, ne bougent pas : si le client payait l'ancien tarif, la
// différence devient mécaniquement un trop-perçu, mois par mois. C'est le
// résultat voulu, pas un effet de bord.
// Modalité + ses changements datés : « Annuel · Mensuel dès mars 2027 ».
// Seuls les changements à venir ou passés datés s'affichent ; le rythme
// d'origine est déjà le libellé du sélecteur.
// `readOnly` (rôles en lecture seule) : le « × » d'annulation reste visible, désactivé.
function ModeWithTimeline({ timeline, canEdit, onCancel, children, labelOf = paymentModeLabel, notice = null, readOnly = false }) {
  const dated = (timeline || []).filter((t) => t.effective_from);
  if (!dated.length && !notice) return children;
  const now = currentPeriod();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 5 }}>
      {children}
      {notice && (
        <span style={{
          fontSize: 11.5, lineHeight: 1.4, color: '#a8480f', background: '#fffbeb',
          border: '1px solid #f0e09a', borderRadius: 8, padding: '4px 9px',
          maxWidth: 300, textAlign: 'left',
        }}>
          {notice}
        </span>
      )}
      {dated.map((t) => {
        const month = t.effective_from.slice(0, 7);
        const upcoming = month > now;
        return (
          <span
            key={t.id ?? month}
            title={upcoming
              ? 'Changement programmé : le rythme actuel continue jusque-là.'
              : 'Changement daté, déjà en vigueur.'}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              fontSize: 11.5, lineHeight: 1.3, color: upcoming ? '#1d4ed8' : N.textMuted,
              background: upcoming ? '#eff4ff' : N.sideBg,
              border: `1px solid ${upcoming ? '#d6e2ff' : N.borderSft}`,
              borderRadius: 999, padding: '2px 4px 2px 9px',
            }}
          >
            {labelOf(t.mode)} dès {formatMonthLabel(month).toLowerCase()}
            {(canEdit || readOnly) && t.id != null ? (
              <button
                type="button"
                onClick={() => onCancel?.(t.id)}
                aria-label={`Annuler le passage en ${labelOf(t.mode)}`}
                title="Annuler ce changement : le rythme d’avant se prolonge"
                style={{
                  border: 'none', background: 'transparent', cursor: 'pointer',
                  color: 'inherit', padding: '0 4px', fontSize: 13, lineHeight: 1,
                }}
                {...(readOnly ? READ_ONLY_PROPS : {})}
              >
                ×
              </button>
            ) : <span style={{ width: 4 }} />}
          </span>
        );
      })}
    </div>
  );
}

// « À vérifier » : ce que la finance doit trancher, en une phrase.
function formulaCheckNotice(check) {
  const mode = paymentModeLabel(check.payment_mode)?.toLowerCase() || 'sa modalité';
  const other = check.band_if_other_mode
    ? ` (c'est le prix ${check.payment_mode === 'MONTHLY' ? 'annuel' : 'mensuel'} de la tranche ${employeeRangeLabel(check.band_if_other_mode)})`
    : '';
  const used = check.band_used ? `tranche retenue : ${employeeRangeLabel(check.band_used)}, d'après l'effectif` : 'aucune tranche retenue';
  return `À vérifier : ${formatEUR(check.declared)} déclarés ne correspondent à aucune tranche en ${mode}${other} ; ${used}. Fixez la formule si besoin.`;
}

function EffectiveMonthPrompt({ label, onPick: pick, onCancel, periods = [], coverage = null, optilexMode = null, newMode = null }) {
  const [retro, setRetro] = useState('');
  // Opti'Lex suit Owner : coché, il change avec lui ; décoché, il garde son rythme.
  const [optilexToo, setOptilexToo] = useState(true);
  const onPick = (effective) => pick(effective, { keepOptilex: optilexMode && !optilexToo ? optilexMode : null });
  const [future, setFuture] = useState('');
  const moisProchain = formatMonthLabel(shiftMonth(currentPeriod(), 1));
  const moisCourant = formatMonthLabel(currentPeriod());
  // Mois à venir au-delà du mois prochain : « mensuel jusqu'à telle date,
  // puis annuel » se programme ici (deux ans devant soi).
  const futureMonths = useMemo(
    () => Array.from({ length: 23 }, (_, i) => shiftMonth(currentPeriod(), i + 2)),
    [],
  );
  // L'annuel en cours est facturé jusqu'à `covered_to` : passer au mensuel
  // avant refacturerait des mois déjà réglés.
  const endOfPaidYear = coverage?.next_month ? coverage.next_month.slice(0, 7) : null;
  // Mois réellement facturés au client, du plus récent au plus ancien, et
  // strictement antérieurs au mois courant : on ne propose pas un mois qui
  // n'existe pas sur sa fiche.
  const pastMonths = useMemo(() => {
    const cur = currentPeriod();
    return [...new Set((periods || [])
      .map((p) => String(p.period || '').slice(0, 7))
      .filter((m) => m && m < cur))]
      .sort()
      .reverse();
  }, [periods]);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      style={{
        position: 'absolute', inset: 0, zIndex: 30,
        background: 'rgba(255,255,255,0.96)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 12,
        padding: 20, textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 13, color: N.text, fontWeight: 500 }}>
        Passer à « {label} » à partir de quand ?
      </div>
      <div style={{ fontSize: 12, color: N.textMuted, maxWidth: 320, lineHeight: 1.5 }}>
        Le montant attendu est recalculé à partir du mois choisi, jusqu’au
        dernier mois de la fiche.
      </div>
      {optilexMode && (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: N.text, cursor: 'pointer' }}>
          <input type="checkbox" checked={optilexToo} onChange={(e) => setOptilexToo(e.target.checked)} />
          Opti’lex aussi en {(paymentModeLabel(newMode) || '').toLowerCase()}
        </label>
      )}
      {endOfPaidYear && (
        <div style={{
          fontSize: 12, color: '#a8480f', background: '#fffbeb',
          border: '1px solid #f0e09a', borderRadius: 8,
          padding: '8px 12px', maxWidth: 340, lineHeight: 1.5,
        }}>
          L’annuel facturé en {formatMonthLabel(coverage.billed_month.slice(0, 7)).toLowerCase()}
          {coverage.paid ? ' (réglé)' : ''} couvre jusqu’à {formatMonthLabel(coverage.covered_to.slice(0, 7)).toLowerCase()}.
          Un passage plus tôt facture ces mois une seconde fois.
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {endOfPaidYear && (
          <button
            type="button"
            onClick={() => onPick(endOfPaidYear)}
            style={{
              border: 'none', cursor: 'pointer', borderRadius: 6,
              padding: '7px 14px', fontSize: 12.5, fontWeight: 500,
              background: N.text, color: '#fff',
            }}
          >
            À la fin de l’année payée, {formatMonthLabel(endOfPaidYear).toLowerCase()}
          </button>
        )}
        <button
          type="button"
          onClick={() => onPick('current')}
          style={{
            border: endOfPaidYear ? `1px solid ${N.border}` : 'none',
            cursor: 'pointer', borderRadius: 6,
            padding: '7px 14px', fontSize: 12.5, fontWeight: 500,
            background: endOfPaidYear ? '#fff' : N.text,
            color: endOfPaidYear ? N.text : '#fff',
          }}
        >
          Dès {moisCourant}
        </button>
        <button
          type="button"
          onClick={() => onPick('next')}
          style={{
            border: `1px solid ${N.border}`, cursor: 'pointer', borderRadius: 6,
            padding: '7px 14px', fontSize: 12.5, fontWeight: 500,
            background: '#fff', color: N.text,
          }}
        >
          À partir de {moisProchain}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            border: 'none', cursor: 'pointer', borderRadius: 6,
            padding: '7px 10px', fontSize: 12.5,
            background: 'transparent', color: N.textMuted,
          }}
        >
          Annuler
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
        <select
          value={future}
          onChange={(e) => setFuture(e.target.value)}
          aria-label="Mois d’effet à venir"
          style={{
            border: `1px solid ${N.border}`, borderRadius: 6,
            padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit',
            background: '#fff', color: N.text, outline: 'none',
          }}
        >
          <option value="">Plus tard, choisir un mois…</option>
          {futureMonths.map((m) => (
            <option key={m} value={m}>{formatMonthLabel(m)}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!future}
          onClick={() => onPick(future)}
          style={{
            border: 'none', borderRadius: 6, padding: '7px 12px',
            fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit',
            cursor: future ? 'pointer' : 'default',
            background: future ? N.text : N.sideBg,
            color: future ? '#fff' : N.textFaint,
          }}
        >
          Programmer
        </button>
      </div>

      {/* Effet rétroactif — le cas d'une formule revue à la baisse dont on
          s'aperçoit après coup. L'attendu des mois concernés est recalculé ;
          ce que le client a payé en trop devient un trop-perçu. */}
      {pastMonths.length > 0 && (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7,
          marginTop: 4, paddingTop: 12, borderTop: `1px solid ${N.borderSft}`,
          width: '100%', maxWidth: 360,
        }}>
          <div style={{ fontSize: 11.5, color: N.textMuted, lineHeight: 1.5 }}>
            Effet rétroactif : l’attendu est recalculé depuis le mois choisi.
            Ce que le client a payé en trop devient un trop-perçu.
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
            <select
              value={retro}
              onChange={(e) => setRetro(e.target.value)}
              style={{
                border: `1px solid ${N.border}`, borderRadius: 6,
                padding: '6px 8px', fontSize: 12.5, fontFamily: 'inherit',
                background: '#fff', color: N.text, outline: 'none',
              }}
            >
              <option value="">Choisir un mois passé…</option>
              {pastMonths.map((m) => (
                <option key={m} value={m}>{formatMonthLabel(m)}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!retro}
              onClick={() => onPick(retro)}
              style={{
                border: 'none', borderRadius: 6, padding: '7px 12px',
                fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit',
                cursor: retro ? 'pointer' : 'default',
                background: retro ? '#c2500e' : N.sideBg,
                color: retro ? '#fff' : N.textFaint,
              }}
            >
              Appliquer rétroactivement
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}

// Bandeau réduit à ce qui n'est écrit nulle part ailleurs (arbitrage dev
// 2026-08-27) : le SIREN, et l'échéance du contrat. L'État était en double
// avec l'en-tête juste au-dessus, l'Effectif avec la Formule des
// informations contractuelles, et la Période est déjà celle du tableau.
// « AAAA-MM-JJ » d'une date du board, sans conversion de fuseau (heure-mur :
// un 1er du mois repassé par toISOString glisse au mois précédent).
const isoDay = (s) => {
  const str = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = parseDateFR(str);
  if (!d) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// `readOnly` (rôles en lecture seule) : la pastille « Facturé jusqu'à » reste un bouton, désactivé.
function FactsRow({ stateReview, profile, boardRow, loss = null, promise = false, billingLastMonth = null, onEditBilling = null, readOnly = false }) {
  const items = [];

  // Client récupéré (dev 2026-11-18) : repassé « Signé » après une rétractation ou une résiliation. Tant que la revue
  // du retour attend la Finance, la pastille le dit : la facturation est à rétablir (onglet Paiements).
  const recovered = recoveredInfo(boardRow?.recupere);
  if (recovered) {
    items.push({
      icon: <RecoveredIcon size={12} strokeWidth={1.8} />,
      label: 'Récupéré',
      value: recovered.day ? `le ${recovered.day}` : '',
      title: recovered.title,
      pillBg: recovered.tone.bg, pillFg: recovered.tone.fg,
    });
    if (recovered.toRestore) items.push({
      icon: <CalendarRange size={12} />,
      label: 'Facturation',
      value: 'à rétablir',
      title: 'Le client est de nouveau « Signé » : rétablir sa facturation depuis l’onglet Paiements.',
      pillBg: recovered.tone.bg, pillFg: recovered.tone.fg,
    });
  }

  // Ce que la Finance doit savoir avant d'appeler (dev 2026-11-18) : le no show d'onboarding, ou le nouvel onboarding
  // prévu après lui (règle du board et no show qualifié par le Client Success, voir boardFollow.js).
  const etatShown = boardRow ? displayEtat(boardRow) : null;
  const noShow = noShowInfo(noShowOf(boardRow, undefined, etatShown));
  if (noShow) {
    items.push({
      icon: noShow.kind === 'recale' ? <CalendarClockIcon size={12} strokeWidth={1.8} /> : <NoShowIcon size={12} strokeWidth={1.8} />,
      label: noShow.label,
      value: noShow.value,
      title: noShow.title,
      pillBg: noShow.tone.bg, pillFg: noShow.tone.fg,
    });
  }

  // Sortie de contrat posée au board : elle prime sur le renouvellement —
  // un contrat qui s'arrête ne se renouvelle pas. La date vient de l'état
  // daté du board (`etat_date`), seul endroit où la résiliation est datée.
  const exitEtat = TERMINATED_BOARD_ETATS.has(boardRow?.etat_manuel)
    ? boardRow.etat_manuel
    : null;
  const exitDate = exitEtat ? parseDateFR(boardRow?.etat_date) : null;
  if (exitEtat && exitDate) {
    const meta = ETAT_STYLE[exitEtat] || ETAT_FALLBACK;
    const aVenir = exitDate > new Date();
    items.push({
      icon: <FileSignature size={12} />,
      label: exitEtat,
      value: `${aVenir ? 'le' : 'depuis le'} ${formatDateLongFR(boardRow.etat_date)}`,
      pillBg: meta.bg, pillFg: meta.fg,
    });
    // Jusqu'où le client reste facturé (dev 2026-09-28 : « conserver les
    // montants attendus jusqu'à une date choisie », de façon visible). Une
    // rétractation annule tout depuis la signature : pas de fin à choisir.
    if (exitEtat !== 'Rétractation' && stateReview?.status !== 'pending') {
      const auto = shiftMonth(isoDay(boardRow.etat_date).slice(0, 7), -1);
      const last = billingLastMonth || (stateReview?.billing_stop ? shiftMonth(stateReview.billing_stop.slice(0,7), -1) : stateReview?.revision ? null : auto);
      if (last) items.push({
        icon: <CalendarRange size={12} />,
        label: 'Facturé jusqu’à',
        value: `${formatMonthLabel(last).toLowerCase()}${billingLastMonth ? '' : ' (auto)'}`,
        title: billingLastMonth
          ? 'Fin de facturation choisie par la direction : les attendus restent dus jusqu’à ce mois inclus'
          : 'Règle automatique : le mois de la date d’effet n’est plus facturé',
        onClick: onEditBilling,
      });
    }
  } else if (!exitEtat && profile?.contract_end) {
    // Renouvellement annuel à la date anniversaire : le compte à rebours
    // seul, la date exacte en survol ; la couleur ne s'allume qu'à
    // l'approche (90 j orange, 30 j rouge — seuils du board).
    const d = profile.contract_days_left;
    const proche = d != null && d <= 90;
    const urgent = d != null && d <= 30;
    items.push({
      icon: <FileSignature size={12} />,
      label: 'Renouvellement',
      value: d != null ? `J-${d}` : formatDateLongFR(profile.contract_end),
      title: formatDateLongFR(profile.contract_end),
      pillBg: urgent ? N.redBg : (proche ? '#fbf1c2' : undefined),
      pillFg: urgent ? N.red : (proche ? '#7a5a05' : undefined),
    });
  }
  // Perte : le client est là, mais il n'attend plus rien. Visible de TOUS —
  // sans elle, un attendu à zéro passerait pour une donnée manquante.
  if (loss) {
    items.push({
      icon: <TriangleAlert size={12} />,
      label: 'Perte',
      value: formatEUR(loss.amount_owner + loss.amount_optilex_ttc),
      title: [
        (loss.future_owner + loss.future_optilex_ttc) > 0
          ? `attendu futur annulé ${formatEUR(loss.future_owner + loss.future_optilex_ttc)}`
          : null,
        loss.declared_by_name ? `déclarée par ${loss.declared_by_name}` : null,
        loss.reason || null,
      ].filter(Boolean).join(' · '),
      pillBg: N.redBg, pillFg: N.red,
    });
  }
  // Promesse de règlement posée : le client s'est engagé à payer.
  if (promise) {
    items.push({
      icon: <Handshake size={12} />,
      label: 'Promesse',
      value: 'de règlement',
      pillBg: '#fde9da', pillFg: '#c2500e',
    });
  }
  if (!items.length) return null;

  return (
    <>
      {items.map((it, idx) => {
        // Une pastille qui se règle (fin de facturation) est un bouton.
        const Tag = it.onClick ? 'button' : 'div';
        return (
        <Tag key={idx} type={it.onClick ? 'button' : undefined} onClick={it.onClick || undefined}
          className={it.onClick ? 'tsf-icon-btn' : undefined}
          title={it.onClick ? `${it.title || ''} · cliquer pour modifier` : (it.title || undefined)}
          {...(it.onClick && readOnly ? READ_ONLY_PROPS : {})} style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '4px 10px',
          borderRadius: 7,
          background: it.pillBg || 'transparent',
          color: it.pillFg || N.textMuted,
          fontSize: 12.5,
          border: it.pillBg ? 'none' : `1px solid ${N.borderSft}`,
          fontWeight: 500,
          fontFamily: 'inherit',
          cursor: it.onClick ? 'pointer' : 'default',
        }}>
          <span style={{ display: 'inline-flex', color: it.pillFg || N.textFaint }}>
            {it.icon}
          </span>
          <span style={{ color: it.pillFg || N.textMuted }}>{it.label}</span>
          <span style={{
            color: it.pillFg || N.text, fontWeight: 500,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            maxWidth: 180,
          }}>
            {it.value}
          </span>
          {it.onClick && <Pencil size={11} style={{ color: N.textFaint, flexShrink: 0 }} />}
        </Tag>
        );
      })}
    </>
  );
}

// ── Les actions de la fiche, au même endroit ────────────────────────────────
// Gérer les attendus (direction), noter/retirer une promesse (équipe),
// sortie client (direction). Le bouton de sortie passe en avant quand elle
// est DUE : fin de relation avec des créances antérieures non soldées.
function ActionsBar({
  canManageMoney, canProposeMoney = false, canEdit, promise, onTogglePromise, onOpenExpected, onOpenFreeMonth, exitDue, onOpenExit, compact = false,
}) {
  const items = [];
  if (canManageMoney || canProposeMoney) {
    items.push({
      key: 'expected', Icon: SlidersHorizontal, label: 'Gérer les attendus', onClick: onOpenExpected,
      title: canManageMoney
        ? 'Modifier, réduire, reporter ou mettre en pause les attendus, corriger un reste dû'
        : 'Proposer une modification des attendus, du reçu ou du reste dû : la direction valide',
    });
    if (onOpenFreeMonth) {
      items.push({
        key: 'free-month', Icon: Gift, label: 'Offrir un mois (parrainage)', onClick: onOpenFreeMonth,
        title: canManageMoney ? 'Une échéance Owner et Opti’Lex à 0 €' : 'Proposer une échéance offerte : la direction valide',
      });
    }
  }
  if (canEdit) {
    items.push({
      key: 'promise', Icon: Handshake,
      label: promise ? 'Retirer la promesse' : 'Noter une promesse',
      onClick: onTogglePromise,
      title: promise ? 'Retirer la promesse de règlement' : 'Le client s’est engagé à régler',
    });
  }
  if (canManageMoney) {
    items.push({
      key: 'exit', Icon: exitDue ? TriangleAlert : LogOut,
      label: exitDue ? 'Sortie client à acter' : 'Sortie client',
      onClick: onOpenExit, warn: exitDue,
      title: exitDue
        ? 'Fin de relation avec des créances antérieures non soldées : à récupérer, ou à passer en perte'
        : 'Acter une résiliation ou une rétractation, ou déclarer une perte',
    });
  }
  if (!items.length) return null;

  return (
    <div style={{ display: 'flex', flexDirection: compact ? 'column' : 'row', flexWrap: 'wrap', gap: 6, alignItems: compact ? 'stretch' : 'center', marginTop: compact ? 0 : 12, marginBottom: compact ? 8 : 28 }}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          onClick={it.onClick}
          title={it.title}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            height: 30, padding: '0 12px', borderRadius: 7,
            border: `1px solid ${it.warn ? '#f8d4ba' : N.border}`,
            background: it.warn ? '#fdf1e6' : '#fff',
            color: it.warn ? '#c2500e' : N.text,
            fontSize: 12.5, fontWeight: it.warn ? 700 : 600,
            fontFamily: 'inherit', cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(15,15,15,0.04)',
            transition: 'background 0.12s, color 0.14s, border-color 0.14s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = it.warn ? '#fdefd6' : N.sideBg; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = it.warn ? '#fdf1e6' : '#fff'; }}
        >
          <it.Icon size={13} strokeWidth={2} style={{ color: it.warn ? '#c2500e' : N.textMuted }} />
          {it.label}
        </button>
      ))}
    </div>
  );
}

// ── Section wrapper ─────────────────────────────────────────────────────────
// `action` (optionnel, phase 4) : nœud rendu à droite du titre — ex. le
// bouton de téléchargement de l'état de compte. Rétro-compatible.
//
// `variant` (présentation, 2026-10-16) : « section » = rendu d'origine (titre de
// 11 px en capitales, marge haute de 28 px) ; « block » = bloc d'une rubrique
// (titre de 14 px avec `Icon` et phrase d'aide `hint`, espacement porté par .fd-stack).
// `hideTitle` : le titre est déjà celui de la section repliable qui contient ce
// bloc (doublon exact) ; le nom reste exposé aux lecteurs d'écran.
function Section({ title, children, delay = 0, action = null, variant = 'section', hideTitle = false, Icon = null, hint = null }) {
  const block = variant === 'block';
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay, ease: [0.16, 1, 0.3, 1] }}
      className={block ? 'fd-block' : undefined}
      style={block ? undefined : { marginTop: 28 }}
      aria-label={hideTitle ? title : undefined}
    >
      {(!hideTitle || action) && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 10, margin: block ? '0 0 10px' : '0 0 12px',
        }}>
          {!hideTitle && (block ? (
            <div style={{ minWidth: 0 }}>
              <h3 className="fd-block-title">{Icon && <Icon size={15} strokeWidth={1.8} />}{title}</h3>
              {hint && <p className="fd-block-hint">{hint}</p>}
            </div>
          ) : (
            <h2 style={{
              fontSize: 10.5, fontWeight: 500, color: N.textFaint,
              margin: 0,
              textTransform: 'uppercase', letterSpacing: '0.09em',
            }}>
              {title}
            </h2>
          ))}
          {action}
        </div>
      )}
      {children}
    </motion.section>
  );
}

function formatAuditDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

// ── Empty state ─────────────────────────────────────────────────────────────
function Empty({ text = 'Aucune donnée disponible.' }) {
  return (
    <div style={{
      padding: '20px 14px',
      background: N.sideBg,
      borderRadius: 6,
      color: N.textMuted,
      fontSize: 13,
      textAlign: 'center',
    }}>
      {text}
    </div>
  );
}
