// Filtre « Parrainage » du Suivi des paiements (dev 15/12/2026) : les clients que le Client Success a signalés en
// parrainage sur le board Owner / Opti'Lex (case « Parrainage » de la fiche, `parrainage_eligible`). Même drapeau que
// le menu « Programmes » du board : la finance les retrouve sans que le front ne recalcule quoi que ce soit.
// Clé du menu Filtre : « parrainage ». Elle se cumule en union (l'un OU l'autre) avec les autres filtres du menu.
export const PARRAINAGE_FILTER = 'parrainage';

export const isParrainage = (boardRow) => boardRow?.parrainage_eligible === true;

// Nombre de clients en parrainage parmi les lignes du board données.
export const parrainageCount = (boardRows) => (boardRows || []).filter(isParrainage).length;
