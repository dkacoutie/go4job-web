// Reponse a voix haute : la dictee du navigateur ecrit dans la case, le candidat
// corrige. Le navigateur transforme la voix en texte, le plus souvent avec le
// service de son fabricant. CapCarriere ne recoit que le texte, jamais le son.
import { useCallback, useEffect, useRef, useState } from "react";

type Resultats = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type Reconnaissance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: Resultats }) => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/** Phrases sans « tu » ni « vous » : les deux tons existent sur le site. */
export const MESSAGES_DICTEE: Record<string, string> = {
  absente: "La dictée ne marche pas dans ce navigateur. Sur téléphone, le micro du clavier fait la même chose. Sinon, Chrome la propose, et la réponse peut aussi s'écrire.",
  integre: "Cette page est ouverte dans une autre application, où la dictée ne marche pas. Le micro du clavier fait la même chose. Autre solution : le menu de l'application, puis « Ouvrir dans le navigateur ».",
  attente: "Le micro se prépare. Si le téléphone demande une autorisation, il faut l'accepter.",
  muet: "Le micro ne répond pas ici. Le micro du clavier fait la même chose, et la réponse peut aussi s'écrire.",
  refus: "Le micro est bloqué pour cette page. Il s'autorise dans les réglages du navigateur, près de l'adresse. Sur téléphone, le micro du clavier marche aussi, et la réponse peut s'écrire.",
  micro: "Aucun micro trouvé sur cet appareil. La réponse peut s'écrire au clavier.",
  reseau: "La dictée a besoin d'Internet et la connexion a coupé. Le texte déjà écrit est gardé.",
  silence: "Aucun son entendu. Un nouvel essai est possible, plus près du micro.",
  autre: "La dictée s'est arrêtée. Le texte déjà écrit est gardé, et un nouvel essai est possible.",
};
const CAUSE: Record<string, string> = {
  "not-allowed": "refus",
  // Le service n'existe pas dans ce navigateur : ce n'est pas un refus du candidat.
  "service-not-allowed": "absente",
  "audio-capture": "micro",
  network: "reseau",
  "no-speech": "silence",
  "language-not-supported": "absente",
};

function constructeur(): (new () => Reconnaissance) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Reconnaissance; webkitSpeechRecognition?: new () => Reconnaissance };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
/** Page ouverte dans WhatsApp, Facebook, Instagram... : ces fenetres n'ont pas la dictee. */
export function navigateurIntegre(ua = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  if (/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|LinkedInApp|BytedanceWebview|musical_ly|TikTok|Snapchat|Twitter|; wv\)/i.test(ua)) return true;
  // iPhone : une fenetre d'application n'annonce ni Safari ni un autre navigateur.
  return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua);
}
/** Temps laisse au micro pour demarrer avant de proposer autre chose. */
const DELAI_MUET = 6000;
export const dicteeDisponible = () => typeof window !== "undefined" && constructeur() !== null;

/** Ajoute une phrase dictee au texte deja present, avec une espace si besoin. */
export function ajouterPhrase(texte: string, phrase: string): string {
  const p = phrase.trim();
  if (!p) return texte;
  return texte && !/\s$/.test(texte) ? `${texte} ${p}` : `${texte}${p}`;
}

export type EcouteDictee = {
  langue: string;
  /** Une phrase terminee, a ajouter au texte. */
  onPhrase: (texte: string) => void;
  /** Ce qui est en train d'etre dit, a montrer sans l'ecrire. */
  onProvisoire: (texte: string) => void;
  /** Le micro ecoute vraiment (faux : il n'a rien dit depuis plusieurs secondes). */
  onEcoute?: (oui: boolean) => void;
  /** Fin de l'ecoute, avec une cause a expliquer s'il y en a une. */
  onFin: (cause: string | null) => void;
};

/**
 * Lance l'ecoute et rend la fonction qui l'arrete. A appeler pendant le clic :
 * c'est ce qui permet au navigateur de demander l'autorisation du micro.
 * Une phrase par ecoute, relancee tant que le candidat n'arrete pas : le mode
 * continu repete des mots sur certains telephones Android.
 */
