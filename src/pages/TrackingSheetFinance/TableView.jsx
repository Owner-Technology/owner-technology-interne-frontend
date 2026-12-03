// TableView.jsx — virtualized Notion-style table for the Tracking Finance page.
//
// 2026-05-08 (v8) : refonte 3e passe aux 19 colonnes spécifiées par le dev.
// ─────────────────────────────────────────────────────────────────────────
// VOCABULAIRE FINANCE — SACRÉ. Les labels viennent de `COLUMN_LABELS` dans
// constants.js, qui est la source de vérité. Toute modification = casser le
// workflow de l'équipe finance.
//
// 2026-08-18 (phase 2 condensation) : le tableau est piloté par une VISION
// (`scope` : 'owner' | 'optilex' | 'global') choisie dans la top bar.
// Un seul bloc de colonnes montants, dont les champs sous-jacents dépendent
// de l'entité active (cf. SCOPE_FIELDS). En vision Globale les montants sont
// des sommes Owner+Opti'lex, lecture seule (on n'édite pas une somme).
//
// Layout (gauche → droite, ordre figé) :
//   1.  Numéro client                    (read-only, sticky — fond rouge doux
//                                         avec le nom si le client porte des
//                                         créances antérieures ; seul code
//                                         couleur du tableau. Depuis 2026-08-24.)
//   2.  Nom client + entreprise          (read-only, hover → OUVRIR, sticky)
//   3.  Modalités                        (chip N×/M/A + pastilles O/X — cf.
//                                         components/ModalitesCell.jsx, fusion
//                                         des ex-colonnes Mode + Modalité +
//                                         Prélèvement)
//   4.  Montant Attendu                  (read-only EUR, entité active)
//   5.  Montant Récupéré                 (modifiable EUR sauf vision Globale)
//   6.  Retard ... mois précédents       (pill rouge cumul, entité active)
//   7.  Montant récupéré sur créances    (modifiable EUR sauf vision Globale)
//   8.  Check                            (dropdown PSP — absent en Globale)
//   9.  Date paiement                    (date — absente en Globale)
//
// Colonnes retirées : « Retard global » et « Mode » (phase 2) ; « État »
// (2026-08-21 — l'état se consulte/édite dans le DetailPanel uniquement,
// le code couleur du N° client garde le signal visuel dans le tableau).
//
// Notion styling :
//   - Row height 44px (aéré, lisibilité finance team)
//   - Font 14px, padding 12px horizontal
//   - `font-variant-numeric: tabular-nums` sur toutes les cellules numériques
//   - Cellules numériques right-aligned
//   - Border-bottom row 1px solid #f1eee9 (très subtil)
//   - Hover row : background #f7f5f2 sur toute la row (sticky inclus)
//   - Séparateurs verticaux 2px / #c9c4bc entre blocs Owner|Opti'lex
//     (entre cols #10–#11, #15–#16, #17–#18)
//   - "OUVRIR" pill au hover de la cellule Nom (overlay, ne pousse pas)
//   - Pas de row-click générique : seul le bouton OUVRIR ouvre le panel
//
// Mode splitActive (DetailPanel ouvert) :
//   - 5 colonnes essentielles : Numéro / Nom / État / Att. Owner / Att. Opti'lex
//   - + Retard mois courant pour signal rouge

