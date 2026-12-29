import { detectPwaPlatform } from "./pwa";

/** Page ouverte dans Facebook, Instagram… : une deuxième fenêtre n'y apparaît pas toujours, on reste donc dans la même. */
export function dansUneAppli(): boolean {
  return detectPwaPlatform() === "in-app-browser";
}

/** À poser sur un lien vers WhatsApp : nouvelle fenêtre dans un navigateur, même fenêtre dans Facebook ou Instagram. */
export function cibleWhatsApp(): { target?: string; rel: string } {
  return dansUneAppli() ? { rel: "noopener" } : { target: "_blank", rel: "noopener noreferrer" };
}

/**
 * Fenêtre réservée au moment du geste : un navigateur mobile bloque celle qui s'ouvre après une attente.
 * Dans Facebook ou Instagram, rien n'est réservé : WhatsApp s'ouvre depuis la page elle-même.
 */
export function reserverFenetre(): Window | null {
  return dansUneAppli() ? null : window.open("", "_blank");
}

export function allerSurWhatsApp(fenetre: Window | null, numero: string, texte: string) {
  const url = `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`;
  if (fenetre && !fenetre.closed) fenetre.location.href = url;
  else window.location.href = url;
}
