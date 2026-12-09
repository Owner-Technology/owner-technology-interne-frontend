// Numéro client affiché (dev 09/12/2026 : « Client n° n°1019 », deux fois « n° ») : le numéro est déjà rangé avec son
// préfixe (« n°1019 ») ; on ne l'ajoute qu'une fois, quelle que soit la forme reçue (« n°1019 », « N° 1019 », « 1019 »).
export const clientNumber = (value) => {
  const bare = String(value ?? '').trim().replace(/^n\s*°\s*/i, '').trim();
  return bare ? `n°${bare}` : '';
};
