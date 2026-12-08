// Pool commun, règles du 02/12/2026 : dernier appelant et temps écoulé en direct, délai entre deux « Demande à être
// rappelé », fusion de la lecture légère (/pools/live) dans la liste. Logique pure, testée (poolLive.test.js).

export const LIVE_SECONDS = 3600; // au-delà d'une heure, l'âge habituel (« il y a 3 h ») suffit

export function firstName(name) {
  const parts = String(name || "").trim().split(/\s+/);
  return parts[0] || "";
}

// « 12 s », « 4 min 05 s » tant que l'appel a moins d'une heure ; null ensuite.
export function elapsedLabel(iso, nowMs) {
  if (!iso) return null;
  const s = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (s >= LIVE_SECONDS) return null;
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
}

// Délai restant avant la prochaine « Demande à être rappelé » : « 4:12 ».
export function waitLabel(untilMs, nowMs) {
  const s = Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const LIVE_FIELDS = ["pool_calls", "pool_last_call_at", "pool_last_caller_name", "my_calls", "my_last_call_at"];

// Applique la lecture légère : compteurs des leads appelés dans l'heure, retrait des leads sortis du pool.
export function mergeLive(data, live) {
  if (!data || !live) return data;
  const calls = new Map((live.calls || []).map((r) => [r.id, r]));
  const gone = new Set(live.exited || []);
  if (!calls.size && !gone.size) return data;
  const apply = (rows = []) => rows
    .filter((l) => !gone.has(l.id))
    .map((l) => {
      const r = calls.get(l.id);
      if (!r) return l;
      const next = { ...l };
      for (const f of LIVE_FIELDS) next[f] = r[f];
      return next;
    });
  const traitement = apply(data.traitement);
  const reactivite = apply(data.reactivite);
  return {
    ...data, traitement, reactivite,
    totals: {
      ...(data.totals || {}),
      traitement: (data.totals?.traitement ?? traitement.length) - ((data.traitement || []).length - traitement.length),
      reactivite: (data.totals?.reactivite ?? reactivite.length) - ((data.reactivite || []).length - reactivite.length),
    },
  };
}

// Réponse de « J'ai appelé » appliquée à la ligne : compteurs du numéro et, au 9e appel, l'heure de fin du sursis
// (08/12/2026 : le lead reste 15 min chez son dernier appelant, personne d'autre ne le voit plus).
export function applyCall(data, id, r) {
  if (!data || !r) return data;
  const patch = (rows = []) => rows.map((l) => {
    if (l.id !== id) return l;
    const next = { ...l };
    for (const f of LIVE_FIELDS) next[f] = r[f];
    if (r.held) next.hold_until = r.hold_until;
    return next;
  });
  return { ...data, traitement: patch(data.traitement), reactivite: patch(data.reactivite) };
}

// Secondes restantes avant la sortie définitive d'un lead en sursis (0 = sorti ou sans sursis).
export function holdLeft(holdUntil, nowMs) {
  if (!holdUntil) return 0;
  return Math.max(0, Math.ceil((new Date(holdUntil).getTime() - nowMs) / 1000));
}

// Rafraîchissement de l'historique : les gestes nouveaux s'ajoutent en tête, les pages déjà chargées restent.
export function mergeHistory(rows, fresh) {
  if (!rows) return fresh || [];
  const seen = new Set(rows.map((r) => r.id));
  const added = (fresh || []).filter((r) => !seen.has(r.id));
  const byId = new Map((fresh || []).map((r) => [r.id, r]));
  return [...added, ...rows.map((r) => byId.get(r.id) || r)];
}

export const HISTORY_ACTIONS = {
  called: "A appelé",
  callback: "Demande à être rappelé",
  rdv: "RDV posé",
  reactivite: "Pris en réactivité",
  opt_out: "Ne souhaite pas être rappelé",
  exit: "Sorti du pool (plus de 8 appels)",
};

// « 02/12 · 10:04:12 » en heure de Paris.
export function stampLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const day = d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit" });
  const time = d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${day} · ${time}`;
}

// Ce que la personne a fait du lead ensuite : « mis en Répondeur 2 min après ».
export function nextLabel(row) {
  if (!row?.next_status) return "";
  const s = Math.max(0, Math.round((new Date(row.next_status_at) - new Date(row.at)) / 1000));
  const delay = s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
  return `mis en « ${row.next_status} » ${delay} après`;
}
