import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabaseClient";
import { usePageMeta } from "../lib/usePageMeta";
import { CC_TARGET_LIST, type CcTargetCode } from "../../supabase/functions/_shared/capcarriere/countries.ts";
import { cvToText, lettreToText } from "../../supabase/functions/_shared/capcarriere/cvModel.ts";
import type { CcAnalyse, CcDossierResult, CcQuestion } from "../../supabase/functions/_shared/capcarriere/pipeline.ts";
import { cvBlocks, exportLang, fileBase, lettreBlocks, saveDocx, savePdf } from "./dossierExport";
import {
  SEUIL_A_RETRAVAILLER,
  aRetravailler,
  cleOffre,
  debuterSeance,
  elaguer,
  historique,
  lireSuivis,
  noter,
  nouveauSuivi,
  planSeance,
  progression,
  seanceDeReprise,
  type Suivis,
} from "./entretienSuivi";

// Notes d'entretien gardees sur cet appareil, offre par offre (voir entretienSuivi).
const SUIVI_KEY = "capcarriere.suivi-entretien.v1";

function chargerSuivis(): Suivis {
  try {
    return lireSuivis(window.localStorage.getItem(SUIVI_KEY));
  } catch {
    return {};
  }
}

function enregistrerSuivis(all: Suivis) {
  try {
    window.localStorage.setItem(SUIVI_KEY, JSON.stringify(elaguer(all)));
  } catch {
    // stockage plein ou refuse : le suivi reste pour cette visite
  }
}

// Atelier d'essai de l'outil IA CapCarriere.
// Visible seulement sur un apercu Netlify ou en local (voir CapCarriereApp),
// et la fonction Supabase refuse tout compte non admin tant que CapCarriere
// n'est pas ouvert. A utiliser avec des profils fictifs.

type Retour = {
  note: number;
  pointsForts: string[];
  aAmeliorer: string[];
  star: { situation: boolean; tache: boolean; action: boolean; resultat: boolean };
  reponseRetravaillee: string;
  corrections?: string[];
  dureeConseillee: string;
};

const EXEMPLE_OFFRE = `Chargé(e) de suivi-évaluation, ONG Horizon Santé (organisation fictive), Dakar. Référence HS-2027-04.
Missions : concevoir le cadre de suivi-évaluation des projets de santé communautaire, collecter et analyser les données avec KoboToolbox et Excel, rédiger les rapports trimestriels pour les bailleurs, former les équipes terrain à la collecte.
Profil recherché : master en statistique, démographie ou santé publique ; au moins 3 ans d'expérience en suivi-évaluation ; maîtrise de KoboToolbox ; Power BI apprécié ; anglais courant à l'écrit.
Dossier : CV, lettre de motivation et copies des diplômes, avant le 31 janvier.`;

const EXEMPLE_PARCOURS = `Assistante suivi-évaluation, ONG Lumière Rurale (fictive), Bouaké, depuis mars 2021.
- J'ai mis en place les questionnaires KoboToolbox pour 4 projets d'eau et d'hygiène, et le suivi de 1 200 ménages.
- Je prépare les tableaux de bord Excel et les rapports trimestriels envoyés au bailleur.
- J'ai formé les 12 enquêteurs de l'équipe à la collecte sur tablette.
Stagiaire statistique, Institut fictif de la statistique, Abidjan, de janvier à décembre 2020 : nettoyage et analyse des données d'une enquête emploi.
Master en statistique appliquée, École fictive de statistique d'Abidjan, 2020.
Licence de mathématiques, Université fictive de Bouaké, 2018.
Langues : français (langue maternelle), anglais (intermédiaire, je lis bien les rapports).
Outils : Excel, KoboToolbox, SPSS, notions de Stata.`;

async function call<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(fn, { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const j = (await ctx.json()) as { error?: string; message?: string };
        msg = [j.error, j.message].filter(Boolean).join(" : ") || msg;
      } catch {
        // garde le message d'origine
      }
    }
    throw new Error(msg);
  }
  // Les etapes d'IA repondent avec le statut 200 et mettent l'erreur dans le corps
  // (la reponse est tenue ouverte pendant le travail de l'IA).
  const err = (data as { error?: unknown; message?: unknown } | null)?.error;
  if (typeof err === "string") {
    const m = (data as { message?: unknown }).message;
    throw new Error(MESSAGES[err] ?? [err, typeof m === "string" ? m : ""].filter(Boolean).join(" : "));
  }
  return data as T;
}

