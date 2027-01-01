// Détail du nombre de leads des Ads Meta (`lead_count`, calculé par le serveur : app/services/ads_leads). Le chiffre
// montré est celui des leads uniques ; l'astérisque ouvre ce qui mène au compteur de Meta. Rien à dire quand les deux
// sont égaux, ou quand Meta n'est pas lu : pas d'astérisque.
const fr = (n) => Number(n).toLocaleString('fr-FR');
const signed = (n) => `${n > 0 ? '+' : '−'} ${fr(Math.abs(n))}`;

export function leadCountRows(c) {
  if (!c || c.meta == null) return null;
  if (!c.duplicates && !c.site && !c.gap) return null;
  return [
    { key: 'unique', label: 'Leads uniques', value: fr(c.unique) },
    c.webinar ? { key: 'webinar', label: 'Webinaire', value: signed(c.webinar) } : null,
    c.duplicates ? { key: 'duplicates', label: 'Doublons', value: signed(c.duplicates) } : null,
    c.site ? { key: 'site', label: 'Passés par notre site, en organique', value: signed(c.site) } : null,
    c.gap ? { key: 'gap', label: 'Écart avec nos fiches', value: signed(c.gap) } : null,
    { key: 'meta', label: 'Leads comptés par Meta', value: fr(c.meta), total: true },
  ].filter(Boolean);
}

// La courbe et le tableau « Jour » : les leads uniques du jour, le compteur de Meta gardé pour le coût par lead. Avec le
// webinaire dans la lecture, seuls les jours de Meta sont connus : ils restent.
export function withUniqueDays(days, c) {
  if (!c?.by_day || c.webinar) return days;
  return days.map((d) => ({ ...d, meta_leads: d.leads, leads: c.by_day[d.date] || 0 }));
}
