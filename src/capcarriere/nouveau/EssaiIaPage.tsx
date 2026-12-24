// Essai de l'IA payante, avec une candidate fictive. Reserve aux comptes admin :
// la page verifie le compte, et la fonction Supabase le verifie aussi tant que
// CapCarriere n'est pas ouvert. Aucun lien n'y mene et rien n'est garde.
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { usePageMeta } from "../../lib/usePageMeta";
import type { CcAnalyse, CcDossierResult, CcProjet, CcQuestion } from "../../../supabase/functions/_shared/capcarriere/pipeline.ts";
import type { CcMesure } from "../../../supabase/functions/_shared/capcarriere/openai.ts";
import { ccCall } from "../ccApi";
import { FICHES } from "../parcours/donnees.ts";
import type { PaysEtude } from "../parcours/types.ts";
import { PACK } from "./contenu.ts";
import { cibleIa, depuisFiche, identite, interditIa, offreTexte, parcoursTexte, voeuxTexte } from "./dossier.ts";
import type { Retour } from "./EspaceCandidature.tsx";
import { MAYA, MAYA_REPONSE } from "./exemple.ts";
import { MESSAGES } from "./messages.ts";

type Bloc = { titre: string; secondes: number; texte: string; mesures: CcMesure[]; erreur?: boolean };
type Avec<T> = T & { cout?: CcMesure[] };
const CANDIDATE = { ...MAYA, apres: "Travailler au suivi et à l'évaluation de projets dans une banque agricole ou une ONG de mon pays." };
const PAYS: PaysEtude[] = ["France", "Canada", "Belgique"];
const BONNE =
  "Pendant mon stage de l'été 2026, dans une coopérative agricole, j'ai collecté 320 questionnaires auprès de producteurs et créé un tableau de suivi des prix que l'équipe utilise encore. J'ai vu que je savais décrire un projet, pas mesurer son effet. C'est ce que je viens chercher dans ce master.";

const fcfa = (d: number) => `${(d * 565).toFixed(1).replace(".", ",")} FCFA`;
const somme = (m: CcMesure[]) => m.reduce((s, x) => s + (x.dollars ?? 0), 0);