const MESSAGES: Record<string, string> = {
  AI_BUSY: "Le service d'IA est très demandé en ce moment. Réessayez dans une minute.",
  AI_RATE_LIMITED: "Trop de demandes envoyées à l'IA en peu de temps. Réessayez dans une minute.",
  LIMIT_REACHED: "Vous avez utilisé tous les dossiers ou entraînements de votre période. Le compteur repart à zéro au début de la période suivante, et une recharge de 10 dossiers coûte 1 000 FCFA.",
  NO_PLAN: "Il faut une formule CapCarrière pour continuer.",
};

function copy(text: string) {
  void navigator.clipboard?.writeText(text);
}

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function speechCtor(): (new () => SpeechRec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const box: CSSProperties = { border: "1px solid #d8e0ee", borderRadius: 12, padding: 16, margin: "12px 0", background: "#fff" };
const area: CSSProperties = { width: "100%", minHeight: 160, padding: 10, borderRadius: 8, border: "1px solid #c5cfe0", font: "inherit" };
const input: CSSProperties = { padding: 8, borderRadius: 8, border: "1px solid #c5cfe0", font: "inherit", width: "100%" };

export default function CapCarriereAtelierPage() {
  usePageMeta({ title: "Atelier d'essai", description: "Essai interne de l'outil CapCarrière.", path: "/atelier", site: "capcarriere" });

  const [onglet, setOnglet] = useState<"dossier" | "entretien">("dossier");
  const [cible, setCible] = useState<CcTargetCode>("ong");
  const [offre, setOffre] = useState("");
  const [parcours, setParcours] = useState("");
  const [identite, setIdentite] = useState({ nom: "", ville: "", telephone: "", email: "" });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const [analyse, setAnalyse] = useState<CcAnalyse | null>(null);
  const [reponses, setReponses] = useState<Record<string, string>>({});
  const [dossier, setDossier] = useState<CcDossierResult | null>(null);

  const [deroulement, setDeroulement] = useState("");
  const [questions, setQuestions] = useState<CcQuestion[]>([]);
  const [oral, setOral] = useState<Record<string, string>>({});
  const [retours, setRetours] = useState<Record<string, Retour>>({});
  const [dictee, setDictee] = useState("");
  const [suivis, setSuivis] = useState<Suivis>(() => chargerSuivis());
  const recRef = useRef<SpeechRec | null>(null);

  const target = useMemo(() => CC_TARGET_LIST.find((t) => t.code === cible)!, [cible]);
  const base = { cible, offre, parcours, identite };
  const cle = offre.trim().length >= 150 ? cleOffre(cible, offre) : "";
  const suivi = cle ? suivis[cle] : undefined;
  const prog = progression(suivi);
  const faibles = aRetravailler(suivi);

  useEffect(() => enregistrerSuivis(suivis), [suivis]);

  function majSuivi(fn: (s: NonNullable<typeof suivi>) => NonNullable<typeof suivi>) {
    if (!cle) return;
    const now = new Date().toISOString();
    setSuivis((all) => ({ ...all, [cle]: fn(all[cle] ?? nouveauSuivi(cible, offre, now)) }));
  }

  function ouvrirSeance(qs: CcQuestion[], intro: string) {
    setDeroulement(intro);
    setQuestions(qs);
    setOral({});
    setRetours({});
    majSuivi((s) => debuterSeance(s, new Date().toISOString()));
  }

  async function run(label: string, fn: () => Promise<void>) {
    setErr("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  const analyserOffre = () =>
    run("Lecture de l'offre…", async () => {
      setDossier(null);
      const r = await call<{ analyse: CcAnalyse }>("capcarriere_outil", { etape: "analyser", ...base });
      setAnalyse(r.analyse);
      setReponses({});
    });

  const preparerDossier = () =>
    run("Préparation du dossier…", async () => {
      if (!analyse) return;
      const rep = analyse.questions.map((q) => ({ question: q.question, reponse: reponses[q.id] ?? "" })).filter((r) => r.reponse.trim());
      const r = await call<{ dossier: CcDossierResult }>("capcarriere_outil", { etape: "preparer", ...base, analyse, reponses: rep });
      setDossier(r.dossier);
    });

  const tirerQuestions = () =>
    run("Préparation des questions…", async () => {
      const r = await call<{ deroulement: string; questions: CcQuestion[] }>("capcarriere_outil", { etape: "questions", ...base });
      ouvrirSeance(planSeance(suivi, r.questions), r.deroulement);
    });

  // Sans appel a l'IA : on repose seulement les questions mal notees.
  const reprendre = () =>
    ouvrirSeance(seanceDeReprise(suivi), "Séance de reprise : les questions où votre note était sous 7 sur 10, la plus faible d'abord.");

  const demanderRetour = (q: CcQuestion) =>
    run("Écoute de la réponse…", async () => {
      const r = await call<Retour>("capcarriere_outil", { etape: "retour", ...base, question: q.question, reponse: oral[q.id] ?? "" });
      setRetours((prev) => ({ ...prev, [q.id]: r }));
      majSuivi((s) => noter(s, q, r.note, new Date().toISOString()));
    });

  function dicter(id: string) {
    const Ctor = speechCtor();
    if (!Ctor) {
      setErr("La dictée n'est pas disponible dans ce navigateur. Essayez Chrome sur Android, ou tapez la réponse.");
      return;
    }
    if (dictee) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = target.language === "en" ? "en-US" : "fr-FR";
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript + " ";
      if (text) setOral((prev) => ({ ...prev, [id]: `${prev[id] ?? ""}${text}` }));
    };
    rec.onend = () => setDictee("");
    recRef.current = rec;
    setDictee(id);
    rec.start();
  }

  const exporter = (quoi: "cv" | "lettre", format: "docx" | "pdf") =>
    run(format === "docx" ? "Préparation du fichier Word…" : "Préparation du PDF…", async () => {
      if (!dossier) return;
      const lang = exportLang(target.language, offre);
      const blocks = quoi === "cv" ? cvBlocks(dossier.entete, dossier.cv, target.sections, lang) : lettreBlocks(dossier.entete, dossier.lettre, lang);
      const nom = fileBase(identite.nom, quoi === "cv" ? "CV" : lang === "en" ? "Cover_letter" : "Lettre");
      const titre = quoi === "cv" ? `CV ${identite.nom}`.trim() : `${lang === "en" ? "Cover letter" : "Lettre de motivation"} ${identite.nom}`.trim();
      if (format === "docx") await saveDocx(blocks, nom, titre);
      else await savePdf(blocks, nom, titre);
    });

  const exportButtons = (quoi: "cv" | "lettre") => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 12px" }}>
      <button className="cc-btn cc-btn--small" disabled={!!busy} onClick={() => exporter(quoi, "docx")}>
        Télécharger en Word
      </button>
      <button className="cc-btn cc-btn--small" disabled={!!busy} onClick={() => exporter(quoi, "pdf")}>
        Télécharger en PDF
      </button>
      <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => copy(quoi === "cv" ? [...(dossier?.entete ?? []), "", cvToText(dossier!.cv)].join("\n") : lettreToText(dossier!.lettre))}>
        Copier le texte
      </button>
    </div>
  );

  const exemple = () => {
    setOffre(EXEMPLE_OFFRE);
    setParcours(EXEMPLE_PARCOURS);
    setIdentite({ nom: "Awa Exemple", ville: "Abidjan", telephone: "+225 00 00 00 00 00", email: "awa.exemple@example.com" });
    setCible("ong");
  };

  return (
    <div className="cc-container cc-page" style={{ maxWidth: 960 }}>
      <p className="cc-eyebrow">Atelier d'essai, visible seulement sur l'aperçu</p>
      <h1>Outil IA CapCarrière</h1>
      <p>
        Réservé aux comptes admin tant que CapCarrière n'est pas ouvert. Utilisez uniquement des profils fictifs : la
        clé d'IA actuelle est sur la formule gratuite de Google.
      </p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <button className={onglet === "dossier" ? "cc-btn" : "cc-btn cc-btn--ghost"} onClick={() => setOnglet("dossier")}>
          Dossier
        </button>
        <button className={onglet === "entretien" ? "cc-btn" : "cc-btn cc-btn--ghost"} onClick={() => setOnglet("entretien")}>
          Entretien
        </button>
        <button className="cc-btn cc-btn--ghost" onClick={exemple}>
          Remplir avec le profil fictif
        </button>
      </div>

      <div style={box}>
        <label>
          <strong>Pays ou organisation visés</strong>
          <select style={input} value={cible} onChange={(e) => setCible(e.target.value as CcTargetCode)}>
            {CC_TARGET_LIST.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <p style={{ fontSize: 14 }}>
          {target.maxPages} page{target.maxPages > 1 ? "s" : ""} au plus · {target.interviewStyle}
        </p>
        <label>
          <strong>Texte de l'offre</strong>
          <textarea style={area} value={offre} onChange={(e) => setOffre(e.target.value)} />
        </label>
        <label>
          <strong>Parcours (CV collé ou postes décrits)</strong>
          <textarea style={area} value={parcours} onChange={(e) => setParcours(e.target.value)} />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          {(["nom", "ville", "telephone", "email"] as const).map((k) => (
            <input key={k} style={input} placeholder={k} value={identite[k]} onChange={(e) => setIdentite({ ...identite, [k]: e.target.value })} />
          ))}
        </div>
        <p style={{ fontSize: 13 }}>Nom, téléphone et e-mail ne partent pas vers l'IA : ils sont retirés avant, puis remis en haut du CV.</p>
      </div>

      {busy && <p><strong>{busy}</strong></p>}
      {err && <p style={{ color: "#b42318" }}>Erreur : {err}</p>}

      {onglet === "dossier" && (
        <>
          <button className="cc-btn" disabled={!!busy} onClick={analyserOffre}>
            1. Lire l'offre
          </button>

          {analyse && (
            <div style={box}>
              <h2>{analyse.intitulePoste || "Offre"}{analyse.organisation ? `, ${analyse.organisation}` : ""}</h2>
              <p>Mots-clés : {analyse.motsCles.join(", ")}</p>
              <ul className="cc-list">
                {analyse.exigences.map((x, i) => (
                  <li key={i}>
                    {x.couverte === "oui" ? "✔" : x.couverte === "partiel" ? "◐" : "✘"} {x.exigence}
                    {x.obligatoire ? " (obligatoire)" : ""}
                    {x.preuve ? ` : ${x.preuve}` : ""}
                  </li>
                ))}
              </ul>
              {analyse.questions.length > 0 && <h3>Questions au candidat</h3>}
              {analyse.questions.map((q) => (
                <label key={q.id} style={{ display: "block", margin: "8px 0" }}>
                  <strong>{q.question}</strong>
                  <br />
                  <small>{q.pourquoi}</small>
                  <textarea style={{ ...area, minHeight: 60 }} value={reponses[q.id] ?? ""} onChange={(e) => setReponses({ ...reponses, [q.id]: e.target.value })} />
                </label>
              ))}
              <button className="cc-btn" disabled={!!busy} onClick={preparerDossier}>
                2. Préparer le dossier
              </button>
            </div>
          )}

          {dossier && (
            <>
              <div style={box}>
                <h2>Note de lecture : {dossier.ats.score} / 100</h2>
                {dossier.ats.motsClesManquants.length > 0 && <p>Mots de l'offre absents : {dossier.ats.motsClesManquants.join(", ")}</p>}
                <ul className="cc-list">
                  {dossier.ats.corrections.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
              <div style={box}>
                <h2>Points à vérifier avant d'envoyer</h2>
                <ul className="cc-list">
                  {dossier.pointsAVerifier.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
                {dossier.informationsManquantes.length > 0 && (
                  <>
                    <h3>Pour un dossier plus fort</h3>
                    <ul className="cc-list">
                      {dossier.informationsManquantes.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </>
                )}
                {dossier.piecesAJoindre.length > 0 && <p>Pièces à joindre : {dossier.piecesAJoindre.join(", ")}</p>}
                {dossier.retraits.length > 0 && (
                  <>
                    <h3>Retiré ou corrigé parce que ce n'était pas dans vos informations</h3>
                    <ul className="cc-list">
                      {dossier.retraits.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
              <div style={box}>
                <h2>CV</h2>
                {exportButtons("cv")}
                {dossier.entete.map((l, i) => (
                  <p key={i} style={{ margin: 0, fontWeight: i === 0 ? 800 : 400 }}>{l}</p>
                ))}
                <h3>{dossier.cv.titre}</h3>
                <p>{dossier.cv.profil}</p>
                {dossier.cv.experiences.map((e, i) => (
                  <div key={i}>
                    <p style={{ marginBottom: 0 }}>
                      <strong>{e.poste}</strong>, {e.employeur}, {e.lieu} · {e.debut} à {e.fin}
                    </p>
                    <ul className="cc-list">
                      {e.realisations.map((r, j) => (
                        <li key={j}>{r}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {dossier.cv.formation.map((f, i) => (
                  <p key={i} style={{ margin: 0 }}>
                    {f.diplome}, {f.etablissement}, {f.lieu}, {f.annee}
                  </p>
                ))}
                <p>Compétences : {dossier.cv.competences.join(", ")}</p>
                <p>Langues : {dossier.cv.langues.map((l) => (l.niveau ? `${l.langue} : ${l.niveau}` : l.langue)).join(" · ")}</p>
                {dossier.cv.certifications.length > 0 && <p>Certifications : {dossier.cv.certifications.join(", ")}</p>}
                {dossier.cv.autres.map((a, i) => (
                  <p key={i}>
                    <strong>{a.titre}</strong> : {a.contenu}
                  </p>
                ))}
              </div>
              <div style={box}>
                <h2>Lettre</h2>
                {exportButtons("lettre")}
                <p><strong>Objet : {dossier.lettre.objet}</strong></p>
                {dossier.lettre.paragraphes.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
                <p>{dossier.lettre.formule}</p>
              </div>
            </>
          )}
        </>
      )}

      {onglet === "entretien" && (
        <>
          {prog.questionsTravaillees > 0 && (
            <div style={box}>
              <p style={{ marginTop: 0 }}>
                <strong>Votre progression pour cette offre</strong>
              </p>
              <p>
                {prog.seances} séance{prog.seances > 1 ? "s" : ""} · {prog.questionsTravaillees} question{prog.questionsTravaillees > 1 ? "s" : ""} travaillée
                {prog.questionsTravaillees > 1 ? "s" : ""} · moyenne {prog.moyenneDepart} / 10 au départ, {prog.moyenneActuelle} / 10 aujourd'hui
              </p>
              {faibles.length > 0 ? (
                <>
                  <p>À retravailler ({faibles.length}) :</p>
                  <ul className="cc-list">
                    {faibles.map((f) => (
                      <li key={f.question}>
                        {f.question} <small>({f.notes.map((n) => n.note).join(" → ")} / 10)</small>
                      </li>
                    ))}
                  </ul>
                  <button className="cc-btn cc-btn--small cc-btn--ghost" disabled={!!busy} onClick={reprendre}>
                    Reprendre ces questions
                  </button>
                </>
              ) : (
                <p>Toutes vos réponses sont à {SEUIL_A_RETRAVAILLER} sur 10 ou plus. Préparez de nouvelles questions pour continuer.</p>
              )}
            </div>
          )}
          <button className="cc-btn" disabled={!!busy} onClick={tirerQuestions}>
            {faibles.length > 0 ? "Nouvelle séance (questions à retravailler d'abord)" : "Préparer les questions"}
          </button>
          {deroulement && <p>{deroulement}</p>}
          {questions.map((q, i) => (
            <div key={q.id} style={box}>
              <p style={{ marginTop: 0 }}>
                <strong>
                  {i + 1}. {q.question}
                </strong>
              </p>
              <small>
                Ce que cherche le recruteur : {q.ceQueCherche}
                {q.pistes.length > 0 ? ` · Appuyez-vous sur : ${q.pistes.join(" ; ")}` : ""}
              </small>
              <textarea style={{ ...area, minHeight: 90 }} value={oral[q.id] ?? ""} onChange={(e) => setOral({ ...oral, [q.id]: e.target.value })} />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => dicter(q.id)} disabled={!!dictee && dictee !== q.id}>
                  {dictee === q.id ? "Arrêter la dictée" : "Répondre à voix haute"}
                </button>
                <button className="cc-btn cc-btn--small" disabled={!!busy} onClick={() => demanderRetour(q)}>
                  Avoir un retour
                </button>
              </div>
              {retours[q.id] && (
                <div style={{ marginTop: 10 }}>
                  <p>
                    <strong>{retours[q.id].note} / 10</strong>
                    {(() => {
                      const h = historique(suivi, q.question);
                      return h.length > 1 ? ` (avant : ${h.slice(0, -1).join(" → ")})` : "";
                    })()}{" "}
                    · Situation {retours[q.id].star.situation ? "✔" : "✘"} · Tâche{" "}
                    {retours[q.id].star.tache ? "✔" : "✘"} · Action {retours[q.id].star.action ? "✔" : "✘"} · Résultat{" "}
                    {retours[q.id].star.resultat ? "✔" : "✘"} · {retours[q.id].dureeConseillee}
                  </p>
                  <ul className="cc-list">
                    {retours[q.id].pointsForts.map((c, j) => (
                      <li key={`f${j}`}>{c}</li>
                    ))}
                    {retours[q.id].aAmeliorer.map((c, j) => (
                      <li key={`a${j}`}>{c}</li>
                    ))}
                  </ul>
                  <p>
                    <em>Mieux dit : {retours[q.id].reponseRetravaillee}</em>
                  </p>
                  {(retours[q.id].corrections?.length ?? 0) > 0 && (
                    <small>Ajusté pour rester fidèle à ce que vous avez dit : {retours[q.id].corrections!.join(" ; ")}.</small>
                  )}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
