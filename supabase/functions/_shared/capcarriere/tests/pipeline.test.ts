// Tests sans IA de la chaine CapCarriere. Lancer avec :
//   node --experimental-strip-types --test supabase/functions/_shared/capcarriere/tests/
// Profil entierement fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import { anonymize } from "../privacy.ts";
import { scoreAts } from "../ats.ts";
import { applyGrounding } from "../grounding.ts";
import { CC_TARGETS } from "../countries.ts";
import { analyser, preparer, retourEntretien, questionsEntretien, CcInputError, type CcAnalyse } from "../pipeline.ts";
import type { CcLlm, CcLlmCall } from "../gemini.ts";
import type { CcCv } from "../cvModel.ts";

const OFFRE = `Chargé(e) de suivi-évaluation, ONG Horizon Santé, Dakar. Référence HS-2027-04.
Missions : concevoir le cadre de suivi-évaluation des projets, collecter et analyser les données avec KoboToolbox et Excel, rédiger les rapports pour les bailleurs, former les équipes terrain.
Profil : master en statistique ou santé publique, 3 ans d'expérience en suivi-évaluation, maîtrise de KoboToolbox, Power BI apprécié, anglais courant.
Joindre CV, lettre de motivation et copies des diplômes.`;

const PARCOURS = `Awa Test Koné
awa.test@example.com, +225 07 07 12 34 56, Abidjan
Assistante suivi-évaluation, ONG Lumière Rurale, Bouaké, mars 2021 à aujourd'hui.
J'ai mis en place les questionnaires KoboToolbox pour 4 projets et suivi 1 200 ménages.
Je prépare les tableaux de bord Excel et les rapports trimestriels.
Stagiaire statistique, Institut National de la Statistique, Abidjan, janvier 2020 à décembre 2020.
Master en statistique appliquée, ENSEA Abidjan, 2020.
Langues : français, anglais intermédiaire.`;

const ID = { nom: "Awa Test Koné", email: "awa.test@example.com", telephone: "+225 07 07 12 34 56", ville: "Abidjan" };

test("anonymize retire nom, e-mail et téléphone", () => {
  const out = anonymize(PARCOURS, ID);
  assert.ok(!out.includes("Koné"));
  assert.ok(!out.includes("Awa"));
  assert.ok(!out.includes("example.com"));
  assert.ok(!out.includes("12 34 56"));
  assert.ok(out.includes("1 200 ménages"), "les chiffres du parcours restent");
  assert.ok(out.includes("ENSEA"));
});

const CV: CcCv = {
  titre: "Chargée de suivi-évaluation",
  profil: "Spécialiste du suivi-évaluation avec KoboToolbox et Excel.",
  experiences: [
    {
      poste: "Assistante suivi-évaluation",
      employeur: "ONG Lumière Rurale",
      lieu: "Bouaké",
      debut: "mars 2021",
      fin: "aujourd'hui",
      realisations: [
        "Mise en place des questionnaires KoboToolbox pour quatre projets, avec le suivi de 1 200 ménages.",
        "Réduction de 40 % du délai de remise des rapports aux bailleurs.",
      ],
    },
    { poste: "Stagiaire statistique", employeur: "Institut National de la Statistique", lieu: "Abidjan", debut: "janvier 2020", fin: "décembre 2020", realisations: ["Analyse de données d'enquête."] },
  ],
  formation: [{ diplome: "Master en statistique appliquée", etablissement: "ENSEA", lieu: "Abidjan", annee: "2020" }],
  competences: ["KoboToolbox", "Excel", "Rapports bailleurs"],
  langues: [{ langue: "Français", niveau: "langue maternelle" }, { langue: "Anglais", niveau: "intermédiaire" }],
  certifications: [],
  autres: [],
};

test("grounding retire le chiffre inventé et garde le vrai", () => {
  const cv = structuredClone(CV);
  const r = applyGrounding(cv, { objet: "", paragraphes: [], formule: "" }, PARCOURS);
  assert.deepEqual(r.removed, ["Réduction de 40 % du délai de remise des rapports aux bailleurs."]);
  assert.equal(r.cv.experiences[0].realisations.length, 1);
  assert.equal(r.warnings.length, 0, "dates et employeurs connus ne donnent pas d'alerte");
});

test("grounding signale un employeur inconnu", () => {
  const cv = structuredClone(CV);
  cv.experiences[1].employeur = "Banque Mondiale";
  const r = applyGrounding(cv, { objet: "", paragraphes: [], formule: "" }, PARCOURS);
  assert.ok(r.warnings.some((w) => w.includes("Banque Mondiale")));
});

test("note ATS : mots-clés et données personnelles", () => {
  const kw = ["suivi-évaluation", "KoboToolbox", "Excel", "Power BI", "rapports", "bailleurs"];
  const a = scoreAts(CV, kw, CC_TARGETS.canada);
  assert.ok(a.motsClesManquants.includes("Power BI"));
  assert.ok(a.motsClesTrouves.includes("KoboToolbox"));
  assert.ok(a.score >= 60 && a.score < 100, `score ${a.score}`);
  const withAge = structuredClone(CV);
  withAge.profil += " Née le 3 mai 1996, célibataire.";
  const b = scoreAts(withAge, kw, CC_TARGETS.canada);
  assert.equal(a.score - b.score, 10);
  assert.ok(b.corrections.some((c) => c.includes("âge")));
});