export function ecouter({ langue, onPhrase, onProvisoire, onEcoute, onFin }: EcouteDictee): () => void {
  const Ctor = constructeur();
  if (!Ctor) {
    onFin(navigateurIntegre() ? "integre" : "absente");
    return () => undefined;
  }
  let rec: Reconnaissance | null = null;
  let arret = false;
  let fini = false;
  let cause: string | null = null;
  let vides = 0;
  let ouvert = false;
  let demarre = false;
  const parle = () => {
    demarre = true;
    clearTimeout(garde);
    onEcoute?.(true);
  };
  // Certaines fenetres acceptent la demande puis ne font rien, sans erreur.
  const garde = setTimeout(() => {
    if (!demarre && !fini) onEcoute?.(false);
  }, DELAI_MUET);
  const finir = () => {
    if (fini) return;
    fini = true;
    clearTimeout(garde);
    onProvisoire("");
    onFin(cause);
  };
  const lancer = () => {
    const r = new Ctor();
    rec = r;
    let provisoire = "";
    let entendu = false;
    r.lang = langue;
    r.continuous = false;
    r.interimResults = true;
    r.onstart = parle;
    r.onaudiostart = parle;
    r.onresult = (e) => {
      if (!demarre) parle();
      let final = "";
      provisoire = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
        else provisoire += e.results[i][0].transcript;
      }
      entendu = true;
      ouvert = true;
      if (final.trim()) onPhrase(final);
      onProvisoire(provisoire);
    };
    r.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return;
      arret = true;
      // Le micro a deja marche : un refus a la relance est une simple fin d'ecoute.
      if (ouvert && CAUSE[e.error] === "refus") return;
      cause = CAUSE[e.error] ?? "autre";
      if (cause === "absente" && navigateurIntegre()) cause = "integre";
    };
    r.onend = () => {
      // Certains navigateurs s'arretent sans valider les derniers mots.
      if (provisoire.trim()) onPhrase(provisoire);
      provisoire = "";
      onProvisoire("");
      if (arret) return finir();
      vides = entendu ? 0 : vides + 1;
      if (vides >= 3) {
        cause = "silence";
        return finir();
      }
      lancer();
    };
    try {
      r.start();
    } catch {
      if (!ouvert) cause = "autre";
      finir();
    }
  };
  lancer();
  return () => {
    arret = true;
    try {
      rec?.stop();
    } catch {
      finir();
    }
    // Si le navigateur ne previent pas de la fin, le bouton revient quand meme.
    setTimeout(finir, 2500);
  };
}

/** Etat de la dictee pour une page qui a plusieurs questions. */
export function useDictee(langue: string, onPhrase: (id: string, phrase: string) => void, champ?: (id: string) => string) {
  const [actif, setActif] = useState("");
  const [provisoire, setProvisoire] = useState("");
  const [message, setMessage] = useState<{ id: string; texte: string } | null>(null);
  /** null : le micro se prepare ; true : il ecoute ; false : il ne repond pas. */
  const [ecoute, setEcoute] = useState<boolean | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const ecrire = useRef(onPhrase);
  const cible = useRef(champ);
  useEffect(() => {
    ecrire.current = onPhrase;
    cible.current = champ;
  });
  useEffect(() => () => stop.current?.(), []);
  const basculer = useCallback(
    (id: string) => {
      if (stop.current) {
        stop.current();
        return;
      }
      setMessage(null);
      setActif(id);
      setEcoute(null);
      let termine = false;
      const arreter = ecouter({
        langue,
        onPhrase: (t) => ecrire.current(id, t),
        onProvisoire: setProvisoire,
        onEcoute: setEcoute,
        onFin: (cause) => {
          termine = true;
          stop.current = null;
          setActif("");
          if (cause) setMessage({ id, texte: MESSAGES_DICTEE[cause] ?? MESSAGES_DICTEE.autre });
          // Pas de dictee ici : le curseur va dans la case, pres du micro du clavier.
          if (cause && /absente|integre|refus|micro/.test(cause) && cible.current) document.getElementById(cible.current(id))?.focus();
        },
      });
      if (!termine) stop.current = arreter;
    },
    [langue],
  );
  /** Une phrase a montrer sous le bouton pendant l'ecoute. */
  const etat = !actif ? "" : ecoute === null ? MESSAGES_DICTEE.attente : ecoute ? "" : MESSAGES_DICTEE.muet;
  return { actif, provisoire, etat, message, basculer };
}
