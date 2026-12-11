// « Mes absences » du Profil (dev 11/12/2026) : les lignes de la personne, pour MyAbsences.jsx.
// Ses lignes : absences posées (à venir ou en cours) et demandes Finance encore ouvertes, dans l'ordre des dates.
export function myAbsenceRows(absences, requests, workingDays, userId, today) {
  return [
    ...(absences || []).map((a) => ({ ...a, user_id: userId, kind: "absence", status: a.validated_at ? "approved" : "declared", working_days: workingDays })),
    ...(requests || [])
      .filter((r) => r.status === "pending" || (r.status === "rejected" && r.end_date >= today))
      .map((r) => ({ ...r, user_id: userId, kind: "request", working_days: workingDays })),
  ].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date));
}