// Fausse IA : rend des reponses ecrites a la main, avec des erreurs que la
// chaine doit attraper (chiffre invente, tiret cadratin, coordonnee).
function fakeLlm(calls: CcLlmCall[]): CcLlm {
  return (call) => Promise.resolve().then(() => {
    calls.push(call);
    if (call.step === "analyse") {
      return {
        intitulePoste: "Chargé(e) de suivi-évaluation",
        organisation: "ONG Horizon Santé",
        langue: "fr",
        typeCandidature: "emploi",
        motsCles: ["suivi-évaluation", "KoboToolbox", "Excel", "Power BI", "rapports", "bailleurs"],
        exigences: [],
        questions: [{ id: "q1", question: "Avez-vous déjà utilisé Power BI ?", pourquoi: "L'offre le cite." }],
        piecesDemandees: ["Copies des diplômes"],
      };
    }
    if (call.step === "preparer") {
      return {
        cv: structuredClone(CV),
        lettre: {
          objet: "Candidature au poste de chargé(e) de suivi-évaluation, référence HS-2027-04",
          paragraphes: [
            "Votre offre pour Dakar rejoint ce que je fais depuis 2021 — le suivi des projets avec KoboToolbox.",
            "J'ai formé 25 enquêteurs sur le terrain. Écrivez-moi à awa.test@example.com.",
          ],
          formule: "Je vous prie d'agréer mes salutations distinguées.",
        },
        pointsAVerifier: ["Vérifiez le niveau d'anglais."],
        informationsManquantes: ["Un exemple de rapport remis à un bailleur."],
      };
    }
    if (call.step === "relire") {
      return {
        problemes: [{ passage: "J'ai formé 25 enquêteurs sur le terrain.", type: "invente", explication: "Pas dans le parcours.", remplacement: "" }],
        pointsAVerifier: [],
      };
    }
    if (call.step === "questions") return { deroulement: "Entretien avec la responsable.", questions: [{ id: "q1", question: "Présentez-vous.", type: "presentation", ceQueCherche: "Le fil du parcours.", pistes: [] }] };
    if (call.step === "retour") return { note: 14, pointsForts: ["Exemple concret"], aAmeliorer: [], star: { situation: 1, tache: true, action: true, resultat: false }, reponseRetravaillee: "Réponse.", dureeConseillee: "1 minute" };
    throw new Error("étape inconnue " + call.step);
  });
}

test("chaîne complète : analyse puis préparation", async () => {
  const calls: CcLlmCall[] = [];
  const llm = fakeLlm(calls);
  const analyse: CcAnalyse = await analyser(llm, { cible: "ong", offre: OFFRE, parcours: PARCOURS, identite: ID });
  assert.equal(analyse.questions.length, 1);
  assert.ok(!calls[0].user.includes("Koné"), "le nom ne part pas vers l'IA");
  assert.ok(!calls[0].user.includes("example.com"));

  const d = await preparer(llm, { cible: "ong", offre: OFFRE, parcours: PARCOURS, identite: ID, analyse, reponses: [{ question: "Power BI ?", reponse: "Non, seulement Excel." }] });
  assert.equal(calls.length, 3);
  assert.ok(calls[2].user.includes("seulement Excel"), "la relecture voit les réponses du candidat");
  const lettre = d.lettre.paragraphes.join(" ");
  assert.ok(!lettre.includes("—"), "plus de tiret cadratin");
  assert.ok(!lettre.includes("25 enquêteurs"), "le fait inventé repéré par la relecture est retiré");
  assert.ok(!lettre.includes("example.com"), "aucune coordonnée dans la lettre");
  assert.ok(d.retraits.some((r) => r.includes("40 %")), "le chiffre inventé du CV est retiré");
  assert.deepEqual(d.entete, ["Awa Test Koné", "Abidjan · +225 07 07 12 34 56 · awa.test@example.com"]);
  assert.ok(d.ats.motsClesManquants.includes("Power BI"));
  assert.ok(d.piecesAJoindre.includes("Copies des diplômes"));
  assert.ok(d.pointsAVerifier.length >= 2);
});

test("entretien : questions et retour bornés", async () => {
  const llm = fakeLlm([]);
  const q = await questionsEntretien(llm, { cible: "canada", offre: OFFRE, parcours: PARCOURS });
  assert.equal(q.questions.length, 1);
  const r = await retourEntretien(llm, {
    cible: "canada",
    offre: OFFRE,
    parcours: PARCOURS,
    question: "Parlez-moi d'un projet difficile.",
    reponse: "Dans mon ONG, nous avions trois semaines pour lancer une enquête sur mille deux cents ménages et j'ai organisé les questionnaires et la formation.",
  });
  assert.equal(r.note, 10, "la note est ramenée à 10 au plus");
  assert.equal(r.star.resultat, false);
});

test("entrées refusées", async () => {
  const llm = fakeLlm([]);
  await assert.rejects(analyser(llm, { cible: "mars", offre: OFFRE, parcours: PARCOURS }), CcInputError);
  await assert.rejects(analyser(llm, { cible: "france", offre: "court", parcours: PARCOURS }), CcInputError);
});
