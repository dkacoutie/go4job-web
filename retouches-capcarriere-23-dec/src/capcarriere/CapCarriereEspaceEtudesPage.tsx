import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useSession } from "../lib/useSession";
import { usePageMeta } from "../lib/usePageMeta";
import { CC_TARGETS } from "../../supabase/functions/_shared/capcarriere/countries.ts";
import { cvToText, lettreToText } from "../../supabase/functions/_shared/capcarriere/cvModel.ts";
import type { CcAnalyse, CcDossierResult, CcProjet, CcQuestion } from "../../supabase/functions/_shared/capcarriere/pipeline.ts";
import { cvBlocks, fileBase, lettreBlocks, saveDocx, savePdf } from "./dossierExport";
import { CC_EEF, ccEefPriceXof } from "./capcarriereContent";
import { ccCall } from "./ccApi";

// Espace du candidat pour le pack Etudes en France.
// Essai gratuit : une seance d'entretien de 5 questions (verifie en base).
// Pack paye : projet d'etudes, texte de chaque voeu, CV, entrainement.
// Le profil saisi reste sur cet appareil ; rien n'est envoye a un etablissement.

const CIBLE = "etudes_france";
const TARGET = CC_TARGETS.etudes_france;
const STORE_KEY = "capcarriere.etudes-france.v1";

type Voeu = { formation: string; etablissement: string; ville: string; presentation: string };
type Profil = {
  identite: { nom: string; ville: string; telephone: string; email: string };
  parcours: string;
  projet: string;
  voeux: Voeu[];
};
type Acces = { actif: boolean; plan_code: string | null; ends_at: string | null; essai_utilise: boolean };
type Retour = {
  note: number;
  pointsForts: string[];
  aAmeliorer: string[];
  reponseRetravaillee: string;
  corrections?: string[];
  dureeConseillee: string;
};

const VIDE: Voeu = { formation: "", etablissement: "", ville: "", presentation: "" };
const PROFIL_VIDE: Profil = { identite: { nom: "", ville: "", telephone: "", email: "" }, parcours: "", projet: "", voeux: [{ ...VIDE }] };

function lireProfil(): Profil {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return PROFIL_VIDE;
    const p = JSON.parse(raw) as Partial<Profil>;
    return {
      identite: { ...PROFIL_VIDE.identite, ...(p.identite ?? {}) },
      parcours: typeof p.parcours === "string" ? p.parcours : "",
      projet: typeof p.projet === "string" ? p.projet : "",
      voeux: Array.isArray(p.voeux) && p.voeux.length ? p.voeux.slice(0, CC_EEF.voeux).map((v) => ({ ...VIDE, ...v })) : [{ ...VIDE }],
    };
  } catch {
    return PROFIL_VIDE;
  }
}

