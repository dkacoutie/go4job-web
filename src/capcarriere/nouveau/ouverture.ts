// Interrupteur du pack « Etudier a l'etranger » (9 900 FCFA) et de l'IA.
// true : vente, textes et entretien ouverts (oui de Dieudonne, 24/12/2026,
// 23 h 57 : « Oui, rouvre la vente »).
// false : retour a la version gratuite, tout le reste marche. Refaire alors le
// guide sans l'offre (reglages.json, offre.en_vente) et retirer la carte du
// pack sur la page Pass de JobRadar et le texte de secours (vite.config.ts).
export const IA_OUVERTE: boolean = true;

// Formules emploi (2 900, 6 900, 16 900 FCFA par WhatsApp) et leurs pages :
// retirees du site le 24/12/2026. Le oui du 24/12 a 23 h 57 porte seulement sur
// le pack : ne passer a true que sur un nouveau oui de Dieudonne.
export const EMPLOI_OUVERT: boolean = false;
