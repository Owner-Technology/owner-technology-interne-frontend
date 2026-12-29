// ExpectedManager.jsx — le poste de pilotage des attendus d'un client.
//
// Demande dev 2026-09-03 : « il ne faut pas seulement qu'elle puisse éditer
// l'attendu. Il faut qu'elle puisse le mettre en pause, poser des réductions,
// créer une réduction et l'appliquer à plusieurs clients, reporter un attendu,
// tout ce dont une directrice financière a besoin. »
// Puis 2026-09-04 : « il faut qu'elle puisse changer attendu, reçu, tout ! Et
// revenir en arrière si mauvaise manip, un report… »
//
// Un seul dialogue. En tête, le RELEVÉ (dev 2026-11-10, n°565 : « quand il a
// trop payé ou pas assez, pourquoi on en est là aujourd'hui ») : lecture seule,
// ce que chaque mois a demandé et reçu, le solde qu'il laisse, et la position
// du client aujourd'hui. Il vient du serveur avec l'historique du client
// (`statement`) ; sans lui (serveur plus ancien), l'onglet n'apparaît pas.
// Puis cinq onglets de gestes sur le même tableau de mois :
//   · MODIFIER   — fixer l'attendu et/ou le reçu d'un mois à la main. La
//                  valeur fait foi : ni la grille ni le classeur ne la
//                  réécrivent (`expected_manual`, audit « l'interne prime »).
//   · RÉDUIRE    — appliquer une réduction du catalogue (un pourcentage nommé,
//                  réutilisable d'un client à l'autre) à des mois choisis. Le
//                  montant réduit est écrit, jamais recalculé à l'affichage.
//   · REPORTER   — déplacer l'attendu (dev 2026-09-28 : « le report déplace
//                  l'attendu, exactement, donc l'attendu arrive à zéro »). Les
//                  mois cochés perdent ce qui leur reste dû, le mois CHOISI
//                  (jamais pré-rempli) le reçoit en plus du sien : juillet
//                  reporté sur août = juillet 0, août = 539 + 539. Le total dû
//                  ne change pas. Supprimer en perte est une option à part,
//                  qui retire l'attendu sans le reporter.
//   · PAUSE      — suspendre l'exigibilité de mois : ils restent comptés dans
//                  le contrat, mais ne créent ni retard ni créance tant que la
//                  pause dure. Reprise à date, ou à la main.
//   · HISTORIQUE — chaque geste est une opération avec son avant/après ;
//                  tant que ses mois n'ont pas été retouchés depuis, on peut
//                  l'annuler et l'état d'avant revient au centime.
//
// Chaque geste laisse une trace (audit + fil du client) côté serveur ; ici on
// ne fait que présenter et envoyer.
//
// 2026-09-23 (dev) : trois leviers indépendants, « la flexibilité de vraiment
// tout faire » : l'attendu (un mois, N mois, ou définitif à partir d'un mois),
// le reçu, et le RESTE DÛ d'un mois passé, corrigé directement (c'est un
// ajustement de créance, l'attendu et le reçu ne bougent pas). Et deux modes :
// la direction (`canApply`) applique tout de suite ; l'équipe finance envoie
// exactement le même geste en DEMANDE, que la direction valide dans l'onglet
// « Validations ». Même écran, mêmes colonnes : seul le bouton change.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Check, Pencil, Percent, CornerDownRight, PauseCircle, Play, Plus, Trash2,
  History, Undo2, ReceiptText,
} from 'lucide-react';

import apiClient from '../../../services/apiClient.js';
import { formatEUR, formatMonthLabel, formatDateFR, currentPeriod, deferralsByMonth, deferralLinks, outstandingByMonth, reportsByMonth, deMonthLabel } from '../constants.js';
import { EXPLAIN_OPS_LIMIT, expectedOpsByMonth, explainExpectedMonth } from '../expectedExplain.js';
import { buildStatement } from '../statement.js';
import { endReportMonths, monthsToContractEnd } from '../contractEnd.js';
import { receiptEditable, FUTURE_RECEIPT_TITLE, FUTURE_RECEIPT_MESSAGE } from '../futureReceipt.js';