export default function EssaiIaPage() {
  usePageMeta({ title: "Essai interne", description: "Page réservée à l'équipe.", path: "/essai-ia", noindex: true, site: "capcarriere" });
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [blocs, setBlocs] = useState<Bloc[]>([]);
  const [etat, setEtat] = useState("");
  useEffect(() => {
    void supabase.rpc("is_admin_user").then(({ data }) => setAdmin(data === true));
  }, []);

  async function etape<T>(titre: string, body: Record<string, unknown>, montrer: (r: T) => string): Promise<T | null> {
    setEtat(titre);
    const t = Date.now();
    try {
      const r = await ccCall<Avec<T>>("capcarriere_outil", { ...body, essaiInterne: true }, MESSAGES);
      setBlocs((b) => [...b, { titre, secondes: (Date.now() - t) / 1000, texte: montrer(r), mesures: r.cout ?? [] }]);
      return r;
    } catch (e) {
      setBlocs((b) => [...b, { titre, secondes: (Date.now() - t) / 1000, texte: e instanceof Error ? e.message : String(e), mesures: [], erreur: true }]);
      return null;
    }
  }

  async function lancer(pays: PaysEtude[]) {
    setBlocs([]);
    for (const p of pays) {
      const f = FICHES.find((x) => x.pays === p && x.type !== "bourse" && !interditIa(x) && /master|maîtrise/i.test(x.nom) && /conomie|estion/.test(x.nom) && !/^masters/i.test(x.nom));
      if (!f) continue;
      const c = depuisFiche(f);
      const base = { cible: cibleIa(p), fiche: c.id, offre: offreTexte(c), parcours: parcoursTexte(CANDIDATE), identite: identite(MAYA) };
      const a = await etape<{ analyse: CcAnalyse }>(`${p} · lecture de la formation`, { etape: "analyser", ...base }, (r) => JSON.stringify(r.analyse, null, 1));
      if (!a) return setEtat("Arrêté sur une erreur");
      await etape<{ dossier: CcDossierResult }>(`${p} · CV et lettre`, { etape: "preparer", ...base, analyse: a.analyse, reponses: [] }, (r) =>
        [r.dossier.lettre.paragraphes.join("\n\n"), "--- À vérifier", ...r.dossier.pointsAVerifier, "--- Manque", ...r.dossier.informationsManquantes, "--- Retiré", ...r.dossier.retraits, "--- CV", JSON.stringify(r.dossier.cv, null, 1)].join("\n"),
      );
      if (p === "France")
        await etape<{ projet: CcProjet }>(
          "France · projet d'études",
          { etape: "projet", cible: "etudes_france", fiches: [c.id], voeux: voeuxTexte([c]), parcours: base.parcours, projet: "", identite: base.identite },
          (r) => [r.projet.titre, ...r.projet.paragraphes, "--- À vérifier", ...r.projet.pointsAVerifier, "--- Manque", ...r.projet.informationsManquantes].join("\n\n"),
        );
      const q = await etape<{ questions: CcQuestion[] }>(`${p} · questions d'entretien`, { etape: "questions", ...base }, (r) => r.questions.map((x, i) => `${i + 1}. ${x.question}`).join("\n"));
      const question = (q?.questions.find((x) => /pourquoi/i.test(x.question)) ?? q?.questions[0])?.question;
      if (!question) continue;
      for (const [nom, reponse] of [["réponse faible", MAYA_REPONSE], ["réponse solide", BONNE]])
        await etape<Retour>(`${p} · retour, ${nom}`, { etape: "retour", ...base, question, reponse }, (r) =>
          [`Question : ${question}`, `Note : ${r.note}/10`, "Ce qui passe : " + r.pointsForts.join(" "), "À reprendre : " + r.aAmeliorer.join(" "), "Mieux dit : " + r.reponseRetravaillee].join("\n"),
        );
    }
    setEtat("Essai terminé");
  }

  if (admin === null) return <main className="band"><div className="w"><p>Vérification du compte…</p></div></main>;
  if (!admin)
    return (
      <div className="ccn">
      <div className="band">
        <div className="w">
          <h1>Page réservée à l'équipe</h1>
          <p className="haut">
            <a href="/auth">Se connecter</a>
          </p>
        </div>
      </div>
      </div>
    );
  const moy = (re: RegExp) => {
    const l = blocs.filter((b) => re.test(b.titre) && b.mesures.length);
    return l.length ? l.reduce((s, b) => s + somme(b.mesures), 0) / l.length : 0;
  };
  // Un texte = lecture puis redaction. Une seance = les questions puis cinq retours.
  const texte = moy(/lecture/) + moy(/CV et lettre/);
  const seance = moy(/questions/) + 5 * moy(/retour/);
  const pack = PACK.textes * texte + PACK.seances * seance;
  return (
    <div className="ccn">
      <div className="band">
      <div className="w">
        <h1>Essai interne de l'IA</h1>
        <p className="lead haut">Candidate fictive, trois pays. Chaque essai use un peu du crédit payé.</p>
        <div className="acts haut">
          <button type="button" className="btn s" disabled={!!etat && !/terminé|Arrêté/.test(etat)} onClick={() => void lancer(["France"])}>
            Essayer la France
          </button>
          <button type="button" className="btn line s" disabled={!!etat && !/terminé|Arrêté/.test(etat)} onClick={() => void lancer(PAYS)}>
            Essayer les trois pays
          </button>
        </div>
        <p className="haut" role="status">
          {etat}
        </p>
        {blocs.length ? (
          <p>
            <b>Coût mesuré :</b> {somme(blocs.flatMap((b) => b.mesures)).toFixed(4)} $ pour cet essai. Un texte {fcfa(texte)}, une séance {fcfa(seance)}, un pack utilisé en entier {pack.toFixed(3)} $, soit {fcfa(pack)}.
          </p>
        ) : null}
        {blocs.map((b, i) => (
          <div className="card haut" key={i}>
            <h3>
              {b.erreur ? "Échec · " : ""}
              {b.titre}
            </h3>
            <p className="small">
              {b.secondes.toFixed(0)} s · {b.mesures.length} appel{b.mesures.length > 1 ? "s" : ""} · {fcfa(somme(b.mesures))} · {b.mesures.map((m) => `${m.step} ${m.entree}/${m.sortie}`).join(", ")}
            </p>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{b.texte}</p>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
