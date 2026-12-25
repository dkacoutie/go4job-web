import { useCallback, useState, type ReactNode } from "react";
import type { CcAnalyse, CcDossierResult, CcProjet, CcQuestion } from "../../../supabase/functions/_shared/capcarriere/pipeline.ts";
import { CC_TARGETS, type CcTargetCode } from "../../../supabase/functions/_shared/capcarriere/countries.ts";
import CopierBouton from "../CopierBouton";
import { dessinerCv, nouveauPdf } from "../cvPdf.ts";
import { ajouterPhrase, useDictee } from "../dictee.ts";
import { buildDocx, cvBlocks, cvDocBlocks, fileBase, lettreBlocks, saveCvPdf, saveDocx, telecharger } from "../dossierExport";
import { verifierLettre, verifierProjet, verifierReponse, type Remarque } from "../verifier.ts";
import { Case, Choix, Pied } from "./champs.tsx";
import { IA_OUVERTE, PACK } from "./contenu.ts";
import { cibleIa, cvDoc, identite, manque, offreTexte, parcoursTexte, voeuxTexte, type Candidature, type Dossier } from "./dossier.ts";
import { enCours } from "./pieces.ts";
import { IDEES } from "./pays.ts";
import { Ama, Note, Remarques, Ticks } from "./ui.tsx";

// Etape 3 : l'entretien et les textes. Le serveur verifie tout : l'acces, les
// limites et les ecoles qui interdisent l'IA.

export type Acces = {
  actif: boolean;
  plan_code: string | null;
  ends_at: string | null;
  essai_utilise: boolean;
  textes_restants?: number;
  seances_restantes?: number;
  garantie?: { possible: boolean; demandee?: boolean; jusqua?: string; retours?: number };
};
export type Retour = { note: number; pointsForts: string[]; aAmeliorer: string[]; reponseRetravaillee: string; dureeConseillee: string };
export type Seance = { candidature: string; deroulement: string; questions: CcQuestion[]; rang: number; reponses: Record<string, string>; retours: Record<string, Retour>; controles: Record<string, Remarque[]> };

export type PropsCandidature = {
  d: Dossier;
  c?: Candidature;
  setD: (f: (x: Dossier) => Dossier) => void;
  changer: (id: string, p: Partial<Candidature>) => void;
  seance: Seance | null;
  setSeance: (f: Seance | null | ((s: Seance | null) => Seance | null)) => void;
  acces: Acces | null;
  occupe: string;
  erreur: string;
  lancer: (t: string, f: () => Promise<void>) => Promise<void>;
  ia: <T>(corps: Record<string, unknown>) => Promise<T>;
  offre: ReactNode;
  compte: (quoi: string) => ReactNode;
  connecte: boolean;
  attente: boolean;
  retour: () => void;
  suite: () => void;
  profilIncomplet: () => void;
};
type Propre = PropsCandidature & { c: Candidature };

export default function VueCandidature(p: PropsCandidature) {
  const { d, c, occupe, erreur } = p;
  const [onglet, setOnglet] = useState<"entretien" | "textes">("entretien");
  if (!c)
    return (
      <>
        <h1>Ta candidature</h1>
        <p>Choisis d'abord une formation&nbsp;: {IA_OUVERTE ? "l'entretien et tes textes partent d'elle." : "ton CV et ton texte partent d'elle."}</p>
        <Pied suite={p.retour} texte="Choisir une formation" />
      </>
    );
  const m = manque(d.profil);
  return (
    <>
      <h1>Ta candidature</h1>
      <p>
        {c.nom}, {c.etablissement}
      </p>
      {IA_OUVERTE ? <Choix nom="Partie de la candidature" liste={[["entretien", "Entretien"], ["textes", "Textes et CV"]]} valeur={onglet} onChange={setOnglet} /> : null}
      {m ? (
        <div className="better">
          <b>Avant de commencer</b>
          <p>{m}</p>
          <button type="button" className="btn s haut" onClick={p.profilIncomplet}>
            Compléter mon profil
          </button>
        </div>
      ) : IA_OUVERTE && onglet === "entretien" ? (
        <Entretien {...p} c={c} />
      ) : (
        <Textes key={c.id} {...p} c={c} />
      )}
      {occupe ? (
        <p className="attente" role="status">
          {occupe}
        </p>
      ) : null}
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <Pied retour={p.retour} suite={p.suite} texte="Passer à l'envoi" />
    </>
  );
}

