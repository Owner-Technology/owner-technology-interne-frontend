import { useState } from "react";
import { Modal } from "./ui.jsx";
import { StatusPill } from "./StatusIcon.jsx";
import { money, Rational } from "./calculation.js";
import { addMonths, choiceLabel, choiceMonths, formatTime, monthLabel, monthName, ofMonth, originLabel, rowStatus, signedMonthOf } from "./presentation.js";

// Choix sur une vente (dev 03/12/2026 : « autant de manières de modifier ce qui s'est passé », pour retomber sur ce qui
// a été réellement payé) : selon la règle, au forfait de son mois, versée un mois choisi, ou non comptée. Enregistré dans
// le brouillon (« sale:<contrat> ») et appliqué par le serveur, qui recalcule la page.
// team : choix sur la part d'équipe du head (« team:<contrat> ») : selon la règle, ou versée un mois choisi.
export function SaleChoice({ row, period, currentMonth, history, onClose, onSave, team = false }) {
  const signed = signedMonthOf(row.entry) || period;
  const current = (team ? row.entry.teamChoice : row.entry.choice) || null;
  const [choice, setChoice] = useState(current?.choice || "rule"),
    [month, setMonth] = useState(current?.month || (signed < currentMonth ? currentMonth : addMonths(signed, 1))),
    [reason, setReason] = useState(current?.reason || ""),
    [busy, setBusy] = useState(false);
  const months = choiceMonths(signed, currentMonth || period);
  // Ce que la Finance a enregistré pour la 1re échéance : de quoi voir d'où vient une erreur avant de corriger.
  const f = row.entry.finance;
  const euro = (v) => (v == null || v === "" ? null : money(Rational.from(String(v))));
  const finance = f && [f.statusLabel, euro(f.firstDueOwner) && `1re échéance ${euro(f.firstDueOwner)}`,
    `reçu ${euro(f.receivedOwner) || "0,00\u00a0€"}`, row.entry.paidOn && `payée le ${row.entry.paidOn.split("-").reverse().join("/")}`]
    .filter(Boolean).join(" · ");
  const next = choice === "rule" ? null : { choice, ...(choice === "month" ? { month } : {}), ...(reason.trim() ? { reason: reason.trim() } : {}) };
  const unchanged = JSON.stringify(next) === JSON.stringify(current ? { choice: current.choice, ...(current.month ? { month: current.month } : {}),
    ...(current.reason ? { reason: current.reason } : {}) } : null);
  const options = team ? [["rule", "Selon la règle"], ["month", "Versée un mois choisi"]] : [
    ["rule", "Selon la règle"],
    ["forfait", `Au forfait ${ofMonth(monthName(signed, period))}`],
    ["month", "Versée un mois choisi"],
    ["excluded", "Ne pas compter"],
  ];
  return (
    <Modal title={team ? `Part d’équipe · ${row.client}` : row.client}
      subtitle={[team && row.sellerName, row.signedLabel && `Signée le ${row.signedLabel}`, row.value].filter(Boolean).join(" · ")}
      onClose={busy ? () => {} : onClose}>
      <div className="vr-form-body">
        <div className="vr-facts">
          <div><span>Aujourd’hui</span><b className="vr-choice-now"><StatusPill status={rowStatus(row)} />{current && <span className="vr-choice-mark">choix</span>}</b></div>
          <div><span>Origine du lead</span><b>{originLabel(row.origin, row.originChannel || row.channel, row.channel)}</b></div>
          {finance && <div><span>Finance</span><b>{finance}</b></div>}
        </div>
        <div className="vr-field" role="radiogroup" aria-label={team ? "Compter cette part" : "Compter cette vente"}>
          {team ? "Compter cette part" : "Compter cette vente"}
          <div className="vr-segments vr-choice-options">
            {options.map(([key, name]) => (
              <button type="button" role="radio" aria-checked={choice === key} key={key} disabled={busy}
                className={`vr-segment ${choice === key ? "active" : ""}`} onClick={() => setChoice(key)}>
                {choice === key && <span className="vr-segment-active" />}
                <span>{name}</span>
              </button>
            ))}
          </div>
        </div>
        {choice === "month" && (
          <div className="vr-field" role="radiogroup" aria-label="Mois de la paie">
            Dans la paie de
            <div className="vr-month-pills">
              {months.map((m) => (
                <button type="button" role="radio" aria-checked={month === m} key={m} disabled={busy}
                  className={`vr-month-pill ${month === m ? "active" : ""}`} onClick={() => setMonth(m)}>
                  {monthLabel(m)}
                </button>
              ))}
            </div>
          </div>
        )}
        <label className="vr-field">
          Motif
          <textarea value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)}
            placeholder={choice === "forfait" ? `Ex. payée avec le palier ${ofMonth(monthName(signed, period))}` : "Facultatif"} />
        </label>
        {history.length > 0 && (
          <div className="vr-choice-history">
            <span className="vr-kicker">Historique de la vente</span>
            {history.map((a) => (
              <div key={a.id}>
                <span>{formatTime(a.at)}</span>
                <b>{choiceLabel(a.after?.choice ? a.after : null, signed, period)}</b>
                {a.after?.reason && <small>{a.after.reason}</small>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="vr-dialog-footer">
        <button type="button" className="vr-button" onClick={onClose} disabled={busy}>Annuler</button>
        <button type="button" className="vr-button primary" disabled={busy || unchanged}
          onClick={async () => {
            setBusy(true);
            const saved = await onSave(next);
            if (!saved) setBusy(false);
          }}>
          {busy ? <><span className="vr-button-spinner" aria-hidden="true" />Recalcul…</> : "Enregistrer"}
        </button>
      </div>
    </Modal>
  );
}
