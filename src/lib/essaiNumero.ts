import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import type { GroupeEssai } from "./quickAlert";
import { lireNumeroOuvert } from "./useNumeroOuvert";

// Essai (02/01/2027) : demander le numéro juste avant de partir vers l'offre.
// Un visiteur sur deux voit l'écran (b), l'autre rien de nouveau (a) : on
// compare deux groupes le même jour, avec les mêmes publications.
// La base dit si l'essai est ouvert ; elle le ferme seule si trop de personnes
// du groupe b n'arrivent ni à l'offre ni au compte (migration 20270102110000).

const GROUPE_KEY = "jr_essai_groupe";
const OUVERT_KEY = "jr_essai_ouvert";

/** Tiré une fois, gardé sur le téléphone : la même personne voit toujours la même chose. */
function monGroupe(): GroupeEssai {
  try {
    const garde = localStorage.getItem(GROUPE_KEY);
    if (garde === "a" || garde === "b") return garde;
    const tire: GroupeEssai = Math.random() < 0.5 ? "a" : "b";
    localStorage.setItem(GROUPE_KEY, tire);
    return tire;
  } catch {
    return "a";
  }
}

async function lireOuvert(): Promise<boolean> {
  try {
    const garde = sessionStorage.getItem(OUVERT_KEY);
    if (garde) return garde === "1";
  } catch {
    return false; // sans stockage, on ne saurait pas si l'écran a déjà été montré
  }
  const [essai, numero] = await Promise.all([supabase.rpc("jobradar_essai_numero_ouvert"), lireNumeroOuvert()]);
  const ouvert = essai.data === true && numero;
  try {
    sessionStorage.setItem(OUVERT_KEY, ouvert ? "1" : "0");
  } catch {
    // ignore
  }
  return ouvert;
}

/** Groupe de ce visiteur, ou null : essai fermé, réponse pas encore là, personne connectée. */
export function useEssaiNumero(visiteur: boolean): GroupeEssai | null {
  const [groupe, setGroupe] = useState<GroupeEssai | null>(null);
  useEffect(() => {
    if (!visiteur) return;
    let la = true;
    lireOuvert().then(
      (ouvert) => la && setGroupe(ouvert ? monGroupe() : null),
      () => undefined,
    );
    return () => {
      la = false;
    };
  }, [visiteur]);
  return visiteur ? groupe : null;
}

const PROPOSE_KEY = "jr_numero_propose";

/** L'écran se montre une seule fois par visite. */
export function numeroDejaPropose(): boolean {
  try {
    return sessionStorage.getItem(PROPOSE_KEY) === "1";
  } catch {
    return true;
  }
}

export function noterNumeroPropose() {
  try {
    sessionStorage.setItem(PROPOSE_KEY, "1");
  } catch {
    // ignore
  }
}
