// Une indisponibilité en cours de saisie : la règle d'enregistrement, écrite une seule fois. Sert la fenêtre de la page
// « Heures et absences » (teamTime/DeclareDialog.jsx) et l'ancien formulaire (AbsencePanel.jsx : Profil, sheet des sales).
// - Règle de la personne (`absence-policy`) : son rythme, « finance » (périodes sensibles du 1er au 5 et des 5 derniers
//   jours du mois : un motif, sans validation depuis le 15/12/2026), la date du jour à Paris.
// - `save(after)` : vérifie, envoie (déclaration, demande exceptionnelle ou modification), puis appelle `after(message)`.
import { useEffect, useRef, useState } from "react";
import apiClient from "../../services/apiClient";
import { DECLARABLE_TYPES, TYPES, absenceSpan, restrictedFinance, todayParis } from "./absenceDates";

export const loadError = (e) => e?.message || "Impossible de charger les indisponibilités. Réessayez.";

const blank = () => ({ start_date: todayParis(), end_date: todayParis(), period: "full", absence_type: "absence", description: "", exceptional: false });

export function useAbsenceDraft({ userId, initial }) {
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Une ancienne « maladie » se modifie en indisponibilité (le type n'existe plus, RH 15/12/2026).
  const [form, setForm] = useState(() => (initial
    ? { ...initial, absence_type: initial.absence_type === "maladie" ? "absence" : initial.absence_type, description: initial.description || "", exceptional: false }
    : blank()));
  const touched = useRef(false);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    setPolicy(null);
    apiClient
      .get(`/api/v1/users/${userId}/absence-policy`)
      .then((p) => {
        if (!active) return;
        setPolicy(p);
        // Sans saisie encore, les dates partent du jour de Paris donné par le serveur.
        if (!initial && !touched.current && p.today) setForm((f) => ({ ...f, start_date: p.today, end_date: p.today }));
      })
      .catch((e) => active && setError(loadError(e)));
    return () => { active = false; };
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps -- la règle dépend de la personne seule

  // Une indisponibilité existante peut porter un type qui n'est plus proposé (« Congé vacances ») : il reste choisissable le
  // temps de la modifier, sinon on afficherait un autre type que celui enregistré.
  const legacyType = initial?.absence_type && initial.absence_type !== "maladie" && !DECLARABLE_TYPES[initial.absence_type] ? initial.absence_type : null;
  const typeOptions = legacyType ? { ...DECLARABLE_TYPES, [legacyType]: TYPES[legacyType] || legacyType } : DECLARABLE_TYPES;
  const scheduleChanged = !initial || ["start_date", "end_date", "period", "absence_type"].some((k) => form[k] !== initial[k]);
  const restricted = Boolean(scheduleChanged && policy?.finance && restrictedFinance(form.start_date, form.end_date));
  const vacationBlocked = restricted && form.absence_type === "conge";
  const exceptional = restricted && !vacationBlocked;
  const span = absenceSpan(form, policy?.working_days);
  // Ce qui manque encore avant de pouvoir envoyer (null = prêt).
  const missing = !policy ? "policy"
    : form.end_date < form.start_date ? "dates"
    : vacationBlocked ? "conge"
    : exceptional && !form.exceptional ? "exceptional"
    : exceptional && !form.description.trim() ? "motif"
    : !span.days ? "days"
    : null;

  const set = (key, value) => {
    if (["start_date", "end_date", "period"].includes(key)) touched.current = true;
    setError("");
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === "start_date" && (f.period !== "full" || value > f.end_date) ? { end_date: value } : {}),
      ...(key === "period" && value !== "full" ? { end_date: f.start_date } : {}),
    }));
  };
  const setRange = (start, end) => {
    touched.current = true;
    setError("");
    setForm((f) => ({ ...f, start_date: start, end_date: f.period === "full" ? end : start }));
  };

  const save = async (after) => {
    setError("");
    if (!policy || saving) return false;
    if (form.end_date < form.start_date) return setError("La fin doit être après le début."), false;
    if (vacationBlocked) return setError("Les congés vacances ne sont pas autorisés pendant cette période Finance."), false;
    if (exceptional && (!form.exceptional || !form.description.trim()))
      return setError("Confirmez le caractère exceptionnel et renseignez le motif."), false;
    setSaving(true);
    try {
      const payload = {
        start_date: form.start_date,
        end_date: form.end_date,
        period: form.period,
        absence_type: form.absence_type,
        description: form.description?.trim() || null,
      };
      // Plus de demande à valider (RH 15/12/2026) : la période Finance s'enregistre tout de suite, avec son motif.
      if (initial) await apiClient.patch(`/api/v1/users/${userId}/unavailability/${initial.id}`, payload);
      else await apiClient.post(`/api/v1/users/${userId}/unavailability`, payload);
      await after?.("Indisponibilité enregistrée.");
      return true;
    } catch (e) {
      setError(loadError(e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { form, set, setRange, policy, error, setError, saving, typeOptions, restricted, vacationBlocked, exceptional, span, missing, save };
}
