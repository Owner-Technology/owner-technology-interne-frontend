// « Mes absences » du Profil (dev 11/12/2026 : « l'espace Mes absences n'est plus aux couleurs du CRM » ; « tu vois comment
// on déclare les absences dans Heures et absences ? Ce serait bien que tout le monde puisse déclarer ses absences comme
// ça »). Ses absences à venir et ses demandes Finance, en lignes comme dans « Heures et absences » (absenceBits, labels),
// et la même fenêtre pour déclarer ou modifier (DeclareDialog). Ouvert à tous les rôles ; le serveur ne laisse gérer
// à chacun que les siennes.
// Mouvement : les lignes arrivent en cascade une fois (38 ms, 8 au plus) ; une ligne retirée s'efface vers la droite
// puis sa place se referme ; la fenêtre se range vers le bouton qui l'a ouverte. Mouvement réduit : fondus seuls.
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import apiClient from "../../services/apiClient";
import { EASE } from "../perfSales/motion.jsx";
import { Empty } from "../../pages/TrackingSheetFinance/components/PageKit.jsx";
import DeclareDialog from "../teamTime/DeclareDialog.jsx";
import { AbsenceActions, StatusTag, TypeTag } from "../teamTime/absenceBits.jsx";
import { countOf, datesLabel, rowKey } from "../teamTime/labels.js";
import { todayParis } from "./absenceDates";
import { myAbsenceRows } from "./myAbsenceRows.js";
import "../teamTime/teamTime.css";

const AWAY = [0.5, 0, 0.75, 0.25]; // courbe de rangement du style Owner : ce qui part vers un endroit

export default function MyAbsences({ onChanged }) {
  const me = apiClient.getUser();
  const reduce = useReducedMotion();
  const today = todayParis();
  const [state, setState] = useState({ rows: null, error: "" });
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!me?.id) return undefined;
    let alive = true;
    Promise.all([
      apiClient.get(`/api/v1/users/${me.id}/unavailability`),
      apiClient.get(`/api/v1/users/${me.id}/absence-requests`),
      apiClient.get(`/api/v1/users/${me.id}/absence-policy`).catch(() => null),
    ])
      .then(([absences, requests, policy]) => alive && setState({ rows: myAbsenceRows(absences, requests, policy?.working_days, me.id, today), error: "" }))
      .catch((e) => alive && setState((s) => ({ ...s, error: e?.message || "Chargement impossible." })));
    return () => { alive = false; };
  }, [me?.id, today, revision]);

  const refresh = useCallback(() => { setRevision((r) => r + 1); onChanged?.(); }, [onChanged]);
  const edit = (row) => setEditing({ ...row, full_name: me?.full_name, email: me?.email, avatar_url: me?.avatar_url });
  const close = () => { setDialog(false); setEditing(null); };
  const { rows, error } = state;

  const leave = reduce
    ? { opacity: 0, transition: { duration: 0.15 } }
    : { opacity: 0, x: 56, height: 0, paddingTop: 0, paddingBottom: 0,
        transition: { opacity: { duration: 0.28, ease: AWAY }, x: { duration: 0.28, ease: AWAY }, height: { duration: 0.26, ease: EASE, delay: 0.2 },
          paddingTop: { duration: 0.26, ease: EASE, delay: 0.2 }, paddingBottom: { duration: 0.26, ease: EASE, delay: 0.2 } } };

  return (
    <section className="fst-card pf-card">
      <div className="fst-card-head">
        <h3 className="fst-card-title">Mes indisponibilités</h3>
        <button type="button" className="fst-btn is-dark" onClick={() => setDialog(true)}><Plus size={15} />Déclarer une indisponibilité</button>
      </div>
      {error && (
        <div className="fst-error" role="alert" style={{ marginBottom: rows ? 14 : 0 }}>
          {error}<button type="button" onClick={() => setRevision((r) => r + 1)}>Réessayer</button>
        </div>
      )}
      {!rows ? (!error && <div className="fst-skel" aria-hidden="true" style={{ height: 64 }} />) : rows.length === 0 ? (
        <Empty>Aucune indisponibilité à venir</Empty>
      ) : (
        <div className="tt-alist pf-alist">
          <AnimatePresence initial={false}>
            {rows.map((row, i) => (
              <Motion.div key={rowKey(row)} className="tt-arow pf-arow" style={{ overflow: "hidden" }}
                initial={revision === 0 ? (reduce ? { opacity: 0 } : { opacity: 0, y: 8 }) : false}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE, delay: revision === 0 && !reduce ? Math.min(i, 8) * 0.038 : 0 } }}
                exit={leave}>
                <div className="tt-adates"><span>{datesLabel(row, today)}</span><small>{countOf(row)}</small></div>
                <span className="tt-atags">
                  <TypeTag type={row.absence_type} />
                  {row.status !== "approved" && <StatusTag row={row} />}
                  {row.review_comment && <small title={row.review_comment}>{row.review_comment}</small>}
                </span>
                <span className="tt-aacts"><AbsenceActions row={row} self={me} own onDone={refresh} onEdit={edit} /></span>
              </Motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      <DeclareDialog open={dialog || Boolean(editing)} initial={editing} people={null} onClose={close} onSaved={() => { close(); refresh(); }} />
    </section>
  );
}