function Majorite({ d, setD }: Pick<PropsCandidature, "d" | "setD">) {
  return (
    <Case id="majeur" coche={d.majeur} onChange={(majeur) => setD((x) => ({ ...x, majeur }))}>
      J'ai 18 ans ou plus. Le service d'IA que nous utilisons le demande.
    </Case>
  );
}
/** Dit ce que la prochaine action fait perdre, avant de la lancer. */
function Garantie({ phrase, continuer, annuler }: { phrase: string; continuer: () => void; annuler: () => void }) {
  return (
    <div className="better" role="alertdialog" aria-label="Garantie de 7 jours">
      <b>Avant de continuer</b>
      <p>{phrase}</p>
      <div className="acts haut">
        <button type="button" className="btn s" onClick={continuer}>
          Continuer
        </button>
        <button type="button" className="btn s line" onClick={annuler}>
          Pas maintenant
        </button>
      </div>
    </div>
  );
}

function Entretien({ d, c, setD, seance, setSeance, acces, occupe, lancer, ia, offre, compte, connecte, attente }: Propre) {
  const actif = acces?.actif === true;
  const [avant, setAvant] = useState(false);
  const ecrire = useCallback((id: string, f: (t: string) => string) => setSeance((s) => (s ? { ...s, reponses: { ...s.reponses, [id]: f(s.reponses[id] ?? "") } } : s)), [setSeance]);
  const dictee = useDictee("fr-FR", (id, phrase) => ecrire(id, (t) => ajouterPhrase(t, phrase)), () => "rep");
  if (attente) return <p className="attente">Ouverture…</p>;
  if (!connecte) return <>{compte(`ta séance d'essai de ${PACK.essaiQuestions} questions`)}</>;
  const base = { cible: cibleIa(c.pays), fiche: c.id, offre: offreTexte(c), parcours: parcoursTexte(d.profil), identite: identite(d.profil) };
  const commencer = () =>
    lancer("Ama prépare tes questions, une minute environ…", async () => {
      const r = await ia<{ deroulement: string; questions: CcQuestion[] }>({ etape: "questions", ...base });
      if (!r.questions?.length) throw new Error("Ama n'a pas trouvé de questions. Ajoute un peu plus de détails à ton profil, puis réessaie.");
      setSeance({ candidature: c.id, deroulement: r.deroulement, questions: r.questions, rang: 0, reponses: {}, retours: {}, controles: {} });
    });
  if (!seance) {
    if (acces && !actif && acces.essai_utilise)
      return (
        <>
          <p className="haut">Ta séance d'essai est faite. Le pack ouvre les suivantes, et tes textes.</p>
          {offre}
        </>
      );
    return (
      <div className="card haut">
        <Ama>
          <span>{actif ? "Séance d'entraînement" : "Séance d'essai, gratuite"}</span>
        </Ama>
        <p>
          Je te pose {actif ? "les questions" : `${PACK.essaiQuestions} questions`} qu'on peut te poser sur ce choix. Tu réponds à voix haute ou au clavier, puis je te dis ce qui passe et ce qui coince.
          {c.pays === "France" ? "" : " La plupart des écoles décident ici sur dossier. Répondre à voix haute t'aide surtout à écrire une lettre claire."}
        </p>
        <Majorite d={d} setD={setD} />
        <button type="button" className="btn" disabled={!!occupe || !acces || !d.majeur} onClick={commencer}>
          {actif ? "Commencer une séance" : "Commencer ma séance gratuite"}
        </button>
        {actif && acces?.seances_restantes !== undefined ? <p className="small">Il te reste {acces.seances_restantes} séances.</p> : null}
      </div>
    );
  }
  const q = seance.questions[seance.rang];
  const n = seance.questions.length;
  const texte = seance.reponses[q.id] ?? "";
  const retour = seance.retours[q.id];
  const controle = seance.controles[q.id];
  const envoyer = () => {
    setAvant(false);
    void lancer("Ama lit ta réponse…", async () => {
      const r = await ia<Retour>({ etape: "retour", ...base, question: q.question, reponse: texte });
      setSeance((s) => (s ? { ...s, retours: { ...s.retours, [q.id]: r } } : s));
    });
  };
  const demander = () => {
    if (dictee.actif) dictee.basculer(dictee.actif);
    setSeance((s) => (s ? { ...s, controles: { ...s.controles, [q.id]: verifierReponse(texte) } } : s));
    // Une reponse vide ne coute pas un retour.
    if (texte.trim().split(/\s+/).length < 5) return;
    if (actif && acces?.garantie?.possible && (acces.garantie.retours ?? 0) >= 4) return setAvant(true);
    envoyer();
  };
  const aller = (k: number) => {
    if (dictee.actif) dictee.basculer(dictee.actif);
    setAvant(false);
    setSeance({ ...seance, rang: seance.rang + k });
  };
  const fini = Object.keys(seance.retours).length >= n;
  const ici = dictee.actif === q.id;
  return (
    <>
      <div className="card haut">
        <Ama>
          <span>{seance.deroulement || "Ton entraînement"}</span>
        </Ama>
        <div className="qs" aria-hidden="true">
          {seance.questions.map((x, i) => (
            <i key={x.id} className={i <= seance.rang ? "y" : ""} />
          ))}
        </div>
        <p className="small">
          Question {seance.rang + 1} sur {n}
        </p>
        <p className="q" style={{ margin: 0 }}>
          {q.question}
        </p>
        {q.ceQueCherche ? <p className="small">Ce qu'on veut savoir&nbsp;: {q.ceQueCherche}</p> : null}
        <label htmlFor="rep">
          Ta réponse
          <small>Parle ou écris. Le texte se corrige à tout moment.</small>
          <textarea id="rep" style={{ minHeight: 130 }} value={texte} onChange={(e) => ecrire(q.id, () => e.target.value)} />
        </label>
        <div className="acts">
          <button type="button" className="btn line s mic-b" aria-pressed={ici} onClick={() => dictee.basculer(q.id)}>
            <span className="dot" />
            {ici ? "Arrêter" : "Répondre à voix haute"}
          </button>
          <button type="button" className="btn s" disabled={!!occupe} onClick={demander}>
            Avoir un retour
          </button>
        </div>
        <p className="mic" role="status">
          {ici ? (
            dictee.provisoire ? (
              <em>{dictee.provisoire}</em>
            ) : (
              dictee.etat || "Parle, ton texte s'écrit à chaque pause."
            )
          ) : dictee.message?.id === q.id ? (
            dictee.message.texte
          ) : (
            "Ta voix devient du texte grâce au service de dictée de ton navigateur. CapCarrière ne garde aucun enregistrement."
          )}
        </p>
        {avant ? <Garantie phrase="Avec ce retour, ta première séance est complète. Le remboursement de 7 jours s'arrête alors." continuer={envoyer} annuler={() => setAvant(false)} /> : null}
        {retour ? (
          <div className="fb">
            <Note note={retour.note} />
            {retour.pointsForts?.length ? (
              <p>
                <b>Ce qui passe bien.</b> {retour.pointsForts.join(" ")}
              </p>
            ) : null}
            {retour.aAmeliorer?.length ? (
              <p>
                <b>À reprendre.</b> {retour.aAmeliorer.join(" ")}
              </p>
            ) : null}
            {retour.reponseRetravaillee ? (
              <div className="better">
                <b>Mieux dit</b>
                <br />«&nbsp;{retour.reponseRetravaillee}&nbsp;»
              </div>
            ) : null}
            {retour.dureeConseillee ? <p className="small">Durée conseillée à l'oral&nbsp;: {retour.dureeConseillee}</p> : null}
          </div>
        ) : controle ? (
          <div className="fb">
            <Remarques liste={controle} />
          </div>
        ) : null}
        <div className="acts">
          {seance.rang ? (
            <button type="button" className="btn line s" onClick={() => aller(-1)}>
              Question précédente
            </button>
          ) : null}
          {seance.rang < n - 1 ? (
            <button type="button" className="btn line s" onClick={() => aller(1)}>
              Question suivante
            </button>
          ) : null}
          {actif ? (
            <button type="button" className="btn line s" disabled={!!occupe} onClick={() => setSeance(null)}>
              Finir la séance
            </button>
          ) : null}
        </div>
      </div>
      {!actif && (fini || seance.rang === n - 1) ? offre : null}
    </>
  );
}

function Textes({ d, c, setD, changer, acces, occupe, lancer, ia, offre, compte, connecte, attente }: Propre) {
  const [remarques, setRemarques] = useState<Remarque[] | null>(null);
  const [surProjet, setSurProjet] = useState<Remarque[] | null>(null);
  const [avant, setAvant] = useState<(() => void) | null>(null);
  const actif = acces?.actif === true;
  // L'ecole l'exige, ou l'IA n'est pas ouverte : il ecrit, la page controle.
  const seul = c.guidage || !IA_OUVERTE;
  const lettre = (
    <>
      <label htmlFor="lettre">
        {seul ? "Ton texte" : "Ton texte de motivation"}
        <small>{seul ? `Écris avec tes mots. Rien n'est réécrit${IA_OUVERTE ? " par l'IA" : ""}, et ton texte reste sur ton appareil.` : "Tu peux tout changer. Il est gardé sur ton appareil."}</small>
        <textarea
          id="lettre"
          style={{ minHeight: 280 }}
          value={c.texte}
          onChange={(e) => {
            changer(c.id, { texte: e.target.value });
            setRemarques(null);
          }}
        />
      </label>
      <div className="acts">
        <button type="button" className="btn s" onClick={() => setRemarques(verifierLettre(c.texte, { formation: c.nom, etablissement: c.etablissement }))}>
          Vérifier mon texte
        </button>
        {c.texte.trim() ? (
          <>
            <CopierBouton className="btn s line" texte={c.texte}>
              Copier
            </CopierBouton>
            <button
              type="button"
              className="btn s line"
              disabled={!!occupe}
              onClick={() =>
                void lancer("Préparation du fichier Word…", () =>
                  saveDocx(
                    lettreBlocks([d.profil.nom, [d.profil.ville, d.profil.tel, d.profil.mail].filter(Boolean).join(" · ")], { objet: `Candidature : ${c.nom}, ${c.etablissement}`, paragraphes: c.texte.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean), formule: "" }, "fr"),
                    fileBase(d.profil.nom, "Motivation"),
                    `Motivation ${d.profil.nom}`,
                  ),
                )
              }
            >
              Word
            </button>
          </>
        ) : null}
      </div>
      {remarques ? <Remarques liste={remarques} /> : null}
    </>
  );
  const cibleCv = CC_TARGETS[cibleIa(c.pays) as CcTargetCode] ?? CC_TARGETS.etudes_france;
  const telechargerCv = (quoi: "pdf" | "word") =>
    lancer(quoi === "pdf" ? "Préparation du PDF…" : "Préparation du fichier Word…", async () => {
      const nom = fileBase(d.profil.nom, "CV");
      const titre = `CV ${d.profil.nom}`;
      if (c.cv) return quoi === "pdf" ? saveCvPdf(c.cv.entete, c.cv.cv, cibleCv.sections, "fr", nom, titre) : saveDocx(cvBlocks(c.cv.entete, c.cv.cv, cibleCv.sections, "fr"), nom, titre);
      const doc = cvDoc(d.profil, `Candidature : ${c.nom}`);
      if (quoi === "word") return telecharger(await buildDocx(cvDocBlocks(doc), titre), `${nom}.docx`);
      const pdf = await nouveauPdf(titre, "fr");
      dessinerCv(pdf, doc);
      telecharger(pdf.output("blob"), `${nom}.pdf`);
    });
  const boutonsCv = (
    <div className="acts">
      <button type="button" className="btn s line" disabled={!!occupe} onClick={() => void telechargerCv("pdf")}>
        CV en PDF
      </button>
      <button type="button" className="btn s line" disabled={!!occupe} onClick={() => void telechargerCv("word")}>
        CV en Word
      </button>
    </div>
  );
  if (seul)
    return (
      <div className="card haut">
        {IA_OUVERTE ? null : (
          <>
            <h3>Ton CV</h3>
            {boutonsCv}
            <h3>Ton texte de motivation</h3>
          </>
        )}
        <div className="better">
          <b>{c.guidage ? "Cette école veut un texte écrit sans IA" : "Trouve d'abord tes idées"}</b>
          <p>Réponds à ces questions sur un brouillon, puis écris ton texte. La page contrôle ensuite sa longueur, les noms et les dates.</p>
        </div>
        <Ticks lignes={IDEES} />
        {lettre}
        {IA_OUVERTE ? boutonsCv : null}
        <p className="small">Le CV reprend ce que tu as écrit dans ton profil, sans rien ajouter. Tu déposes ton dossier toi-même.</p>
      </div>
    );
  if (attente) return <p className="attente">Ouverture…</p>;
  if (!connecte) return <>{compte("préparer tes textes")}</>;
  if (!actif)
    return (
      <>
        <p className="haut">Tes textes s'écrivent à partir de ton profil, pour cette formation. L'aperçu te montre déjà ton CV, sans payer. Le pack te le donne en PDF et en Word, avec tes textes.</p>
        {offre}
      </>
    );
  const base = { cible: cibleIa(c.pays), fiche: c.id, offre: offreTexte(c), parcours: parcoursTexte(d.profil), identite: identite(d.profil) };
  const ecrire = () =>
    void lancer("CapCarrière lit la formation puis écrit ton CV et ton texte. Compte une à deux minutes…", async () => {
      const a = await ia<{ analyse: CcAnalyse }>({ etape: "analyser", ...base });
      const r = await ia<{ dossier: CcDossierResult }>({ etape: "preparer", ...base, analyse: a.analyse, reponses: [] });
      changer(c.id, { texte: r.dossier.lettre.paragraphes.join("\n\n"), cv: { entete: r.dossier.entete, cv: r.dossier.cv }, aRelire: [...r.dossier.pointsAVerifier, ...(r.dossier.informationsManquantes ?? [])] });
      setRemarques(null);
    });
  // Le projet est commun aux voeux en France, sans ceux qui interdisent l'IA.
  const voeux = d.candidatures.filter((x) => x.pays === "France" && x.type === "formation" && enCours(x));
  const permis = voeux.filter((x) => !x.guidage);
  const ecrireProjet = () =>
    void lancer("Écriture de ton projet d'études. Compte une à deux minutes…", async () => {
      const r = await ia<{ projet: CcProjet }>({ etape: "projet", cible: "etudes_france", fiches: permis.map((x) => x.id), voeux: voeuxTexte(permis), parcours: base.parcours, projet: d.profil.apres, identite: base.identite });
      setD((x) => ({ ...x, projet: { titre: r.projet.titre, texte: r.projet.paragraphes.join("\n\n"), aRelire: [...r.projet.pointsAVerifier, ...(r.projet.informationsManquantes ?? [])] } }));
      setSurProjet(null);
    });
  /** Tant que la garantie court, on previent avant le premier texte. */
  const avecGarantie = (f: () => void) => (acces?.garantie?.possible ? setAvant(() => f) : f());
  const pret = !occupe && d.majeur && acces?.textes_restants !== 0;
  return (
    <>
      {avant ? (
        <Garantie
          phrase="Si tu demandes ce texte, le remboursement de 7 jours s'arrête."
          continuer={() => {
            avant();
            setAvant(null);
          }}
          annuler={() => setAvant(null)}
        />
      ) : null}
      <div className="card haut">
        <h3>Ton CV et ton texte de motivation</h3>
        <label htmlFor="pres">
          Ce que la page de la formation en dit
          <small>Facultatif, mais c'est ce qui rend ton texte précis&nbsp;: colle la présentation et la liste des cours.</small>
          <textarea id="pres" value={c.presentation} onChange={(e) => changer(c.id, { presentation: e.target.value })} />
        </label>
        {d.majeur ? null : <Majorite d={d} setD={setD} />}
        <button type="button" className="btn" disabled={!pret} onClick={() => avecGarantie(ecrire)}>
          {c.texte ? "Réécrire mon CV et mon texte" : "Écrire mon CV et mon texte"}
        </button>
        {acces?.textes_restants !== undefined ? <p className="small">Il te reste {acces.textes_restants} textes sur {PACK.textes}, projet d'études compris.{c.texte ? " Une nouvelle version remplace celle du dessous." : ""}</p> : null}
        {c.texte ? lettre : null}
        {boutonsCv}
        {c.aRelire.length ? (
          <div className="better">
            <b>À vérifier avant d'envoyer</b>
            <Remarques liste={c.aRelire.map((texte) => ({ ok: false, texte }))} />
          </div>
        ) : null}
      </div>
      {c.pays === "France" && c.type === "formation" ? (
        <div className="card">
          <h3>Ton projet d'études</h3>
          <p className="small">
            Un seul texte, pour {permis.length > 1 ? `tes ${permis.length} candidatures` : "ta candidature"} en France. Le conseiller s'appuie dessus pendant l'entretien.
            {permis.length < voeux.length ? " Les écoles qui interdisent l'IA n'y figurent pas." : ""}
          </p>
          <button type="button" className="btn s" disabled={!pret} onClick={() => avecGarantie(ecrireProjet)}>
            {d.projet ? "Réécrire mon projet" : "Écrire mon projet d'études"}
          </button>
          {d.projet ? (
            <>
              <label htmlFor="projet">
                {d.projet.titre || "Projet d'études"}
                <textarea
                  id="projet"
                  style={{ minHeight: 280 }}
                  value={d.projet.texte}
                  onChange={(e) => {
                    setD((x) => (x.projet ? { ...x, projet: { ...x.projet, texte: e.target.value } } : x));
                    setSurProjet(null);
                  }}
                />
              </label>
              <div className="acts">
                <button type="button" className="btn s" onClick={() => setSurProjet(verifierProjet(d.projet!.texte))}>
                  Vérifier mon projet
                </button>
                <CopierBouton className="btn s line" texte={d.projet.texte}>
                  Copier
                </CopierBouton>
              </div>
              {surProjet ? <Remarques liste={surProjet} /> : null}
              {d.projet.aRelire.length ? <Remarques liste={d.projet.aRelire.map((texte) => ({ ok: false, texte }))} /> : null}
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