import React, { useMemo, useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { motion } from 'framer-motion';
import {
  GripVertical, Plus, Type, Hash, Calendar, Tag, CircleDot, AlignLeft,
  ArrowUpRight, Edit3, MessageSquare, Check,
  EyeOff, Eye, Columns3, ChevronLeft, ChevronRight, PhoneOff,
} from 'lucide-react';
import {
  ClientIcon, CompanyIcon, CycleIcon, BanknoteIcon, ReceivedIcon, DebtIcon, RecoveredPriorIcon,
  TrendIcon, CardIcon, CalendarIcon,
} from './components/PropertyIcons.jsx';

import {
  PSP_OPTIONS,
  MAX_OWNER_PSP,
  pspList,
  ownerPspPatch,
  PSP_COLORS,
  PSP_FALLBACK,
  COLUMN_LABELS,
  SCOPED_COMMENT_FIELDS,
  SCOPE_FIELDS,
  displayedPayDate,
  stripEntitySuffix,
  parsePaymentSpecCount,
  normalizeSearch,
  matchesClientSearch,
  scopedCredit,
  canEditAmounts,
  canEditContract,
  scopedOverdueCurrent,
  scopedOverdueCum,
  scopedOpeningDebt,
  scopedPaidForMonth,
  advanceNote,
  surplusNote,
  formatEUR,
  formatDateFR,
  splitClientIdentity,
  toNumber,
  PENDING_OPTILEX_LABEL,
} from './constants.js';
import { upcomingExpectedHint } from './upcomingExpected.js';
import { EditableNumber, EditableSelect, EditableDate } from './EditableCell.jsx';
import { receiptEditable, paymentDateEditable, futureReceiptError, lastPaymentDay } from './futureReceipt.js';
import ModalitesCell from './components/ModalitesCell.jsx';
import StructureAmountCell from './components/StructureAmountCell.jsx';
import { CalendarClockIcon, ContractPendingIcon, ExitIcon, NoShowIcon, RecoveredIcon } from './components/FinanceIcons.jsx';
import { recoveredInfo } from './recovered.js';
import { departureOf, noShowInfo, noShowOf } from './boardFollow.js';
// Palette + règles du board Owner/Opti'Lex (imports read-only) : l'état
// teinte en pastel les cellules sticky N°/société (la colonne État dédiée a
// été retirée 2026-08-21, l'édition vit dans le DetailPanel), et la météo
// client s'affiche à côté du nom (MeteoIcon + bandes rouge/orange/vert).
import { displayEtat, ETAT_STYLE, MeteoIcon, METEO_BANDS, meteoBandOf, secteurLabel, SectorIcon } from '../OptilexBoard.jsx';
import CommentPopup from './CommentPopup.jsx';
import apiClient from '../../services/apiClient.js';
import { isReadOnlyViewer, readOnlyProps } from '../../utils/readOnlyRoles.js';

// ── Notion palette (kept in sync with index.jsx N constant) ─────────────
const N = {
  pageBg:    '#ffffff',
  rowHover:  '#faf9f7',     // survol très doux, les filets restent lisibles
  rowActive: '#f4f2ee',
  border:    '#e8e4de',     // filet chaud des captures de référence
  borderSft: '#f1eee9',     // filets des cellules, ceux du tableau des Statistiques
  borderHeavy: '#e8e4de',   // séparateur de blocs : un filet plus marqué, plus une barre
  text:      '#1c1b19',
  textMuted: '#8b867e',
  textFaint: '#a8a39b',
  green:     '#0b7a4b',
  greenBg:   '#d5f0df',
  red:       '#c5221f',
  redBg:     '#fde6e6',
  yellow:    '#a8790a',
  yellowBg:  '#fbf1c2',
};

// ── Row layout constants (3e passe : tableau aéré) ──────────────────────
const ROW_HEIGHT = 50;
const HEADER_HEIGHT = 36; // un libellé par ligne : les colonnes sont à la largeur de leur titre
const CELL_FONT_SIZE = 14;
const CELL_PAD_X = 12;

// ── Column layout ─────────────────────────────────────────────────────────
//
// Format : { w, fullLabel, kind, sticky?, splitVisible?, align, heavyRight? }
//   - fullLabel : libellé métier complet (tooltip + liste colonnes masquées).
//     Colonnes scope-dépendantes : libellé sacré SANS le suffixe d'entité
//     (stripEntitySuffix) — l'entité active est portée par le header de groupe.
//   - kind     : 'text' | 'amount' | 'date' | 'select' | 'state'
//   - sticky   : col épinglée à gauche (ne scrolle pas horizontalement)
//   - splitVisible : visible quand DetailPanel ouvert
//   - heavyRight : borderRight 3px (séparateur de blocs)
//
// Phase 2 (2026-08-18) : les colonnes sont construites par VISION (`scope`).
// Un seul bloc entité (champs Owner OU Opti'lex OU sommes en Globale) au lieu
// des deux blocs historiques. Largeurs resserrées (brief : largeur utile).
//
// Champs backend par vision : `SCOPE_FIELDS` importé de constants.js
// (source unique partagée avec index.jsx et DetailPanel depuis la phase 3).

function buildCols(scope, paymentDatesEditable = false, role = apiClient.getUser()?.role, paymentEntry = true) {
  const isGlobal = scope === 'global';
  // L'équipe finance ne saisit pas les encaissements : ses cellules de
  // montants restent en lecture. Les dates disposent d'une permission
  // séparée, fournie par le serveur sans élargir les droits sur les montants.
  const amounts = canEditAmounts(role) && paymentEntry;
  const contract = canEditContract(role);
  const entityGroup = `entity_${scope}`;
  return {
    numero:   { w: 85,  group: 'identite',  shortLabel: 'N° client',        fullLabel: COLUMN_LABELS.numero,  kind: 'text',   sticky: true,  splitVisible: true,  align: 'center', editable: false, hideKindIcon: true },
    // heavyRight : séparateur du bloc sticky (repris de l'ex-colonne État,
    // retirée 2026-08-21 — état = pill couleur sur le N° + DetailPanel).
    societe:  { icon: ClientIcon, w: 230, group: 'identite',  shortLabel: 'Nom + entreprise', fullLabel: COLUMN_LABELS.societe, kind: 'text',   sticky: true,  splitVisible: true,  align: 'left',   editable: false, heavyRight: true },
    // Secteur d'activité (dev 03/12/2026) : celui du board Owner / Opti'Lex, en lecture.
    secteur:  { icon: CompanyIcon, w: 190, group: 'identite',  shortLabel: 'Secteur',          fullLabel: COLUMN_LABELS.secteur, kind: 'select', sticky: false, splitVisible: false, align: 'left',   editable: false },
    // Colonne compacte fusionnant Mode + Modalité + Prélèvement (chip icône
    // + mini-pills OW/OL — w 160 pour loger chip 3× + 2 pills à glyphe).
    modalites:       { icon: CycleIcon, w: 160, group: 'modalites',   shortLabel: 'Modalités',          fullLabel: COLUMN_LABELS.modalites,                                kind: 'select', sticky: false, splitVisible: false, align: 'left',   editable: contract, heavyRight: true },
    // ── Bloc entité (Owner / Opti'lex / Global selon la vision) ───────────
    expected:        { icon: BanknoteIcon, w: 110, group: entityGroup,   shortLabel: 'Attendu',            fullLabel: stripEntitySuffix(COLUMN_LABELS.expectedOwner),         kind: 'amount', sticky: false, splitVisible: true,  align: 'right',  editable: false },
    received:        { icon: ReceivedIcon, w: 138, group: entityGroup,   shortLabel: 'Récupéré',           fullLabel: stripEntitySuffix(COLUMN_LABELS.receivedOwner),         kind: 'amount', sticky: false, splitVisible: false, align: 'center', editable: !isGlobal && amounts },
    overdueCum:      { icon: DebtIcon, w: 140, group: entityGroup,   shortLabel: 'Créance initiale',   fullLabel: stripEntitySuffix(COLUMN_LABELS.overdueOwnerCum),       kind: 'amount', sticky: false, splitVisible: false, align: 'right',  editable: false },
    receivedOverdue: { icon: RecoveredPriorIcon, w: 162, group: entityGroup,   shortLabel: 'Récupéré antérieur', fullLabel: stripEntitySuffix(COLUMN_LABELS.receivedOverdueOwner),  kind: 'amount', sticky: false, splitVisible: false, align: 'center', editable: !isGlobal && amounts },
    // Ce que le client doit VRAIMENT à cet instant : retard du mois +
    // créances antérieures, encaissements du mois déduits. C'est la colonne
    // « Retard de paiement » du classeur, et la seule qui baisse quand on
    // enregistre un paiement (remise en place 2026-08-26 — le « retard
    // global » que le dev avait demandé de déplacer le 2026-08-18).
    overdueToDate:   { icon: TrendIcon, w: 130, group: entityGroup,   shortLabel: 'Retard à date',      fullLabel: COLUMN_LABELS.overdueCurrent,                           kind: 'amount', sticky: false, splitVisible: false, align: 'right',  editable: false },
    // Check / Date paiement : par entité uniquement — pas de somme possible,
    // absentes en vision Globale.
    ...(isGlobal ? {} : {
      psp:           { icon: CardIcon, w: scope === 'owner' ? 170 : 100, group: entityGroup,   shortLabel: 'Check',              fullLabel: stripEntitySuffix(COLUMN_LABELS.pspOwner),              kind: 'select', sticky: false, splitVisible: false, align: 'left',   editable: contract },
      payDate:       { icon: CalendarIcon, w: 110, group: entityGroup,   shortLabel: 'Date paie.',         fullLabel: stripEntitySuffix(COLUMN_LABELS.payDateOwner),          kind: 'date',   sticky: false, splitVisible: false, align: 'center', editable: amounts || paymentDatesEditable },
    }),
  };
}

// Group headers metadata — palette Notion light mode authentique
// Option A 2026-05-11 : pas de color band sur cells (cellBg = null partout),
// seul le group header est coloré. Cells restent blanches sauf status overdue.
// Refonte 2026-11-10 : plus de bandeau teinté non plus, l'entité se lit à sa
// pastille de couleur devant le nom du groupe (bleu Owner, pêche Opti'lex, vert Global).
const GROUPS = {
  identite:       { label: '',           cellBg: null, dot: null },
  modalites:      { label: 'Modalités',  cellBg: null, dot: null },
  entity_owner:   { label: 'Owner',      cellBg: null, dot: '#1b6fd0' },
  entity_optilex: { label: "Opti'lex",   cellBg: null, dot: '#c2500e' },
  entity_global:  { label: 'Global',     cellBg: null, dot: '#0b7a4b' },
};

// Référence statique (vision owner = jeu de clés complet) pour les lookups
// hors rendu : sticky keys, labels des colonnes masquées, filtrage localStorage.
const COLS_BASE = buildCols('owner');

// Sticky columns can never be hidden (N° client, Nom + entreprise, Etat).
const STICKY_KEYS = new Set(Object.keys(COLS_BASE).filter((k) => COLS_BASE[k].sticky));

// localStorage key for hidden columns persistence.
const HIDDEN_COLS_LS_KEY = 'tsf-hidden-cols';

// Header type-icon (Notion convention).
// Une icône PAR PROPRIÉTÉ (dev 2026-09-25, référence Notion) ; l'icône du
// type de colonne ne sert plus que de repli.
function HeaderTypeIcon({ kind, Icon = null }) {
  if (Icon) return <Icon size={15} strokeWidth={1.7} style={{ color: N.textMuted, flexShrink: 0 }} />;
  const props = { size: 14, strokeWidth: 1.7, style: { color: N.textMuted, flexShrink: 0 } };
  switch (kind) {
    case 'text':       return <Type {...props} />;
    case 'amount':     return <Hash {...props} />;
    case 'date':       return <Calendar {...props} />;
    case 'select':     return <Tag {...props} />;
    case 'state':      return <CircleDot {...props} />;
    default:           return <AlignLeft {...props} />;
  }
}

const GUTTER = 0; // Retiré 2026-05-11 : drag handle pas branché, créait un espace inutile à gauche de N°

// ── Util : compute derived col config based on splitActive + scope ─────────
function useColumnConfig(splitActive, scope, paymentDatesEditable, role, paymentEntry = true) {
  return useMemo(() => {
    const colsForScope = buildCols(scope, paymentDatesEditable, role, paymentEntry);
    const allScopeKeys = Object.keys(colsForScope);
    const keys = splitActive
      ? allScopeKeys.filter((k) => colsForScope[k].splitVisible)
      : allScopeKeys;
    const cols = keys.reduce((acc, k) => { acc[k] = colsForScope[k]; return acc; }, {});
    const stickyKeys = keys.filter((k) => cols[k].sticky);
    const stickyLefts = stickyKeys.reduce((acc, k, i) => {
      acc[k] = i === 0 ? 0 : acc[stickyKeys[i - 1]] + cols[stickyKeys[i - 1]].w;
      return acc;
    }, {});
    const totalWidth = keys.reduce((acc, k) => acc + cols[k].w, 0);
    return { keys, cols, stickyKeys, stickyLefts, totalWidth };
  }, [splitActive, scope, paymentDatesEditable, role, paymentEntry]);
}

// ── Header (Notion-style label band) ──────────────────────────────────────
// Compute contiguous group segments from ordered keys.
// Split when group changes OR when sticky-ness changes within a group, so
// that sticky cols get a sticky segment header (mask scroll behind them).
function computeGroupSegments(keys, cols) {
  const segments = [];
  for (const k of keys) {
    const g = cols[k].group;
    const sticky = cols[k].sticky;
    const last = segments[segments.length - 1];
    if (last && last.group === g && last.sticky === sticky) {
      last.keys.push(k);
      last.width += cols[k].w;
    } else {
      segments.push({ group: g, keys: [k], width: cols[k].w, sticky });
    }
  }
  // Compute stickyLeft for sticky segments (cumulative)
  let stickyLeftCursor = 0;
  for (const seg of segments) {
    if (seg.sticky) {
      seg.stickyLeft = stickyLeftCursor;
      stickyLeftCursor += seg.width;
    }
  }
  return segments;
}

const GROUP_HEADER_HEIGHT = 22;

function getHiddenBetween(allKeys, visibleKeys, hiddenCols) {
  if (!hiddenCols?.size) return {};
  const result = {};
  for (let i = 0; i < visibleKeys.length; i++) {
    const curIdx = allKeys.indexOf(visibleKeys[i]);
    const nextIdx = i < visibleKeys.length - 1 ? allKeys.indexOf(visibleKeys[i + 1]) : allKeys.length;
    const between = [];
    for (let j = curIdx + 1; j < nextIdx; j++) {
      if (hiddenCols.has(allKeys[j])) between.push(allKeys[j]);
    }
    if (between.length > 0) result[visibleKeys[i]] = between;
  }
  return result;
}

function Header({ keys, cols, stickyLefts, hiddenCols, onHideCol, onShowCol, allKeys, collapsingCol }) {
  const segments = computeGroupSegments(keys, cols);
  const hiddenBetween = useMemo(() => getHiddenBetween(allKeys || keys, keys, hiddenCols), [allKeys, keys, hiddenCols]);

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 20 }}>
      {/* Row 1 — Group headers (Owner / Opti'lex / etc.) */}
      <div style={{
        display: 'flex',
        height: GROUP_HEADER_HEIGHT,
        background: N.pageBg,
      }}>
        {/* Gutter */}
        <div style={{
          width: GUTTER, flex: `0 0 ${GUTTER}px`,
          position: 'sticky', left: 0, zIndex: 4,
          background: N.pageBg,
        }} />
        {segments.map((seg, i) => {
          const g = GROUPS[seg.group];
          // Un groupe d'une seule colonne qui porte déjà son nom ne se répète pas au-dessus d'elle.
          const only = seg.keys.length === 1 ? cols[seg.keys[0]] : null;
          const groupLabel = only && (only.shortLabel || only.fullLabel) === g.label ? '' : g.label;
          const isLast = i === segments.length - 1;
          const lastCol = cols[seg.keys[seg.keys.length - 1]];
          // Border 2px si la dernière col du segment a heavyRight (alignement
          // avec les borders verticales des cells en-dessous), sinon 1px subtil.
          // Pas de border sur le dernier segment.
          const segBorderRight = isLast
            ? 'none'
            : lastCol.heavyRight
              ? `1px solid ${N.borderHeavy}`
              : `1px solid ${N.borderSft}`;
          return (
            <div
              key={`seg-${seg.group}-${i}`}
              style={{
                width: seg.width,
                flex: `0 0 ${seg.width}px`,
                background: N.pageBg,
                color: N.textFaint,
                padding: `0 ${CELL_PAD_X}px`,
                gap: 7,
                fontSize: 10.5,
                fontWeight: 500,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                position: seg.sticky ? 'sticky' : 'relative',
                left: seg.sticky ? GUTTER + seg.stickyLeft : undefined,
                zIndex: seg.sticky ? 5 : 0,
                display: 'flex',
                alignItems: 'flex-end',
                paddingBottom: 2,
                lineHeight: 1,
                userSelect: 'none',
                borderRight: segBorderRight,
              }}
            >
              {g.dot && groupLabel && <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: g.dot, marginBottom: 2, flexShrink: 0 }} />}
              {groupLabel}
            </div>
          );
        })}
      </div>

      {/* Row 2 — Sub-headers (label court par colonne) */}
      <div style={{
        display: 'flex',
        height: HEADER_HEIGHT,
        borderBottom: `1px solid ${N.borderHeavy}`,  // séparateur en-tête / lignes
        background: N.pageBg,
      }}>
        {/* Gutter */}
        <div style={{
          width: GUTTER, flex: `0 0 ${GUTTER}px`,
          position: 'sticky', left: 0, zIndex: 4,
          background: N.pageBg,
        }} />
        {keys.map((k) => {
          const c = cols[k];
          const g = GROUPS[c.group];
          const subHeaderBg = g.cellBg ?? N.pageBg;
          const canHide = !STICKY_KEYS.has(k);
          const isCollapsing = collapsingCol === k;
          const cell = (
            <div
              key={k}
              className="tsf-subheader-cell"
              title={c.fullLabel}
              style={{
                width: isCollapsing ? 0 : c.w,
                flex: isCollapsing ? '0 0 0px' : `0 0 ${c.w}px`,
                opacity: isCollapsing ? 0 : 1,
                overflow: 'hidden',
                transition: 'width 0.32s cubic-bezier(0.32, 0, 0.15, 1), flex 0.32s cubic-bezier(0.32, 0, 0.15, 1), opacity 0.18s ease-out, padding 0.32s cubic-bezier(0.32, 0, 0.15, 1)',
                padding: `0 ${CELL_PAD_X}px`,
                fontSize: 12.5,
                fontWeight: 500,
                color: N.text,
                position: c.sticky ? 'sticky' : 'relative',
                left: c.sticky ? GUTTER + stickyLefts[k] : undefined,
                background: subHeaderBg,
                zIndex: c.sticky ? 4 : 2,
                display: 'flex',
                alignItems: 'center',
                // Chaque titre part du même retrait à gauche de sa colonne, quel que soit le calage des
                // valeurs dessous : la ligne garde un rythme régulier. Seul le N°, sans icône, reste centré.
                justifyContent: c.hideKindIcon && c.align === 'center' ? 'center' : 'flex-start',
                gap: 6,
                borderRight: c.heavyRight
                  ? `1px solid ${N.borderHeavy}`
                  : `1px solid ${N.borderSft}`,
                userSelect: 'none',
              }}
            >
              {!c.hideKindIcon && <HeaderTypeIcon kind={c.kind} Icon={c.icon} />}
              {!c.headerIconOnly && (
                <span style={{
                  // Une seule ligne : les colonnes sont taillées pour leur titre, les points de
                  // suspension ne servent que de filet (le titre complet reste en infobulle).
                  minWidth: 0,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.3,
                }}>
                  {c.shortLabel || c.fullLabel}
                </span>
              )}
              {/* Hide column button — invisible by default, appears on hover */}
              {canHide && (
                <button
                  type="button"
                  className="tsf-hide-col-btn"
                  title={`Masquer "${c.shortLabel || c.fullLabel}"`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onHideCol?.(k);
                  }}
                  style={{
                    position: 'absolute',
                    top: (HEADER_HEIGHT - 22) / 2,
                    right: 4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 22,
                    height: 22,
                    padding: 0,
                    border: 'none',
                    borderRadius: 6,
                    // Fond plein et halo : le bouton recouvre proprement la fin d'un titre long.
                    background: subHeaderBg,
                    boxShadow: `-8px 0 8px ${subHeaderBg}`,
                    color: N.textFaint,
                    cursor: 'pointer',
                    transition: 'opacity 0.15s, background 0.12s',
                    zIndex: 5,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#efece7'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = subHeaderBg; }}
                >
                  <EyeOff size={12} strokeWidth={2} />
                </button>
              )}
            </div>
          );

          return cell;
        })}
      </div>
    </div>
  );
}

