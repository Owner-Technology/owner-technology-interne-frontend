// Mémoire de la liste des notifications d'une page à l'autre (dev 21/11/2026) : ouvrir une notification change de page
// sans fermer la liste ; elle se rouvre telle quelle (ouverte, notification ouverte en dernier). Le menu l'efface quand
// on referme la liste.
// shown : la liste a déjà fait son entrée (elle ne la rejoue pas à chaque page) ; scroll : où on en était ;
// expanded : les notifications lues en entier ; bin : on regardait la corbeille.
export const panelMemory = { open: false, current: null, shown: false, scroll: 0, expanded: {}, bin: false };
