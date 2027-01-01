// Écarts du mois avec le montant payé (dev 15/12/2026 : « during the call, we see the page and we already see the gap
// and why there is that gap […] "this one, we don't consider it this month. We consider it the next month" »).
// Une ligne par personne : calculé, payé, écart ; l'écart s'ouvre sur les ventes qui le font, au centime.
// Avant la paie (dev 31/12/2026 : « lui donner le résultat qu'on a, puis lui dire là où potentiellement peuvent être les
// écarts, un peu plus subtilement ») : le calculé de chacun, et un écart possible au trait fin là où un point reste ouvert ;
// il s'ouvre sur ses ventes et les deux façons de les compter, chacune avec son net.
// Mouvement :
// - arrivée, une fois : les lignes montent de 8 px en cascade (22 ms, 14 au plus) ;
// - un écart qui tombe à zéro : sa pastille devient une coche, la ligne glisse vers les identiques (FLIP), son segment
//   de la barre passe au vert ; les montants roulent d'une valeur à l'autre ;
// - le détail d'une personne et les jours de l'arrêt de paie s'ouvrent en hauteur ;
// - un écart possible tranché : sa pastille tourne pendant le calcul puis devient une coche, le net roule ;
// - « La prime compte pour le palier » : la pastille choisie se remplit, les lignes du palier quittent l'écart.
// Mouvement réduit : aucun déplacement, les valeurs changent dans l'image.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, CalendarDays, Check, ChevronDown } from "lucide-react";
import { money, Rational, ZERO } from "./calculation.js";
import { FLIP, GLIDE, SPRING_UI } from "./motion.js";
import { addMonths, dayMonthLabel, monthName } from "./presentation.js";
import { ProfileAvatar } from "./profileAvatar.jsx";
import { openPoints, readPoint } from "./points.js";
import { cutoffOf, reconcileRows, reconcileSummary, tiedToTier } from "./reconcile.js";
import { Collapse, Roll } from "./transitions.jsx";
import { IconButton } from "./ui.jsx";

const signed = (amount) => (amount.n > 0n ? `+${money(amount)}` : money(amount).replace(/^-/, "−"));
const shortDay = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
// « 2 paiements du 30/11 », « Palier non versé », « Toutes ses ventes du mois versées » : la raison de l'écart, lue dans
// ses lignes.
function causeOf(row, period) {
  const { explanation } = row;
  if (explanation.rest) return "Sans explication";
  const parts = [];
  const late = explanation.lines.filter((l) => l.move === "out" && !tiedToTier(l, period));
  const days = [...new Set(late.map((l) => l.paidOn))].sort().reverse();
  if (late.length) {
    const count = plural(late.length, "paiement", "paiements");
    parts.push(days.length === 1 ? `${count} du ${shortDay(days[0])}` : `${count}, du ${shortDay(days.at(-1))} au ${shortDay(days[0])}`);
  }
  if (explanation.lines.some((l) => tiedToTier(l, period))) parts.push("Palier non versé");
  const more = explanation.lines.filter((l) => l.move === "in");
  const early = more.filter((l) => l.kind === "own" && l.signedMonth === period);
  const all = early.length > 0 && !!row.statement.tier?.reached && early.length === row.heldOwn;
  if (all) parts.push("Palier atteint : toutes ses ventes du mois versées");
  const others = all ? more.length - early.length : more.length;
  if (others) parts.push(`${more.every((l) => l.kind === "own") ? plural(others, "vente", "ventes") : plural(others, "ligne", "lignes")} en plus`);
  if (row.tierBonuses?.chosen && row.tierBonuses.value) parts.push("Prime comptée pour le palier");
  return parts.join(", ");
}
// Le pourquoi d'un écart de palier, en une phrase (dev 15/12/2026 : « ce serait bien de mettre un petit message comme
// ça. On va le voir pour qu'on sache »). Les autres écarts se lisent dans leurs lignes (jour du paiement).
function whyOf(row, period) {
  const tier = row.statement.tier, lines = row.explanation.lines;
  if (!tier?.reached) return "";
  const sales = plural(tier.monthSales ?? tier.reached.sales, "vente", "ventes");
  const early = lines.filter((l) => l.move === "in" && l.kind === "own" && l.signedMonth === period);
  if (early.length > 0 && early.length === row.heldOwn)
    return `Palier atteint avec ${sales} : la paie a versé toutes ses ventes du mois, dont ${early.length} avant le paiement du client.`;
  if (!lines.some((l) => tiedToTier(l, period))) return "";
  const amount = money(Rational.from(tier.reached.amount));
  return row.tierBonuses?.clears
    ? `Palier de ${amount} atteint avec ${sales}. Sans la prime, le total du mois est en dessous : le calcul verse le palier. Avec la prime, il est au-dessus : la paie ne l’a pas versé.`
    : `Palier de ${amount} atteint avec ${sales} : le calcul le verse, la paie ne l’a pas versé.`;
}
const statusOf = (line) =>
  line.kind === "tier" ? "Complément de palier" : line.paidOn ? `Payée le ${shortDay(line.paidOn)}` : "Pas encore payée";