// ── Hidden columns bar (above table, dropdown to re-show) ──────────────────
function HiddenColsBar({ hiddenCols, onShowCol, onShowAll }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const count = hiddenCols.size;

  return (
    <div ref={ref} style={{
      display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
      padding: '5px 12px', background: N.pageBg, borderBottom: `1px solid ${N.borderSft}`,
      position: 'sticky', top: 0, zIndex: 21, gap: 8,
    }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          height: 28, padding: '0 14px',
          background: open ? '#c9e0fa' : '#e4f0fd', color: '#1b6fd0',
          border: '1px solid #bdd8ef', borderRadius: 6,
          fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
          fontFamily: 'inherit', whiteSpace: 'nowrap',
          transition: 'background 0.15s',
        }}
      >
        <Eye size={14} strokeWidth={1.8} />
        <span>{count} colonne{count > 1 ? 's' : ''} masquée{count > 1 ? 's' : ''}</span>
      </button>
      <button
        type="button"
        onClick={onShowAll}
        style={{
          height: 28, padding: '0 10px',
          background: 'transparent', color: N.textMuted,
          border: `1px solid ${N.border}`, borderRadius: 6,
          fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
          transition: 'background 0.12s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#f4f2ee'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
      >
        Tout réafficher
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', right: 12,
          marginTop: 2, minWidth: 220, background: '#fff',
          border: `1px solid ${N.border}`, borderRadius: 8,
          boxShadow: '0 8px 24px rgba(15,15,15,0.12), 0 2px 6px rgba(15,15,15,0.06)',
          padding: '6px 0', zIndex: 100,
        }}>
          <div style={{ padding: '6px 14px 4px', fontSize: 11, fontWeight: 600, color: N.textFaint, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Colonnes masquées
          </div>
          {[...hiddenCols].map((colKey) => {
            const colDef = COLS_BASE[colKey];
            if (!colDef) return null;
            const label = colDef.shortLabel || colDef.fullLabel || colKey;
            const groupLabel = GROUPS[colDef.group]?.label;
            return (
              <button
                key={colKey}
                type="button"
                onClick={() => { onShowCol(colKey); if (hiddenCols.size <= 1) setOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                  padding: '7px 14px', border: 'none', background: 'transparent',
                  color: N.text, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
                  transition: 'background 0.1s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f4f2ee'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <Eye size={14} strokeWidth={1.8} style={{ color: '#1b6fd0', flexShrink: 0 }} />
                <span style={{ flex: 1 }}>{label}</span>
                {groupLabel && <span style={{ fontSize: 11, color: N.textFaint }}>{groupLabel}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Créances antérieures : seul signal couleur de la zone finances ──────────
// Brief dev 2026-08-24 : plus de teinte de ligne (retard du mois, 1er paiement
// raté) ni de vert sur les montants récupérés. Seules les créances antérieures
// ressortent, en rouge — c'est ce que la finance doit repérer d'un œil, et le
// rouge ne vaut que s'il est seul. L'état client garde sa teinte pastel sur les
// deux cellules d'identité (N° + nom), zone distincte.
const PRIOR_DEBT_RED = { bg: '#fde6e6', fg: '#c5221f' };
// Fond des deux cellules d'identité d'un client en créances antérieures : un voile, l'étiquette du numéro porte le rouge.
const PRIOR_DEBT_ROW = '#fdf4f3';

// ── Cell wrapper helper ─────────────────────────────────────────────────────
function Cell({
  k, cols, stickyLefts, hover, isActive, children, extraStyle,
  selected, onSelect, commentable, commentCount, onOpenCommentPopup, collapsingCol, onOpen,
}) {
  const c = cols[k];
  const isCollapsing = collapsingCol === k;
  const group = GROUPS[c.group];
  // Hover bg uniforme subtle (demande dev capture #33 : pas de "conteneur"
  // marqué qui apparaît derrière la cell éditable au hover). Le row hover
  // bg subtle suffit comme affordance ; la sélection (outline + point cyan)
  // fait le reste.
  const baseBg = isActive ? N.rowActive : (hover ? N.rowHover : (group?.cellBg ?? N.pageBg));
  return (
    <div
      style={{
        width: isCollapsing ? 0 : c.w,
        flex: isCollapsing ? '0 0 0px' : `0 0 ${c.w}px`,
        padding: isCollapsing ? '4px 0' : `4px ${CELL_PAD_X}px`,
        opacity: isCollapsing ? 0 : 1,
        transition: isCollapsing ? 'width 0.28s cubic-bezier(0.4, 0, 0.2, 1), flex 0.28s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, padding 0.28s cubic-bezier(0.4, 0, 0.2, 1)' : undefined,
        borderRight: c.heavyRight
          ? `1px solid ${N.borderHeavy}`
          : `1px solid ${N.borderSft}`,
        position: c.sticky ? 'sticky' : 'relative',
        left: c.sticky ? GUTTER + stickyLefts[k] : undefined,
        background: baseBg,
        // Cell sélectionnée boostée pour que le point cyan déborde au-dessus
        // de toutes les cells voisines (sticky ou non).
        zIndex: selected ? 50 : (c.sticky ? 10 : 0),
        cursor: c.editable || onOpen ? 'pointer' : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: c.align === 'right'
          ? 'flex-end'
          : c.align === 'center'
            ? 'center'
            : 'flex-start',
        // Deux besoins opposés, donc une seule déclaration conditionnelle :
        // pendant le repli d'une colonne, la cellule tombe à 0 px et son
        // contenu doit être coupé ; le reste du temps il faut laisser
        // déborder le point cyan de la sélection.
        //
        // Les deux étaient déclarés séparément dans le même objet — le second
        // écrasait le premier en silence, et le repli débordait sans que rien
        // ne le signale (relevé 2026-09-03).
        overflow: isCollapsing ? 'hidden' : 'visible',
        fontSize: CELL_FONT_SIZE,
        fontVariantNumeric: c.kind === 'amount' ? 'tabular-nums' : undefined,
        // Outline sélection : appliqué partout (read-only ET éditables).
        // L'EditableNumber/Select interne ne montre plus de focus border native
        // pour éviter le doublé. Style Google Sheets / Notion (capture #32).
        outline: selected ? '2px solid #1b6fd0' : undefined,
        outlineOffset: '-2px',
        ...extraStyle,
      }}
      data-tsf-selectable="1"
      onClick={(e) => {
        // Ne pas trigger select sur le bouton OUVRIR ou autre child interactif
        if (e.target.closest('.tsf-open-btn')) return;
        onSelect?.(k);
        // Cellule qui ouvre la fiche (le nom du client) : un clic n'importe où
        // dedans l'ouvre, sauf quand on vient de sélectionner du texte à copier.
        if (onOpen && !window.getSelection?.()?.toString()) onOpen();
      }}
    >
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'inherit',
        overflow: 'hidden',
        padding: 0,
      }}>
        {children}
      </div>
      {/* Crayon permanent sur cells `amount` éditables (demande dev capture #34) :
          signale visuellement "tu peux saisir un montant ici" sans avoir à
          hover. Disparaît seulement quand la cell est sélectionnée (cadre bleu
          prend le relais). */}
      {c.editable && c.kind === 'amount' && !selected && (
        <Edit3
          size={11}
          strokeWidth={2}
          style={{
            position: 'absolute',
            top: '50%', right: 6,
            transform: 'translateY(-50%)',
            color: N.textFaint,
            opacity: 0.5,
            pointerEvents: 'none',
          }}
        />
      )}
      {/* Bouton commentaire — Notion-style "Ouvrir la discussion" (capture #21).
          Toujours visible si la cell a des commentaires (count > 0).
          Visible au hover/selected si pas encore de commentaires (permet de
          créer le 1er). Style : pill blanche bordée + icône + count. */}
      {commentable && (commentCount > 0 || hover || selected) && (
        <button
          type="button"
          data-tsf-comment-trigger="1"
          title="Ouvrir la discussion"
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenCommentPopup?.(k, rect);
          }}
          style={{
            position: 'absolute',
            top: '50%',
            right: 6,
            transform: 'translateY(-50%)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            height: 22,
            padding: commentCount > 0 ? '0 7px 0 6px' : '0 5px',
            background: '#ffffff',
            color: '#1c1b19',
            border: '1px solid #e3ded6',
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 500,
            cursor: 'pointer',
            lineHeight: 1,
            fontFamily: 'inherit',
            boxShadow: '0 1px 2px rgba(15,15,15,0.06)',
            zIndex: 12,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#f7f5f2'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; }}
        >
          <MessageSquare size={12} strokeWidth={2} style={{ color: N.textMuted }} />
          {commentCount > 0 && (
            <span style={{ fontSize: 11.5, color: N.text, fontWeight: 600 }}>
              {commentCount}
            </span>
          )}
        </button>
      )}
      {/* Point cyan bas-droite quand sélectionné (style Google Sheets).
          Appliqué à toutes les cells (read-only + éditables) pour cohérence
          visuelle (capture #32). */}
      {selected && (
        <span
          style={{
            position: 'absolute',
            right: -4, bottom: -4,
            width: 8, height: 8,
            borderRadius: '50%',
            background: '#1b6fd0',
            border: '1.5px solid #ffffff',
            pointerEvents: 'none',
            zIndex: 999,
          }}
        />
      )}
    </div>
  );
}

// ── Row renderer ────────────────────────────────────────────────────────────
const RowRenderer = React.memo(function RowRenderer({
  row,
  onPatchRow,
  boardRow,           // row du board Owner/Opti'Lex pour ce client (ou null)
  onOpenRow,
  isActive,
  cols,
  keys,
  stickyLefts,
  selectedColKey,
  onSelectCell,
  rowCommentCounts,   // { [colKey]: number } — counts pour cette row, MVP option C
  onOpenCommentPopup, // (colKey, rect) — ouverture popup au niveau TableView
  collapsingCol,
  scope,              // vision active : 'owner' | 'optilex' | 'global'
  onShowToast,        // (msg, type) — retours de la saisie par structure
  amountsEditable,    // encaissements saisissables (rôle de la page Finance)
}) {
  const [hover, setHover] = useState(false);

  const patch = useCallback((field) => (value) => onPatchRow(row.id, { [field]: value }), [row.id, onPatchRow]);

  // Client qui règle pour plusieurs sociétés (« Paye / N sct ») : le récupéré
  // se saisit structure par structure. 44 clients sur 730 — pour tous les
  // autres, la cellule ne change pas d'un pixel.
  // Le nombre de structures vient du serveur (classeur, sociétés déclarées
  // dans la fiche, structures créées) ; la mention « Paye / N sct » reste le
  // repli tant que la liste ne l'expose pas (demande dev 2026-09-18).
  const multiStructure = Math.max(
    row.client?.structure_count || 0,
    parsePaymentSpecCount(row.payment_specificity) || 0,
  ) > 1;

  // Valeurs numériques de l'entité active (sommes Owner+Opti'lex en Globale).
  const isGlobal = scope === 'global';
  const fields = isGlobal ? null : SCOPE_FIELDS[scope];
  const sumOrField = (ownerField, optilexField, scopedField) => (
    isGlobal
      ? (toNumber(row[ownerField]) || 0) + (toNumber(row[optilexField]) || 0)
      : toNumber(row[scopedField])
  );
  const expected         = sumOrField('expected_owner', 'expected_optilex_ttc', fields?.expected);
  const received         = sumOrField('received_owner', 'received_optilex_ttc', fields?.received);
  // guard-ok: noms de champs passés en paramètres à sumOrField, qui applique
  // la règle de vision — pas d'arithmétique dérivée sur place.
  const overdueCum       = scopedOverdueCum(row, scope);
  // Trop-perçu reporté de l'entité active (0 si le backend ne l'expose pas).
  const rowCredit        = scopedCredit(row, scope);
  // Dette réelle à cet instant : retard du mois + créances antérieures. Les
  // deux composantes sont déjà nettes des encaissements du mois, donc ce
  // montant baisse dès qu'un paiement est enregistré.
  const overdueToDate    = scopedOverdueCurrent(row, scope) + scopedOverdueCum(row, scope);
  const recoveredOverdue = sumOrField('received_overdue_owner', 'received_overdue_optilex_ttc', fields?.receivedOverdue);
  // Pas d'encaissement ni de date de paiement sur un mois futur (facturation,
  // 27/11/2026) ; le serveur refuse aussi. Un mois futur déjà saisi s'efface.
  const receiptOpen = receiptEditable(row.period, received);
  const payDateOpen = !!cols.payDate?.editable && !!fields && paymentDateEditable(row.period, row[fields.payDate]);
  const payDateField = fields?.payDate;
  const patchPayDate = useCallback(async (value) => {
    const refused = futureReceiptError({ period: row.period, paidOn: value });
    if (refused) {
      onShowToast?.(refused, 'error');
      throw new Error(refused);
    }
    return onPatchRow(row.id, { [payDateField]: value });
  }, [row.id, row.period, payDateField, onPatchRow, onShowToast]);
  // Trop-perçus imputés par le serveur (dev 2026-11-06) : ce que le mois a
  // reçu pour lui-même, l'avance qui le paie déjà, où part son surplus.
  const paidForMonth     = scopedPaidForMonth(row, scope);
  const advance          = advanceNote(row, scope);
  const surplus          = surplusNote(row, scope);

  // Brief dev 2026-08-24 : le tableau ne porte plus qu'UN signal couleur — le
  // client qui traîne des créances antérieures, en rouge sur ses deux cellules
  // d'identité. L'état client (Signé, résiliation…) n'est plus teinté ici : il
  // se consulte et s'édite dans le panneau détail.
  const hasPriorDebt = overdueCum > 0;

  const rowBg = isActive ? N.rowActive : (hover ? N.rowHover : N.pageBg);

  // Cell wrapper bound to current row state (click → select cell, pas ouvrir row)
  const C = useCallback((k, children, extraStyle, onOpen) => {
    const commentable = !!SCOPED_COMMENT_FIELDS[scope]?.[k];
    const commentCount = commentable ? (rowCommentCounts?.[k] || 0) : 0;
    return (
      <Cell
        k={k}
        cols={cols}
        stickyLefts={stickyLefts}
        hover={hover}
        isActive={isActive}
        selected={selectedColKey === k}
        onSelect={(colKey) => onSelectCell?.(row.id, colKey)}
        commentable={commentable}
        commentCount={commentCount}
        onOpenCommentPopup={(colKey, rect) => onOpenCommentPopup?.(row.id, colKey, rect)}
        collapsingCol={collapsingCol}
        extraStyle={extraStyle}
        onOpen={onOpen}
      >
        {children}
      </Cell>
    );
  }, [cols, stickyLefts, hover, isActive, selectedColKey, onSelectCell, row.id, rowCommentCounts, onOpenCommentPopup, collapsingCol, scope]);

  return (
    <div
      className="tsf-row"
      style={{
        display: 'flex',
        height: ROW_HEIGHT,
        borderBottom: `1px solid ${N.borderSft}`,
        transition: 'background 0.12s',
        background: rowBg,
        // Row boostée au-dessus des autres rows quand une cell est sélectionnée :
        // permet au point cyan débordant (bottom/right -4px) de passer au-dessus
        // des cells de la row d'en-dessous (notamment sticky cell État).
        position: 'relative',
        zIndex: selectedColKey ? 30 : 'auto',
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {/* Gutter : drag handle (icône visible on hover only, mais bg toujours opaque
          pour masquer le scroll horizontal derrière la zone sticky). */}
      <div
        style={{
          width: GUTTER, flex: `0 0 ${GUTTER}px`,
          position: 'sticky', left: 0, zIndex: 10,
          background: rowBg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <span
          title="Réorganiser"
          style={{
            color: N.textFaint, display: 'inline-flex', cursor: 'grab',
            opacity: hover ? 1 : 0,
            transition: 'opacity 0.12s',
          }}
        >
          <GripVertical size={12} />
        </span>
      </div>

      {/* Identité — N° client + Nom : fond rouge doux UNIQUEMENT si le client
          porte des créances antérieures (vision active). Aucun autre code
          couleur ici : c'est le seul repère du tableau. */}
      {keys.includes('numero') && C('numero', (
        <NumeroCell numero={row.client?.numero_client} priorDebt={hasPriorDebt} />
      ), hasPriorDebt ? { background: PRIOR_DEBT_ROW, transition: 'background 0.25s ease' } : undefined)}

      {/* Identité — Nom client + entreprise + météo + bouton OUVRIR au hover.
          Toute la cellule ouvre la fiche, pas seulement le bouton. */}
      {keys.includes('societe') && C('societe', (
        <>
          <SocieteCell row={row} boardRow={boardRow} />
          <button
            type="button"
            className="tsf-open-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenRow?.(row);
            }}
            title="Ouvrir la fiche du client"
            aria-label="Ouvrir la fiche du client"
          >
            <ArrowUpRight size={14} />
          </button>
        </>
      ), hasPriorDebt ? { background: PRIOR_DEBT_ROW, transition: 'background 0.25s ease' } : undefined, () => onOpenRow?.(row))}

      {keys.includes('secteur') && C('secteur', <SecteurCell boardRow={boardRow} />)}

      {/* Modalités — chip N×/M/A + pastilles prélèvement O/X (colonne fusionnée) */}
      {keys.includes('modalites') && C('modalites', (
        <ModalitesCell
          paymentSpecificity={row.payment_specificity}
          structureCount={row.client?.structure_count || 0}
          // Chaîne de fallback (2026-08-21) : mode de la period → mode
          // normalisé du client (backend) → `periodicite` du board (libellés
          // FR « Mensuel/Annuel/Trimestriel », ~27 % des clients) —
          // ModalitesCell canonicalise via normalizePaymentMode.
          paymentMode={row.payment_mode || row.client?.payment_mode || boardRow?.periodicite}
          paymentModeOptilex={row.payment_mode_optilex || row.client?.payment_mode_optilex}
          autoDebit={row.auto_debit}
          onCommitSpec={patch('payment_specificity')}
          onCommitAutoDebit={patch('auto_debit')}
          disabled={!cols.modalites.editable}
        />
      ))}

      {/* ── Bloc entité (Owner / Opti'lex / sommes en Globale) ──────────── */}

      {/* Montant Attendu (dynamique : reste à percevoir) */}
      {keys.includes('expected') && C('expected', (
        <RemainingAmount
          expected={expected}
          paid={paidForMonth}
          advance={advance}
          surplus={surplus}
          onboardingPending={Boolean(row.onboarding_pending)}
          onboardingDate={row.client?.rdv_onboarding}
          upcoming={upcomingExpectedHint(row, scope,
            row.client?.rdv_onboarding ? formatDateFR(row.client.rdv_onboarding) : null)}
        />
      ))}

      {/* Montant Récupéré (vert + pill verte si surplus). Vision entité =
          éditable (écrit le champ de l'entité active) ; Globale = somme
          lecture seule. Le surplus dit où il part, l'avance d'où elle vient :
          la cellule garde l'encaissement saisi, jamais l'avance (dev
          2026-11-06). */}
      {keys.includes('received') && C('received', (
        <AmountWithDelta
          delta={surplus?.amount || 0}
          note={surplus || advance}
          ghost={!received && advance && !(multiStructure && !isGlobal) ? advance.amount : null}
        >
          {isGlobal ? (
            <RecoveredAmount value={received} />
          ) : multiStructure ? (
            // Client qui règle pour plusieurs sociétés : la saisie se fait
            // structure par structure, et le total du mois en découle
            // (demande dev 2026-09-01). Un clic ouvre aussi le détail.
            <StructureAmountCell
              row={row}
              entity={scope}
              value={received}
              expected={expected}
              advance={advance?.amount || 0}
              canEdit={!!fields && amountsEditable && receiptOpen}
              // Le serveur a déjà écrit le total (sync_received) ; ce PATCH
              // ne sert qu'au rafraîchissement optimiste de la ligne. Il est
              // sans effet de bord : une valeur inchangée est ignorée côté
              // service, donc pas de double écriture ni d'audit en double.
              onSaved={(t) => onPatchRow(row.id, { [fields.received]: t })}
              onShowToast={onShowToast}
            />
          ) : (
            <EditableNumber
              value={received}
              disabled={!amountsEditable || !receiptOpen}
              onCommit={patch(fields.received)}
              align="center"
              placeholderItalic
              valueBold
              // La cellule porte le TOTAL reçu du mois : proposer l'attendu
              // vaut aussi bien pour un règlement complet que pour le solde
              // d'un paiement partiel (demande dev 2026-08-26). Une avance
              // déjà imputée n'est plus à encaisser.
              suggestion={Math.max(expected - (advance?.amount || 0), 0)}
              suggestionTitle="Attendu du mois — cliquer pour l'inscrire"
            />


          )}
        </AmountWithDelta>
      ))}

      {/* Retard sur les mois précédents (cumul, entité active). Sans
          créance mais avec un trop-perçu reporté : montant vert négatif. */}
      {keys.includes('overdueCum') && C('overdueCum', (
        <div style={{ textAlign: 'right' }}>
          <AnimatedAmount value={scopedOpeningDebt(row, scope)} style={{ fontWeight: 500, color: N.text }} />
          {scopedOpeningDebt(row, scope) > 0 && overdueCum <= 0 && (
            <div style={{ fontSize: 10, color: '#0b7a4b', marginTop: 2 }}>Réglée</div>
          )}
        </div>
      ))}

      {/* Récupéré sur créances passées — montant seul : le reste dû se lit
          dans « Retard antérieur », juste à gauche (demande dev 2026-08-26). */}
      {keys.includes('receivedOverdue') && C('receivedOverdue', (
        isGlobal ? (
          (recoveredOverdue === null || recoveredOverdue === 0) ? <EmptyCell /> : (
            <AnimatedAmount
              value={recoveredOverdue}
              style={{
                fontSize: CELL_FONT_SIZE,
                fontWeight: 500,
                color: N.text,
                fontVariantNumeric: 'tabular-nums',
              }}
            />
          )
        ) : (
          <EditableNumber
            value={recoveredOverdue}
            disabled={!amountsEditable || !receiptEditable(row.period, recoveredOverdue)}
            onCommit={patch(fields.receivedOverdue)}
            align="center"
            placeholderItalic
            valueBold
            // Même logique sur les arriérés : on propose la créance à solder.
            suggestion={(recoveredOverdue || 0) + overdueCum}
            suggestionTitle="Créances antérieures — cliquer pour solder"
          />
        )
      ))}

      {/* Retard à date — le solde réellement dû, paiements du mois déduits.
          Les deux colonnes qui précèdent sont des colonnes de DÛ (attendu du
          mois, créances passées) : elles ne bougent pas quand un règlement
          arrive, comme « Attendu » ne bouge pas quand « Récupéré » se
          remplit. C'est ici que l'encaissement se voit. */}
      {keys.includes('overdueToDate') && C('overdueToDate', (
        <OverduePill amount={overdueToDate} credit={rowCredit} />
      ))}

      {/* Check PSP (entité active — absent en vision Globale) */}
      {keys.includes('psp') && !isGlobal && C('psp', (
        <EditableSelect
          // Owner : deux PSP au plus sur le même encaissement (27/11/2026).
          {...(scope === 'owner'
            ? { multiple: true, maxValues: MAX_OWNER_PSP, value: pspList(row, 'owner'),
                onCommit: (list) => onPatchRow(row.id, ownerPspPatch(list)) }
            : { value: row[fields.psp], onCommit: patch(fields.psp) })}
          options={PSP_OPTIONS}
          disabled={!cols.psp.editable}
          pillColors={PSP_COLORS}
          pillFallback={PSP_FALLBACK}
          notionSolid
          placeholderItalic
          placeholder="Check"
        />
      ))}

      {/* Date paiement (entité active — absente en vision Globale) */}
      {keys.includes('payDate') && !isGlobal && C('payDate', (
        <EditableDate
          key={payDateOpen ? 'editable' : 'readonly'}
          disabled={!payDateOpen}
          value={displayedPayDate(row, fields).value}
          projected={displayedPayDate(row, fields).projected}
          max={lastPaymentDay()}
          onCommit={patchPayDate}
        />
      ))}
    </div>
  );
});

// ── Ligne « Attente Opti'Lex » ──────────────────────────────────────────────
// Contrat en vol venu du board (Owner signé, Opti'Lex pas encore) : pas de
// numéro client, pas d'attendu, rien à saisir. Même grille que les autres
// lignes, mais aucune cellule éditable, aucun bouton OUVRIR : le flag ambre
// dit ce qui manque, la colonne Modalités dit où en est le contrat.
const PENDING = { fg: '#c2500e', bg: '#fde9da' };
// Flag « Attente Opti'Lex », après le nom : le même pour un contrat sans
// numéro client et pour un client que le board affiche dans cet état.
function PendingFlag() {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
      color: PENDING.fg, background: PENDING.bg, borderRadius: 4, padding: '1px 6px 1px 4px',
      fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      <ContractPendingIcon size={13} strokeWidth={1.8} />
      {PENDING_OPTILEX_LABEL}
    </span>
  );
}
// Vente signée que le commercial n'a pas encore déclarée (dev 2026-11-18) : la fiche existe déjà pour que la
// finance voie l'attendu et confirme les paiements ; il manque la déclaration du commercial.
function UndeclaredSaleFlag() {
  return (
    <span title="Le commercial n'a pas encore déclaré la vente. L'attendu vient du contrat signé et de la réservation de l'onboarding."
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
        color: PENDING.fg, background: PENDING.bg, borderRadius: 4, padding: '1px 6px 1px 4px',
        fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      }}>
      <ContractPendingIcon size={13} strokeWidth={1.8} />
      Vente non déclarée
    </span>
  );
}
// Flag « Récupéré », après le nom (dev 2026-11-18) : pêche tant que la facturation est à rétablir, vert ensuite.
function RecoveredFlag({ recovered }) {
  const info = recoveredInfo(recovered);
  if (!info) return null;
  return (
    <span title={info.title} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
      color: info.tone.fg, background: info.tone.bg, borderRadius: 4, padding: '1px 6px 1px 4px',
      fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      <RecoveredIcon size={13} strokeWidth={1.8} />
      Récupéré
    </span>
  );
}
// Ce que la Finance doit savoir du board avant d'appeler (dev 2026-11-18) : un départ en cours ou acté, à la couleur
// de l'état sur le board, puis le no show d'onboarding ou son recalage. Même dessin que les flags voisins.
function FollowFlag({ icon, label, tone, title }) {
  return (
    <span title={title} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
      color: tone.fg, background: tone.bg, borderRadius: 4, padding: '1px 6px 1px 4px',
      fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {icon}
      {label}
    </span>
  );
}
function BoardFollowFlags({ boardRow }) {
  if (!boardRow) return null;
  const etat = displayEtat(boardRow);
  const departure = departureOf(etat);
  const noShow = noShowInfo(noShowOf(boardRow, undefined, etat));
  return (
    <>
      {departure && <FollowFlag icon={<ExitIcon size={13} strokeWidth={1.8} />} label={departure} tone={ETAT_STYLE[departure]}
        title={`${departure} : état posé sur le board Owner / Opti’Lex`} />}
      {noShow && <FollowFlag icon={noShow.kind === 'recale' ? <CalendarClockIcon size={13} strokeWidth={1.8} /> : <NoShowIcon size={13} strokeWidth={1.8} />}
        label={`${noShow.label} ${noShow.value}`.trim()} tone={noShow.tone} title={noShow.title} />}
    </>
  );
}
const PendingRowRenderer = React.memo(function PendingRowRenderer({ row, cols, keys, stickyLefts, collapsingCol }) {
  const [hover, setHover] = useState(false);
  const c = row.client || {};
  const signedAt = c.owner_signed_at ? formatDateFR(c.owner_signed_at) : null;
  const optilex = c.optilex_status === 'awaiting_owner_signature' ? 'à envoyer'
    : c.optilex_status === 'scheduled' ? 'planifié'
      : c.optilex_status === 'ongoing' ? 'envoyé, en attente de signature' : 'en attente';
  const cell = (k, children) => (
    <Cell
      key={k}
      k={k}
      cols={cols}
      stickyLefts={stickyLefts}
      hover={hover}
      isActive={false}
      selected={false}
      onSelect={() => {}}
      commentable={false}
      commentCount={0}
      onOpenCommentPopup={() => {}}
      collapsingCol={collapsingCol}
    >
      {children}
    </Cell>
  );
  return (
    <div
      className="tsf-row"
      title="Owner signé, contrat Opti’lex pas encore signé : pas de numéro client ni d’attendu pour l’instant."
      style={{
        display: 'flex', height: ROW_HEIGHT, borderBottom: `1px solid ${N.borderSft}`,
        background: hover ? N.rowHover : N.pageBg, transition: 'background 0.12s', position: 'relative',
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div style={{ width: GUTTER, flex: `0 0 ${GUTTER}px`, position: 'sticky', left: 0, zIndex: 10, background: hover ? N.rowHover : N.pageBg }} />
      {keys.map((k) => {
        if (k === 'numero') {
          return cell(k, (
            <span style={{ fontSize: 11, color: N.textFaint, fontStyle: 'italic', whiteSpace: 'nowrap' }}>à venir</span>
          ));
        }
        if (k === 'societe') {
          return cell(k, (
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25, minWidth: 0, maxWidth: '100%', flex: 1 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%' }}>
                <span style={{ fontSize: CELL_FONT_SIZE, fontWeight: 500, color: N.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }} title={c.societe || ''}>
                  {c.societe || <EmptyCell />}
                </span>
                <PendingFlag />
              </span>
              {c.representative_name && (
                <span style={{ fontSize: 12, color: N.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={c.representative_name}>
                  {c.representative_name}
                </span>
              )}
            </div>
          ));
        }
        if (k === 'secteur') return cell(k, <SecteurCell boardRow={row.board} />);
        if (k === 'modalites') {
          return cell(k, (
            <span style={{ fontSize: 11.5, color: N.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {signedAt ? `Owner signé le ${signedAt}` : 'Owner signé'} · Opti’lex {optilex}
            </span>
          ));
        }
        return cell(k, <EmptyCell />);
      })}
    </div>
  );
});

// ── Cell sub-components ─────────────────────────────────────────────────────
// EmptyCell : cellule vide reste vide visuellement (demande dev 2026-05-11
// "on marque pas 'vide', on sait déjà que c'est vide").
function EmptyCell() {
  return null;
}

// NumeroCell — le fond rouge doux est porté par la CELLULE (extraStyle) quand
// le client traîne des créances antérieures ; ici on teinte le numéro et on
// pose le tooltip qui explique la couleur (seule, elle serait illisible pour
// quelqu'un qui découvre la page). Sans créance → rendu neutre.
function NumeroCell({ numero, priorDebt }) {
  if (!numero) return <EmptyCell />;
  return (
    <span
      title={priorDebt ? 'Créances antérieures à recouvrer' : undefined}
      style={{
        display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 7px',
        borderRadius: 7,
        border: `1px solid ${priorDebt ? '#f8cccc' : '#e3ded6'}`,
        background: priorDebt ? PRIOR_DEBT_RED.bg : '#f1eee9',
        color: priorDebt ? PRIOR_DEBT_RED.fg : '#4a4540',
        fontSize: 12,
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        maxWidth: '100%',
        overflow: 'hidden', textOverflow: 'ellipsis',
        transition: 'color 0.25s ease, background 0.25s ease, border-color 0.25s ease',
      }}
    >
      {numero}
    </span>
  );
}

// Secteur d'activité du board (icône et libellé du board), vide s'il n'est pas renseigné.
function SecteurCell({ boardRow }) {
  const secteur = boardRow?.secteur_activite;
  if (!secteur) return <EmptyCell />;
  return (
    <span title={secteurLabel(secteur)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0, maxWidth: '100%', color: N.text, fontSize: 13 }}>
      <span style={{ display: 'inline-flex', flexShrink: 0 }}><SectorIcon secteur={secteur} size={17} /></span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{secteurLabel(secteur)}</span>
    </span>
  );
}

function SocieteCell({ row, boardRow }) {
  // Pattern "Société - Nom Prénom" présent sur ~89% des clients ; pour les
  // ~11% restants (clients récents généralement), `representant` sera null
  // et seul le nom de société est affiché. La logique est centralisée dans
  // `splitSocieteRep` (constants.js).
  const { societeName, representant: repFromSociete } = splitClientIdentity(row.client);
  const representant = row.client?.representative_name || repFromSociete;

  // Météo client (board) : icône MeteoIcon teintée par la bande
  // rouge/orange/vert, en fin de ligne du nom. Pas de score → pas d'icône.
  const meteoScore = boardRow?.meteo_score ?? null;
  const meteoBand = meteoScore != null ? METEO_BANDS[meteoBandOf(meteoScore)] : null;

  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      lineHeight: 1.25, minWidth: 0, maxWidth: '100%',
      flex: 1,
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        minWidth: 0, maxWidth: '100%',
      }}>
        <span style={{
          fontSize: CELL_FONT_SIZE, fontWeight: 500, color: N.text,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          minWidth: 0,
        }}
          title={societeName || ''}
        >
          {societeName || <EmptyCell />}
        </span>
        {row.client?.do_not_call && <span title="Client à ne pas rappeler" role="img" aria-label="Client à ne pas rappeler"
          style={{ display: 'inline-flex', color: '#a8480f', flexShrink: 0 }}><PhoneOff size={14}/></span>}
        {/* Contrat Opti'lex encore en vol (état du board) : même flag que
            les contrats sans numéro client, pour que la vue « Attente
            Opti'Lex » se lise d'un coup d'œil. */}
        {boardRow && displayEtat(boardRow) === PENDING_OPTILEX_LABEL && <PendingFlag />}
        {boardRow?.recupere && <RecoveredFlag recovered={boardRow.recupere} />}
        {row.client?.sale_undeclared && <UndeclaredSaleFlag />}
        {/* Météo client : l'icône seule demandait de connaître le code
            couleur — le mot dit l'état sans effort (demande dev
            2026-08-28). Pastille discrète pour ne pas concurrencer le nom. */}
        {meteoBand && (
          <span
            title={`Météo ${meteoScore}/5 · ${meteoBand.label}`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
              color: meteoBand.color, background: meteoBand.bg,
              borderRadius: 4, padding: '1px 6px 1px 4px',
              fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
            }}
          >
            <MeteoIcon score={meteoScore} size={13} color={meteoBand.color} />
            {meteoBand.label}
          </span>
        )}
      </span>
      {/* Seconde ligne : le contact, puis ce que la Finance doit savoir avant d'appeler (départ, no show) ; sur la
          première ligne, ces flags longs écrasaient le nom de la société. */}
      {(representant || boardRow) && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%' }}>
          {representant && (
            <span style={{
              fontSize: 12, color: N.textMuted,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0,
            }}
              title={representant}
            >
              {representant}
            </span>
          )}
          <BoardFollowFlags boardRow={boardRow} />
        </span>
      )}
    </div>
  );
}

function DateReadOnly({ value }) {
  if (!value) return <EmptyCell />;
  return (
    <span style={{ fontSize: CELL_FONT_SIZE, color: N.text, fontVariantNumeric: 'tabular-nums' }}>
      {formatDateFR(value)}
    </span>
  );
}

function ReadOnlyAmount({ value }) {
  if (value === null || value === undefined || value === 0) {
    return <EmptyCell />;
  }
  return (
    <span style={{ fontSize: CELL_FONT_SIZE, color: N.text, fontVariantNumeric: 'tabular-nums' }}>
      {formatEUR(value)}
    </span>
  );
}

// RemainingAmount — colonne Attendu refonte 2026-05-12 (capture #7).
// Affiche dynamiquement le RESTE à percevoir, pas le tarif initial fixe.
//   received = 0           → expected brut (gris)
//   received < expected    → (expected − received) en ORANGE — manquement
//   received ≥ expected    → check ✓ animé en vert (objectif atteint, surplus
//                            géré côté cell Récupéré via pill verte)
//
// `upcoming` (incident 01/10/2026) : attendu du MOIS SUIVANT quand la
// facturation y démarre, servi par le serveur à partir de la veille ouvrée
// de l'onboarding (cf. upcomingExpected.js). Indication en gris, jamais
// comptée dans le mois affiché.
//
// `paid` (dev 2026-11-06) : ce que le mois a reçu pour lui-même, avance d'un
// trop-perçu antérieur comprise. L'attendu ne bouge pas, il est déjà réglé en
// partie ou en totalité.
function RemainingAmount({ expected, paid, advance = null, surplus = null, onboardingPending = false, onboardingDate = null, upcoming = null }) {
  const exp = Number(expected || 0);
  const remaining = Math.max(exp - Number(paid || 0), 0);
  const upcomingLine = upcoming && (
    <span title={upcoming.title}
      style={{ fontSize: 11, color: N.textMuted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {upcoming.label}
    </span>
  );
  // Règle dev 2026-09-18 : aucun attendu tant que le rendez-vous d'onboarding
  // n'a pas eu lieu. La cellule le dit, sinon un attendu vide se lit comme
  // un oubli (« pourquoi il n'a pas d'attendu ? »).
  if (!exp && (onboardingPending || upcoming)) {
    const when = onboardingDate ? formatDateFR(onboardingDate) : null;
    // Après le rendez-vous, sans date connue, on n'annonce pas un onboarding « à venir ».
    const onboardingText = when ? `onboarding le ${when}` : (onboardingPending ? 'onboarding à venir' : null);
    return (
      <span
        title={upcoming ? upcoming.title : 'Pas d’attendu avant le rendez-vous d’onboarding : c’est lui qui ouvre la facturation.'}
        style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}
      >
        {upcomingLine}
        {onboardingText && <span style={{ fontSize: upcoming ? 10 : 11, color: N.textFaint, fontStyle: 'italic', whiteSpace: 'nowrap' }}>
          {onboardingText}
        </span>}
      </span>
    );
  }
  if (!exp) return <EmptyCell />;
  // Règle dev 2026-09-25 : dès la veille ouvrée de l'onboarding, l'attendu se
  // voit pour préparer le rendez-vous ; il n'est pas encore exigible.
  const upcomingTitle = onboardingPending
    ? ` Onboarding${onboardingDate ? ` le ${formatDateFR(onboardingDate)}` : ' à venir'} : pas encore exigible.`
    : '';
  return (
    <span title={[`Attendu du mois : ${formatEUR(exp)}. Reste : ${formatEUR(remaining)}.`,
      advance?.title, surplus?.title].filter(Boolean).join(' ') + upcomingTitle}
      style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
      <span style={{ fontSize: CELL_FONT_SIZE, color: N.text, fontVariantNumeric: 'tabular-nums' }}>{formatEUR(exp)}</span>
      {Number(paid || 0) > 0 && <span style={{ fontSize: 10, color: remaining ? '#a4581d' : '#0b7a4b', whiteSpace: 'nowrap' }}>
        {/* Au-delà de 10 000 €, le symbole ne tient plus dans la colonne. */}
        {remaining ? `Reste ${formatEUR(remaining, { withSymbol: remaining < 10000 })}` : 'Réglé'}
      </span>}
      {onboardingPending && <span style={{ fontSize: 10, color: N.textFaint, fontStyle: 'italic', whiteSpace: 'nowrap' }}>
        {onboardingDate ? `onboarding le ${formatDateFR(onboardingDate)}` : 'onboarding à venir'}
      </span>}
      {upcomingLine}
    </span>
  );
}

// Montant récupéré : VERT GRAS quand > 0 (demande dev 2026-05-11 capture #33).
function RecoveredAmount({ value, previous }) {
  if (value === null || value === undefined || value === 0) {
    return <EmptyCell />;
  }
  return (
    <AnimatedAmount
      value={Number(value)}
      previous={previous}
      style={{
        fontSize: CELL_FONT_SIZE,
        fontWeight: 500,
        color: N.text, // neutre depuis 2026-08-24 : seul le retard antérieur est coloré
        fontVariantNumeric: 'tabular-nums',
      }}
    />
  );
}

// Montant retard : ROUGE GRAS texte direct (avant : pill rouge avec bg).
// Animation décompte quand la valeur diminue (dev capture #33 : "voir descendre
// les chiffres tac tac tac"). MVP : interpole l'ancienne → nouvelle valeur en
// 700ms avec ease-out.
function OverduePill({ amount, previous, credit = 0 }) {
  if (!amount && !credit) return <EmptyCell />;
  return <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
    {amount > 0 && <span style={{ padding: '2px 8px', borderRadius: 5, background: PRIOR_DEBT_RED.bg }}>
      <AnimatedAmount value={Number(amount)} previous={previous}
        style={{ fontSize: CELL_FONT_SIZE, fontWeight: 600, color: PRIOR_DEBT_RED.fg, fontVariantNumeric: 'tabular-nums' }} />
    </span>}
    {credit > 0 && <span title="Trop-perçu à déduire ou rembourser, distinct de la dette"
      style={{ fontSize: amount > 0 ? 10 : 12, fontWeight: 600, color: '#0b7a4b', whiteSpace: 'nowrap' }}>
      Crédit {formatEUR(credit)}
    </span>}
  </span>;
}

// DeltaPill — pastille à droite du montant Récupéré, signal visuel sur l'écart
// avec le Montant Attendu. Demande dev 2026-05-12 :
//   delta > 0 (trop-perçu)  → pill VERTE  `+X €`
//   delta < 0 (manquement)  → pill ORANGE `−X €`  (orange et non rouge pour
//                            ne pas se confondre avec la colonne Retard mois
//                            courant qui est en rouge gras)
//   delta = 0               → pas de pill
// `pointer-events: none` pour ne pas gêner le clic sur l'EditableNumber voisin.
function DeltaPill({ delta }) {
  if (!delta || delta === 0) return null;
  const positive = delta > 0;
  const formatted = formatEUR(Math.abs(delta));
  return (
    <span
      title={positive ? `Trop-perçu de ${formatted}` : `Manquement de ${formatted}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: positive ? '#d3f1e5' : '#fdecd5',  // vert Notion / orange Notion light
        color:      positive ? '#0b7a4b' : '#a4581d',  // vert dark / orange dark
        borderRadius: 4,
        padding: '0 5px',
        marginLeft: 4,
        fontSize: 10,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.5,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {positive ? '+' : '−'}{formatted}
    </span>
  );
}

// AmountWithDelta — wrapper inline-flex qui pose l'EditableNumber à gauche
// et la DeltaPill à droite. Aligné à droite (justifyContent: flex-end) pour
// matcher le align="right" des cells `amount`.
function AmountWithDelta({ children, delta, note = null, ghost = null }) {
  // Brief dev 2026-05-12 : le children (EditableNumber) doit recevoir le click
  // n'importe où dans la cell pour entrer en édition. Donc on l'étend à 100%
  // de la zone via position:relative + wrapper fullsize. La pill est
  // superposée en position absolute à droite (non bloquante : pointerEvents
  // none déjà sur DeltaPill).
  //
  // Trop-perçus (dev 2026-11-06) : `note` dit sous le montant où part le
  // surplus (« [+231,00 €] → novembre », la pastille descend avec lui : sur
  // une ligne de 150 px elle masquait le montant) ou d'où vient l'avance
  // (« avance d’octobre ») ; `ghost` montre l'avance quand rien n'est encaissé
  // sur le mois. Tout laisse passer le clic : la saisie reste l'encaissement.
  const lift = note ? 'calc(50% - 7px)' : '50%';
  return (
    <span style={{
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      height: '100%',
    }}>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', paddingBottom: note ? 14 : 0, boxSizing: 'border-box' }}>
        {children}
      </span>
      {ghost !== null && (
        <span style={{
          position: 'absolute', left: 0, right: 0, top: lift, transform: 'translateY(-50%)',
          textAlign: 'center', pointerEvents: 'none',
          fontSize: CELL_FONT_SIZE, fontWeight: 600, color: '#0b7a4b', fontVariantNumeric: 'tabular-nums',
        }}>
          {formatEUR(ghost)}
        </span>
      )}
      {note && (
        <span style={{
          position: 'absolute', left: 2, right: 2, bottom: 2,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, pointerEvents: 'none',
          fontSize: 10, color: '#0b7a4b', whiteSpace: 'nowrap', overflow: 'hidden',
        }}>
          {delta > 0 && <DeltaPill delta={delta} />}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{note.text}</span>
        </span>
      )}
      {delta !== 0 && !note && (
        <span style={{
          position: 'absolute',
          right: 6,
          top: lift,
          transform: 'translateY(-50%)',
          pointerEvents: 'none',
        }}>
          <DeltaPill delta={delta} />
        </span>
      )}
    </span>
  );
}

// (Retiré 2026-08-24 : la couleur des montants Récupérés — vert si soldé,
// orange si partiel — brouillait le seul signal voulu, le retard antérieur
// en rouge. Les montants récupérés sont désormais neutres.)

// Animation décompte / re-count entre ancienne et nouvelle valeur.
// Mémorise la dernière valeur affichée, et interpole vers la nouvelle au
// changement. Si pas de changement → affiche directement (pas de re-render).
// `countFromZero` : le montant grimpe depuis zéro à l'apparition. Réservé au
// bandeau de totaux (demande dev 2026-08-28) — c'est le moment où l'on voit
// que les chiffres ont été calculés, pas seulement affichés. Surtout PAS dans
// les cellules du tableau : avec la virtualisation, chaque défilement
// relancerait des centaines de compteurs.
export function AnimatedAmount({ value, previous, style, countFromZero = false }) {
  const [display, setDisplay] = useState(countFromZero ? 0 : value);
  const prevRef = useRef(countFromZero ? 0 : value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const duration = 700;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const v = from + (to - from) * eased;
      setDisplay(v);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [value]);

  return <span style={style}>{formatEUR(display)}</span>;
}

// ── Public component ────────────────────────────────────────────────────────
// `onOpenClient` is a legacy prop kept so older callers don't break when
// imported. New callers should pass `onOpenRow`.
export default function TableView({
  rows,
  onPatchRow,
  paymentDatesEditable = false, // permission nominative servie par l'API
  financeRole = apiClient.getUser()?.role, // rôle de la page Finance servi par l'API
  paymentEntry = true, // faux si le serveur retire la saisie des paiements à ce compte
  boardMap,            // Map numero_client → row board (états Owner/Opti'Lex)
  onOpenClient,        // legacy (kept for back-compat)
  onOpenRow,           // (row) → opens the DetailPanel (only via OUVRIR button)
  activeRowId,         // currently focused row in the DetailPanel
  loading,
  searchQuery,
  splitActive = false,
  scope = 'global',    // vision active : 'owner' | 'optilex' | 'global'
  onShowToast,         // (msg, type) → for comment errors (optional)
  onHiddenColsChange,  // (hiddenCols: Set, labels: {}) → notify parent of hidden cols state
  showAllColsRef,      // ref whose .current = () => show all cols (called from parent)
  showColRef,          // ref whose .current = (key) => show one col (called from parent)
}) {
  const [scrollParent, setScrollParent] = useState(null);
  const { keys: allKeys, cols: allCols } = useColumnConfig(splitActive, scope, paymentDatesEditable, financeRole, paymentEntry);
  const amountsEditable = canEditAmounts(financeRole) && paymentEntry;

  // ── Bascule de vision : fondu SANS démontage ─────────────────────────────
  // La page ne reconstruit plus la table quand on change d'entité (elle le
  // faisait via sa clé d'animation, ce qui recréait le conteneur de
  // défilement et renvoyait la liste tout en haut). Le fondu est donc rejoué
  // ici, sur le contenu : le conteneur qui porte le scroll n'est jamais
  // touché, la position est conservée au pixel.
  //
  // Deux frames : la première pose l'état sorti sans transition, la seconde
  // relance le retour animé — sinon React regroupe les deux et rien ne bouge.
  // `useLayoutEffect` et non `useEffect` : l'état sorti doit être posé AVANT
  // le premier affichage de la nouvelle entité, sinon on verrait ses montants
  // en clair une frame, puis s'assombrir — un clignotement au lieu d'un fondu.
  const [scopeFading, setScopeFading] = useState(false);
  const skipFirstScopeFade = useRef(true);
  useLayoutEffect(() => {
    if (skipFirstScopeFade.current) {
      skipFirstScopeFade.current = false;
      return undefined;
    }
    setScopeFading(true);
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setScopeFading(false));
    });
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); };
  }, [scope]);

  // ── Hidden columns state ─────────────────────────────────────────────────
  // Persisted in localStorage so the user's column visibility survives page
  // reloads. Sticky columns (numero, societe, etat) can never be hidden.
  const [hiddenCols, setHiddenCols] = useState(() => {
    try {
      const stored = localStorage.getItem(HIDDEN_COLS_LS_KEY);
      if (stored) {
        const arr = JSON.parse(stored);
        // Filter out any stale keys (dont les anciennes clés par entité
        // d'avant la phase 2) or sticky keys that shouldn't be hidden.
        return new Set(arr.filter((k) => COLS_BASE[k] && !STICKY_KEYS.has(k)));
      }
    } catch { /* ignore corrupted localStorage */ }
    return new Set();
  });

  // Persist to localStorage on every change.
  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_COLS_LS_KEY, JSON.stringify([...hiddenCols]));
    } catch { /* quota exceeded — silent */ }
  }, [hiddenCols]);

  const [collapsingCol, setCollapsingCol] = useState(null);

  const handleHideCol = useCallback((colKey) => {
    if (STICKY_KEYS.has(colKey)) return;
    setCollapsingCol(colKey);
    setTimeout(() => {
      setHiddenCols((prev) => new Set([...prev, colKey]));
      setCollapsingCol(null);
    }, 350);
  }, []);

  const handleShowCol = useCallback((colKey) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      next.delete(colKey);
      return next;
    });
  }, []);

  const handleShowAllCols = useCallback(() => {
    setHiddenCols(new Set());
  }, []);

  useEffect(() => {
    const labels = {};
    hiddenCols.forEach((k) => {
      const def = COLS_BASE[k];
      if (def) labels[k] = def.shortLabel || def.fullLabel || k;
    });
    onHiddenColsChange?.(hiddenCols, labels);
  }, [hiddenCols, onHiddenColsChange]);
  useEffect(() => { if (showAllColsRef) showAllColsRef.current = handleShowAllCols; });
  useEffect(() => { if (showColRef) showColRef.current = handleShowCol; });

  // Derive visible keys/cols/stickyLefts/totalWidth AFTER filtering out hidden.
  // Include collapsing col (still in DOM during animation, but with 0 width).
  const { keys, cols, stickyLefts, totalWidth } = useMemo(() => {
    const visibleKeys = allKeys.filter((k) => !hiddenCols.has(k));
    const visibleCols = visibleKeys.reduce((acc, k) => { acc[k] = allCols[k]; return acc; }, {});
    const stickyKeys = visibleKeys.filter((k) => visibleCols[k].sticky);
    const stickyL = stickyKeys.reduce((acc, k, i) => {
      acc[k] = i === 0 ? 0 : acc[stickyKeys[i - 1]] + visibleCols[stickyKeys[i - 1]].w;
      return acc;
    }, {});
    const tw = visibleKeys.reduce((acc, k) => acc + visibleCols[k].w, 0);
    return { keys: visibleKeys, cols: visibleCols, stickyLefts: stickyL, totalWidth: tw };
  }, [allKeys, allCols, hiddenCols]);

  // Selected cell (style Google Sheets / Notion) : border bleue + point cyan bas-droite.
  // {rowId, colKey} ou null. Click sur une cell → la sélectionne. Click ailleurs / ESC → désélection.
  const [selectedCell, setSelectedCell] = useState(null);

  // La table n'étant plus reconstruite à la bascule de vision, la cellule
  // sélectionnée survit — or « Check » et « Date paie. » n'existent pas en
  // vision Globale. On ne relâche la sélection que dans ce cas : la ligne
  // active, elle, reste surlignée pour retrouver son client d'un coup d'œil.
  useEffect(() => {
    setSelectedCell((cur) => (cur && !allKeys.includes(cur.colKey) ? null : cur));
  }, [allKeys]);

  // Comment popup state — {rowId, colKey, anchorRect} or null.
  // anchorRect is the DOMRect of the trigger button (bulle) so the popup can
  // position itself relative to the viewport.
  const [commentPopup, setCommentPopup] = useState(null);

  // Comment counts cache (MVP option C) : { [rowId]: { [colKey]: count } }.
  // Populated lazily : every time the user opens a popup, we update the count
  // here so the pastille appears next time. Lives in component state only (no
  // localStorage persistence — finance team works in single-session bursts).
  const [commentCounts, setCommentCounts] = useState({});

  // Current user (for ownership check on edit/delete). Read once on mount —
  // user identity doesn't change mid-session (auth flow redirects to /login).
  const currentUser = useMemo(() => apiClient.getUser(), []);

  useEffect(() => {
    if (!selectedCell && !commentPopup) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        // ESC : ferme d'abord le popup commentaires (s'il est ouvert), puis
        // la sélection. Le popup gère son propre ESC interne aussi (priorité
        // au cancel edit s'il est en mode édition).
        if (commentPopup) setCommentPopup(null);
        else setSelectedCell(null);
      }
    };
    const onClick = (e) => {
      // Ignore clicks inside the comment popup (geré par CommentPopup lui-même).
      if (e.target.closest?.('[data-tsf-comment-trigger]')) return;
      if (!e.target.closest?.('.tsf-row') && !e.target.closest?.('[data-tsf-selectable]')) {
        setSelectedCell(null);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [selectedCell, commentPopup]);

  // Open the comment popup for a specific (rowId, colKey). Also sets the
  // selectedCell so the visual state stays consistent (border bleue).
  const handleOpenCommentPopup = useCallback((rowId, colKey, anchorRect) => {
    setSelectedCell({ rowId, colKey });
    setCommentPopup({ rowId, colKey, anchorRect });
  }, []);

  const handleCloseCommentPopup = useCallback(() => {
    setCommentPopup(null);
  }, []);

  // Called by CommentPopup whenever the comment list changes (fetch, add, delete)
  // so the pastille on the cell updates live.
  const updateCommentCount = useCallback((rowId, colKey, count) => {
    setCommentCounts((prev) => ({
      ...prev,
      [rowId]: { ...(prev[rowId] || {}), [colKey]: count },
    }));
  }, []);

  // Local filter — recherche client (numéro, société, représentant, email),
  // insensible casse/accents. Prédicat partagé avec le compteur de résultats
  // d'index.jsx (matchesClientSearch, constants.js).
  const filtered = useMemo(() => {
    if (!searchQuery?.trim()) return rows;
    const q = normalizeSearch(searchQuery.trim());
    return rows.filter((r) => matchesClientSearch(r, q));
  }, [rows, searchQuery]);

  if (loading) {
    return <SkeletonTable keys={keys} cols={cols} stickyLefts={stickyLefts} />;
  }

  if (!filtered.length) {
    return (
      <div style={{
        padding: '64px 24px', textAlign: 'center',
        color: N.textMuted, fontSize: 13.5,
      }}>
        {searchQuery?.trim()
          ? `Aucun client ne correspond à « ${searchQuery} » sur cette période.`
          : 'Aucune ligne pour cette période.'}
      </div>
    );
  }

  // Resolve onOpenRow with legacy fallback (onOpenClient takes client_id).
  const handleOpenRow = (row) => {
    if (onOpenRow) onOpenRow(row);
    else if (onOpenClient) onOpenClient(row.client_id);
  };

  return (
    <>
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      ref={setScrollParent}
      className="tsf-scroll"
      style={{
        marginTop: 8,
        background: N.pageBg,
        overflow: 'auto',
        flex: 1,
        minHeight: 0,
        border: `1px solid ${N.border}`,
        borderRadius: 14,
        // Le wrapper s'arrête à la dernière colonne au lieu de continuer sur
        // toute la largeur du viewport (retour dev 2026-08-18 : gouttière
        // vide + scrollbar détachée du contenu en vision Globale sur écran
        // large). +12 = 2px de borders + 10px de scrollbar verticale stylée
        // (webkit classique, réserve de l'espace) pour éviter un overflow
        // horizontal parasite de 10px quand la liste scrolle verticalement.
        maxWidth: totalWidth + GUTTER + 12,
      }}
    >
      <div style={{
        width: totalWidth + GUTTER,
        minWidth: totalWidth + GUTTER,
        position: 'relative',
        // Fondu de bascule d'entité. Opacité seule, volontairement : une
        // transformation sur cet élément casserait le `position: sticky` de
        // l'en-tête, qui est son enfant.
        opacity: scopeFading ? 0.15 : 1,
        transition: scopeFading ? 'none' : 'opacity 260ms cubic-bezier(0.4, 0, 0.2, 1)',
        // Respiration sous le footer « + Nouvelle ligne » : la dernière row
        // ne colle plus à la scrollbar horizontale (retour dev : élément gris
        // chevauchant la dernière ligne près de la scrollbar).
        paddingBottom: 8,
      }}>
        {/* Sticky header */}
        <div style={{ position: 'sticky', top: 0, zIndex: 20, background: N.pageBg }}>
          <Header
            keys={keys}
            cols={cols}
            stickyLefts={stickyLefts}
            hiddenCols={hiddenCols}
            onHideCol={handleHideCol}
            onShowCol={handleShowCol}
            allKeys={allKeys}
            collapsingCol={collapsingCol}
          />
        </div>

        {/* Virtualized body */}
        {scrollParent && (
          <Virtuoso
            customScrollParent={scrollParent}
            data={filtered}
            totalCount={filtered.length}
            itemContent={(_, row) => row.pending ? (
              <PendingRowRenderer
                row={row}
                cols={cols}
                keys={keys}
                stickyLefts={stickyLefts}
                collapsingCol={collapsingCol}
              />
            ) : (
              <RowRenderer
                row={row}
                onPatchRow={onPatchRow}
                boardRow={(row.client?.numero_client && boardMap?.get(row.client.numero_client)) || null}
                onOpenRow={handleOpenRow}
                isActive={activeRowId === row.id}
                cols={cols}
                keys={keys}
                stickyLefts={stickyLefts}
                collapsingCol={collapsingCol}
                selectedColKey={selectedCell?.rowId === row.id ? selectedCell.colKey : null}
                onSelectCell={(rowId, colKey) => setSelectedCell({ rowId, colKey })}
                rowCommentCounts={commentCounts[row.id]}
                onOpenCommentPopup={handleOpenCommentPopup}
                scope={scope}
                onShowToast={onShowToast}
                amountsEditable={amountsEditable}
              />
            )}
          />
        )}

        {/* "+ Nouvelle ligne" footer (Notion-style) ; marqué « Lecture seule » pour ces rôles. */}
        <button
          {...readOnlyProps(currentUser?.role)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            width: '100%',
            padding: '10px 12px 10px 38px',
            border: 'none', borderTop: `1px solid ${N.borderSft}`,
            background: 'transparent',
            color: N.textFaint,
            cursor: 'pointer',
            fontSize: 13, fontFamily: 'inherit',
            textAlign: 'left',
            position: 'sticky', left: 0,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = N.rowHover; e.currentTarget.style.color = N.text; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = N.textFaint; }}
        >
          <Plus size={13} />
          Nouvelle ligne
        </button>
      </div>
    </motion.div>

    {/* Comment popup — portalisé sur document.body via createPortal interne.
        Affiché au-dessus de la table, ancré au bouton bulle de la cell. */}
    <CommentPopup
      open={!!commentPopup}
      readOnly={isReadOnlyViewer(currentUser?.role)}
      periodRowId={commentPopup?.rowId || null}
      fieldName={commentPopup ? (SCOPED_COMMENT_FIELDS[scope]?.[commentPopup.colKey] || null) : null}
      anchorRect={commentPopup?.anchorRect || null}
      onClose={handleCloseCommentPopup}
      currentUser={currentUser}
      onCountChange={(count) => {
        if (!commentPopup) return;
        updateCommentCount(commentPopup.rowId, commentPopup.colKey, count);
      }}
      onError={(msg) => onShowToast?.(msg, 'error')}
    />
    </>
  );
}

// ── Skeleton (loading state) ────────────────────────────────────────────────
function SkeletonTable({ keys, cols, stickyLefts }) {
  return (
    <div style={{ background: N.pageBg, overflow: 'hidden' }}>
      <Header keys={keys} cols={cols} stickyLefts={stickyLefts} />
      <div style={{ padding: 0 }}>
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} style={{
            display: 'flex', height: ROW_HEIGHT,
            borderBottom: `1px solid ${N.borderSft}`,
            opacity: 1 - i * 0.06,
          }}>
            <div style={{ width: GUTTER, flex: `0 0 ${GUTTER}px` }} />
            {keys.map((k) => (
              <div key={k} style={{
                width: cols[k].w, flex: `0 0 ${cols[k].w}px`,
                padding: `8px ${CELL_PAD_X}px`,
                borderRight: cols[k].heavyRight
                  ? `1px solid ${N.borderHeavy}`
                  : `1px solid ${N.borderSft}`,
              }}>
                <div style={{
                  height: 12, background: '#ececeb',
                  borderRadius: 4, width: '70%',
                  animation: 'tsfPulse 1.4s ease-in-out infinite',
                }} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
