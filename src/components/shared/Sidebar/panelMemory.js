// Mémoire de la liste des notifications de l'île (dev 21/11/2026, liste du menu retirée le 11/12/2026) : le menu
// l'efface quand l'île se referme.
// shown : la liste a déjà fait son entrée (elle ne la rejoue pas à chaque page) ; scroll : où on en était ;
// expanded : les notifications lues en entier ; bin : on regardait la corbeille.
export const panelMemory = { current: null, shown: false, scroll: 0, expanded: {}, bin: false };
