import { useCallback, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion as Motion } from "framer-motion";
import { CheckCheck, History } from "lucide-react";
import { createCalculator, money, ZERO } from "./calculation.js";
import { emptyDraft, parseDraft, statementModel } from "./model.js";
import {
  addMonths,
  auditDetail,
  auditValue,
  baseCaption,
  choiceLabel,
  crossMonthLabel,
  paidDayOf,
  saleState,
  signedDayOf,
  dayMonthLabel,
  decimalLabel,
  financeBadge,
  formatTime,
  monthLabel,
  ofMonth,
  safeMoney,
  saleTimeline,
  saveFile,
  signedMonthOf,
  signedParis,
} from "./presentation.js";
import {
  entryIndex,
  filterSales,
  carriedOf,
  grossOf,
  groupTotals,
  latestTierRule,
  pendingBreakdown,
  periodsOf,
  saleCounts,
  MISSED_STATUSES,
  missedOf,
  sortSales,
  statementSettings,
  statusFor,
  teamEntryIndex,
  teamRows,
  teamShareOf,
  teamTotals,
  tierFromMonth,
} from "./team.js";
import { isStaleRevision } from "./api.js";
import { alertText, payrollAlerts, rowAlerts } from "./payroll.js";
import { Modal } from "./ui.jsx";
import { stickyColumn } from "./sticky.js";
import { ActualCellEditor, BonusEditor, DealEditor, FixedEditor, RulesEditor } from "./editors.jsx";
import { calculationParts, resolveDeal } from "./dealCalculation.js";
import { RemunerationBreakdown } from "./RemunerationBreakdown.jsx";
import { MonthNav } from "./MonthNav.jsx";
import { TeamList } from "./TeamList.jsx";
import { PersonCalc, PersonHero } from "./PersonCard.jsx";
import { personFigures } from "./ticket.js";
import { SaleChoice } from "./SaleChoice.jsx";
import { ReconcileView } from "./Reconcile.jsx";
import { cutoffKey, cutoffsOf, paidOutOf, tiedToTier } from "./reconcile.js";
import { openPoints, pointsOf, settlePoint } from "./points.js";
import { payslipOf } from "./payslip.js";
import { SalesTable } from "./SalesTable.jsx";
import { TeamShareTable } from "./TeamShareTable.jsx";
import { entryOffset, EXIT, INDICATOR, SPRING_UI, TABLE_DELAY } from "./motion.js";
import "./variables.css";


const STALE_MESSAGE =
  "Un autre utilisateur a modifié les variables. Rechargez cette page avant de continuer.";
const SAVE_FAILED_MESSAGE =
  "Enregistrement impossible : les dernières modifications n’ont pas été appliquées. Réessayez.";
const PAGE_SIZE = 25;
const NO_FILTERS = { status: "ALL", channel: "ALL", query: "" };
const COEFFICIENT = /^\d+(?:[.,]\d+)?$/;
// Montant d'une cellule, null s'il ne se calcule pas (compté dans les nombres, pas dans les sous-totaux).
const valueOf = (calc, ref) => {
  try {
    return calc.value(ref);
  } catch {
    return null;
  }
};
// Base « total × 80 % » de l'Excel dans une formule de vente ou de part d'équipe.
const TOTAL_BASE = /\/0\.7\*0\.8\/12\)?$/;
// Choix sur une vente ou sur la part d'équipe d'un head (SaleChoice) : réglages « sale:<contrat> » et
// « team:<contrat> » du brouillon, appliqués par le serveur.
const SALE_KEY = /^(sale|team):/;
const saleChoicesOf = (d) => JSON.stringify(Object.entries(d?.settings || {}).filter(([k]) => SALE_KEY.test(k)).sort(([a], [b]) => a.localeCompare(b)));
const SALE_CHOICE_ACTION = "Choix sur une vente";
const TEAM_CHOICE_ACTION = "Choix sur une part d’équipe";

