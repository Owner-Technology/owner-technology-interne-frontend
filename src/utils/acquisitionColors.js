// Code couleur des canaux d'acquisition, le même dans le CRM et dans la feuille de paie « Apports d'affaires » :
// cold call des sales en vert fluo, ads en vert clair, webinaire en rose, partenariat et parrainage en violet (LinkedIn
// et simulateur du site compris), cold call setter en orange. Les autres canaux gardent une teinte neutre à part.
// `color` : la teinte pastel du CRM (barres, pastilles) ; `tone` : l'étiquette pastel de la même famille ;
// `ink` : le texte d'une étiquette sur `tint` ; `sheet` : la couleur de la case client dans la feuille de paie.
export const ACQUISITION_FAMILIES = {
  cold_call: { label: 'Cold call des sales', color: '#4cc96f', tint: '#e3f7e8', ink: '#1f7a3c', tone: 'green', sheet: '#00FF00' },
  ads: { label: 'Ads', color: '#a8d99a', tint: '#eef8ea', ink: '#3f7a32', tone: 'lime', sheet: '#D9EAD3' },
  webinar: { label: 'Webinaire', color: '#f4a7b9', tint: '#fdeef2', ink: '#a8405b', tone: 'red', sheet: '#F4CCCC' },
  partners: { label: 'Partenariat et parrainage', color: '#b4a7d6', tint: '#f2effa', ink: '#5e4c9a', tone: 'lilac', sheet: '#B4A7D6' },
  setter: { label: 'Cold call setter', color: '#f5a64a', tint: '#fff1e2', ink: '#a35a0c', tone: 'peach', sheet: '#FF9900' },
  web: { label: 'Site', color: '#7fd3df', tint: '#e8f7f9', ink: '#2c7c87', tone: 'cyan', sheet: null },
  other: { label: 'Autre', color: '#dedad3', tint: '#f4f2ee', ink: '#6b665e', tone: 'beige', sheet: null },
};

// Chaque clé de canal, d'origine ou de provenance des pages → sa famille et sa nuance dans la famille (les sous-lignes
// d'une même famille restent lisibles côte à côte).
const KEYS = {
  // Cold call des sales
  cold_call: ['cold_call', '#4cc96f'], cc: ['cold_call', '#4cc96f'],
  // Ads (Meta et les autres régies), leads ads affectés ou repris du pool
  ads: ['ads', '#a8d99a'], meta_ads: ['ads', '#a8d99a'], affectation: ['ads', '#a8d99a'], pool: ['ads', '#8cc97c'],
  google_ads: ['ads', '#c6e8bc'], chatgpt_ads: ['ads', '#77b866'], youtube_ads: ['ads', '#d9f0d2'],
  // Webinaire : la cohorte et ses phases
  webinar: ['webinar', '#f4a7b9'], old_webinar: ['webinar', '#f9cdd8'], webinar_pre: ['webinar', '#f9cdd8'],
  webinar_live: ['webinar', '#f4a7b9'], webinar_post: ['webinar', '#ec8aa2'], webinar_recall: ['webinar', '#e07090'],
  // Partenariat et parrainage, LinkedIn et simulateur compris
  partners: ['partners', '#b4a7d6'], referral: ['partners', '#c7bce4'], linkedin: ['partners', '#9d8cc9'],
  simulator: ['partners', '#d6cdef'],
  // Travail des setters : cold call setter, seconde chance, RDV posé par un setter
  ccs: ['setter', '#f5a64a'], setters: ['setter', '#f5a64a'], cold_call_setter: ['setter', '#f5a64a'],
  second_chance: ['setter', '#f8c58a'], setter_rdv: ['setter', '#fbd9b0'],
  // Hors du code : le site et le reste
  web: ['web', '#7fd3df'], organic: ['web', '#7fd3df'], other: ['other', '#dedad3'],
};

export const acquisitionFamily = (key) => ACQUISITION_FAMILIES[(KEYS[key] || KEYS.other)[0]];
export const acquisitionColor = (key) => (KEYS[key] || KEYS.other)[1];
export const acquisitionTone = (key) => acquisitionFamily(key).tone;

// Origine écrite sur une fiche (« Générale interne », « cc », « Konket »…) → clé de canal.
export function originKey(origin) {
  const o = String(origin || '').trim().toLowerCase();
  if (!o) return 'other';
  if (o === 'cc' || o.includes('cold call sales')) return 'cold_call';
  if (o === 'setter' || o === 'ccs' || o.includes('cold call setter')) return 'ccs';
  if (o.includes('webina')) return 'webinar';
  if (o.includes('parrain')) return 'referral';
  if (o.includes('linkedin')) return 'linkedin';
  if (o.includes('simulat')) return 'simulator';
  if (o.includes('konket') || o.includes('lead club') || o.includes('leadclub') || o.includes('partenai')) return 'partners';
  if (o.includes('site') || o.includes('organic') || o.includes('website')) return 'web';
  return 'ads';
}
