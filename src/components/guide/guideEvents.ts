// Petit canal pour ouvrir le guide Ama depuis n'importe quelle page
// (bouton "Demander à Ama", par exemple) sans passer par un contexte React.

export const GUIDE_OPEN_EVENT = "jobradar:guide-open";

export type GuideOpenDetail = {
  /** Etape du script a afficher en ouvrant le guide. */
  node?: string;
};

export function openGuide(node?: string) {
  window.dispatchEvent(new CustomEvent<GuideOpenDetail>(GUIDE_OPEN_EVENT, { detail: { node } }));
}