// source : données CRM lues en direct. initialDraft : brouillon partagé du serveur.
// saveDraft(body) → { draft } ; rien n'est appliqué tant que le serveur n'a pas répondu.
export default function VariablesWorkbench({ source, initialDraft, saveDraft, saveTierRule, reload, darkMode = false }) {
  const loaded = useMemo(() => {
    try {
      return { draft: parseDraft(initialDraft), error: null };
    } catch {
      return {
        draft: emptyDraft(source.sha256),
        error: "Le brouillon enregistré ne peut pas être relu. Il a été conservé ; aucune réécriture automatique.",
      };
    }
  }, [initialDraft, source.sha256]);
  // Choix « valider toutes les ventes du mois » en cours d'enregistrement : {statementId, value}, gardé ici pour que la
  // carte montre le nouveau choix et le recalcul jusqu'au bout, même si elle se redessine.
  const [tierPending, setTierPending] = useState(null);
  const [draft, storeDraft] = useState(loaded.draft),
    // Bloquant (brouillon illisible ou révision dépassée) : plus aucune écriture avant rechargement.
    [blockingError, setBlockingError] = useState(loaded.error),
    // Échec ponctuel (réseau) : rien n'a été appliqué, une nouvelle tentative reste possible.
    [saveError, setSaveError] = useState(""),
    [toast, setToast] = useState(null);
  const saving = useRef(false);
  // Dernier brouillon connu, lisible entre deux enregistrements qui se suivent (choix sur les écarts possibles).
  const latestDraft = useRef(draft);
  function setDraft(next) {
    latestDraft.current = next;
    storeDraft(next);
  }
  const salesPane = useRef(null);
  const paneRef = useCallback((el) => {
    salesPane.current = el;
    const stop = stickyColumn(el);
    return () => {
      stop?.();
      salesPane.current = null;
    };
  }, []);
  // Section de la part d'équipe à ouvrir depuis la carte (« Pas encore payées » de l'équipe, etc.).
  const [teamFocus, setTeamFocus] = useState(null);
  // Panneau de droite, à côté du calcul : ses ventes ou, pour un head, la part d'équipe.
  const [pane, setPane] = useState("sales");
  // Mois de toute la page, puis la liste de l'équipe de ce mois (heads, puis total décroissant).
  const periods = useMemo(() => periodsOf(source), [source]);
  // Le mois affiché est toujours un mois qui a des relevés (donc au moins une ligne d'équipe) :
  // une valeur inconnue (option absente, valeur vide) retombe sur le mois par défaut.
  const fallbackPeriod = periods.includes(source.defaultPeriod) ? source.defaultPeriod : periods.at(-1);
  // La page s'ouvre sur le dernier mois qui a encore un écart possible, sinon sur le mois par défaut.
  const [periodChoice, setPeriod] = useState(() => periods.findLast((p) => openPoints(pointsOf(loaded.draft, p)).length) ?? fallbackPeriod);
  const period = periods.includes(periodChoice) ? periodChoice : fallbackPeriod;
  const team = useMemo(() => teamRows(source, draft, period), [source, draft, period]);
  const totals = useMemo(() => teamTotals(team), [team]);
  const [person, setPerson] = useState(() => team[0]?.person ?? null);
  // Choix en cours d'enregistrement sur les écarts possibles ({ point: option }) : ils s'affichent tout de suite et partent
  // l'un après l'autre.
  const [settling, setSettling] = useState({});
  const settleQueue = useRef([]);
  const points = useMemo(() => pointsOf(draft, period).map((p) => (settling[p.key]
    ? { ...p, saving: true, answer: p.options.find((o) => o.id === settling[p.key]) } : p)), [draft, period, settling]);
  // Vue de la page : les écarts dès qu'un montant payé ou un écart possible existe pour le mois ouvert, sinon les relevés.
  const [view, setView] = useState(() => (openPoints(points).length || team.some((r) => paidOutOf(statementSettings(r.statement, loaded.draft))) ? "gaps" : "statements"));
  const [gapBusy, setGapBusy] = useState(null);
  const row = team.find((r) => r.person === person) || team[0];
  const statement = row.statement;
  const monthText = monthLabel(period);
  const readingDay = dayMonthLabel(source.snapshotDate);

  // Cause du dernier changement, qui choisit le déplacement d'entrée (motion.js) :
  // « load », « person » (vertical, dans le sens de la liste), « month » (horizontal : → par la
  // droite, ← par la gauche), « filter » (tableau seul), « edit » (valeurs modifiées).
  const [motionState, setMotionState] = useState({ direction: 1, cause: "load" });
  const [filters, setFilters] = useState(NO_FILTERS),
    [page, setPage] = useState(1),
    [panel, setPanel] = useState(null),
    [editor, setEditor] = useState(null),
    [inline, setInline] = useState(null);

  const settings = useMemo(() => statementSettings(statement, draft), [statement, draft]);
  const calculator = useMemo(() => createCalculator(source.cells, draft.changes), [source.cells, draft.changes]);
  const result = useMemo(() => {
    try {
      return { model: statementModel(source, statement, draft.changes, settings), error: null };
    } catch (e) {
      return { model: null, error: e.message };
    }
  }, [source, statement, draft.changes, settings]);
  const model = result.model;
  const entries = useMemo(() => entryIndex(source), [source]);
  // Part d'équipe : seulement pour le relevé d'un head qui mène une équipe (teamRefs fourni par le serveur).
  const teamEntries = useMemo(() => teamEntryIndex(source), [source]);
  const teamShare = useMemo(
    () => (model && Array.isArray(statement.teamRefs) ? teamShareOf(statement, teamEntries, model) : null),
    [statement, teamEntries, model],
  );
  // Manque à gagner du mois : ventes du relevé hors rémunération du mois, par raison (et parts d'équipe d'un head).
  const currentMonth = String(source.snapshotDate || "").slice(0, 7) || null;
  const missed = useMemo(() => (model ? missedOf(statement, entries, model, teamEntries, currentMonth) : null),
    [statement, entries, model, teamEntries, currentMonth]);
  // Brut du mois : toutes les ventes de la personne signées dans le mois, payées ou non.
  const gross = useMemo(() => (model ? grossOf(statement, entries, model) : null), [statement, entries, model]);
  // Caisse des mois d'avant : ventes signées avant ce mois et toujours pas payées à la fin de ce mois.
  const carried = useMemo(() => (model ? carriedOf(source, statement, model) : null), [source, statement, model]);
  // Changements après la paie (versée le 1er du mois suivant) : alertes du serveur et modifications faites ici.
  const alerts = useMemo(() => payrollAlerts(source, draft.audit), [source, draft.audit]);

  const linkedRows = useMemo(() => {
    let refs = [];
    try {
      refs = calculator
        .dependencies(statement.totalCell, { recursive: true, stopAt: (r) => /^E\d+$/.test(r) })
        .filter((r) => /^E\d+$/.test(r));
    } catch {
      /* Erreur affichée dans la carte. */
    }
    if (statement.entryRefs) refs = statement.entryRefs;
    return [...refs]
      .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)))
      .map((ref) => source.entries.find((x) => x.amountCell === ref) || {
        row: Number(ref.slice(1)),
        amountCell: ref,
        person: statement.person,
        client: source.cells[`B${ref.slice(1)}`]?.input || "Ajustement de commission",
      });
  }, [source, calculator, statement]);

  // Ventes du mois, et ventes des mois d'avant encore en caisse (même ligne, statut « carried ») : on les voit et on
  // les corrige depuis le mois en cours (dev 03/12/2026 : retomber sur ce qui a vraiment été payé).
  const { saleRows, carriedRows } = useMemo(() => {
    const statusOf = statusFor(statement);
    const toRow = (entry, status) => {
      const ref = entry.amountCell;
      const deal = resolveDeal(source, entry, settings.deals?.[ref], calculator);
      const applied = !!model?.appliedAcquisition[ref];
      const calc = applied ? model.calculator : calculator;
      const parts = calculationParts(calc, ref);
      return {
        ref,
        entry,
        client: entry.client,
        status,
        crossMonth: crossMonthLabel(status, entry, statement.period),
        timeline: saleTimeline(entry),
        paidInfo: !!(entry.paidOn || entry.paidOnUnknown),
        channel: deal.channel || "UNKNOWN",
        finance: financeBadge(entry.finance, entry.unlinkedReason),
        signedAt: entry.signedAt,
        signedLabel: signedParis(entry.signedAt)?.label,
        range: entry.employeeRange,
        origin: deal.origin,
        setting: entry.setting?.label || null,
        plan: deal.plan,
        planDeclared: entry.planDeclared,
        overridden: deal.overridden,
        originChannel: deal.originChannel,
        exception: deal.exception,
        parts,
        baseCaption: baseCaption(source.cells, parts.baseExpression),
        baseTotal: TOTAL_BASE.test(parts.baseExpression || ""),
        signedDay: signedDayOf(entry),
        paidDay: status === "counted" || status === "deferred" ? paidDayOf(entry) : "",
        saleState: saleState(entry, currentMonth),
        signedBefore: (status === "counted" || status === "carried") && !!signedMonthOf(entry) && signedMonthOf(entry) < statement.period,
        tiered: status === "counted" && entry.tierMonth === statement.period && entry.paidMonth !== statement.period,
        countedMonth: entry.countedMonth,
        choice: entry.choice || null,
        alerts: rowAlerts(alerts, entry.crmLeadId, "own", statement.period).map((a) => alertText(source, a)),
        boardState: entry.finance?.boardState || null,
        boardLost: !!entry.finance?.boardLost,
        amount: valueOf(calc, ref),
        value: calculator.raw(ref) === "" && !applied ? "Non calculée" : safeMoney(calc, ref),
        edited: Object.hasOwn(draft.changes, ref) || !!settings.deals?.[ref] || !!entry.choice,
        search: `${entry.client} ${entry.origin || ""}`,
      };
    };
    const carriedRefs = new Set(carried?.own.refs || []);
    return {
      saleRows: linkedRows.map((entry) => toRow(entry, statusOf(entry))),
      carriedRows: (source.entries || []).filter((e) => carriedRefs.has(e.amountCell)).map((e) => toRow(e, "carried")),
    };
  }, [linkedRows, source, settings, calculator, model, draft.changes, statement, currentMonth, alerts, carried]);
  const paneRows = useMemo(() => [...saleRows, ...carriedRows], [saleRows, carriedRows]);

  // Tableau « Part d'équipe » d'un head : ventes de son équipe comptées ce mois, puis hors rémunération du mois
  // par raison (versées plus tard, clients pas encore payés, perdus), comme le manque à gagner de la carte.
  const teamTable = useMemo(() => {
    if (!teamShare || !model) return null;
    const toRow = (status, ref) => {
      const e = teamEntries.get(ref), parts = calculationParts(model.calculator, ref), value = valueOf(model.calculator, ref);
      return {
        ref, status,
        client: e?.client || "Part d’équipe ajustée",
        seller: e?.person,
        sellerName: source.profiles?.[e?.person]?.name || e?.person,
        channel: e?.originChannel || "UNKNOWN",
        range: e?.employeeRange,
        plan: e?.plan,
        origin: e?.origin,
        setting: e?.setting?.label || null,
        timeline: e ? saleTimeline(e) : "",
        parts,
        baseCaption: baseCaption(source.cells, parts.baseExpression),
        baseTotal: TOTAL_BASE.test(parts.baseExpression || ""),
        signedDay: e ? signedDayOf(e) : "",
        paidDay: e && (status === "counted" || status === "deferred") ? paidDayOf(e) : "",
        saleState: saleState(e, currentMonth),
        signedBefore: status === "counted" && !!e && signedMonthOf(e) < statement.period,
        countedMonth: e?.teamCountedMonth ?? e?.countedMonth,
        entry: e,
        choice: e?.teamChoice || null,
        alerts: e ? rowAlerts(alerts, e.crmLeadId, "team", statement.period).map((a) => alertText(source, a)) : [],
        signedAt: e?.signedAt,
        boardState: e?.finance?.boardState || null,
        boardLost: !!e?.finance?.boardLost,
        amount: value,
        exception: !!settings.deals?.[ref]?.exception,
        edited: Object.hasOwn(draft.changes, ref) || !!settings.deals?.[ref],
        value: value ? money(value) : "À vérifier",
      };
    };
    const missedRows = (status) => (missed?.team?.[status].refs || []).map((ref) => toRow(status, ref));
    return {
      counted: teamShare.counted.map(({ ref }) => toRow("counted", ref)),
      deferred: missedRows("deferred"),
      pending: missedRows("pending"),
      lost: missedRows("lost"),
      months: missed?.team?.deferred.months || [],
      missed: missed?.team ? missed.team.pending.amount.add(missed.team.lost.amount) : ZERO,
    };
  }, [teamShare, missed, teamEntries, model, source, settings, draft.changes, currentMonth, statement.period, alerts]);

  const visible = useMemo(() => sortSales(filterSales(paneRows, filters)), [paneRows, filters]);
  const groups = useMemo(() => groupTotals(visible), [visible]);
  const counts = useMemo(() => saleCounts(paneRows, filters), [paneRows, filters]);
  const breakdown = useMemo(() => pendingBreakdown(filterSales(saleRows, { ...filters, status: "ALL" })), [saleRows, filters]);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const shown = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const fixedMissing = !!model?.fixedCell && statement.fixedNeedsReview && model.fixed.n === 0n;
  const figures = useMemo(() => personFigures({ period: statement.period, model, gross, teamShare, missed, carried,
    bonuses: settings.bonuses || [], fixedMissing }), [statement.period, model, gross, teamShare, missed, carried, settings.bonuses, fixedMissing]);
  // Ligne du calcul dont les ventes sont affichées à droite.
  const activeLine = pane === "team" && teamTable ? "team" : `sales:${filters.status}`;
  // Tout change dans la même image ; seul le déplacement diffère. Le tableau part 60 ms
  // après la liste et la carte quand la personne ou le mois change, tout de suite sinon.
  const entry = { axis: motionState.cause === "month" ? "x" : "y", direction: motionState.direction };
  const navigating = motionState.cause === "person" || motionState.cause === "month";
  const rowEntry = motionState.cause === "edit" ? null : entryOffset(entry, 10);

  function notify(text) {
    const id = crypto.randomUUID();
    setToast({ id, text });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 3600);
  }
  // Ce qui, dans le brouillon, entre dans le total du mois comparé au palier : le fixe corrigé, et les primes seulement
  // avant novembre 2026 (tier.bonusesInTier).
  const tierInputs = (d) => JSON.stringify([d.changes?.[statement.fixedCell] ?? null,
    statement.tier?.bonusesInTier ? d.settings?.[statement.id]?.bonuses ?? null : null,
    d.settings?.[statement.id]?.tierValidate ?? null]);
  // Envoie l'état complet suivant + l'entrée d'audit ; le brouillon affiché
  // devient celui renvoyé par le serveur. Une seule écriture à la fois.
  // options.target : le relevé (ou le réglage du mois) que l'écriture concerne, quand ce n'est pas la personne ouverte ;
  // options.reload : le serveur applique le réglage (arrêt de la paie, alignement), la source est relue.
  async function commit(next, action, detail, before, after, options = {}) {
    const target = options.target || statement;
    const base = options.base || draft;
    if (blockingError) {
      notify("Rechargez cette page avant de continuer.");
      return false;
    }
    if (saving.current) return false;
    const item = { id: crypto.randomUUID(), at: new Date().toISOString(), statementId: target.id, person: target.person, action, detail, before, after };
    saving.current = true;
    try {
      const response = await saveDraft({ expected_revision: base.revision, changes: next.changes, settings: next.settings, audit_item: item });
      setDraft(parseDraft(response?.draft));
      setSaveError("");
      setMotionState({ direction: 1, cause: "edit" });
      // Le serveur décide si le palier joue avec le fixe du mois (et les primes avant novembre 2026) : s'ils changent, la source est relue
      // (le palier solde les ventes du mois, ou les rend au mois où le client paie).
      // Un choix sur une vente (ou leur remise à zéro) est appliqué par le serveur : la source est relue aussi.
      const modeOf = (d) => d.settings?.[statement.id]?.tierMode ?? null;
      const moved = (statement.tier?.reached && tierInputs(next) !== tierInputs(base)) || saleChoicesOf(next) !== saleChoicesOf(base)
        || modeOf(next) !== modeOf(base) || cutoffsOf(next) !== cutoffsOf(base);
      if (typeof options.reload === "function" ? options.reload() : moved || options.reload) {
        try {
          const data = await reload();
          setDraft(parseDraft(data.draft));
        } catch {
          setSaveError(SAVE_FAILED_MESSAGE);
        }
      }
      return true;
    } catch (error) {
      if (isStaleRevision(error)) setBlockingError(STALE_MESSAGE);
      else setSaveError(SAVE_FAILED_MESSAGE);
      return false;
    } finally {
      saving.current = false;
    }
  }
  // Paliers (dev 28/10) : généraux ou de la personne, à partir du premier mois non versé ; chaque changement est un
  // enregistrement (révision + journal), puis la source est relue (le palier déplace des ventes d'un mois à l'autre).
  const tierFrom = tierFromMonth(statement.period, source.snapshotDate);
  const userId = source.profiles?.[statement.person]?.userId || null;
  async function saveTiers(changes, reason) {
    if (blockingError) {
      notify("Rechargez cette page avant de continuer.");
      return;
    }
    if (saving.current) return;
    saving.current = true;
    let revision = draft.revision;
    try {
      for (const change of changes) {
        const general = change.scope === "general";
        const action = general ? "Paliers généraux modifiés" : change.tiers ? "Paliers propres modifiés" : "Retour aux paliers généraux";
        const detail = [reason, `à partir ${ofMonth(monthLabel(tierFrom).toLowerCase())}`].filter(Boolean).join(" · ");
        const item = { id: crypto.randomUUID(), at: new Date().toISOString(), statementId: statement.id, person: statement.person,
          action, detail, before: change.before ?? null, after: change.tiers };
        const response = await saveTierRule({ expected_revision: revision, user_id: general ? null : userId,
          from_month: tierFrom, tiers: change.tiers, audit_item: item });
        revision = response.revision;
      }
      setPanel(null);
      notify("Paliers enregistrés");
    } catch (error) {
      if (error?.data?.detail === "month_paid") setSaveError("Ce mois est déjà versé : choisissez un mois suivant.");
      else if (isStaleRevision(error)) setBlockingError(STALE_MESSAGE);
      else setSaveError(SAVE_FAILED_MESSAGE);
    } finally {
      // Un palier a pu être écrit avant l'échec : la source relue montre l'état réel.
      if (revision !== draft.revision) {
        try {
          const data = await reload();
          setDraft(parseDraft(data.draft));
          setMotionState({ direction: 1, cause: "edit" });
        } catch {
          setSaveError(SAVE_FAILED_MESSAGE);
        }
      }
      saving.current = false;
    }
  }
  // Relevé du mois en PDF (ticket envoyé au sales) : contenu calculé ici, rendu par le module PDF chargé à la demande.
  const [payslipBusy, setPayslipBusy] = useState(false);
  async function downloadPayslip() {
    if (payslipBusy || !model || !gross) return;
    setPayslipBusy(true);
    try {
      const data = payslipOf({ statement, row, model, gross, teamShare, missed, bonuses: settings.bonuses || [], saleRows,
        teamRows: teamTable?.counted || [], readingDay, today: new Date().toLocaleDateString("fr-FR") });
      const { generatePayslip } = await import("./PayslipPdf.jsx");
      saveFile(data.fileName, await generatePayslip(data));
    } catch (error) {
      console.error("Relevé PDF", error);
      setSaveError("Le relevé PDF n’a pas pu être préparé. Réessayez.");
    } finally {
      setPayslipBusy(false);
    }
  }
  // Choix sur une vente : le brouillon (« sale:<contrat> ») puis la source relue (commit). next null = selon la règle.
  async function saveSaleChoice(row, next) {
    const key = `sale:${row.entry.contractId}`;
    const nextSettings = { ...draft.settings };
    if (next) nextSettings[key] = next;
    else delete nextSettings[key];
    const label = choiceLabel(next, signedMonthOf(row.entry), statement.period);
    const saved = await commit({ ...draft, settings: nextSettings }, SALE_CHOICE_ACTION,
      [row.client, label, next?.reason].filter(Boolean).join(" · "),
      { sale: row.entry.contractId, ...(draft.settings[key] || { choice: null }) }, { sale: row.entry.contractId, ...(next || { choice: null }) });
    if (saved) {
      setPanel(null);
      notify("Choix enregistré, calcul mis à jour");
    }
    return saved;
  }
  // Choix sur la part d'équipe d'un head (« team:<contrat> ») : versée un mois choisi, la commission du vendeur ne bouge pas.
  async function saveTeamChoice(row, next) {
    const key = `team:${row.entry.contractId}`;
    const nextSettings = { ...draft.settings };
    if (next) nextSettings[key] = next;
    else delete nextSettings[key];
    const label = choiceLabel(next, signedMonthOf(row.entry), statement.period);
    const saved = await commit({ ...draft, settings: nextSettings }, TEAM_CHOICE_ACTION,
      [row.client, label, next?.reason].filter(Boolean).join(" · "),
      { team: row.entry.contractId, ...(draft.settings[key] || { choice: null }) }, { team: row.entry.contractId, ...(next || { choice: null }) });
    if (saved) {
      setPanel(null);
      notify("Choix enregistré, calcul mis à jour");
    }
    return saved;
  }
  // ── Écarts avec le payé ──
  // Montant payé à la personne pour le mois (« paidOut » de son relevé) ; null = retiré.
  async function savePaidOut(r, text) {
    const current = draft.settings[r.statement.id] || {};
    const { paidOut: _previous, ...rest } = current;
    setGapBusy(r.person);
    try {
      await commit({ ...draft, settings: { ...draft.settings, [r.statement.id]: text == null ? rest : { ...rest, paidOut: text } } },
        "Montant payé", text == null ? "Retiré" : `${text.replace(".", ",")} €`, current.paidOut ?? null, text, { target: r.statement });
    } finally {
      setGapBusy(null);
    }
  }
  // Arrêt de la paie du mois : dernier jour dont les paiements comptent (« paie:<mois> ») ; null = fin du mois.
  async function saveCutoff(day) {
    const key = cutoffKey(period), nextSettings = { ...draft.settings };
    if (day) nextSettings[key] = { cutoff: day };
    else delete nextSettings[key];
    setGapBusy("cutoff");
    try {
      await commit({ ...draft, settings: nextSettings }, "Arrêt de la paie", day ? `${dayMonthLabel(day)}` : "Fin du mois",
        draft.settings[key]?.cutoff ?? null, day, { target: { id: key, person: "" } });
    } finally {
      setGapBusy(null);
    }
  }
  // Lignes d'un écart rendues à leur mois : une vente (ou une part d'équipe) comptée par le calcul et pas par la paie
  // part au mois suivant, l'inverse revient dans ce mois. Ce qui tient au palier passe le relevé « au paiement du
  // client » ; si la paie a versé toutes ses ventes du mois pas encore payées, le palier est appliqué (la part du head
  // reste au mois du paiement, comme dans la paie).
  async function alignGap(r, lines) {
    const next = addMonths(period, 1), nextSettings = { ...draft.settings };
    const early = lines.filter((l) => l.move === "in" && l.kind === "own" && l.signedMonth === period);
    const validateAll = early.length > 0 && !!r.statement.tier?.reached && early.length === r.heldOwn;
    let paidMode = false;
    for (const l of lines) {
      if (tiedToTier(l, period)) paidMode = true;
      else if (validateAll && early.includes(l)) continue;
      else if (l.contractId) nextSettings[`${l.kind === "team" ? "team" : "sale"}:${l.contractId}`] = { choice: "month", month: l.move === "out" ? next : period, reason: "" };
    }
    // Palier non versé par la paie : si la prime suffit à le dépasser, c'est qu'elle a compté pour le palier.
    const own = nextSettings[r.statement.id];
    if (validateAll) nextSettings[r.statement.id] = { ...own, tierMode: "tier" };
    else if (paidMode && r.tierBonuses?.clears) nextSettings[r.statement.id] = { ...own, tierBonuses: true };
    else if (paidMode) nextSettings[r.statement.id] = { ...own, tierMode: "paid" };
    setGapBusy(r.person);
    try {
      await commit({ ...draft, settings: nextSettings }, lines.length > 1 ? "Aligné sur le payé" : SALE_CHOICE_ACTION,
        lines.map((l) => (l.kind === "tier" ? "Palier" : l.client)).join(", "), null, null, { target: r.statement, reload: true });
    } finally {
      setGapBusy(null);
    }
  }
  // « La prime compte pour le palier » pour ce relevé (« tierBonuses », appliqué par le serveur).
  async function saveTierBonuses(r, value) {
    const current = draft.settings[r.statement.id] || {};
    setGapBusy(r.person);
    try {
      await commit({ ...draft, settings: { ...draft.settings, [r.statement.id]: { ...current, tierBonuses: value } } },
        "Palier du mois", value ? "Prime comptée pour le palier" : "Prime hors palier", current, { ...current, tierBonuses: value },
        { target: r.statement, reload: true });
    } finally {
      setGapBusy(null);
    }
  }
  // Choix sur un écart possible : les réglages de l'option sont enregistrés, puis la source est relue (le serveur
  // recalcule). On passe au suivant sans attendre : une seule relecture, après le dernier choix.
  async function savePoint(point, option) {
    setSettling((a) => ({ ...a, [point.key]: option.id }));
    settleQueue.current.push({ point, option });
    if (settleQueue.current.length > 1) return;
    let unread = false;
    while (settleQueue.current.length) {
      const { point: p, option: o } = settleQueue.current[0];
      while (saving.current) await new Promise((done) => setTimeout(done, 80));
      const base = latestDraft.current;
      const before = p.options.find((x) => x.id === base.settings[p.key]?.answer)?.label ?? null;
      const saved = await commit({ ...base, settings: settlePoint(base.settings, p.key, o.id) }, "Écart possible tranché", `${p.label} · ${o.label}`,
        before, o.label, { target: { id: p.key, person: p.person }, base, reload: () => {
          unread = settleQueue.current.length > 1;
          return !unread;
        } });
      // Dernier choix refusé alors que le précédent attendait sa relecture : on la fait ici.
      if (!saved && unread && settleQueue.current.length === 1) {
        try {
          setDraft(parseDraft((await reload()).draft));
        } catch {
          setSaveError(SAVE_FAILED_MESSAGE);
        }
      }
      settleQueue.current.shift();
      if (!settleQueue.current.some((x) => x.point.key === p.key)) {
        setSettling((a) => Object.fromEntries(Object.entries(a).filter(([key]) => key !== p.key)));
      }
    }
  }
  function openStatement(name) {
    selectPerson(name);
    setView("statements");
  }
  async function updateSettings(next, action, detail) {
    const saved = await commit({ ...draft, settings: { ...draft.settings, [statement.id]: next } }, action, detail, settings, next);
    if (saved) notify("Modifications enregistrées");
    return saved;
  }
  // Une cellule (coefficient, montant, fixe) : même chemin pour la saisie en ligne et les fenêtres.
  // La référence reste dans l'audit pour la traçabilité ; l'historique affiché la masque.
  function saveCell(ref, input, reason, label) {
    const changes = { ...draft.changes, [ref]: input };
    if (input === String(source.cells[ref]?.input ?? "")) delete changes[ref];
    const nextSettings = model?.appliedAcquisition[ref]
      ? { ...draft.settings, [statement.id]: { ...settings, deals: { ...settings.deals, [ref]: { ...settings.deals?.[ref], exception: true, reason } } } }
      : draft.settings;
    return commit({ ...draft, changes, settings: nextSettings }, "Cellule modifiée", [ref, label, reason].filter(Boolean).join(" · "), calculator.raw(ref), input);
  }

  function selectPerson(name) {
    if (name === row.person) return;
    const from = team.findIndex((r) => r.person === row.person), to = team.findIndex((r) => r.person === name);
    setMotionState({ direction: to >= from ? 1 : -1, cause: "person" });
    setPerson(name);
    setFilters(NO_FILTERS);
    setPage(1);
    setInline(null);
    setTeamFocus(null);
    setPane("sales");
  }
  function changePeriod(next) {
    if (!periods.includes(next) || next === period) return;
    setMotionState({ direction: next > period ? 1 : -1, cause: "month" });
    const nextTeam = teamRows(source, draft, next);
    if (!nextTeam.some((r) => r.person === row.person)) setPerson(nextTeam[0]?.person ?? null);
    setPeriod(next);
    setFilters(NO_FILTERS);
    setPage(1);
    setInline(null);
    setTeamFocus(null);
  }
  function changeFilters(next) {
    const onlySearch = next.status === filters.status && next.channel === filters.channel;
    if (!onlySearch) setMotionState({ direction: 1, cause: "filter" });
    setFilters(next);
    setPage(1);
    setInline(null);
  }
  // Le panneau de droite reste à côté du calcul ; il ne défile que s'il est sorti de l'écran.
  function revealPane() {
    requestAnimationFrame(() => {
      const el = salesPane.current;
      if (!el) return;
      const { top, bottom } = el.getBoundingClientRect();
      if (bottom < 120 || top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  function showTeam() {
    setPane("team");
    setTeamFocus(null);
    revealPane();
  }
  // Ligne du calcul : les ventes concernées (filtre du tableau, un second clic l'enlève), ou la part d'équipe.
  function showMissed(scope, status) {
    if (scope === "team") {
      setPane("team");
      setTeamFocus({ key: status });
      revealPane();
      return;
    }
    setPane("sales");
    changeFilters({ ...NO_FILTERS, status: pane === "sales" && filters.status === status ? "ALL" : status });
    revealPane();
  }
  function openEdit(ref, label) {
    if (ref === statement.totalCell) {
      setPanel("breakdown");
      return;
    }
    setEditor({ ref, label });
  }

  const inlineRow = inline && paneRows.find((r) => r.ref === inline.ref);
  const inlineView = inline && inlineRow && (() => {
    const valid = COEFFICIENT.test(inline.text.trim());
    let preview = null;
    if (valid) {
      const formula = `=(${inlineRow.parts.baseExpression})*${inline.text.trim().replace(",", ".")}`;
      preview = safeMoney(createCalculator(source.cells, { ...draft.changes, [inline.ref]: formula }), inline.ref);
    }
    return { ...inline, valid, preview };
  })();
  const inlineApi = {
    start: (r) => setInline({ ref: r.ref, text: decimalLabel(r.parts.coefficient), saving: false }),
    change: (text) => setInline((i) => i && { ...i, text }),
    cancel: () => setInline(null),
    more: (r) => { setInline(null); openEdit(r.ref, r.client); },
    commit: async (r) => {
      const coefficient = inline?.text.trim().replace(",", ".");
      if (!coefficient || Number(coefficient) === Number(r.parts.coefficient)) {
        setInline(null);
        return;
      }
      setInline((i) => i && { ...i, saving: true });
      const saved = await saveCell(r.ref, `=(${r.parts.baseExpression})*${coefficient}`, "", r.client);
      setInline(null);
      if (saved) notify("Coefficient enregistré");
    },
  };

  const history = draft.audit.filter((a) => a.statementId === statement.id);
  const who = `${row.name} · ${monthText}`;
  const monthNav = <MonthNav periods={periods} value={period} direction={motionState.direction} onChange={changePeriod} />;

  return (
    <MotionConfig reducedMotion="user">
      <div className={`vr-app vr-embedded ${darkMode ? "vr-dark" : ""}`}>
        <main className="vr-main">
          {(blockingError || saveError) && <div className="vr-error vr-banner" role="alert">{blockingError || saveError}</div>}
          <div className="vr-views" role="tablist" aria-label="Vue">
            {[["gaps", "Écarts"], ["statements", "Relevés"]].map(([key, label]) => (
              <button type="button" role="tab" key={key} aria-selected={view === key} className={view === key ? "active" : ""} onClick={() => setView(key)}>
                {view === key && <Motion.span layoutId="vr-view-thumb" className="vr-pane-thumb" transition={INDICATOR} />}
                <span>{label}</span>
              </button>
            ))}
          </div>
          {view === "gaps" ? (
            <ReconcileView source={source} draft={draft} period={period} month={monthNav} direction={motionState.direction} busy={gapBusy}
              onPaid={savePaidOut} onCutoff={saveCutoff} onLine={(r, line) => alignGap(r, [line])} onAlign={(r) => alignGap(r, r.explanation.lines)}
              onTierBonuses={saveTierBonuses} points={points} onPoint={savePoint} calculator={calculator}
              onOpen={openStatement} />
          ) : (
          <div className="vr-layout">
            <TeamList source={source} period={period} rows={team} totals={totals} selected={row.person} direction={motionState.direction} onSelect={selectPerson} />
            <section className="vr-content">
              <PersonHero
                source={source}
                row={row}
                model={model}
                error={result.error}
                figures={figures}
                settings={settings}
                monthText={monthText}
                readingDay={readingDay}
                entry={entry}
                teamShare={teamShare}
                month={monthNav}
                onCoefficients={() => setPanel("coefficients")}
                onTiers={() => setPanel("rules")}
                onFixed={model?.fixedCell ? () => setPanel("fixed") : undefined}
                onBonus={() => setPanel("bonus")}
                onHistory={() => setPanel("history")}
                onStep={(action) => ({
                  "sales:ALL": () => showMissed("own", "ALL"), "sales:counted": () => showMissed("own", "counted"),
                  "sales:deferred": () => showMissed("own", "deferred"), "sales:pending": () => showMissed("own", "pending"),
                  team: showTeam, fixed: () => setPanel("fixed"), bonus: () => setPanel("bonus"), tiers: () => setPanel("rules"),
                  breakdown: () => setPanel("breakdown"),
                })[action]?.()}
                onPayslip={downloadPayslip}
                payslipBusy={payslipBusy}
              />
              {!result.error && (
                <div className="vr-split">
                  <PersonCalc
                    row={row}
                    model={model}
                    figures={figures}
                    entry={entry}
                    missed={missed}
                    carried={carried}
                    active={activeLine}
                    onTiers={() => setPanel("rules")}
                    onFixed={() => setPanel("fixed")}
                    onBreakdown={() => setPanel("breakdown")}
                    onTeam={showTeam}
                    onMissed={showMissed}
                    onBonusAdd={() => setPanel("bonus")}
                    tierPending={tierPending?.statementId === statement.id ? tierPending : null}
                    onTierValidate={async (next) => {
                      if (tierPending) return;
                      setTierPending({ statementId: statement.id, value: next });
                      try {
                        await updateSettings({ ...settings, tierValidate: next },
                          next ? "Toutes les ventes du mois versées" : "Ventes payées seulement",
                          `Palier ${statement.tier?.reached?.sales} ventes dépassé`);
                      } finally {
                        setTierPending(null);
                      }
                    }}
                    onTierMode={async (mode) => {
                      if (tierPending) return;
                      setTierPending({ statementId: statement.id, mode });
                      try {
                        const { tierMode: _previous, ...rest } = settings;
                        await updateSettings(mode ? { ...rest, tierMode: mode } : rest, "Palier du mois",
                          mode === "tier" ? "Palier appliqué" : mode === "paid" ? "Sans palier, au paiement du client" : "Selon la règle");
                      } finally {
                        setTierPending(null);
                      }
                    }}
                    onBonusRemove={(b) => updateSettings({ ...settings, bonuses: settings.bonuses.filter((x) => x.id !== b.id) }, "Retrait de prime", b.label)}
                  />
                  <div ref={paneRef} className="vr-pane">
                    {pane === "team" && teamTable ? (
                      <TeamShareTable
                        tabs={<PaneTabs pane={pane} onPane={setPane} sales={saleRows.length} team={teamTable.counted.length} />}
                        source={source}
                        groups={teamTable}
                        period={period}
                        total={teamShare.amount}
                        missedTotal={teamTable.missed}
                        settings={settings}
                        bodyKey={statement.id}
                        rowEntry={rowEntry}
                        rowDelay={navigating ? TABLE_DELAY : 0}
                        onEdit={openEdit}
                        onChoice={(r) => r.entry && setPanel({ type: "teamChoice", ref: r.ref })}
                        focus={teamFocus}
                        onRules={() => setPanel("coefficients")}
                      />
                    ) : (
                      <SalesTable
                        tabs={<PaneTabs pane="sales" onPane={setPane} sales={saleRows.length} team={teamTable ? teamTable.counted.length : null} />}
                        readingDay={readingDay}
                        period={period}
                        groups={groups}
                        rows={shown}
                        counts={counts}
                        breakdown={breakdown}
                        filters={filters}
                        onFilters={changeFilters}
                        page={currentPage}
                        pages={pages}
                        onPage={(p) => { setMotionState({ direction: p > currentPage ? 1 : -1, cause: "filter" }); setPage(p); }}
                        bodyKey={`${statement.id}|${filters.status}|${filters.channel}|${currentPage}`}
                        rowEntry={rowEntry}
                        rowDelay={navigating ? TABLE_DELAY : 0}
                        inline={inlineView}
                        onInline={inlineApi}
                        onDeal={(r) => setPanel({ type: "deal", row: r })}
                        onEdit={openEdit}
                        onChoice={(r) => setPanel({ type: "choice", ref: r.ref })}
                      />
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
          )}
        </main>

        <AnimatePresence>
          {toast && (
            <Motion.div key={toast.id} className="vr-toast" role="status"
              initial={{ y: 96 }} animate={{ y: 0, transition: SPRING_UI }} exit={{ y: 96, transition: EXIT }}>
              <CheckCheck size={16} />{toast.text}
            </Motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {panel === "breakdown" && model && (
            <RemunerationBreakdown
              key="breakdown"
              model={model}
              rows={linkedRows}
              settings={settings}
              missed={missed}
              teamShare={teamShare}
              subtitle={who}
              onClose={() => setPanel(null)}
              onFixed={() => setPanel("fixed")}
              onRules={() => setPanel("coefficients")}
              onTiers={() => setPanel("rules")}
              onBonus={() => setPanel("bonus")}
              onCommission={(ref, label) => { setPanel(null); openEdit(ref, label); }}
            />
          )}
          {panel === "fixed" && model?.fixedCell && (
            <FixedEditor
              key="fixed"
              current={model.fixed}
              tier={model.tier}
              subtitle={who}
              preview={(input) => ({ total: statementModel(source, statement, { ...draft.changes, [model.fixedCell]: input }, settings).total })}
              onClose={() => setPanel(null)}
              onMore={() => { setPanel(null); setEditor({ ref: model.fixedCell, label: "Fixe de base" }); }}
              onSave={async (input, reason) => {
                const saved = await saveCell(model.fixedCell, input, reason, "Fixe");
                setPanel(null);
                if (saved) notify("Fixe enregistré");
              }}
            />
          )}
          {editor && (
            <ActualCellEditor
              key={`cell-${editor.ref}`}
              cellRef={editor.ref}
              label={editor.label}
              source={source}
              draft={draft}
              activeRule={!!model?.appliedAcquisition[editor.ref]}
              onClose={() => setEditor(null)}
              onSave={async (input, reason) => {
                const saved = await saveCell(editor.ref, input, reason, editor.label);
                // Fermée aussi en cas d'échec : le bandeau d'erreur reste visible sous la fenêtre sinon.
                setEditor(null);
                if (saved) notify("Calcul mis à jour et modification tracée");
              }}
            />
          )}
          {(panel === "rules" || panel === "coefficients") && (
            <RulesEditor
              key="rules"
              initialSection={panel === "coefficients" ? "acquisition" : "fixed"}
              settings={settings}
              tier={statement.tier}
              general={latestTierRule(source.tierRules, null, tierFrom)?.tiers || []}
              own={latestTierRule(source.tierRules, userId, tierFrom)?.tiers || null}
              personName={row.name}
              fromMonthLabel={monthLabel(tierFrom).toLowerCase()}
              subtitle={`${monthText} · ${row.name}`}
              onClose={() => setPanel(null)}
              onSave={async (next) => {
                await updateSettings(next, "Règles modifiées", next.rulesReason || "");
                setPanel(null);
              }}
              onSaveTiers={saveTiers}
            />
          )}
          {panel === "bonus" && (
            <BonusEditor
              key="bonus"
              subtitle={who}
              onClose={() => setPanel(null)}
              onSave={async (b) => {
                await updateSettings({ ...settings, bonuses: [...(settings.bonuses || []), b] }, "Prime ajoutée", b.label);
                setPanel(null);
              }}
            />
          )}
          {panel?.type === "deal" && (
            <DealEditor
              key={`deal-${panel.row.ref}`}
              row={panel.row}
              deal={resolveDeal(source, panel.row.entry, settings.deals?.[panel.row.ref], calculator)}
              rules={settings.acquisition || {}}
              subtitle={[panel.row.client, panel.row.signedLabel && `signée le ${panel.row.signedLabel}`].filter(Boolean).join(" · ")}
              onClose={() => setPanel(null)}
              onSave={async (deal) => {
                await updateSettings({ ...settings, deals: { ...settings.deals, [panel.row.ref]: deal } }, "Rémunération de vente modifiée", `${panel.row.ref} · ${panel.row.client}`);
                setPanel(null);
              }}
            />
          )}
          {panel?.type === "choice" && paneRows.some((r) => r.ref === panel.ref) && (() => {
            const choiceRow = paneRows.find((r) => r.ref === panel.ref);
            const contractId = choiceRow.entry.contractId;
            return (
              <SaleChoice
                key={`choice-${panel.ref}`}
                row={choiceRow}
                period={statement.period}
                currentMonth={currentMonth || statement.period}
                history={draft.audit.filter((a) => a.action === SALE_CHOICE_ACTION && (a.after?.sale === contractId || a.before?.sale === contractId))}
                onClose={() => setPanel(null)}
                onSave={(next) => saveSaleChoice(choiceRow, next)}
              />
            );
          })()}
          {panel?.type === "teamChoice" && teamTable && (() => {
            const all = [...teamTable.counted, ...teamTable.deferred, ...teamTable.pending, ...teamTable.lost];
            const choiceRow = all.find((r) => r.ref === panel.ref);
            if (!choiceRow) return null;
            const contractId = choiceRow.entry.contractId;
            return (
              <SaleChoice
                key={`team-choice-${panel.ref}`}
                team
                row={choiceRow}
                period={statement.period}
                currentMonth={currentMonth || statement.period}
                history={draft.audit.filter((a) => a.action === TEAM_CHOICE_ACTION && (a.after?.team === contractId || a.before?.team === contractId))}
                onClose={() => setPanel(null)}
                onSave={(next) => saveTeamChoice(choiceRow, next)}
              />
            );
          })()}
          {panel === "history" && (
            <Modal key="history" title="Historique des modifications" subtitle={who} onClose={() => setPanel(null)} wide>
              <div className="vr-history">
                {!history.length ? (
                  <div className="vr-empty"><History size={22} /><h3>Aucune modification ce mois-ci</h3></div>
                ) : (
                  history.map((a) => (
                    <article key={a.id}>
                      <span className="vr-history-dot" />
                      <div>
                        <strong>{a.action}</strong>
                        <small>{formatTime(a.at)}</small>
                        {auditDetail(a.detail) && <div className="vr-history-detail">{auditDetail(a.detail)}</div>}
                        {a.action === "Cellule modifiée" && (
                          <div className="vr-history-change vr-num">{auditValue(a.before)} → {auditValue(a.after)}</div>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </Modal>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

// Onglets du panneau de droite (head : ses ventes ou la part d'équipe), pastille blanche qui glisse.
function PaneTabs({ pane, onPane, sales, team }) {
  const tabs = [["sales", "Ses ventes", sales], ...(team == null ? [] : [["team", "Part d’équipe", team]])];
  if (tabs.length === 1) return <h3 className="vr-pane-title">Ses ventes <span className="vr-count vr-num">{sales}</span></h3>;
  return (
    <div className="vr-pane-tabs" role="tablist" aria-label="Ventes affichées">
      {tabs.map(([key, label, count]) => (
        <button type="button" role="tab" key={key} aria-selected={pane === key} className={pane === key ? "active" : ""} onClick={() => onPane(key)}>
          {pane === key && <Motion.span layoutId="vr-pane-thumb" className="vr-pane-thumb" transition={INDICATOR} />}
          <span>{label}</span><span className="vr-count vr-num">{count}</span>
        </button>
      ))}
    </div>
  );
}