function voeuTexte(v: Voeu): string {
  return [
    `Formation : ${v.formation.trim()}`,
    `Établissement : ${v.etablissement.trim()}`,
    v.ville.trim() ? `Ville : ${v.ville.trim()}` : "",
    v.presentation.trim() ? `Présentation de la formation :\n${v.presentation.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function voeuxTexte(voeux: Voeu[]): string {
  return voeux
    .filter((v) => v.formation.trim())
    .map((v, i) => `${i + 1}. ${v.formation.trim()}, ${v.etablissement.trim()}${v.ville.trim() ? `, ${v.ville.trim()}` : ""}`)
    .join("\n");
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
const area: CSSProperties = { width: "100%", minHeight: 140, padding: 10, borderRadius: 8, border: "1px solid #c5cfe0", font: "inherit" };
const input: CSSProperties = { padding: 8, borderRadius: 8, border: "1px solid #c5cfe0", font: "inherit", width: "100%" };

export default function CapCarriereEspaceEtudesPage() {
  usePageMeta({
    title: "Votre espace Études en France",
    description: "Préparez votre projet d'études, vos textes de motivation et votre entretien.",
    path: CC_EEF.espacePath,
    site: "capcarriere",
    noindex: true,
  });

  const { session, loading } = useSession();
  const location = useLocation();
  const [acces, setAcces] = useState<Acces | null>(null);
  const [accesErr, setAccesErr] = useState("");
  const [profil, setProfil] = useState<Profil>(() => lireProfil());
  const [onglet, setOnglet] = useState<"entretien" | "projet" | "voeux">("entretien");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const [projet, setProjet] = useState<CcProjet | null>(null);
  const [dossiers, setDossiers] = useState<Record<number, CcDossierResult>>({});
  const [deroulement, setDeroulement] = useState("");
  const [questions, setQuestions] = useState<CcQuestion[]>([]);
  const [oral, setOral] = useState<Record<string, string>>({});
  const [retours, setRetours] = useState<Record<string, Retour>>({});
  const [dictee, setDictee] = useState("");
  const recRef = useRef<SpeechRec | null>(null);
  const verifiedRef = useRef("");

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(profil));
    } catch {
      // stockage plein ou refuse
    }
  }, [profil]);

  const chargerAcces = useCallback(async () => {
    const { data, error } = await supabase.rpc("capcarriere_my_access");
    if (error) {
      setAccesErr("Votre accès n'a pas pu être lu. Réessayez dans un instant.");
      return null;
    }
    setAccesErr("");
    const a = data as Acces;
    setAcces(a);
    return a;
  }, []);

  useEffect(() => {
    if (session) void chargerAcces();
  }, [session, chargerAcces]);

  // Retour de Paystack : on confirme le paiement puis on relit l'acces.
  useEffect(() => {
    if (!session) return;
    const params = new URLSearchParams(location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference || verifiedRef.current === reference) return;
    verifiedRef.current = reference;
    void (async () => {
      setInfo("Confirmation de votre paiement…");
      await supabase.functions.invoke("paystack_verify", { body: { reference } });
      for (let i = 0; i < 6; i++) {
        const a = await chargerAcces();
        if (a?.actif) {
          setInfo("Paiement reçu : votre pack est actif. Bonne préparation !");
          setOnglet("projet");
          return;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      setInfo("Votre paiement est en cours de confirmation. Rechargez cette page dans une minute.");
    })();
  }, [session, location.search, chargerAcces]);

  async function run(label: string, fn: () => Promise<void>) {
    setErr("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
      if (session) void chargerAcces();
    }
  }

  const acheter = () =>
    run("Ouverture du paiement…", async () => {
      const { data, error } = await supabase.functions.invoke("paystack_initialize", {
        body: { plan_code: CC_EEF.planCode, currency: "XOF", payment_method_type: "any" },
      });
      const d = data as { ok?: boolean; authorization_url?: string; reference?: string; message?: string } | null;
      if (d?.authorization_url) {
        window.location.assign(d.authorization_url);
        return;
      }
      let msg = d?.message ?? "";
      const ctx = (error as { context?: unknown } | null)?.context;
      if (!msg && ctx instanceof Response) {
        try {
          const j = (await ctx.json()) as { message?: string; authorization_url?: string };
          if (j.authorization_url) {
            window.location.assign(j.authorization_url);
            return;
          }
          msg = j.message ?? "";
        } catch {
          // garde le message par defaut
        }
      }
      throw new Error(msg || "Le paiement n'a pas pu s'ouvrir. Réessayez dans un instant.");
    });

  const voeuxRemplis = profil.voeux.filter((v) => v.formation.trim() && v.etablissement.trim());
  const offreEntretien = [voeuxTexte(voeuxRemplis), profil.projet.trim() ? `Projet du candidat : ${profil.projet.trim()}` : ""]
    .filter(Boolean)
    .join("\n\n");

  const tirerQuestions = () =>
    run("Préparation des questions…", async () => {
      if (!voeuxRemplis.length) throw new Error("Ajoutez au moins une formation visée, avec son établissement.");
      const r = await ccCall<{ deroulement: string; questions: CcQuestion[] }>("capcarriere_outil", {
        etape: "questions",
        cible: CIBLE,
        offre: offreEntretien,
        parcours: profil.parcours,
        identite: profil.identite,
      });
      setDeroulement(r.deroulement);
      setQuestions(r.questions);
      setOral({});
      setRetours({});
    });

  const demanderRetour = (q: CcQuestion) =>
    run("Écoute de la réponse…", async () => {
      const r = await ccCall<Retour>("capcarriere_outil", {
        etape: "retour",
        cible: CIBLE,
        offre: offreEntretien,
        parcours: profil.parcours,
        identite: profil.identite,
        question: q.question,
        reponse: oral[q.id] ?? "",
      });
      setRetours((prev) => ({ ...prev, [q.id]: r }));
    });

  const ecrireProjet = () =>
    run("Écriture du projet d'études…", async () => {
      if (!voeuxRemplis.length) throw new Error("Ajoutez au moins une formation visée, avec son établissement.");
      const r = await ccCall<{ projet: CcProjet }>("capcarriere_outil", {
        etape: "projet",
        cible: CIBLE,
        voeux: voeuxTexte(voeuxRemplis),
        parcours: profil.parcours,
        projet: profil.projet,
        identite: profil.identite,
      });
      setProjet(r.projet);
    });

  const preparerVoeu = (i: number) =>
    run(`Préparation du texte pour le vœu ${i + 1}…`, async () => {
      const v = profil.voeux[i];
      if (!v.formation.trim() || !v.etablissement.trim()) throw new Error("Indiquez la formation et l'établissement de ce vœu.");
      const base = {
        cible: CIBLE,
        offre: voeuTexte(v),
        parcours: [profil.parcours, profil.projet.trim() ? `Projet après la formation : ${profil.projet.trim()}` : ""].filter(Boolean).join("\n\n"),
        identite: profil.identite,
      };
      const a = await ccCall<{ analyse: CcAnalyse }>("capcarriere_outil", { etape: "analyser", ...base });
      const d = await ccCall<{ dossier: CcDossierResult }>("capcarriere_outil", { etape: "preparer", ...base, analyse: a.analyse, reponses: [] });
      setDossiers((prev) => ({ ...prev, [i]: d.dossier }));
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
    rec.lang = "fr-FR";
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

  const exporter = (d: CcDossierResult, quoi: "cv" | "lettre", format: "docx" | "pdf") =>
    run(format === "docx" ? "Préparation du fichier Word…" : "Préparation du PDF…", async () => {
      const nomFichier = fileBase(profil.identite.nom, quoi === "cv" ? "CV" : "Motivation");
      const blocks = quoi === "cv" ? cvBlocks(d.entete, d.cv, TARGET.sections, "fr") : lettreBlocks(d.entete, d.lettre, "fr");
      const titre = quoi === "cv" ? `CV ${profil.identite.nom}`.trim() : `Motivation ${profil.identite.nom}`.trim();
      if (format === "docx") await saveDocx(blocks, nomFichier, titre);
      else await savePdf(blocks, nomFichier, titre);
    });

  const majVoeu = (i: number, champ: keyof Voeu, valeur: string) =>
    setProfil((p) => ({ ...p, voeux: p.voeux.map((v, j) => (j === i ? { ...v, [champ]: valeur } : v)) }));

  if (loading) return <div className="cc-container cc-page">Chargement…</div>;

  if (!session) {
    return (
      <div className="cc-container cc-page">
        <p className="cc-eyebrow">Études en France</p>
        <h1>Créez votre compte pour commencer</h1>
        <p className="cc-lead">
          Un compte gratuit suffit pour l'essai : une séance de {CC_EEF.essaiQuestions} questions d'entretien, avec un
          retour sur chaque réponse. Le même compte sert pour JobRadar.
        </p>
        <Link className="cc-btn" to="/auth" state={{ from: `${CC_EEF.espacePath}${location.search}` }}>
          Créer mon compte ou me connecter
        </Link>
      </div>
    );
  }

  const actif = acces?.actif === true;
  const essaiDispo = !actif && acces?.essai_utilise === false;
  // Questions de l'essai affichées et pas encore toutes travaillées : l'essai n'est pas fini.
  const essaiEnCours = !actif && !essaiDispo && questions.length > 0 && Object.keys(retours).length < questions.length;
  const finAcces = acces?.ends_at ? new Date(acces.ends_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

  const blocPack = (
    <div className="cc-priceBox">
      <p className="cc-price">
        <span className="cc-price__main">{ccEefPriceXof()}</span>
        <span className="cc-price__alt">payés une seule fois, accès pendant {CC_EEF.days} jours</span>
      </p>
      <p>Projet d'études, texte de chaque vœu, CV et jusqu'à {CC_EEF.entretiens} séances d'entretien. JobRadar compris.</p>
      <button className="cc-btn" disabled={!!busy} onClick={acheter}>
        Payer par Mobile Money ou carte
      </button>
    </div>
  );

  return (
    <div className="cc-container cc-page" style={{ maxWidth: 960 }}>
      <p className="cc-eyebrow">Études en France</p>
      <h1>Votre espace de préparation</h1>
      {info && <p><strong>{info}</strong></p>}
      {accesErr && <p style={{ color: "#b42318" }}>{accesErr}</p>}
      {acces && (
        <p>
          {actif
            ? `Votre pack est actif jusqu'au ${finAcces}.`
            : essaiDispo
              ? `Votre essai gratuit vous attend : une séance de ${CC_EEF.essaiQuestions} questions dans l'onglet Entretien.`
              : essaiEnCours
                ? "Votre essai est en cours : répondez à chaque question puis cliquez sur « Avoir un retour »."
                : "Votre essai gratuit est utilisé. Le pack donne accès à toutes les étapes."}
        </p>
      )}
      {acces && !actif && new URLSearchParams(location.search).get("achat") === "1" && blocPack}

      <div style={box}>
        <h2 style={{ marginTop: 0 }}>1. Votre parcours</h2>
        <label>
          <strong>Diplômes, matières fortes, stages, langues</strong> (copier votre CV suffit)
          <textarea style={area} value={profil.parcours} onChange={(e) => setProfil({ ...profil, parcours: e.target.value })} />
        </label>
        <label>
          <strong>Ce que vous voulez faire après vos études</strong> (facultatif)
          <textarea style={{ ...area, minHeight: 70 }} value={profil.projet} onChange={(e) => setProfil({ ...profil, projet: e.target.value })} />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          {(
            [
              ["nom", "Nom et prénom"],
              ["ville", "Ville"],
              ["telephone", "Téléphone"],
              ["email", "E-mail"],
            ] as const
          ).map(([k, label]) => (
            <input
              key={k}
              style={input}
              placeholder={label}
              aria-label={label}
              value={profil.identite[k]}
              onChange={(e) => setProfil({ ...profil, identite: { ...profil.identite, [k]: e.target.value } })}
            />
          ))}
        </div>
        <p style={{ fontSize: 13 }}>Votre nom, votre téléphone et votre e-mail ne sont pas envoyés à l'IA : ils sont ajoutés après, en haut de vos documents.</p>
      </div>

      <div style={box}>
        <h2 style={{ marginTop: 0 }}>2. Vos vœux</h2>
        {profil.voeux.map((v, i) => (
          <div key={i} style={{ borderTop: i ? "1px solid #e6ebf3" : "none", paddingTop: i ? 10 : 0, marginTop: i ? 10 : 0 }}>
            <strong>Vœu {i + 1}</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8, margin: "6px 0" }}>
              <input style={input} placeholder="Intitulé de la formation" aria-label="Intitulé de la formation" value={v.formation} onChange={(e) => majVoeu(i, "formation", e.target.value)} />
              <input style={input} placeholder="Établissement" aria-label="Établissement" value={v.etablissement} onChange={(e) => majVoeu(i, "etablissement", e.target.value)} />
              <input style={input} placeholder="Ville" aria-label="Ville" value={v.ville} onChange={(e) => majVoeu(i, "ville", e.target.value)} />
            </div>
            <textarea
              style={{ ...area, minHeight: 70 }}
              placeholder="Présentation de la formation (facultatif, à copier depuis sa page)"
              value={v.presentation}
              onChange={(e) => majVoeu(i, "presentation", e.target.value)}
            />
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {profil.voeux.length < CC_EEF.voeux && (
            <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => setProfil({ ...profil, voeux: [...profil.voeux, { ...VIDE }] })}>
              Ajouter un vœu
            </button>
          )}
          {profil.voeux.length > 1 && (
            <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => setProfil({ ...profil, voeux: profil.voeux.slice(0, -1) })}>
              Retirer le dernier vœu
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <button className={onglet === "entretien" ? "cc-btn" : "cc-btn cc-btn--ghost"} onClick={() => setOnglet("entretien")}>
          Entretien
        </button>
        <button className={onglet === "projet" ? "cc-btn" : "cc-btn cc-btn--ghost"} onClick={() => setOnglet("projet")}>
          Projet d'études
        </button>
        <button className={onglet === "voeux" ? "cc-btn" : "cc-btn cc-btn--ghost"} onClick={() => setOnglet("voeux")}>
          Textes des vœux et CV
        </button>
      </div>

      {busy && <p><strong>{busy}</strong> Cela peut prendre une à deux minutes.</p>}
      {err && <p style={{ color: "#b42318" }}>{err}</p>}

      {onglet !== "entretien" && !actif && acces && blocPack}

      {onglet === "projet" && actif && (
        <>
          <button className="cc-btn" disabled={!!busy} onClick={ecrireProjet}>
            {projet ? "Réécrire le projet d'études" : "Écrire mon projet d'études"}
          </button>
          {projet && (
            <div style={box}>
              <h2 style={{ marginTop: 0 }}>{projet.titre || "Projet d'études"}</h2>
              {projet.paragraphes.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => void navigator.clipboard?.writeText(projet.paragraphes.join("\n\n"))}>
                Copier le texte
              </button>
              <h3>À relire avant de déposer</h3>
              <ul className="cc-list">
                {projet.pointsAVerifier.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
              {projet.informationsManquantes.length > 0 && (
                <>
                  <h3>Pour un projet plus convaincant</h3>
                  <ul className="cc-list">
                    {projet.informationsManquantes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </>
              )}
              {projet.corrections.length > 0 && <small>Retiré parce que ce n'était pas dans vos informations : {projet.corrections.join(" ; ")}.</small>}
            </div>
          )}
        </>
      )}

      {onglet === "voeux" && actif && (
        <>
          {profil.voeux.map((v, i) => (
            <div key={i} style={box}>
              <p style={{ marginTop: 0 }}>
                <strong>
                  Vœu {i + 1} : {v.formation || "formation à indiquer"}
                  {v.etablissement ? `, ${v.etablissement}` : ""}
                </strong>
              </p>
              <button className="cc-btn cc-btn--small" disabled={!!busy} onClick={() => preparerVoeu(i)}>
                {dossiers[i] ? "Refaire le texte" : "Préparer le texte de motivation"}
              </button>
              {dossiers[i] && (
                <div style={{ marginTop: 10 }}>
                  {dossiers[i].lettre.paragraphes.map((p, j) => (
                    <p key={j}>{p}</p>
                  ))}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => void navigator.clipboard?.writeText(dossiers[i].lettre.paragraphes.join("\n\n"))}>
                      Copier le texte
                    </button>
                    <button className="cc-btn cc-btn--small cc-btn--ghost" disabled={!!busy} onClick={() => exporter(dossiers[i], "lettre", "docx")}>
                      Lettre en Word
                    </button>
                    <button className="cc-btn cc-btn--small cc-btn--ghost" disabled={!!busy} onClick={() => exporter(dossiers[i], "cv", "pdf")}>
                      CV en PDF
                    </button>
                    <button className="cc-btn cc-btn--small cc-btn--ghost" disabled={!!busy} onClick={() => exporter(dossiers[i], "cv", "docx")}>
                      CV en Word
                    </button>
                    <button className="cc-btn cc-btn--small cc-btn--ghost" onClick={() => void navigator.clipboard?.writeText([...dossiers[i].entete, "", cvToText(dossiers[i].cv)].join("\n"))}>
                      Copier le CV
                    </button>
                  </div>
                  <h3>À relire avant de déposer</h3>
                  <ul className="cc-list">
                    {dossiers[i].pointsAVerifier.map((c, j) => (
                      <li key={j}>{c}</li>
                    ))}
                  </ul>
                  {dossiers[i].retraits.length > 0 && <small>Retiré parce que ce n'était pas dans vos informations : {dossiers[i].retraits.join(" ; ")}.</small>}
                  <details style={{ marginTop: 8 }}>
                    <summary>Voir la version lettre complète</summary>
                    <pre style={{ whiteSpace: "pre-wrap", font: "inherit" }}>{lettreToText(dossiers[i].lettre)}</pre>
                  </details>
                </div>
              )}
            </div>
          ))}
        </>
      )}

      {onglet === "entretien" && (
        <>
          {!actif && acces && !essaiDispo ? (
            // Pendant l'essai, l'offre n'apparaît qu'une fois, sous les questions.
            questions.length > 0 ? null : blocPack
          ) : (
            <button className="cc-btn" disabled={!!busy || !acces} onClick={tirerQuestions}>
              {questions.length ? "Nouvelle séance" : actif ? "Commencer une séance d'entretien" : "Commencer mon essai gratuit"}
            </button>
          )}
          {deroulement && <p>{deroulement}</p>}
          {questions.map((q, i) => (
            <div key={q.id} style={box}>
              <p style={{ marginTop: 0 }}>
                <strong>
                  {i + 1}. {q.question}
                </strong>
              </p>
              <small>
                Ce que cherche le conseiller : {q.ceQueCherche}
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
                    <strong>{retours[q.id].note} / 10</strong> · durée conseillée : {retours[q.id].dureeConseillee}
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
                </div>
              )}
            </div>
          ))}
          {!actif && questions.length > 0 && blocPack}
        </>
      )}
    </div>
  );
}