const N = {
  text: '#1c1b19',
  textMuted: '#8b867e',
  textFaint: '#a8a39b',
  border: '#e3ded6',
  borderSft: '#ebe8e3',
  sideBg: '#f7f5f2',
  sideHover: '#efece7',
  red: '#c5221f',
  redBg: '#fde6e6',
  amber: '#c2500e',
  amberBg: '#fdf1e6',
  green: '#0b7a4b',
  greenBg: '#e2f6ea',
  blue: '#1b6fd0',
  blueBg: '#e4f0fd',
  slate: '#6f6a63',
  slateBg: '#f1eee9',
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Un horodatage serveur est un vrai instant : la conversion locale est juste.
const fmtWhen = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// Destination « À la fin du contrat » du report, à côté des mois de l'échéancier.
const CONTRACT_END = 'contract-end';

const MODES = [
  { key: 'statement', label: 'Relevé',   Icon: ReceiptText,     hint: 'Ce que chaque mois a demandé et reçu, et le solde qu’il laisse. Lecture seule : pour changer un montant, passer par les onglets suivants.' },
  { key: 'edit',     label: 'Modifier',   Icon: Pencil,          hint: 'Fixer l’attendu, le reçu ou le reste dû d’un mois. La valeur fait foi : ni la grille ni le classeur ne la réécriront. Un reste dû corrigé devient un ajustement de créance : l’attendu et le reçu du mois ne bougent pas.' },
  { key: 'discount', label: 'Réduire',    Icon: Percent,         hint: 'Appliquer une réduction du catalogue à des mois. Réutilisable d’un client à l’autre.' },
  { key: 'defer',    label: 'Reporter',   Icon: CornerDownRight, hint: 'Reporter déplace l’attendu : les mois cochés perdent ce qui leur reste dû, le mois de destination le reçoit en plus du sien. À la fin du contrat, chaque mois prend la suite du dernier. Le total dû ne change pas. Supprimer en perte est une option à part.' },
  { key: 'pause',    label: 'Pause',      Icon: PauseCircle,     hint: 'Suspendre l’exigibilité : les mois restent comptés, sans retard ni créance tant que la pause dure.' },
  { key: 'history',  label: 'Historique', Icon: History,         hint: 'Chaque geste peut être annulé tant que ses mois n’ont pas été retouchés depuis : l’état d’avant revient au centime.' },
];

const STATUS = {
  paid:     { label: 'Encaissée', bg: N.greenBg, fg: N.green },
  partial:  { label: 'Partielle', bg: '#fde9da', fg: N.amber },
  late:     { label: 'En retard', bg: N.redBg,   fg: N.red },
  upcoming: { label: 'À venir',   bg: '#fbf5d9', fg: '#7a5a05' },
  paused:   { label: 'En pause',  bg: N.slateBg, fg: N.slate },
  deferred: { label: 'Reportée',  bg: N.blueBg,  fg: N.blue },
  none:     { label: '—',         bg: 'transparent', fg: N.textFaint },
};

// Pastilles qui disent d'où vient un mois (expectedExplain.js) : elles
// remplacent le « — » d'un mois à 0 €, jamais un statut de paiement.
const EXPLAIN_TONES = {
  muted:  { bg: N.sideBg,  fg: N.textMuted },
  paused: { bg: N.slateBg, fg: N.slate },
  loss:   { bg: N.amberBg, fg: N.amber },
  manual: { bg: N.blueBg,  fg: N.blue },
};
const NO_EXPLAIN = { label: null, tone: null, text: null, quiet: false };

const ENTITY_FIELDS = {
  owner:   { expected: 'expected_owner',       received: 'received_owner',       overdue: 'received_overdue_owner' },
  optilex: { expected: 'expected_optilex_ttc', received: 'received_optilex_ttc', overdue: 'received_overdue_optilex_ttc' },
};

const btn = (kind = 'solid') => ({
  border: kind === 'ghost' ? 'none' : `1px solid ${N.border}`,
  background: kind === 'primary' ? N.text : kind === 'ghost' ? 'transparent' : '#fff',
  color: kind === 'primary' ? '#fff' : kind === 'ghost' ? N.textMuted : N.text,
  borderRadius: 7,
  padding: kind === 'ghost' ? '7px 9px' : '8px 14px',
  fontSize: 12.5,
  fontWeight: 500,
  fontFamily: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 6,
  whiteSpace: 'nowrap',
});

const input = {
  border: `1px solid ${N.border}`, borderRadius: 7, padding: '7px 9px',
  fontSize: 12.5, fontFamily: 'inherit', background: '#fff', color: N.text,
  outline: 'none',
};

export default function ExpectedManager({
  open, onClose, clientId, client, periods, deferrals, scope, onDone, onShowToast,
  // Direction : les gestes s'appliquent. Équipe finance : ils partent en demande.
  canApply = true,
  // Faux : le serveur retire la saisie des paiements à ce compte (le reçu reste en lecture ; attendus et reste dû inchangés).
  canEnterPayments = true,
  // Corrections du reste dû déjà posées (profil, kind 'outstanding').
  outstanding = [],
  // Reports d'attendu en vigueur (profil, `reports`).
  reports = [],
  currentUserId = null,
  // Repères du client (profil), pour dire d'où vient un mois à 0 € : début de
  // facturation, dernier mois facturé fixé par la direction, perte déclarée.
  contractEndSlots = null, // { volet: « AAAA-MM » } : premier mois libre après la fin du contrat
  contractLastMonths = null, // { volet: « AAAA-MM » } : dernier mois du contrat, limite d'un report
  billingStart = null,
  billingLastMonth = null,
  loss = null,
  // Relevé du client servi avec son historique ({ owner: [...], optilex: [...] }).
  statement = null,
}) {
  const hasStatement = !!statement;
  const [entity, setEntity] = useState(scope === 'optilex' ? 'optilex' : 'owner');
  const [mode, setMode] = useState(hasStatement ? 'statement' : 'edit');
  const [selected, setSelected] = useState(() => new Set());
  const [drafts, setDrafts] = useState({});        // period_id -> attendu saisi (Modifier / Reporter)
  const [recDrafts, setRecDrafts] = useState({});  // period_id -> reçu saisi (Modifier)
  const [resteDrafts, setResteDrafts] = useState({}); // period_id -> reste dû saisi (Modifier, mois passés)
  // Plan sur plusieurs mois : pré-remplit « Nouvel attendu » sur N mois à
  // partir d'un mois, ou jusqu'à la fin de l'échéancier (nouvel attendu
  // définitif). La personne voit chaque mois pré-rempli avant d'enregistrer.
  const [plan, setPlan] = useState({ amount: '', months: '3', from: '', toEnd: false });
  // Demandes de modification sur ce client (équipe → direction).
  const [requests, setRequests] = useState(null);
  const [lastRequest, setLastRequest] = useState(null);
  // Onglet Reporter : déplacer l'attendu ('report') ou le supprimer en perte ('loss').
  const [deferKind, setDeferKind] = useState('report');
  const [deferTo, setDeferTo] = useState('');       // id du mois de destination
  const [pauseUntil, setPauseUntil] = useState('');
  // Ce que le client doit sur les mois en pause : 'later' (à rattraper) ou
  // 'never' (rien dû, part en perte). Ça dépend de la situation de la société.
  const [pauseOwed, setPauseOwed] = useState('later');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  // Catalogue des réductions.
  const [discounts, setDiscounts] = useState(null);
  const [discountId, setDiscountId] = useState('');
  const [creating, setCreating] = useState(false);
  const [newDiscount, setNewDiscount] = useState({ label: '', percent: '', reason: '' });

  // Opérations (historique annulable). `lastOps` : celles qu'on vient de
  // faire, pour offrir un « Annuler » immédiat en cas de mauvaise manip.
  const [ops, setOps] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [reverting, setReverting] = useState(null);
  const [lastOps, setLastOps] = useState([]);
  // Les opérations du client, lues à part pour expliquer chaque mois (pause
  // levée, attendu supprimé…). `complete` : la liste n'est pas tronquée, on
  // peut donc dire qu'un mois n'a aucun geste enregistré.
  const [trace, setTrace] = useState(null);

  const base = `/api/v1/finance-periods/client/${clientId}`;

  // Ouverture : repartir propre, sur la vision active.
  useEffect(() => {
    if (!open) return;
    setEntity(scope === 'optilex' ? 'optilex' : 'owner');
    // On ouvre sur le relevé : comprendre avant d'agir.
    setMode(hasStatement ? 'statement' : 'edit');
    setSelected(new Set());
    setDrafts({});
    setRecDrafts({});
    setResteDrafts({});
    setPlan({ amount: '', months: '3', from: '', toEnd: false });
    setDeferKind('report');
    setDeferTo('');
    setPauseUntil('');
    setPauseOwed('later');
    setReason('');
    setCreating(false);
    setOps(null);
    setTrace(null);
    setConfirmId(null);
    setLastOps([]);
    setLastRequest(null);
    setRequests(null);
  }, [open, scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDiscounts = useCallback(() => {
    apiClient.get('/api/v1/finance-periods/client/discounts')
      .then((d) => setDiscounts(Array.isArray(d) ? d : []))
      .catch(() => setDiscounts([]));
  }, []);
  useEffect(() => { if (open && mode === 'discount' && discounts === null) loadDiscounts(); }, [open, mode, discounts, loadDiscounts]);

  const loadOps = useCallback(() => {
    if (!clientId) return;
    apiClient.get(`${base}/operations`)
      .then((d) => setOps(Array.isArray(d?.items) ? d.items : []))
      .catch(() => setOps([]));
  }, [base, clientId]);
  useEffect(() => { if (open && mode === 'history') { setConfirmId(null); loadOps(); } }, [open, mode, loadOps]);

  const loadTrace = useCallback(() => {
    if (!clientId) return;
    apiClient.get(`${base}/operations?limit=${EXPLAIN_OPS_LIMIT}`)
      .then((d) => {
        const items = Array.isArray(d?.items) ? d.items : [];
        setTrace({ items, complete: items.length < EXPLAIN_OPS_LIMIT });
      })
      // Sans la liste, on n'affirme rien sur ce qui a été fait ou non.
      .catch(() => setTrace({ items: [], complete: false }));
  }, [base, clientId]);
  useEffect(() => { if (open && trace === null) loadTrace(); }, [open, trace, loadTrace]);

  const loadRequests = useCallback(() => {
    if (!clientId) return;
    apiClient.get(`${base}/requests?status=all&limit=50`)
      .then((d) => setRequests(Array.isArray(d?.items) ? d.items : []))
      .catch(() => setRequests([]));
  }, [base, clientId]);
  useEffect(() => { if (open && requests === null) loadRequests(); }, [open, requests, loadRequests]);
  const pendingRequests = useMemo(() => (requests || []).filter((r) => r.status === 'pending'), [requests]);
  // Mois (clé 'YYYY-MM') sur lesquels une demande attend déjà la direction.
  const pendingMonths = useMemo(() => {
    const set = new Set();
    for (const r of pendingRequests) for (const p of r.periods || []) set.add(String(p).slice(0, 7));
    return set;
  }, [pendingRequests]);

  const withdrawRequest = useCallback(async (id) => {
    try {
      await apiClient.post(`/api/v1/finance-periods/client/requests/${id}/withdraw`, {});
      onShowToast?.('Demande retirée', 'success');
      setLastRequest(null);
      loadRequests();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Retrait impossible', 'error');
    }
  }, [loadRequests, onShowToast]);

  // ── Les mois, dans l'entité choisie ──────────────────────────────────
  const f = ENTITY_FIELDS[entity];
  const nowKey = currentPeriod();
  // Reports de créance, ramenés au mois déchargé (out) et au mois receveur (in).
  const deferred = useMemo(() => deferralsByMonth(deferrals, entity), [deferrals, entity]);
  // Et, pour chaque mois, vers où sa créance est partie / d'où vient ce qu'il reçoit.
  const links = useMemo(() => deferralLinks(deferrals, entity), [deferrals, entity]);
  // Corrections du reste dû, ramenées au mois corrigé.
  const corrections = useMemo(() => outstandingByMonth(outstanding, entity), [outstanding, entity]);
  // Reports d'attendu : où l'attendu du mois est parti, d'où vient ce qu'il reçoit.
  const reported = useMemo(() => reportsByMonth(reports, entity), [reports, entity]);
  const rows = useMemo(() => {
    // Mois par mois, dans l'ordre : un mois qui reçoit un report ne reçoit que
    // ce que le mois d'origine devait vraiment (même règle que le moteur du
    // tableau, dev 2026-09-28). Un report ne fait jamais passer un mois sous
    // zéro ; si le mois a été modifié après coup, le report perd son effet.
    const applied = {}; // mois source → part du report réellement déplacée (0..1)
    return [...(periods || [])]
      .sort((a, b) => String(a.period).localeCompare(String(b.period)))
      .map((p) => {
        const key = String(p.period).slice(0, 7);
        const attendu = round2(p[f.expected]);
        const recuMois = round2(p[f.received] || 0);
        const recuCreances = round2(p[f.overdue] || 0);
        const recu = round2(recuMois + recuCreances);
        const deferredOut = round2(deferred[key]?.out || 0);
        const deferredIn = round2(deferred[key]?.in || 0);
        const deferTo = links[key]?.to || [];
        // Chaque source avec ce qu'elle apporte vraiment (prorata de ce que son
        // mois devait encore quand le report est parti).
        const deferFrom = (links[key]?.from || []).map((src) => ({
          ...src, effective: round2(src.amount * (applied[src.month] ?? 1)),
        }));
        const corrected = round2(corrections[key] || 0);
        // Ce qui arrive vraiment ici : chaque report entrant, au prorata de ce
        // que son mois d'origine devait encore quand il est parti.
        const effectiveIn = deferFrom.length
          ? round2(deferFrom.reduce((sum, src) => sum + src.effective, 0))
          : deferredIn;
        // Ce qui reste dû sur le mois : l'attendu, plus ce qui a été reporté ici,
        // plus les corrections de reste dû, moins ce qui a été reçu, moins ce
        // qui a été reporté ailleurs (jamais plus que ce que le mois devait).
        const avantReport = round2(attendu + effectiveIn - recu + corrected);
        const reportApplique = round2(Math.min(deferredOut, Math.max(avantReport, 0)));
        if (deferredOut > 0) applied[key] = reportApplique / deferredOut;
        // Même calcul que le tableau (dev 2026-11-18) : le serveur sert, pour chaque mois, ce qui y reste dû et ce
        // que le mois a reçu pour lui-même, avances et alignements compris. La grille ne recalcule plus rien à
        // côté : un mois payé d'avance est « Encaissée », un mois soldé par un alignement aussi.
        const balance = p[`balance_${entity}`];
        const imputation = p[`imputation_${entity}`];
        const engine = Boolean(balance && imputation);
        const reste = engine ? round2(Math.max(Number(balance.current_remaining) || 0, 0))
          : round2(Math.max(avantReport - reportApplique, 0));
        const paye = engine ? round2(Number(imputation.paid_for_month) || 0) : round2(Math.min(recu, attendu));
        const avance = engine ? round2(Number(imputation.advance_applied) || 0) : 0;
        const pauseActive = !!p.expected_pause_active;
        const reportedTo = reported[key]?.to || [];
        const reportedFrom = reported[key]?.from || [];
        let status = 'none';
        if (reportedTo.length && attendu === 0 && recu === 0) {
          status = 'deferred';
        } else if (engine && (attendu > 0 || recu > 0 || effectiveIn > 0)) {
          if (attendu > 0 ? reste <= 0 && !pauseActive : recu > 0) status = 'paid';
          else if (paye > 0 || recu > 0) status = 'partial';
          else if (deferredOut > 0 && reste === 0) status = 'deferred';
          else if (pauseActive) status = 'paused';
          else if (key > nowKey) status = 'upcoming';
          else status = 'late';
        } else if (attendu > 0 || recu > 0 || effectiveIn > 0) {
          if (recu >= attendu + effectiveIn && recu > 0) status = 'paid';
          else if (recu > 0) status = 'partial';
          else if (deferredOut > 0 && reste === 0) status = 'deferred';
          else if (pauseActive) status = 'paused';
          else if (key > nowKey) status = 'upcoming';
          else status = 'late';
        } else if (pauseActive) {
          status = 'paused';
        }
        return {
          id: p.id, key, label: formatMonthLabel(key),
          attendu, recu, recuMois, recuCreances, reste, paye, avance, status, deferredOut, deferredIn, corrected,
          deferTo, deferFrom, effectiveIn, reportedTo, reportedFrom,
          // Report posé mais sans effet (ou en partie) : le mois a changé depuis.
          reportSansEffet: round2(deferredOut - reportApplique),
          pendingRequest: pendingMonths.has(key),
          manual: !!p.expected_manual,
          paused: !!p.expected_paused,
          pauseActive,
          pauseUntil: p.expected_paused_until || null,
          passe: key < nowKey, courant: key === nowKey, futur: key > nowKey,
        };
      });
  }, [periods, f, entity, nowKey, deferred, links, corrections, reported, pendingMonths]);

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

  // Pourquoi chaque mois est ce qu'il est : la pastille et la phrase de la
  // ligne. Lecture seule, sans effet sur les montants ni sur les gestes.
  const explained = useMemo(() => {
    const periodById = new Map((periods || []).map((p) => [p.id, p]));
    const opsByMonth = expectedOpsByMonth(trace?.items, entity);
    const firstActiveKey = rows.find((r) => r.attendu > 0 || r.recu > 0)?.key || null;
    return new Map(rows.map((r) => [r.id, explainExpectedMonth(r, periodById.get(r.id), {
      entity, monthOps: opsByMonth[r.key] || null, opsComplete: !!trace?.complete,
      firstActiveKey, billingStart, billingLastMonth, loss,
    })]));
  }, [rows, periods, trace, entity, billingStart, billingLastMonth, loss]);

  // Le relevé de l'entité affichée, mis en mots (statement.js).
  const account = useMemo(() => buildStatement(statement?.[entity]), [statement, entity]);
  const explainedByMonth = useMemo(
    () => new Map(rows.map((r) => [r.key, explained.get(r.id)])),
    [rows, explained],
  );
  const upcoming = useMemo(() => rows.filter((r) => r.futur && r.attendu > 0), [rows]);

  // Quels mois sont sélectionnables selon le geste.
  const selectable = useCallback((r) => {
    switch (mode) {
      case 'discount': return r.status !== 'paid' && r.attendu > 0;
      // Reporter : tout mois qui doit encore quelque chose, mois en cours compris.
      case 'defer':    return deferKind === 'report' ? r.reste > 0 : !r.futur && r.reste > 0;
      case 'pause':    return r.status !== 'paid' && r.attendu > 0 && !r.pauseActive;
      default:         return false;
    }
  }, [mode, deferKind]);

  // Sélection par défaut : ce sur quoi le geste s'applique le plus souvent.
  useEffect(() => {
    if (!open) return;
    const next = new Set();
    if (mode === 'discount') for (const r of rows) if (selectable(r) && !r.passe) next.add(r.id);
    if (mode === 'defer' && deferKind === 'loss') for (const r of rows) if (selectable(r) && r.passe) next.add(r.id);
    setSelected(next);
    setDrafts({});
    setRecDrafts({});
    setResteDrafts({});
    // Le mois de destination d'un report se choisit toujours à la main.
    if (mode === 'defer') setDeferTo('');
  }, [open, mode, entity, deferKind]); // eslint-disable-line react-hooks/exhaustive-deps

  const deferIsLoss = mode === 'defer' && deferKind === 'loss';
  const isReport = mode === 'defer' && deferKind === 'report';
  const toggle = (id) => setSelected((s) => {
    if (isReport && id === deferTo) return s;
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // ── Réduction choisie ────────────────────────────────────────────────
  const discount = useMemo(
    () => (discounts || []).find((d) => d.id === discountId) || null,
    [discounts, discountId],
  );
  const reduced = (r) => (discount ? round2(r.attendu * (1 - discount.percent / 100)) : null);

  const createDiscount = useCallback(async () => {
    const label = newDiscount.label.trim();
    const percent = Number(String(newDiscount.percent).replace(',', '.'));
    if (!label || !(percent > 0 && percent <= 100)) {
      onShowToast?.('Nom et pourcentage (1 à 100) sont nécessaires', 'error');
      return;
    }
    try {
      const d = await apiClient.post('/api/v1/finance-periods/client/discounts', {
        label, percent, reason: newDiscount.reason.trim() || null,
      });
      setDiscounts((list) => [d, ...(list || [])]);
      setDiscountId(d.id);
      setCreating(false);
      setNewDiscount({ label: '', percent: '', reason: '' });
      onShowToast?.(`Réduction « ${d.label} » créée`, 'success');
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Création impossible', 'error');
    }
  }, [newDiscount, onShowToast]);

  const archiveDiscount = useCallback(async (id) => {
    try {
      await apiClient.delete(`/api/v1/finance-periods/client/discounts/${id}`);
      setDiscounts((list) => (list || []).filter((d) => d.id !== id));
      if (discountId === id) setDiscountId('');
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Retrait impossible', 'error');
    }
  }, [discountId, onShowToast]);

  // ── Ce que le bouton principal va faire ──────────────────────────────
  const edits = useMemo(() => Object.entries(drafts)
    .map(([id, v]) => ({ row: byId.get(id), value: v }))
    .filter(({ row, value }) => row && value !== '' && round2(value) !== row.attendu),
  [drafts, byId]);
  // Le reçu saisi est le TOTAL du mois, part « sur retard » comprise : le
  // serveur remet celle-ci à zéro (dev 2026-11-12, n°565 : août posé à 0
  // affichait encore 338 € saisis « sur retard », dans la grille et le relevé).
  const recEdits = useMemo(() => Object.entries(recDrafts)
    .map(([id, v]) => ({ row: byId.get(id), value: v }))
    .filter(({ row, value }) => row && value !== '' && round2(value) !== row.recu
      // Mois à venir : seule une remise à zéro passe (facturation, 27/11/2026).
      && !(row.futur && round2(value) !== 0)),
  [recDrafts, byId]);
  // Montant tapé sur un mois à venir : il n'est pas envoyé, on le dit.
  const futureRecTyped = useMemo(() => Object.entries(recDrafts)
    .some(([id, v]) => byId.get(id)?.futur && v !== '' && round2(v) !== 0), [recDrafts, byId]);
  // Reste dû : seulement un mois passé ou en cours, et seulement si la valeur change.
  const resteEdits = useMemo(() => Object.entries(resteDrafts)
    .map(([id, v]) => ({ row: byId.get(id), value: v }))
    .filter(({ row, value }) => row && !row.futur && value !== '' && round2(value) !== row.reste),
  [resteDrafts, byId]);
  const picked = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);
  const deferTotal = round2(picked.reduce((s, r) => s + round2(drafts[r.id] ?? r.reste), 0));
  // Mois de destination possibles : après le dernier mois coché.
  const lastPicked = picked.reduce((m, r) => (r.key > m ? r.key : m), '');
  const targetOptions = lastPicked ? rows.filter((r) => r.key > lastPicked) : [];
  // Au-delà de l'échéancier, jusqu'à la fin du contrat : repérés par leur mois, ils n'ont pas encore de ligne.
  const lastMonth = contractLastMonths?.[entity] || null;
  const laterMonths = useMemo(() => monthsToContractEnd(rows[rows.length - 1]?.key, lastMonth), [rows, lastMonth]);
  const deferTarget = useMemo(() => {
    if (!deferTo) return null;
    if (laterMonths.includes(deferTo)) return { key: deferTo, label: formatMonthLabel(deferTo), later: true };
    return byId.get(deferTo) || null;
  }, [deferTo, laterMonths, byId]);
  // Premier mois libre après la fin du contrat (serveur) ; absent = client à l'année ou facturation arrêtée.
  const endSlot = contractEndSlots?.[entity] || null;
  const toEnd = deferTo === CONTRACT_END && !!endSlot && lastPicked < endSlot;
  useEffect(() => {
    if (deferTarget && lastPicked && deferTarget.key <= lastPicked) setDeferTo('');
  }, [deferTarget, lastPicked]);
  // Ce que le report va faire, comme le serveur : chaque mois coché perd au plus
  // ce qui lui reste dû, le mois de destination reçoit la somme en plus du sien.
  const reportPlan = useMemo(() => {
    if (!isReport || !(deferTarget || toEnd)) return null;
    const moves = picked
      .map((r) => ({ r, moved: round2(Math.min(round2(drafts[r.id] ?? r.reste), r.reste)) }))
      .filter((m) => m.moved > 0);
    if (!moves.length) return null;
    const total = round2(moves.reduce((acc, m) => acc + m.moved, 0));
    const after = {};
    for (const { r, moved } of moves) after[r.id] = round2(r.attendu - moved);
    // À la fin du contrat : chaque mois sur le sien, à son montant.
    if (toEnd) {
      const months = endReportMonths(endSlot, moves.length);
      return { moves, total, after, arrivals: moves.map((m, i) => ({ key: months[i], amount: m.moved })) };
    }
    if (deferTarget.later) return { moves, total, after, arrivals: [{ key: deferTarget.key, amount: total, added: true }] };
    after[deferTarget.id] = round2(deferTarget.attendu + total);
    return { moves, total, after };
  }, [isReport, deferTarget, toEnd, endSlot, picked, drafts]);
  const pausedRows = rows.filter((r) => r.pauseActive);
  const editCount = edits.length + recEdits.length + resteEdits.length;

  // L'impact, lisible avant d'enregistrer : ce que ça change, au total.
  const impact = useMemo(() => {
    if (mode !== 'edit' || !editCount) return null;
    const sum = (list, key) => list.reduce((acc, { row, value }) => ({
      before: acc.before + row[key], after: acc.after + round2(value),
    }), { before: 0, after: 0 });
    return {
      attendu: edits.length ? sum(edits, 'attendu') : null,
      recu: recEdits.length ? sum(recEdits, 'recu') : null,
      reste: resteEdits.length ? sum(resteEdits, 'reste') : null,
    };
  }, [mode, editCount, edits, recEdits, resteEdits]);

  // Pré-remplir un plan : montant sur N mois à partir d'un mois, ou jusqu'à la
  // fin de l'échéancier. Rien n'est envoyé : la personne relit et enregistre.
  const applyPlan = useCallback(() => {
    const amount = Number(String(plan.amount).replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0 || !plan.from) return;
    const start = rows.findIndex((r) => r.id === plan.from);
    if (start < 0) return;
    const n = plan.toEnd ? rows.length - start : Math.max(1, Math.min(60, Number(plan.months) || 1));
    const next = {};
    for (const r of rows.slice(start, start + n)) next[r.id] = round2(amount);
    setDrafts((d) => ({ ...d, ...next }));
  }, [plan, rows]);

  const ready = (() => {
    if (mode === 'edit') return editCount > 0;
    if (mode === 'discount') return !!discount && picked.length > 0;
    if (mode === 'defer') return deferIsLoss ? deferTotal > 0 : !!reportPlan;
    if (mode === 'pause') return picked.length > 0;
    return false;
  })();

  const primaryLabel = (() => {
    const p = canApply ? '' : 'Proposer : ';
    if (mode === 'edit') return editCount
      ? (canApply ? `Enregistrer ${editCount} modification${editCount > 1 ? 's' : ''}` : `Proposer ${editCount} modification${editCount > 1 ? 's' : ''}`)
      : 'Modifier un montant';
    if (mode === 'discount') return discount && picked.length
      ? `${p}appliquer −${discount.percent} % sur ${picked.length} mois` : 'Choisir une réduction';
    if (mode === 'defer') {
      if (deferIsLoss) return deferTotal ? `${p}supprimer ${formatEUR(deferTotal)} (perte)` : 'Cocher des mois';
      if (!picked.length) return 'Cocher les mois à reporter';
      if (toEnd && reportPlan) return `${p}reporter ${formatEUR(reportPlan.total)} à la fin du contrat`;
      if (!deferTarget) return 'Choisir le mois de destination';
      return `${p}reporter ${formatEUR(reportPlan?.total ?? deferTotal)} sur ${deferTarget.label.toLowerCase()}`;
    }
    if (mode === 'pause') return picked.length
      ? (pauseOwed === 'never' ? `${p}mettre en pause ${picked.length} mois, rien dû` : `${p}mettre en pause ${picked.length} mois`)
      : 'Choisir des mois';
    return '';
  })();

  // Après un geste : en direction, l'annulation immédiate ; en équipe, la
  // confirmation que la demande est partie, et vers qui.
  const afterSuccess = (msg, results = []) => {
    const list = results.filter(Boolean);
    const pending = list.filter((r) => r?.pending);
    const opIds = list.map((r) => r?.operation_id).filter(Boolean);
    if (pending.length) {
      onShowToast?.(pending.length > 1 ? `${pending.length} demandes envoyées à la direction` : 'Demande envoyée à la direction', 'success');
      setLastRequest(pending.length > 1 ? `${pending.length} demandes` : (pending[0].label || 'demande'));
      setRequests(null);
    } else {
      onShowToast?.(msg, 'success');
    }
    setDrafts({});
    setRecDrafts({});
    setResteDrafts({});
    setSelected(new Set());
    setReason('');
    setLastOps(opIds);
    setOps(null);
    setTrace(null);
    onDone?.();
  };

  const submit = useCallback(async () => {
    if (!ready || saving) return;
    setSaving(true);
    const note = reason.trim() || null;
    try {
      if (mode === 'edit') {
        const results = [];
        if (edits.length) {
          results.push(await apiClient.post(`${base}/expected`, {
            entries: edits.map(({ row, value }) => ({ period: row.key, [entity]: round2(value) })),
            reason: note,
          }));
        }
        if (recEdits.length) {
          results.push(await apiClient.post(`${base}/received`, {
            entries: recEdits.map(({ row, value }) => ({ period: row.key, [entity]: round2(value) })),
            reason: note,
          }));
        }
        // Un reste dû corrigé = un ajustement de créance par mois, dans l'ordre.
        for (const { row, value } of resteEdits) {
          results.push(await apiClient.post(`${base}/outstanding`, {
            entity, period: row.key, remaining: round2(value), reason: note,
          }));
        }
        const parts = [];
        if (edits.length) parts.push(`${edits.length} attendu${edits.length > 1 ? 's' : ''}`);
        if (recEdits.length) parts.push(`${recEdits.length} reçu${recEdits.length > 1 ? 's' : ''}`);
        if (resteEdits.length) parts.push(`${resteEdits.length} reste${resteEdits.length > 1 ? 's' : ''} dû${resteEdits.length > 1 ? 's' : ''}`);
        afterSuccess(`${parts.join(', ')} fixé${editCount > 1 ? 's' : ''} à la main`, results);
      } else if (mode === 'discount') {
        const r = await apiClient.post(`${base}/expected`, {
          entries: picked.map((row) => ({ period: row.key, [entity]: reduced(row) })),
          reason: `Réduction « ${discount.label} » (−${discount.percent} %)${note ? ` — ${note}` : ''}`,
          kind: 'discount',
          discount_label: discount.label,
          discount_percent: discount.percent,
        });
        afterSuccess(`Réduction « ${discount.label} » appliquée sur ${picked.length} mois`, [r]);
      } else if (mode === 'defer' && deferIsLoss) {
        const r = await apiClient.post(`${base}/expected-correction`, {
          entity,
          removals: picked
            .map((row) => ({ period_id: row.id, amount: round2(drafts[row.id] ?? row.reste) }))
            .filter((x) => x.amount > 0),
          defer_to: null,
          reason: note,
        });
        afterSuccess(`${formatEUR(r?.retire ?? deferTotal)} supprimé (perte)`, [r]);
      } else if (mode === 'defer') {
        const r = await apiClient.post(`${base}/expected-correction`, {
          entity,
          removals: reportPlan.moves.map(({ r: row, moved }) => ({ period_id: row.id, amount: moved })),
          ...(toEnd ? { to_contract_end: true } : { [deferTarget.later ? 'defer_to_month' : 'defer_to']: deferTo }),
          reason: note,
        });
        afterSuccess(`${formatEUR(r?.retire ?? reportPlan.total)} reporté ${toEnd ? 'à la fin du contrat' : `sur ${deferTarget.label.toLowerCase()}`}`, [r]);
        setDeferTo('');
      } else if (mode === 'pause') {
        const r = await apiClient.post(`${base}/expected/pause`, {
          periods: picked.map((row) => row.key), until: pauseUntil || null, reason: note, owed: pauseOwed,
        });
        afterSuccess(`${picked.length} mois en pause${pauseUntil ? ` jusqu'au ${formatDateFR(pauseUntil)}` : ''}${pauseOwed === 'never' ? ' · rien dû, passé en perte' : ' · à rattraper'}`, [r]);
      }
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Enregistrement impossible', 'error');
    } finally {
      setSaving(false);
    }
  }, [ready, saving, base, reason, mode, edits, recEdits, resteEdits, editCount, entity, picked, discount, deferIsLoss, deferTo, deferTarget, toEnd, reportPlan, drafts, deferTotal, pauseUntil, pauseOwed, onShowToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const resume = useCallback(async (keys) => {
    try {
      const r = await apiClient.post(`${base}/expected/resume`, { periods: keys });
      if (r?.pending) {
        onShowToast?.('Demande de reprise envoyée à la direction', 'success');
        setLastRequest(r.label || 'demande');
        setRequests(null);
      } else {
        onShowToast?.(`Pause levée sur ${r?.count ?? keys?.length ?? ''} mois`, 'success');
        setLastOps(r?.operation_id ? [r.operation_id] : []);
      }
      setOps(null);
      setTrace(null);
      onDone?.();
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Reprise impossible', 'error');
    }
  }, [base, onDone, onShowToast]);

  // Annuler une ou plusieurs opérations (les plus récentes d'abord : un
  // « Annuler » après un enregistrement qui a produit deux gestes défait
  // les deux). Le serveur refuse si un mois a bougé depuis.
  const revert = useCallback(async (ids) => {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (!list.length || reverting) return;
    setReverting(list[0]);
    let done = 0;
    try {
      for (const id of list) {
        await apiClient.post(`${base}/operations/${id}/revert`, {});
        done += 1;
      }
      onShowToast?.(done > 1 ? `${done} opérations annulées` : 'Opération annulée : l’état d’avant est rétabli', 'success');
    } catch (e) {
      onShowToast?.(e?.data?.detail || 'Annulation impossible', 'error');
    } finally {
      setReverting(null);
      setConfirmId(null);
      setLastOps((l) => l.filter((id) => !list.slice(0, done).includes(id)));
      loadOps();
      setTrace(null);
      if (done) onDone?.();
    }
  }, [base, reverting, loadOps, onDone, onShowToast]);

  if (!open) return null;

  const entityLabel = entity === 'owner' ? 'Owner' : "Opti'lex";
  // Relevé et historique se lisent : ni motif, ni bouton d'action.
  const readOnly = mode === 'history' || mode === 'statement';
  const modes = hasStatement ? MODES : MODES.filter((m) => m.key !== 'statement');
  const showCheck = mode !== 'edit' && !readOnly;
  const gridCols = mode === 'edit'
    ? 'minmax(104px, 1fr) 84px 88px 84px 122px 104px 104px 104px'
    : `${showCheck ? '28px ' : ''}minmax(120px, 1.2fr) 110px 100px 100px 124px minmax(120px, 1fr)`;

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="expected-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 10060,
          background: 'rgba(23,23,26,0.34)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.99 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 'min(960px, 100%)', maxHeight: '90vh',
            display: 'flex', flexDirection: 'column',
            background: '#fff', borderRadius: 14,
            boxShadow: '0 24px 64px rgba(17,24,39,0.22)',
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
            overflow: 'hidden',
          }}
        >
          {/* En-tête : quoi, pour qui, quelle entité */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '16px 20px 12px', borderBottom: `1px solid ${N.borderSft}`,
          }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: N.text }}>Attendus</div>
              <div style={{
                fontSize: 12, color: N.textMuted, marginTop: 2,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {client?.company_name || client?.societe || '—'}{client?.numero_client ? ` · ${client.numero_client}` : ''}
              </div>
            </div>
            {mode !== 'history' && (
              <Segmented
                value={entity}
                onChange={setEntity}
                options={[{ key: 'owner', label: 'Owner' }, { key: 'optilex', label: "Opti'lex" }]}
              />
            )}
            <button type="button" onClick={onClose} style={{ ...btn('ghost'), padding: 4 }}>
              <X size={16} />
            </button>
          </div>

          {/* Les onglets : le relevé d'abord, puis les gestes */}
          <div style={{ padding: '12px 20px 0', borderBottom: `1px solid ${N.borderSft}` }}>
            <div style={{ display: 'flex', gap: 4 }}>
              {modes.map((m) => {
                const active = mode === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMode(m.key)}
                    style={{
                      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '8px 12px 10px', border: 'none', background: 'transparent',
                      cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
                      fontWeight: active ? 700 : 500, color: active ? N.text : N.textMuted,
                      transition: 'color 0.15s',
                      marginLeft: m.key === 'history' ? 'auto' : 0,
                    }}
                  >
                    <m.Icon size={14} strokeWidth={1.9} style={{ color: active ? N.text : N.textFaint }} />
                    {m.label}
                    {active && (
                      <motion.span
                        layoutId="tsf-expected-mode"
                        transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                        style={{ position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, background: N.text, borderRadius: 2 }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11.5, color: N.textMuted, padding: '8px 0 12px', lineHeight: 1.5 }}>
              {MODES.find((m) => m.key === mode)?.hint}
            </div>

            {/* Panneau propre au geste */}
            {mode === 'edit' && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                padding: '8px 12px', marginBottom: 12, borderRadius: 9, background: N.sideBg,
              }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: N.text }}>Plan</span>
                <span style={{ fontSize: 12, color: N.textMuted }}>attendu de</span>
                <AmountInput value={plan.amount} onChange={(v) => setPlan((p) => ({ ...p, amount: v }))} placeholder="0,00" />
                <span style={{ fontSize: 12, color: N.textMuted }}>à partir de</span>
                <select value={plan.from} onChange={(e) => setPlan((p) => ({ ...p, from: e.target.value }))} style={{ ...input, minWidth: 170 }}>
                  <option value="">Choisir le mois…</option>
                  {rows.filter((r) => r.courant || r.futur).map((r) => (
                    <option key={r.id} value={r.id}>{r.label}{r.courant ? ' (ce mois-ci)' : ''}</option>
                  ))}
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: N.textMuted }}>
                  <span>sur</span>
                  <input
                    type="number" min={1} max={60}
                    value={plan.months}
                    disabled={plan.toEnd}
                    onChange={(e) => setPlan((p) => ({ ...p, months: e.target.value }))}
                    style={{ ...input, width: 58, textAlign: 'right', opacity: plan.toEnd ? 0.5 : 1 }}
                  />
                  <span>mois</span>
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: N.text, cursor: 'pointer' }}>
                  <input type="checkbox" checked={plan.toEnd} onChange={(e) => setPlan((p) => ({ ...p, toEnd: e.target.checked }))} style={{ accentColor: N.text }} />
                  définitif, jusqu’à la fin de l’échéancier
                </label>
                <button
                  type="button"
                  onClick={applyPlan}
                  disabled={!plan.from || plan.amount === ''}
                  style={{ ...btn('solid'), marginLeft: 'auto', opacity: !plan.from || plan.amount === '' ? 0.5 : 1 }}
                >
                  Pré-remplir
                </button>
                <span style={{ flexBasis: '100%', fontSize: 11, color: N.textFaint, lineHeight: 1.5 }}>
                  Rien n’est envoyé : les mois se pré-remplissent ci-dessous, vous relisez, puis vous enregistrez. Après le plan, les mois suivants gardent leur attendu de base.
                </span>
              </div>
            )}
            {mode === 'discount' && (
              <DiscountPicker
                discounts={discounts}
                discountId={discountId}
                onPick={setDiscountId}
                creating={creating}
                onCreating={setCreating}
                draft={newDiscount}
                onDraft={setNewDiscount}
                onCreate={createDiscount}
                onArchive={archiveDiscount}
              />
            )}
            {mode === 'defer' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 12 }}>
                <div>
                  <Segmented
                    value={deferKind}
                    onChange={setDeferKind}
                    options={[{ key: 'report', label: 'Reporter' }, { key: 'loss', label: 'Supprimer (perte)' }]}
                  />
                </div>
                {deferKind === 'report' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: N.textMuted }}>Cocher les mois à reporter, puis reporter sur</span>
                    <select
                      value={deferTo}
                      onChange={(e) => setDeferTo(e.target.value)}
                      disabled={!picked.length}
                      style={{ ...input, minWidth: 230, borderColor: deferTo ? N.text : N.border, opacity: picked.length ? 1 : 0.5 }}
                    >
                      <option value="">{picked.length ? 'Choisir le mois de destination…' : 'Cocher d’abord les mois'}</option>
                      {endSlot && lastPicked < endSlot && <option value={CONTRACT_END}>À la fin du contrat</option>}
                      {targetOptions.map((r) => (
                        <option key={r.id} value={r.id}>{r.label}{r.courant ? ' (ce mois-ci)' : ''} · {formatEUR(r.attendu)}</option>
                      ))}
                      {picked.length > 0 && laterMonths.map((key) => <option key={key} value={key}>{formatMonthLabel(key)}</option>)}
                    </select>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: N.textMuted }}>Cocher les mois dont l’attendu est retiré : le montant part en perte, rien n’est reporté.</span>
                    <button
                      type="button"
                      onClick={() => setSelected(new Set(rows.filter((r) => selectable(r) && r.passe).map((r) => r.id)))}
                      style={btn('solid')}
                    >
                      Les créances antérieures
                    </button>
                  </div>
                )}
              </div>
            )}
            {mode === 'pause' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 12 }}>
                {/* Ce que le client devra sur la pause : ça dépend de la
                    situation de la société, c'est la direction qui tranche. */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    { key: 'later', label: 'Il réglera ces mois plus tard', hint: 'l’attendu reste et redevient dû à la reprise' },
                    { key: 'never', label: 'Il ne devra rien sur la pause', hint: 'l’attendu de ces mois est retiré et part en perte' },
                  ].map((o) => {
                    const on = pauseOwed === o.key;
                    return (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() => setPauseOwed(o.key)}
                        style={{
                          flex: '1 1 240px', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                          padding: '9px 12px', borderRadius: 9,
                          border: `1px solid ${on ? (o.key === 'never' ? N.red : N.text) : N.borderSft}`,
                          background: on ? (o.key === 'never' ? '#fffafa' : N.sideBg) : '#fff',
                          transition: 'background 0.12s, border-color 0.12s',
                        }}
                      >
                        <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: on && o.key === 'never' ? N.red : N.text }}>
                          {o.label}
                        </span>
                        <span style={{ display: 'block', fontSize: 11, color: N.textMuted, marginTop: 2 }}>{o.hint}</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: N.textMuted }}>Reprise le</span>
                  <input type="date" value={pauseUntil} onChange={(e) => setPauseUntil(e.target.value)} style={{ ...input, width: 150 }} />
                  <span style={{ fontSize: 11.5, color: N.textFaint }}>
                    Sans date, la pause dure jusqu’à ce que vous la leviez.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelected(new Set(rows.filter((r) => selectable(r) && !r.passe).map((r) => r.id)))}
                    style={{ ...btn('solid'), marginLeft: 'auto' }}
                  >
                    Ce mois et les suivants
                  </button>
                </div>
                {pausedRows.length > 0 && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                    padding: '8px 11px', borderRadius: 9, background: N.slateBg, color: N.slate, fontSize: 12,
                  }}>
                    <PauseCircle size={14} />
                    <span style={{ flex: '1 1 200px' }}>
                      <strong>{pausedRows.length} mois en pause</strong>
                      {' '}({pausedRows.map((r) => r.label).slice(0, 4).join(', ')}{pausedRows.length > 4 ? '…' : ''})
                    </span>
                    <button type="button" onClick={() => resume(null)} style={btn('solid')}>
                      <Play size={12} /> Tout reprendre
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Le corps : le tableau des mois, ou l'historique des opérations */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {mode === 'statement' ? (
              <StatementView
                account={account}
                entityLabel={entityLabel}
                nowKey={nowKey}
                explainedByMonth={explainedByMonth}
                upcoming={upcoming}
              />
            ) : mode === 'history' ? (
              <>
                <RequestsList
                  requests={requests}
                  currentUserId={currentUserId}
                  canApply={canApply}
                  onWithdraw={withdrawRequest}
                />
                <OperationsList
                  ops={ops}
                  confirmId={confirmId}
                  onConfirm={setConfirmId}
                  reverting={reverting}
                  onRevert={(id) => revert([id])}
                  canRevert={canApply}
                />
              </>
            ) : (
              <>
                <div style={{
                  display: 'grid', gridTemplateColumns: gridCols, gap: 10,
                  padding: '8px 20px', background: N.sideBg, position: 'sticky', top: 0, zIndex: 1,
                  fontSize: 10.5, fontWeight: 500, color: N.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em',
                }}>
                  {showCheck && <span />}
                  <span>Mois</span>
                  <span style={{ textAlign: 'right' }}>Attendu {entityLabel}</span>
                  <span style={{ textAlign: 'right' }}>Reçu</span>
                  <span style={{ textAlign: 'right' }}>Reste dû</span>
                  <span>Statut</span>
                  {mode === 'edit' ? (
                    <>
                      <span style={{ textAlign: 'right' }}>Nouvel attendu</span>
                      <span style={{ textAlign: 'right' }}>Nouveau reçu</span>
                      <span style={{ textAlign: 'right' }} title="Mois passés et mois en cours : la différence devient un ajustement de créance">Nouveau reste dû</span>
                    </>
                  ) : (
                    <span style={{ textAlign: 'right' }}>
                      {mode === 'discount' ? 'Après réduction' : mode === 'defer' ? (deferIsLoss ? 'Montant retiré' : 'Après report') : 'Pause'}
                    </span>
                  )}
                </div>

                {rows.length === 0 && (
                  <div style={{ padding: 30, textAlign: 'center', color: N.textMuted, fontSize: 13 }}>Aucun mois sur ce client.</div>
                )}

                {rows.map((r) => {
                  const st = STATUS[r.status];
                  const isTarget = isReport && r.id === deferTo;
                  const canPick = selectable(r) && !isTarget;
                  const isPicked = selected.has(r.id);
                  const after = reportPlan ? reportPlan.after[r.id] : undefined;
                  // Un mois reporté, ou qui reçoit un report, reste lisible même sans attendu.
                  const ex = explained.get(r.id) || NO_EXPLAIN;
                  const pill = ex.label ? { label: ex.label, ...EXPLAIN_TONES[ex.tone] } : st;
                  // Estompé seulement s'il n'a rien à dire : un mois à 0 € expliqué reste lisible.
                  const dim = r.attendu === 0 && r.recu === 0 && r.reste === 0 && !r.pauseActive && !r.reportedTo.length && after === undefined
                    && (ex.quiet || !ex.text);
                  return (
                    <div
                      key={r.id}
                      onClick={showCheck && canPick ? () => toggle(r.id) : undefined}
                      style={{
                        display: 'grid', gridTemplateColumns: gridCols, columnGap: 10, rowGap: 3, alignItems: 'center',
                        padding: '8px 20px', fontSize: 12.5,
                        borderTop: `1px solid ${N.borderSft}`,
                        background: isPicked ? '#f4f7fb' : isTarget ? N.greenBg : 'transparent',
                        opacity: dim && mode !== 'edit' ? 0.5 : 1,
                        cursor: showCheck && canPick ? 'pointer' : 'default',
                        transition: 'background 0.12s',
                      }}
                    >
                      {showCheck && (
                        <input
                          type="checkbox"
                          checked={isPicked}
                          disabled={!canPick}
                          onChange={() => toggle(r.id)}
                          onClick={(e) => e.stopPropagation()}
                          style={{ accentColor: N.text, cursor: canPick ? 'pointer' : 'default' }}
                        />
                      )}
                      <span style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: r.courant ? 700 : 500, color: N.text }}>{r.label}</span>
                        {isTarget && (
                          <span style={{
                            marginLeft: 6, fontSize: 10, fontWeight: 600, color: N.green, background: '#fff',
                            border: `1px solid ${N.green}`, borderRadius: 3, padding: '1px 5px', verticalAlign: 'middle',
                            whiteSpace: 'nowrap',
                          }} title="Ce mois reçoit l’attendu des mois cochés, en plus du sien">
                            reçoit le report
                          </span>
                        )}
                        {/* Un report fixe aussi le montant, mais il se dit lui-même (d'où, vers où). */}
                        {r.manual && !r.reportedTo.length && !r.reportedFrom.length && (
                          <span title="Montant fixé à la main : la grille ne le réécrit plus" style={{
                            marginLeft: 6, fontSize: 10, fontWeight: 600, color: N.blue, background: N.blueBg,
                            borderRadius: 3, padding: '1px 5px', verticalAlign: 'middle',
                          }}>
                            manuel
                          </span>
                        )}
                        {r.pendingRequest && (
                          <span title="Une demande de modification attend la validation de la direction sur ce mois" style={{
                            display: 'inline-block', marginTop: 3, fontSize: 10, fontWeight: 600, color: N.amber, background: N.amberBg,
                            borderRadius: 3, padding: '1px 5px', whiteSpace: 'nowrap',
                          }}>
                            demande en attente
                          </span>
                        )}
                      </span>
                      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: N.text, fontWeight: 500 }}>
                        {formatEUR(r.attendu)}
                      </span>
                      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: N.textMuted }}>
                        {formatEUR(r.recu)}
                        {r.recuCreances > 0 && (
                          <span
                            title="Saisi « sur retard », compris dans le reçu du mois. Corriger le reçu remplace le total du mois, cette part comprise."
                            style={{ display: 'block', fontSize: 10.5, color: N.textFaint, whiteSpace: 'nowrap' }}
                          >
                            dont {formatEUR(r.recuCreances)} sur créances
                          </span>
                        )}
                      </span>
                      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: r.reste > 0 ? N.red : N.textFaint }}>
                        {formatEUR(r.reste)}
                        {r.corrected !== 0 && (
                          <span title="Reste dû corrigé à la main : ajustement de créance, attendu et reçu inchangés" style={{ display: 'block', fontSize: 10.5, color: N.amber, whiteSpace: 'nowrap' }}>
                            {r.corrected > 0 ? '+' : '−'}{formatEUR(Math.abs(r.corrected))} corrigé
                          </span>
                        )}
                      </span>
                      <span>
                        <span title={ex.quiet && ex.text ? ex.text : undefined} style={{
                          display: 'inline-block', padding: '2px 8px', borderRadius: 999,
                          background: pill.bg, color: pill.fg, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
                        }}>
                          {pill.label}
                        </span>
                        {/* Le sens du report, en toutes lettres : l'attendu du mois
                            ne change pas, la créance, elle, a bougé. */}
                        {r.deferTo.map((t, i) => (
                          <span key={`to-${i}`} title="Créance reportée sur un autre mois : l’attendu du mois est inchangé" style={{ display: 'block', fontSize: 10.5, color: N.blue, marginTop: 2, lineHeight: 1.3 }}>
                            {formatEUR(t.amount)} reporté{t.month ? ` sur ${formatMonthLabel(t.month).toLowerCase()}` : ''}
                          </span>
                        ))}
                        {r.reportSansEffet > 0 && (
                          <span title="Le mois a été modifié après le report : il ne devait plus ce montant, le report ne le déplace donc pas" style={{ display: 'block', fontSize: 10.5, color: N.amber, marginTop: 2, lineHeight: 1.3 }}>
                            {r.reportSansEffet >= r.deferredOut ? 'sans effet : le mois a changé depuis' : `dont ${formatEUR(r.reportSansEffet)} sans effet`}
                          </span>
                        )}
                        {r.deferFrom.map((f2, i) => (
                          <span key={`from-${i}`} title="Créance reçue d’un autre mois, en plus de l’attendu du mois" style={{ display: 'block', fontSize: 10.5, color: f2.effective < f2.amount ? N.amber : N.blue, marginTop: 2, lineHeight: 1.3 }}>
                            {f2.effective > 0
                              ? `reçoit ${formatEUR(f2.effective)} de ${formatMonthLabel(f2.month).toLowerCase()}${f2.effective < f2.amount ? ` (sur ${formatEUR(f2.amount)})` : ''}`
                              : `report de ${formatMonthLabel(f2.month).toLowerCase()} sans effet`}
                          </span>
                        ))}
                        {r.reportedTo.map((x, i) => (
                          <span key={`rto-${i}`} title="Attendu reporté sur un autre mois" style={{ display: 'block', fontSize: 10.5, color: N.blue, marginTop: 2, lineHeight: 1.3 }}>
                            {formatEUR(x.amount)} reporté sur {formatMonthLabel(x.month).toLowerCase()}
                          </span>
                        ))}
                        {r.reportedFrom.map((x, i) => (
                          <span key={`rfrom-${i}`} title="Attendu reçu d’un autre mois, en plus du sien" style={{ display: 'block', fontSize: 10.5, color: N.blue, marginTop: 2, lineHeight: 1.3 }}>
                            dont {formatEUR(x.amount)} reporté {deMonthLabel(x.month)}
                          </span>
                        ))}
                      </span>
                      {mode === 'edit' ? (
                        <>
                          <span style={{ textAlign: 'right' }}>
                            <AmountInput
                              width={82}
                              value={drafts[r.id] ?? ''}
                              placeholder={formatEUR(r.attendu, { withSymbol: false })}
                              onChange={(v) => setDrafts((d) => ({ ...d, [r.id]: v }))}
                            />
                          </span>
                          <span style={{ textAlign: 'right' }}>
                            {canEnterPayments && receiptEditable(r.key, r.recu) ? (
                              <AmountInput
                                width={82}
                                value={recDrafts[r.id] ?? ''}
                                placeholder={formatEUR(r.recu, { withSymbol: false })}
                                onChange={(v) => setRecDrafts((d) => ({ ...d, [r.id]: v }))}
                              />
                            ) : (
                              <span title={canEnterPayments ? FUTURE_RECEIPT_TITLE : 'Saisie des paiements non autorisée pour ce compte'} style={{ fontSize: 11.5, color: N.textFaint }}>—</span>
                            )}
                          </span>
                          <span style={{ textAlign: 'right' }}>
                            {r.futur ? (
                              <span title="Un mois à venir n’a pas encore de reste dû : modifiez son attendu" style={{ fontSize: 11.5, color: N.textFaint }}>—</span>
                            ) : (
                              <AmountInput
                                width={82}
                                value={resteDrafts[r.id] ?? ''}
                                placeholder={formatEUR(r.reste, { withSymbol: false })}
                                onChange={(v) => setResteDrafts((d) => ({ ...d, [r.id]: v }))}
                              />
                            )}
                          </span>
                        </>
                      ) : (
                        <span style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          {mode === 'discount' && isPicked && discount && (
                            <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: N.green }}>
                              {formatEUR(reduced(r))}
                            </span>
                          )}
                          {mode === 'defer' && isPicked && (
                            <AmountInput
                              value={drafts[r.id] ?? r.reste}
                              max={r.reste}
                              onChange={(v) => setDrafts((d) => ({ ...d, [r.id]: v }))}
                            />
                          )}
                          {/* Le mois de destination : son nouvel attendu, le sien plus ce qu'il reçoit. */}
                          {isTarget && after !== undefined && (
                            <span title={`${formatEUR(r.attendu)} + ${formatEUR(reportPlan.total)} reportés`} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: N.green }}>
                              {formatEUR(after)}
                            </span>
                          )}
                          {/* Reports de créance d'avant le 28/09 : sortant en moins, entrant en plus. */}
                          {mode === 'defer' && !isPicked && !isTarget && (r.deferredOut > 0 || r.deferredIn > 0) && (
                            <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: N.blue }}>
                              {r.deferredOut > 0 && <span style={{ display: 'block' }}>−{formatEUR(r.deferredOut)}</span>}
                              {r.deferredIn > 0 && (
                                <span style={{ display: 'block' }} title={r.effectiveIn < r.deferredIn ? `${formatEUR(r.deferredIn)} reportés à l’origine` : undefined}>
                                  +{formatEUR(r.effectiveIn)}
                                </span>
                              )}
                            </span>
                          )}
                          {mode === 'pause' && r.pauseActive && (
                            <button type="button" onClick={() => resume([r.key])} style={{ ...btn('solid'), padding: '4px 9px', fontSize: 11.5 }}>
                              <Play size={11} /> Reprendre
                            </button>
                          )}
                        </span>
                      )}
                      {/* D'où vient ce mois, en toutes lettres : pause (qui, quand,
                          jusqu'à quand), attendu supprimé, mois sans aucun geste. */}
                      {ex.text && !ex.quiet && (
                        <span style={{ gridColumn: showCheck ? '2 / -1' : '1 / -1', fontSize: 11, lineHeight: 1.4, color: N.textMuted }}>
                          {ex.text}
                        </span>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {/* Pied : motif + action — ou, après un geste, l'annulation immédiate */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
            padding: '12px 20px', borderTop: `1px solid ${N.borderSft}`, background: '#fff',
          }}>
            {mode === 'edit' && futureRecTyped && (
              <span role="alert" style={{ flexBasis: '100%', fontSize: 12, color: N.amber, lineHeight: 1.5 }}>
                {FUTURE_RECEIPT_MESSAGE}
              </span>
            )}
            {impact && (
              <span style={{ flexBasis: '100%', fontSize: 12, color: N.textMuted, lineHeight: 1.5 }}>
                <strong style={{ color: N.text }}>Avant d’enregistrer :</strong>
                {impact.attendu && <> attendu {formatEUR(impact.attendu.before)} → <strong style={{ color: N.text }}>{formatEUR(impact.attendu.after)}</strong> sur {edits.length} mois</>}
                {impact.recu && <>{impact.attendu ? ' · ' : ' '}reçu {formatEUR(impact.recu.before)} → <strong style={{ color: N.text }}>{formatEUR(impact.recu.after)}</strong> sur {recEdits.length} mois</>}
                {impact.reste && <>{impact.attendu || impact.recu ? ' · ' : ' '}reste dû {formatEUR(impact.reste.before)} → <strong style={{ color: N.text }}>{formatEUR(impact.reste.after)}</strong> sur {resteEdits.length} mois (créances antérieures {impact.reste.after - impact.reste.before >= 0 ? '+' : '−'}{formatEUR(Math.abs(round2(impact.reste.after - impact.reste.before)))})</>}
                {!canApply && <> · envoyé à la direction pour validation</>}
              </span>
            )}
            {isReport && reportPlan && (
              <span style={{ flexBasis: '100%', fontSize: 12, color: N.textMuted, lineHeight: 1.5 }}>
                <strong style={{ color: N.text }}>Avant d’enregistrer :</strong>
                {' '}{[
                  ...[...reportPlan.moves.map(({ r: row }) => row), ...(reportPlan.arrivals ? [] : [deferTarget])]
                    .map((row) => `${row.label.toLowerCase()} ${formatEUR(row.attendu)} → ${formatEUR(reportPlan.after[row.id])}`),
                  ...(reportPlan.arrivals || []).map((a) => `${formatMonthLabel(a.key).toLowerCase()} ${a.added ? '+ ' : ''}${formatEUR(a.amount)}`),
                ].join(' · ')}
                {' · le total dû ne change pas'}
                {!canApply && <> · envoyé à la direction pour validation</>}
              </span>
            )}
            {lastRequest && (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '6px 10px', borderRadius: 8, background: N.amberBg, color: N.amber,
                fontSize: 12, fontWeight: 500,
              }}>
                <Check size={13} /> Envoyé à la direction · en attente de validation
              </span>
            )}
            {lastOps.length > 0 && (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '6px 10px', borderRadius: 8, background: N.greenBg, color: N.green,
                fontSize: 12, fontWeight: 500,
              }}>
                <Check size={13} /> Enregistré
                <button
                  type="button"
                  onClick={() => revert(lastOps)}
                  disabled={!!reverting}
                  title="Remettre l’état d’avant, au centime"
                  style={{
                    ...btn('ghost'), padding: '2px 6px', color: N.text, fontSize: 12,
                    textDecoration: 'underline', textUnderlineOffset: 2,
                  }}
                >
                  <Undo2 size={12} /> {reverting ? 'Annulation…' : 'Annuler'}
                </button>
              </span>
            )}
            {!readOnly && (
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={canApply ? 'Motif (visible dans l’historique et le fil du client)' : 'Motif pour la direction (visible dans la demande et le fil du client)'}
                style={{ ...input, flex: '1 1 220px' }}
              />
            )}
            <button type="button" onClick={onClose} style={{ ...btn('ghost'), marginLeft: readOnly ? 'auto' : 0 }}>Fermer</button>
            {!readOnly && (
              <button
                type="button"
                onClick={submit}
                disabled={!ready || saving}
                style={{
                  ...btn('primary'),
                  background: ready ? ((mode === 'defer' && deferIsLoss) || (mode === 'pause' && pauseOwed === 'never') ? N.red : N.text) : N.sideBg,
                  color: ready ? '#fff' : N.textFaint,
                  border: 'none',
                  cursor: ready && !saving ? 'pointer' : 'default',
                }}
              >
                <Check size={13} />
                {saving ? 'Enregistrement…' : primaryLabel}
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}

// ── Pièces ──────────────────────────────────────────────────────────────────

// Couleurs du relevé : rouge = le client doit, vert = il a payé d'avance,
// gris = rien à signaler, ambre = pas encore exigible.
const ACCOUNT_TONES = {
  short:  { fg: N.red,       bg: N.redBg,   rail: N.red },
  over:   { fg: N.green,     bg: N.greenBg, rail: N.green },
  even:   { fg: N.textMuted, bg: N.sideBg,  rail: N.border },
  wait:   { fg: '#7a5a05',   bg: '#fbf5d9', rail: '#e9c46a' },
  paused: { fg: N.slate,     bg: N.slateBg, rail: N.slate },
  muted:  { fg: N.textMuted, bg: N.sideBg,  rail: N.borderSft },
  loss:   { fg: N.amber,     bg: N.amberBg, rail: N.amber },
  manual: { fg: N.blue,      bg: N.blueBg,  rail: N.blue },
};
const ACCOUNT_COLS = 'minmax(128px, 1.1fr) 104px 104px minmax(196px, 1.4fr) minmax(150px, 1fr)';

function Pill({ tone, children, title }) {
  const t = ACCOUNT_TONES[tone] || ACCOUNT_TONES.even;
  return (
    <span title={title} style={{
      display: 'inline-flex', alignItems: 'center', padding: '2px 9px', borderRadius: 999,
      background: t.bg, color: t.fg, fontSize: 11.5, fontWeight: 500, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

// Une case de l'addition en tête du relevé.
function Sum({ label, value, tone, sign }) {
  return (
    <>
      {sign && <span style={{ color: N.textFaint, fontSize: 15, fontWeight: 500 }}>{sign}</span>}
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
        <span style={{ fontSize: 10.5, color: N.textFaint, textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap' }}>{label}</span>
        <span style={{
          fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
          color: tone ? ACCOUNT_TONES[tone].fg : N.text,
        }}>{value}</span>
      </span>
    </>
  );
}

// Le relevé du client : où il en est aujourd'hui, l'addition qui y mène, puis
// chaque mois dans l'ordre, avec son écart, le solde qu'il laisse et la phrase
// qui dit où l'argent est allé. Tout vient de `buildStatement` ; la pastille
// d'un mois sans mouvement vient de `explainExpectedMonth`.
function StatementView({ account, entityLabel, nowKey, explainedByMonth, upcoming }) {
  if (!account) {
    return (
      <div style={{ padding: '36px 20px', textAlign: 'center', fontSize: 12.5, color: N.textMuted }}>
        Rien à relever en {entityLabel} : aucun attendu ni encaissement jusqu’à ce mois-ci.
      </div>
    );
  }
  const { head, totals, months } = account;
  const headTone = ACCOUNT_TONES[head.tone];
  const shownUpcoming = upcoming.slice(0, 6);
  return (
    <div>
      {/* Aujourd'hui : la position, pourquoi, et l'addition */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
        margin: '16px 20px 14px', padding: '14px 16px', borderRadius: 12,
        background: N.sideBg,
      }}>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <div style={{ fontSize: 10.5, color: N.textFaint, textTransform: 'uppercase', letterSpacing: 0.3 }}>
            Aujourd’hui · {entityLabel}
          </div>
          <div style={{ fontSize: 19, fontWeight: 600, color: head.tone === 'even' ? N.text : headTone.fg, marginTop: 2 }}>
            {head.title}
          </div>
          {head.why && <div style={{ fontSize: 12.5, color: N.textMuted, marginTop: 3, lineHeight: 1.45 }}>{head.why}</div>}
          {head.pending && (
            <div style={{ fontSize: 12.5, color: ACCOUNT_TONES.wait.fg, marginTop: 3, lineHeight: 1.45 }}>+ {head.pending}</div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Sum label={`${totals.notDue > 0 ? 'Exigible' : 'Attendu'} depuis ${totals.since}`} value={formatEUR(totals.charged)} />
          <Sum sign="−" label="Reçu" value={formatEUR(totals.paid)} />
          {totals.adjustment !== 0 && (
            <Sum sign={totals.adjustment > 0 ? '+' : '−'} label="Corrections" value={formatEUR(Math.abs(totals.adjustment))} />
          )}
          <Sum sign="=" label="Solde" value={totals.balance} tone={totals.closing > 0 ? 'short' : totals.closing < 0 ? 'over' : null} />
        </div>
      </div>

      {/* Mois par mois, du premier au mois en cours */}
      <div style={{
        display: 'grid', gridTemplateColumns: ACCOUNT_COLS, columnGap: 12,
        padding: '8px 20px 8px 23px', background: N.sideBg, position: 'sticky', top: 0, zIndex: 1,
        fontSize: 11, fontWeight: 500, color: N.textFaint, textTransform: 'uppercase', letterSpacing: 0.3,
      }}>
        <span>Mois</span>
        <span style={{ textAlign: 'right' }}>Attendu</span>
        <span style={{ textAlign: 'right' }}>Reçu</span>
        <span>Écart du mois</span>
        <span>Solde après le mois</span>
      </div>
      {months.map((m) => {
        const ex = explainedByMonth.get(m.period) || NO_EXPLAIN;
        // Mois sans mouvement : la pastille dit d'où vient le zéro.
        const pill = m.pill || { label: ex.label || (m.expected > 0 ? 'Rien demandé' : 'Aucun attendu'), tone: ex.tone || 'muted' };
        const rail = ACCOUNT_TONES[m.quiet ? 'muted' : pill.tone]?.rail || N.borderSft;
        const balance = ACCOUNT_TONES[m.balance.tone];
        // La phrase du relevé, puis ce que l'outil a enregistré sur le mois
        // (pause, geste, montant fixé à la main).
        const trace = m.quiet || m.paused ? ex.text : null;
        return (
          <React.Fragment key={m.period}>
            {m.event && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '7px 20px 7px 23px', borderTop: `1px solid ${N.borderSft}`,
                background: '#fcfcfb', fontSize: 12, color: N.textMuted,
              }}>
                <CornerDownRight size={12} style={{ color: N.textFaint, flex: 'none' }} />
                {m.event.text}
              </div>
            )}
            <div style={{
              display: 'grid', gridTemplateColumns: ACCOUNT_COLS, columnGap: 12, rowGap: 4, alignItems: 'center',
              padding: '11px 20px', borderTop: `1px solid ${N.borderSft}`, borderLeft: `3px solid ${rail}`,
              opacity: m.quiet ? 0.72 : 1,
            }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: N.text, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {m.label}
                {m.period === nowKey && <Tag title="Mois en cours">ce mois-ci</Tag>}
              </span>
              <span style={{ textAlign: 'right', fontSize: 13, color: N.text, fontVariantNumeric: 'tabular-nums' }}>
                {m.paused
                  ? <span style={{ color: N.textFaint, textDecoration: m.expected > 0 ? 'line-through' : 'none' }} title="En pause : rien n’est demandé">{formatEUR(m.expected)}</span>
                  : formatEUR(m.charged)}
              </span>
              <span style={{ textAlign: 'right', fontSize: 13, color: m.paid > 0 ? N.text : N.textFaint, fontVariantNumeric: 'tabular-nums' }}>
                {formatEUR(m.paid)}
              </span>
              <span><Pill tone={pill.tone} title={m.quiet ? ex.text || undefined : undefined}>{pill.label}</Pill></span>
              <span style={{ fontSize: 13, fontWeight: 500, color: m.balance.tone === 'even' ? N.textMuted : balance.fg }}>
                {m.balance.label}
                {m.balance.note && (
                  <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: ACCOUNT_TONES.wait.fg }}>+ {m.balance.note}</span>
                )}
              </span>
              {(m.text || trace) && (
                <span style={{ gridColumn: '1 / -1', fontSize: 12, color: N.textMuted, lineHeight: 1.5 }}>
                  {m.text}
                  {m.text && trace ? ' ' : ''}
                  {trace && <span style={{ color: N.textFaint }}>{trace}{/[.!?]$/.test(trace) ? '' : '.'}</span>}
                </span>
              )}
            </div>
          </React.Fragment>
        );
      })}

      {/* Les mois à venir : ce qui sera demandé, sans histoire encore */}
      {upcoming.length > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
          padding: '12px 20px 16px', borderTop: `1px solid ${N.border}`,
        }}>
          <span style={{ fontSize: 11, fontWeight: 500, color: N.textFaint, textTransform: 'uppercase', letterSpacing: 0.3 }}>À venir</span>
          {shownUpcoming.map((r) => (
            <span key={r.id} style={{
              fontSize: 12, color: N.textMuted, padding: '3px 9px', borderRadius: 999, border: `1px solid ${N.borderSft}`,
              whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
            }}>
              {r.label} · <strong style={{ color: N.text, fontWeight: 500 }}>{formatEUR(r.attendu)}</strong>
              {r.pauseActive ? ' · en pause' : ''}
            </span>
          ))}
          {upcoming.length > shownUpcoming.length && (
            <span style={{ fontSize: 12, color: N.textFaint }}>
              + {upcoming.length - shownUpcoming.length} mois
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// L'historique des gestes, du plus récent au plus ancien. Annuler se fait en
// deux temps sur la ligne (pas de boîte de dialogue du navigateur) : la
// directrice voit ce qu'elle annule, et confirme au même endroit.
function OperationsList({ ops, confirmId, onConfirm, reverting, onRevert, canRevert = true }) {
  if (ops === null) {
    return <div style={{ padding: 30, textAlign: 'center', color: N.textMuted, fontSize: 13 }}>Chargement…</div>;
  }
  if (ops.length === 0) {
    return <div style={{ padding: 30, textAlign: 'center', color: N.textMuted, fontSize: 13 }}>Aucune opération sur ce client.</div>;
  }
  return (
    <div style={{ padding: '2px 20px 10px' }}>
      {ops.map((o, i) => {
        const done = !!o.reverted_at;
        const asking = confirmId === o.id;
        const busy = reverting === o.id;
        return (
          <div
            key={o.id}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 14,
              padding: '11px 0', borderTop: i === 0 ? 'none' : `1px solid ${N.borderSft}`,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 12.5, lineHeight: 1.45,
                color: done ? N.textFaint : N.text,
                textDecoration: done ? 'line-through' : 'none',
              }}>
                <strong>{o.author_name || 'Quelqu’un'}</strong> {o.label}.
              </div>
              {o.reason && (
                <div style={{ fontSize: 11.5, color: N.textMuted, fontStyle: 'italic', marginTop: 2 }}>
                  « {o.reason} »
                </div>
              )}
              <div style={{ fontSize: 11, color: N.textFaint, marginTop: 3 }}>
                {fmtWhen(o.created_at)}
                {done && ` · annulée le ${fmtWhen(o.reverted_at)}${o.reverted_by ? ` par ${o.reverted_by}` : ''}`}
                {!done && !o.revertible && o.blocked_reason && ` · ${o.blocked_reason} : à corriger à la main`}
              </div>
            </div>
            <div style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {done ? (
                <Tag>Annulée</Tag>
              ) : !canRevert ? null : !o.revertible ? (
                <Tag title={o.blocked_reason || ''}>Non annulable</Tag>
              ) : asking ? (
                <>
                  <button
                    type="button"
                    onClick={() => onRevert(o.id)}
                    disabled={busy}
                    style={{ ...btn('primary'), background: N.red, border: 'none', padding: '6px 11px', fontSize: 12 }}
                  >
                    <Undo2 size={12} /> {busy ? 'Annulation…' : 'Confirmer l’annulation'}
                  </button>
                  <button type="button" onClick={() => onConfirm(null)} disabled={busy} style={{ ...btn('ghost'), padding: '6px 8px', fontSize: 12 }}>
                    Garder
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onConfirm(o.id)}
                  title="Remettre l’état d’avant, au centime"
                  style={{ ...btn('solid'), padding: '6px 11px', fontSize: 12 }}
                >
                  <Undo2 size={12} /> Annuler
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Les demandes de l'équipe sur ce client : en attente d'abord, puis traitées.
// L'auteur peut retirer une demande tant qu'elle attend ; la direction la
// traite dans l'onglet « Validations » de la page, où elle voit tous les clients.
const REQUEST_STATUS = {
  pending:   { label: 'En attente de validation', bg: N.amberBg, fg: N.amber },
  approved:  { label: 'Validée',                  bg: N.greenBg, fg: N.green },
  rejected:  { label: 'Refusée',                  bg: N.redBg,   fg: N.red },
  withdrawn: { label: 'Retirée',                  bg: N.sideBg,  fg: N.textMuted },
};

function RequestsList({ requests, currentUserId, canApply, onWithdraw }) {
  if (!requests || requests.length === 0) return null;
  const ordered = [...requests].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
  return (
    <div style={{ padding: '10px 20px 0' }}>
      <div style={{ fontSize: 10.5, fontWeight: 500, color: N.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
        Demandes de modification
      </div>
      {ordered.map((r) => {
        const st = REQUEST_STATUS[r.status] || REQUEST_STATUS.pending;
        const mine = currentUserId && String(r.requested_by) === String(currentUserId);
        return (
          <div key={r.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '9px 0', borderTop: `1px solid ${N.borderSft}` }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, lineHeight: 1.45, color: r.status === 'pending' ? N.text : N.textMuted }}>
                <strong>{r.requested_by_name || 'Quelqu’un'}</strong> demande de {r.label}.
              </div>
              {r.reason && <div style={{ fontSize: 11.5, color: N.textMuted, fontStyle: 'italic', marginTop: 2 }}>« {r.reason} »</div>}
              <div style={{ fontSize: 11, color: N.textFaint, marginTop: 3 }}>
                {fmtWhen(r.requested_at)}
                {r.status === 'approved' && r.decided_by_name && ` · validée par ${r.decided_by_name} le ${fmtWhen(r.decided_at)}`}
                {r.status === 'rejected' && ` · refusée${r.decided_by_name ? ` par ${r.decided_by_name}` : ''}${r.decision_note ? ` : ${r.decision_note}` : ''}`}
                {r.status === 'pending' && r.drift && ` · ${r.drift}`}
              </div>
            </div>
            <div style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: 999, background: st.bg, color: st.fg, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                {st.label}
              </span>
              {r.status === 'pending' && (mine || canApply) && (
                <button type="button" onClick={() => onWithdraw(r.id)} style={{ ...btn('ghost'), padding: '4px 8px', fontSize: 12 }}>
                  Retirer
                </button>
              )}
            </div>
          </div>
        );
      })}
      <div style={{ height: 8 }} />
    </div>
  );
}

function Tag({ children, title }) {
  return (
    <span title={title} style={{
      display: 'inline-block', padding: '3px 8px', borderRadius: 999,
      background: N.sideBg, color: N.textMuted, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

function Segmented({ value, onChange, options }) {
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', background: '#f1eee9',
      border: `1px solid ${N.border}`, borderRadius: 8, padding: 2, gap: 2,
    }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            style={{
              position: 'relative', height: 24, padding: '0 12px', border: 'none', borderRadius: 6,
              background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5,
              fontWeight: active ? 600 : 500, color: active ? N.text : N.textMuted, whiteSpace: 'nowrap',
            }}
          >
            {active && (
              <motion.span
                layoutId="tsf-expected-entity"
                transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                style={{
                  position: 'absolute', inset: 0, background: '#fff', borderRadius: 6,
                  boxShadow: '0 1px 3px rgba(15,15,15,0.12), 0 0 0 1px rgba(15,15,15,0.04)',
                }}
              />
            )}
            <span style={{ position: 'relative', zIndex: 1 }}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function AmountInput({ value, onChange, max, placeholder, width = 96 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <input
        type="number"
        min={0}
        max={max}
        step="0.01"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') { onChange(''); return; }
          let v = Number(raw);
          if (!Number.isFinite(v)) return;
          if (v < 0) v = 0;
          if (max !== undefined && v > max) v = max;
          onChange(v);
        }}
        style={{
          ...input, width, padding: '5px 8px', textAlign: 'right',
          fontWeight: 500, fontVariantNumeric: 'tabular-nums',
        }}
      />
      <span style={{ color: N.textFaint, fontSize: 12 }}>€</span>
    </span>
  );
}

function DiscountPicker({
  discounts, discountId, onPick, creating, onCreating, draft, onDraft, onCreate, onArchive,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, color: N.textMuted }}>Réduction</span>
        <select
          value={discountId}
          onChange={(e) => onPick(e.target.value)}
          style={{ ...input, minWidth: 260 }}
          disabled={discounts === null}
        >
          <option value="">{discounts === null ? 'Chargement…' : discounts.length ? 'Choisir dans le catalogue…' : 'Aucune réduction : créez-en une'}</option>
          {(discounts || []).map((d) => (
            <option key={d.id} value={d.id}>{d.label} · −{d.percent} %</option>
          ))}
        </select>
        {discountId && (
          <button
            type="button"
            title="Retirer du catalogue (les montants déjà appliqués restent)"
            onClick={() => onArchive(discountId)}
            style={{ ...btn('ghost'), color: N.textFaint }}
          >
            <Trash2 size={13} />
          </button>
        )}
        <button type="button" onClick={() => onCreating(!creating)} style={{ ...btn('solid'), marginLeft: 'auto' }}>
          <Plus size={13} /> Nouvelle réduction
        </button>
      </div>
      <AnimatePresence initial={false}>
        {creating && (
          <motion.div
            key="new-discount"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
              padding: '10px 12px', borderRadius: 9, background: N.sideBg,
            }}>
              <input
                value={draft.label}
                onChange={(e) => onDraft({ ...draft, label: e.target.value })}
                placeholder="Nom (ex. Fidélité, Multi-structures…)"
                style={{ ...input, flex: '1 1 180px' }}
              />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="number" min={1} max={100} step="0.5"
                  value={draft.percent}
                  onChange={(e) => onDraft({ ...draft, percent: e.target.value })}
                  placeholder="10"
                  style={{ ...input, width: 74, textAlign: 'right' }}
                />
                <span style={{ fontSize: 12, color: N.textMuted }}>%</span>
              </span>
              <input
                value={draft.reason}
                onChange={(e) => onDraft({ ...draft, reason: e.target.value })}
                placeholder="Pourquoi (optionnel)"
                style={{ ...input, flex: '1 1 160px' }}
              />
              <button type="button" onClick={onCreate} style={btn('primary')}>
                <Check size={13} /> Créer
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div style={{ fontSize: 11, color: N.textFaint, lineHeight: 1.5 }}>
        La réduction écrit le montant réduit dans l’attendu des mois cochés (visible
        dans l’historique avec son nom). Elle ne recalcule rien après coup : un état de
        compte reste opposable.
      </div>
    </div>
  );
}
