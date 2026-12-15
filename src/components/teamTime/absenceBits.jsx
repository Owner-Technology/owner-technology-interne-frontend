// Ce que les deux vues de « Heures et absences » et la fiche d'une personne disent d'une absence : ses dates, son décompte
// (toujours l'absence entière, avec la reprise : absenceSpan), ses étiquettes et ses gestes. Écrit une seule fois ici.
import { useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import apiClient from "../../services/apiClient";
import { Tag } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import { TYPES, STATUSES } from "../absences/absenceDates";
import { typeIcon, typeTone } from "./labels.js";

const STATUS_TONE = { approved: "green", declared: "blue", pending: "peach", rejected: "red" };
export function TypeTag({ type, children }) {
  const Icon = typeIcon(type);
  return <Tag tone={typeTone(type)}>{Icon && <Icon size={12} strokeWidth={2} aria-hidden="true" />}{children ?? (TYPES[type] || type)}</Tag>;
}
export const StatusTag = ({ row }) => <Tag tone={STATUS_TONE[row.status]}>{STATUSES[row.status] || row.status}</Tag>;

// Photo si elle existe, initiales sinon.
export function Face({ person, size = 30 }) {
  const [failed, setFailed] = useState(false);
  const name = person.name || person.full_name || person.email || "";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("");
  return (
    <span className="tt-face" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {person.avatar_url && !failed ? <img src={person.avatar_url} alt="" loading="lazy" onError={() => setFailed(true)} /> : initials}
    </span>
  );
}

// Les gestes d'une indisponibilité : « Vu » (accusé de réception de la direction/RH, RH 15/12/2026 : plus de validation,
// la déclaration est effective tout de suite), modifier, supprimer ; approuver ou refuser une ancienne demande Finance.
// `own` (« Mes indisponibilités » du Profil) : ses propres lignes, sans « Vu » ; une demande en attente s'annule.
// Supprimer, refuser et annuler se confirment sur la ligne. Rien ne part avant le clic.
// Mouvement : aucun en plus de la pression des boutons du kit ; la ligne traitée disparaît à la relecture.
export function AbsenceActions({ row, self, own = false, onDone, onEdit }) {
  const [asking, setAsking] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (action) => {
    setBusy(true);
    setError("");
    try {
      if (row.kind === "request") await apiClient.post(`/api/v1/absence-requests/${row.id}/${action}`, { comment: action === "reject" ? reason : "" });
      else if (action === "delete") await apiClient.delete(`/api/v1/users/${row.user_id}/unavailability/${row.id}`);
      else await apiClient.post(`/api/v1/users/${row.user_id}/unavailability/${row.id}/validate`, {});
      setAsking(null);
      onDone();
    } catch (e) {
      setError(e?.message || "Action impossible.");
    } finally {
      setBusy(false);
    }
  };
  const stop = (e) => e.stopPropagation();
  let body = null;
  if (asking === "reject") {
    body = (
      <form className="tt-acts" onSubmit={(e) => { e.preventDefault(); act("reject"); }}>
        <input className="tt-input" required autoFocus maxLength={2000} placeholder="Motif du refus" aria-label="Motif du refus" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className="tt-link is-danger" disabled={busy}>Refuser</button>
        <button type="button" className="tt-link" onClick={() => setAsking(null)}>Annuler</button>
      </form>
    );
  } else if (asking === "delete") {
    body = (
      <span className="tt-acts">
        <span className="tt-ask">Supprimer cette indisponibilité ?</span>
        <button type="button" className="tt-link is-danger" disabled={busy} onClick={() => act("delete")}>Supprimer</button>
        <button type="button" className="tt-link" onClick={() => setAsking(null)}>Annuler</button>
      </span>
    );
  } else if (asking === "cancel") {
    body = (
      <span className="tt-acts">
        <span className="tt-ask">Annuler cette demande ?</span>
        <button type="button" className="tt-link is-danger" disabled={busy} onClick={() => act("cancel")}>Annuler la demande</button>
        <button type="button" className="tt-link" onClick={() => setAsking(null)}>Garder</button>
      </span>
    );
  } else if (row.kind === "request") {
    if (row.status !== "pending") return null;
    if (own) body = <span className="tt-acts"><button type="button" className="tt-link" disabled={busy} onClick={() => setAsking("cancel")}>Annuler la demande</button></span>;
    else body = row.user_id === self?.id ? <span className="fst-cell-muted">Validation par un autre responsable</span> : (
      <span className="tt-acts">
        <button type="button" className="fst-btn is-small" disabled={busy} onClick={() => act("approve")}><Check size={13} />Approuver</button>
        <button type="button" className="tt-link" disabled={busy} onClick={() => { setReason(""); setAsking("reject"); }}>Refuser</button>
      </span>
    );
  } else {
    body = (
      <span className="tt-acts">
        {row.status === "declared" && !own && <button type="button" className="fst-btn is-small" disabled={busy} onClick={() => act("validate")}><Check size={13} />Vu</button>}
        <button type="button" className="tt-icon" disabled={busy} onClick={() => onEdit(row)} title="Modifier" aria-label="Modifier l’indisponibilité"><Pencil size={15} strokeWidth={1.8} /></button>
        <button type="button" className="tt-icon" disabled={busy} onClick={() => setAsking("delete")} title="Supprimer" aria-label="Supprimer l’indisponibilité"><Trash2 size={15} strokeWidth={1.8} /></button>
      </span>
    );
  }
  return (
    <span onClick={stop} onKeyDown={stop} role="presentation">
      {body}
      {error && <span className="tt-act-error" role="alert">{error}</span>}
    </span>
  );
}