export function ReconcileView({ source, draft, period, month, direction, busy, onPaid, onCutoff, onLine, onAlign, onTierBonuses, onOpen, points, onPoint, calculator }) {
  const reduce = useReducedMotion();
  // Les personnes qui ont un écart possible passent devant, tant que leur montant payé n'est pas saisi.
  const rows = useMemo(() => reconcileRows(source, draft, period)
    .map((r) => ({ ...r, points: points.filter((p) => p.person === r.person).map((p) => readPoint(p, source, calculator)) }))
    .sort((a, b) => (!b.gap && b.points.length ? 1 : 0) - (!a.gap && a.points.length ? 1 : 0)), [source, draft, period, points, calculator]);
  const unsettled = rows.filter((r) => openPoints(r.points).length).length;
  const summary = useMemo(() => reconcileSummary(rows), [rows]);
  // Mois sans montant payé : le total calculé de l'équipe, en attendant la saisie.
  const calculated = useMemo(() => rows.reduce((sum, r) => (r.total ? sum.add(r.total) : sum), ZERO), [rows]);
  const [open, setOpen] = useState(null);
  const [picking, setPicking] = useState(false);
  const cutoff = cutoffOf(draft, period);
  const lastDay = new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0).getDate();
  const days = Array.from({ length: 7 }, (_, i) => `${period}-${String(lastDay - 6 + i).padStart(2, "0")}`);
  const chosen = cutoff || days.at(-1);
  // Barre : un segment par personne comparée, dans un ordre qui ne bouge pas (le nom), pour que la teinte change sur place.
  const segments = useMemo(() => rows.filter((r) => r.gap).sort((a, b) => a.name.localeCompare(b.name, "fr")), [rows]);
  // Cascade d'arrivée une seule fois ; ensuite les lignes ne font que glisser vers leur rang.
  const arrived = useRef(false);
  useEffect(() => { arrived.current = true; }, []);
  const expanded = rows.some((r) => r.person === open) ? open : null;

  return (
    <div className={`vr-recon ${busy === "cutoff" ? "busy" : ""}`}>
      <section className="vr-card vr-recon-head" aria-label="Écarts avec le payé">
        <div className="vr-recon-top">
          {summary.compared ? (
            <>
              <div className="vr-recon-score">
                <span className="vr-kicker">Identiques au payé</span>
                <strong className="vr-num">
                  <Roll id={`${summary.same}`} direction={direction}>{summary.same}</Roll>
                  <small>sur {summary.compared}</small>
                </strong>
              </div>
              <div className="vr-recon-figures">
                <span className="vr-figure">Calculé <b className="vr-num">{money(summary.total)}</b></span>
                <span className="vr-figure">Payé <b className="vr-num">{money(summary.paid)}</b></span>
                <span className="vr-figure">Écart <b className="vr-num">{signed(summary.gap)}</b></span>
              </div>
            </>
          ) : (
            <div className="vr-recon-score">
              <span className="vr-kicker">Calculé, {plural(rows.length, "personne", "personnes")}</span>
              <strong className="vr-num"><Roll id={money(calculated)} direction={direction}>{money(calculated)}</Roll></strong>
            </div>
          )}
          {!summary.compared && unsettled > 0 && (
            <div className="vr-recon-figures">
              <span className="vr-figure">Écart possible <b className="vr-num">{plural(unsettled, "personne", "personnes")}</b></span>
            </div>
          )}
          <div className="vr-recon-tools">
            {month}
            <button type="button" className={`vr-action ${picking ? "open" : ""}`} aria-expanded={picking} onClick={() => setPicking((v) => !v)}>
              <CalendarDays size={15} />
              <span>Paiements jusqu’au {dayMonthLabel(chosen)}</span>
              <ChevronDown size={14} className="vr-recon-chevron" />
            </button>
          </div>
        </div>
        <Collapse open={picking}>
          <div className="vr-recon-days" role="group" aria-label="Dernier jour de paiement compté dans la paie du mois">
            {days.map((day) => (
              <button type="button" key={day} className={`vr-month-pill ${day === chosen ? "active" : ""}`} disabled={!!busy}
                aria-pressed={day === chosen} onClick={() => day !== chosen && onCutoff(day === days.at(-1) ? null : day)}>
                {dayMonthLabel(day)}
              </button>
            ))}
          </div>
        </Collapse>
        {segments.length > 0 && (
          <div className="vr-recon-bar" aria-hidden="true">
            {segments.map((r) => <span key={r.person} className={r.explanation.same ? "same" : "gap"} title={r.name} />)}
          </div>
        )}
      </section>

      <section className="vr-card vr-recon-table" aria-label="Une ligne par personne">
        <div className="vr-recon-row vr-recon-cols" aria-hidden="true">
          <span /><span /><span>Calculé</span><span>Payé</span><span>Écart</span><span />
        </div>
        {rows.map((r, i) => {
          // Une ligne identique reste ouvrable si le palier y a été choisi à la main : on peut revenir dessus.
          const isOpen = expanded === r.person, gapOpen = !!r.gap && (!r.explanation.same || !!r.tierBonuses?.chosen);
          const canOpen = gapOpen || r.points.length > 0;
          // Payé saisi : si un point ouvert fait l'écart au centime, c'est lui l'explication.
          const match = r.gap && openPoints(r.points).find((p) => p.delta.add(r.gap).n === 0n);
          const cause = match ? match.label : gapOpen ? causeOf(r, period) : r.gap ? "" : openPoints(r.points).map((p) => p.label).join(", ");
          return (
            <Motion.div key={r.person} layout={reduce ? false : "position"} className={`vr-recon-item ${busy === r.person ? "busy" : ""}`}
              initial={arrived.current || reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { ...GLIDE, duration: 0.3, delay: Math.min(i, 14) * 0.022 } }}
              transition={{ layout: FLIP }}>
              <div className="vr-recon-row">
                <ProfileAvatar source={source} person={r.person} />
                <button type="button" className="vr-recon-who" aria-expanded={canOpen ? isOpen : undefined} disabled={!canOpen}
                  onClick={() => setOpen(isOpen ? null : r.person)}>
                  <strong>{r.name}</strong>
                  {cause && <small>{cause}</small>}
                </button>
                <span className="vr-num vr-recon-amount">{r.total ? <Roll id={money(r.total)} direction={direction} align="end">{money(r.total)}</Roll> : "—"}</span>
                <PaidCell row={r} disabled={!!busy} onSave={(text) => onPaid(r, text)} />
                <GapCell row={r} explained={!!match} />
                <span className="vr-recon-end">
                  {canOpen && <ChevronDown size={15} className={`vr-recon-chevron ${isOpen ? "open" : ""}`} aria-hidden="true" />}
                  <IconButton label={`Ouvrir le relevé de ${r.name}`} onClick={() => onOpen(r.person)}><ArrowUpRight size={15} /></IconButton>
                </span>
              </div>
              <Collapse open={isOpen && canOpen}>
                {r.points.length > 0 && (!r.gap || match) && <PointLines row={r} onPoint={onPoint} />}
                {gapOpen && !match && <GapLines row={r} period={period} disabled={!!busy} onLine={onLine} onAlign={onAlign} onTierBonuses={onTierBonuses} onOpen={onOpen} />}
              </Collapse>
            </Motion.div>
          );
        })}
      </section>
    </div>
  );
}

