import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GUIDE_AVATAR_URL } from "../lib/jobradarVoice";
import { usePageMeta } from "../lib/usePageMeta";
import Parcours, { type Etape } from "./parcours/Parcours";
import { garderSouvenir, lireSouvenir } from "./parcours/memoire.ts";
import { PAYS_ETUDE } from "./parcours/types.ts";
import { CHEMINS } from "./nouveau/contenu.ts";
import { ajouter, depuisFiche, garderDossier, lireDossier, profilDepuisReponses } from "./nouveau/dossier.ts";

// Parcours d'orientation : gratuit, sans compte, calcule sur l'appareil.
// L'etape est dans l'adresse, pour que le retour du telephone recule d'une question.
export default function CapCarriereParcoursPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  usePageMeta({
    title: "Trouve tes formations et tes bourses en France, au Canada ou en Belgique",
    description:
      "Écris ce que tu étudies avec tes mots, réponds à quelques questions, et vois les formations et les bourses qui correspondent à ton profil, avec la raison. Gratuit, sans compte.",
    path: CHEMINS.parcours,
    site: "capcarriere",
  });
  // Lien d'un guide ou d'une publication : /etudes/parcours?pays=Canada. Les
  // autres reponses deja donnees restent.
  const demande = PAYS_ETUDE.find((p) => p === params.get("pays"));
  useState(() => {
    if (!demande) return;
    const s = lireSouvenir();
    garderSouvenir({ reponses: { ...s?.reponses, pays: [demande] }, choix: s?.choix ?? [], etape: "etudes" });
  });
  const [exclues] = useState(() => lireDossier().candidatures.filter((c) => c.statut === "refus" || c.statut === "silence").map((c) => c.id));
  const etape = (params.get("etape") ?? (demande ? "etudes" : null)) as Etape | null;
  return (
    <Parcours
      ama={GUIDE_AVATAR_URL}
      etape={etape ?? undefined}
      onEtape={(e) => setParams({ etape: e })}
      exclues={exclues}
      onOuvrir={(fiches, reponses) => {
        const d = lireDossier();
        garderDossier(ajouter({ ...d, profil: profilDepuisReponses(d.profil, reponses) }, fiches.map(depuisFiche)).dossier);
        // Le dossier s'ouvre sur les formations qu'il vient de choisir, pas sur un formulaire.
        navigate(`${CHEMINS.espace}?vue=formations`);
      }}
    />
  );
}