// Écart : pastille signée, ou coche quand le calculé vaut le payé ; l'une remplace l'autre sur place.
function GapCell({ row, explained }) {
  const reduce = useReducedMotion();
  if (!row.gap && !row.points.length) return <span className="vr-recon-gap" />;
  if (row.points.some((p) => p.saving)) return <span className="vr-recon-gap"><span className="vr-button-spinner vr-recon-spinner" role="status" aria-label="Calcul en cours" /></span>;
  const open = openPoints(row.points);
  const same = row.gap ? row.explanation.same : !open.length;
  const pop = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, scale: 0.9 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.9, transition: { duration: 0.12 } } };
  return (
    <span className="vr-recon-gap">
      <AnimatePresence mode="popLayout" initial={false}>
        {same ? (
          <Motion.span key="same" className="vr-recon-same" {...pop} transition={SPRING_UI} aria-label={row.gap ? "Identique" : "Écart possible tranché"}><Check size={13} strokeWidth={2.4} /></Motion.span>
        ) : !row.gap ? (
          <Motion.span key="maybe" className="vr-recon-pill maybe vr-num" title="Écart possible" {...pop} transition={SPRING_UI}>{maybeOf(open)}</Motion.span>
        ) : (
          <Motion.span key="gap" className={`vr-recon-pill vr-num ${row.explanation.rest && !explained ? "open" : ""}`} {...pop} transition={SPRING_UI}>{signed(row.gap)}</Motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

// L'écart possible d'une personne : un seul montant signé, ou « ± » quand deux points jouent autant dans les deux sens.
function maybeOf(points) {
  if (points.length === 1) return signed(points[0].delta);
  const total = points.reduce((sum, p) => sum.add(p.delta), ZERO);
  const up = points.reduce((sum, p) => (p.delta.n > 0n ? sum.add(p.delta) : sum), ZERO);
  if (total.n === 0n) return `± ${money(up)}`;
  return up.n === 0n || total.sub(up).n === 0n ? signed(total) : plural(points.length, "point", "points");
}

// Les points d'une personne : pourquoi, les ventes en jeu, et les deux façons de les compter avec le net de chacune.
function PointLines({ row, onPoint }) {
  return (
    <div className="vr-recon-detail">
      {row.points.map((p) => (
        <div key={p.key} className="vr-point">
          {p.why && <p className="vr-recon-why">{p.why}</p>}
          <div className="vr-recon-group">
            {p.lines.map((l) => (
              <div key={`${l.kind}:${l.contractId}`} className="vr-recon-line">
                <span className="vr-recon-client">
                  <strong>{l.client}</strong>
                  {l.kind === "team" && <small>Part d’équipe{l.seller ? `, vente de ${l.seller}` : ""}</small>}
                </span>
                <span className="vr-recon-status">{statusOf(l)}</span>
                <span className="vr-num vr-recon-amount">{money(l.amount)}</span>
              </div>
            ))}
          </div>
          <div className="vr-point-options" role="group" aria-label={p.label}>
            {p.options.map((o) => {
              const active = (p.answer || p.applied).id === o.id;
              return (
                <button type="button" key={o.id} className={`vr-point-option ${active ? "active" : ""}`} aria-pressed={active}
                  onClick={() => { if (p.answer?.id !== o.id) onPoint(p, o); }}>
                  {o.label}
                  {row.total && !p.saving && <b className="vr-num">{money(row.total.add(o.delta))}</b>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// Montant payé : se saisit sur place (Entrée enregistre, Échap annule) ; vide = retiré.
function PaidCell({ row, disabled, onSave }) {
  const [text, setText] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const left = useRef(false);   // Échap : la saisie est abandonnée, la perte de focus n'enregistre pas
  const shown = row.paid ? money(row.paid) : null;
  if (text == null)
    return (
      <button type="button" className={`vr-recon-paid vr-num ${shown ? "" : "empty"}`} disabled={disabled} title="Modifier le montant payé"
        aria-label={`Montant payé à ${row.name} : ${shown || "à saisir"}`}
        onClick={() => { left.current = false; setInvalid(false); setText(row.paid ? row.paid.toFixed(2).replace(".", ",") : ""); }}>
        {shown || "Saisir"}
      </button>
    );
  const submit = () => {
    const clean = text.replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
    if (clean && !/^\d+(\.\d{1,2})?$/.test(clean)) return setInvalid(true);
    const next = clean ? Number(clean).toFixed(2) : null;
    setText(null);
    if (next !== (row.paid ? row.paid.toFixed(2) : null)) onSave(next);
  };
  return (
    <input autoFocus className={`vr-recon-input vr-num ${invalid ? "invalid" : ""}`} inputMode="decimal" aria-label={`Montant payé à ${row.name}`}
      aria-invalid={invalid || undefined} value={text} onChange={(e) => { setInvalid(false); setText(e.target.value); }}
      onBlur={() => { if (!left.current) submit(); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { left.current = true; setText(null); } }} />
  );
}

// Les lignes qui font l'écart : ce que le calcul compte et que la paie n'a pas versé, puis l'inverse.
function GapLines({ row, period, disabled, onLine, onAlign, onTierBonuses, onOpen }) {
  const { lines, rest } = row.explanation;
  const prime = row.tierBonuses, why = whyOf(row, period);
  const next = monthName(addMonths(period, 1), period), current = monthName(period, period);
  const groups = [["out", "Dans le calcul, pas dans le payé"], ["in", "Dans le payé, pas dans le calcul"]]
    .map(([move, label]) => ({ move, label, lines: lines.filter((l) => l.move === move) })).filter((g) => g.lines.length);
  return (
    <div className="vr-recon-detail">
      {why && <p className="vr-recon-why">{why}</p>}
      {rest !== 0 && <p className="vr-recon-none">Aucune combinaison de lignes ne fait cet écart.</p>}
      {groups.map((g) => (
        <div key={g.move} className="vr-recon-group">
          <span className="vr-kicker">{g.label}</span>
          {g.lines.map((l) => (
            <div key={`${l.kind}:${l.ref}`} className="vr-recon-line">
              <span className="vr-recon-client">
                <strong>{l.kind === "tier" ? "Palier" : l.client}</strong>
                {l.kind === "team" && <small>Part d’équipe{l.seller ? `, vente de ${l.seller}` : ""}</small>}
              </span>
              <span className="vr-recon-status">{statusOf(l)}</span>
              <span className="vr-num vr-recon-amount">{g.move === "out" ? "−" : "+"}{money(l.amount)}</span>
              {tiedToTier(l, period) ? <span className="vr-recon-tag">Palier</span> : (
                <button type="button" className="vr-button" disabled={disabled} onClick={() => onLine(row, l)}>
                  Compter en {g.move === "out" ? next : current}
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
      <div className="vr-recon-foot">
        {prime && (
          <div className="vr-recon-choice" role="group" aria-label="La prime compte pour le palier">
            <span>La prime compte pour le palier</span>
            {[[true, "Oui"], [false, "Non"]].map(([value, label]) => (
              <button type="button" key={label} className={`vr-month-pill ${prime.value === value ? "active" : ""}`}
                aria-pressed={prime.value === value} disabled={disabled}
                onClick={() => { if (prime.value !== value) onTierBonuses(row, value); }}>{label}</button>
            ))}
          </div>
        )}
        <button type="button" className="vr-button" onClick={() => onOpen(row.person)}>Ouvrir le relevé</button>
        {lines.length > 0 && (
          <button type="button" className="vr-button primary" disabled={disabled} onClick={() => onAlign(row)}>Aligner sur le payé</button>
        )}
      </div>
    </div>
  );
}
