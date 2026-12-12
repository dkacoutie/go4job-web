import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { GUIDE_NAME, PRICES } from "./lib/jobradarVoice";
import {
  getRecruiterToken,
  recruiterCall,
  recruiterErrorText,
  setRecruiterToken,
  type MoiResponse,
  type OffreChamps,
  type QuestionAma,
  type QuotaIa,
  type RecruteurOffre,
  type RedactionResponse,
} from "./lib/recruiterApi";
import "./RecruiterSpacePage.css";

// Espace recruteur (12/12/2026) : un recruteur dépose son offre gratuitement.
// Connexion par un code reçu par e-mail, rédaction aidée par Ama à partir des
// TDR collés, correction, puis publication après un contrôle automatique.
// Aucune offre n'attend de relecture humaine.

const VIDE: OffreChamps = {
  titre: "",
  entreprise: "",
  ville: "",
  contrat: "",
  presentation: "",
  missions: "",
  profil: "",
  date_limite: "",
  candidature_email: "",
  candidature_url: "",
  candidature_consignes: "",
};

const CONTRATS = ["", "CDI", "CDD", "Stage", "Consultance", "Freelance", "Intérim"];

const STATUTS: Record<RecruteurOffre["statut"], string> = {
  brouillon: "Brouillon",
  refusee: "À corriger",
  publiee: "En ligne",
  publiee_essai: "Publiée (essai, non visible)",
  fermee: "Fermée",
};

function champsDe(o: RecruteurOffre | null): OffreChamps {
  if (!o) return { ...VIDE };
  const out = { ...VIDE };
  (Object.keys(VIDE) as (keyof OffreChamps)[]).forEach((k) => {
    out[k] = (o[k] as string | null | undefined) ?? "";
  });
  return out;
}

function formatDate(d?: string | null) {
  if (!d) return "";
  return new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Une ligne des missions ou du profil. suggestion = ajoutée par Ama à partir
// d'offres proches : le recruteur la garde ou la retire d'un clic.
type Ligne = { id: number; texte: string; suggestion: boolean };
let prochainId = 1;

function versLignes(texte: string, suggestions: string[] = []): Ligne[] {
  const s = new Set(suggestions.map((x) => x.trim().toLowerCase()));
  return texte
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean)
    .map((t) => ({ id: prochainId++, texte: t, suggestion: s.has(t.toLowerCase()) }));
}

function versTexte(lignes: Ligne[]): string {
  return lignes
    .map((l) => l.texte.trim())
    .filter(Boolean)
    .map((t) => `- ${t}`)
    .join("\n");
}

type Vue = { type: "liste" } | { type: "editeur"; offre: RecruteurOffre | null };

export default function RecruiterSpacePage() {
  usePageMeta({
    title: "Espace recruteur JobRadar : publiez votre offre d'emploi gratuitement",
    description:
      "Déposez votre offre d'emploi en Côte d'Ivoire gratuitement. Collez vos TDR, Ama rédige une offre claire, vous corrigez et publiez.",
    path: "/recruteurs",
  });

  const [moi, setMoi] = useState<MoiResponse | null>(null);
  const [chargement, setChargement] = useState(() => Boolean(getRecruiterToken()));
  const [vue, setVue] = useState<Vue>({ type: "liste" });

  const recharger = useCallback(async () => {
    if (!getRecruiterToken()) {
      setMoi(null);
      setChargement(false);
      return;
    }
    const r = await recruiterCall<MoiResponse>("moi");
    setMoi(r.ok ? r.data : null);
    setChargement(false);
  }, []);

  useEffect(() => {
    void recharger();
  }, [recharger]);

  if (chargement) {
    return <div className="recr recr--center">Chargement de votre espace…</div>;
  }

  if (!moi) {
    return <Accueil onConnecte={recharger} />;
  }

  if (vue.type === "editeur") {
    return (
      <Editeur
        offre={vue.offre}
        quota={moi.quota}
        structure={moi.compte.structure}
        publicationOuverte={moi.reglages.publication_ouverte}
        onRetour={async () => {
          setVue({ type: "liste" });
          await recharger();
        }}
      />
    );
  }

  return (
    <Tableau
      moi={moi}
      onNouvelle={() => setVue({ type: "editeur", offre: null })}
      onOuvrir={(o) => setVue({ type: "editeur", offre: o })}
      onChange={recharger}
      onDeconnexion={async () => {
        await recruiterCall("deconnexion");
        setRecruiterToken(null);
        setMoi(null);
      }}
    />
  );
}

// ------------------------------------------------------------ accueil

function Accueil({ onConnecte }: { onConnecte: () => Promise<void> }) {
  const [etape, setEtape] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [structure, setStructure] = useState("");
  const [contact, setContact] = useState("");
  const [telephone, setTelephone] = useState("");
  const [code, setCode] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function demander(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const r = await recruiterCall("demander_code", { email });
    setEnvoi(false);
    if (!r.ok) return setErreur(recruiterErrorText(r.error));
    setEtape("code");
  }

  async function verifier(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const r = await recruiterCall<{ token: string }>("verifier_code", {
      email,
      code,
      structure,
      contact_nom: contact,
      telephone,
    });
    setEnvoi(false);
    if (!r.ok) return setErreur(recruiterErrorText(r.error));
    setRecruiterToken(r.data.token);
    await onConnecte();
  }

  return (
    <div className="recr">
      <header className="recr-head">
        <p className="recr-kicker">Espace recruteur</p>
        <h1>Publiez votre offre d'emploi gratuitement</h1>
        <p>
          Collez vos TDR ou votre fiche de poste. {GUIDE_NAME}, l'assistante automatique de JobRadar, en fait
          une offre claire. Vous la corrigez, vous publiez, et elle part dans les alertes des candidats
          concernés.
        </p>
      </header>

      <div className="recr-grid">
        <section className="recr-card">
          {etape === "email" ? (
            <form onSubmit={demander} className="recr-form">
              <h2>Créer votre espace ou vous connecter</h2>
              <p className="recr-muted">Pas de mot de passe : on vous envoie un code par e-mail.</p>
              <label>
                E-mail professionnel
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </label>
              <label>
                Structure qui recrute
                <input value={structure} onChange={(e) => setStructure(e.target.value)} placeholder="Entreprise, ONG, cabinet…" />
              </label>
              <label>
                Votre nom
                <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="name" />
              </label>
              <label>
                Téléphone
                <input value={telephone} onChange={(e) => setTelephone(e.target.value)} autoComplete="tel" inputMode="tel" />
              </label>
              {erreur && <p className="recr-error">{erreur}</p>}
              <button className="btn btnPrimary" type="submit" disabled={envoi}>
                {envoi ? "Envoi du code…" : "Recevoir mon code"}
              </button>
            </form>
          ) : (
            <form onSubmit={verifier} className="recr-form">
              <h2>Entrez le code reçu</h2>
              <p className="recr-muted">
                Un code à 6 chiffres vient de partir vers <strong>{email}</strong>. Il reste valable 15 minutes.
                Pensez à regarder dans les courriers indésirables.
              </p>
              <label>
                Code
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className="recr-code"
                />
              </label>
              {erreur && <p className="recr-error">{erreur}</p>}
              <button className="btn btnPrimary" type="submit" disabled={envoi || code.length !== 6}>
                {envoi ? "Vérification…" : "Entrer dans mon espace"}
              </button>
              <button type="button" className="recr-linkbtn" onClick={() => setEtape("email")}>
                Changer d'adresse ou renvoyer un code
              </button>
            </form>
          )}
        </section>

        <section className="recr-card recr-card--soft">
          <h2>Comment ça marche</h2>
          <ol className="recr-steps">
            <li>Vous collez vos TDR, une fiche de poste ou quelques lignes.</li>
            <li>{GUIDE_NAME} complète l'offre avec ce que demandent les offres proches, et vous demande ce qu'elle ne peut pas deviner.</li>
            <li>Vous corrigez ce qui ne va pas et vous cliquez sur Publier.</li>
            <li>Un contrôle automatique vérifie qu'aucun argent n'est demandé aux candidats, puis l'offre est en ligne.</li>
          </ol>
          <p className="recr-muted">
            Publier est gratuit. {GUIDE_NAME} rédige 3 offres par mois offertes, et vous pouvez toujours remplir
            l'offre vous-même au-delà.
          </p>
          <p className="recr-muted">
            <strong>À la une</strong> : votre offre passe devant les autres pendant 7 jours. {PRICES.featuredOffer}{" "}
            l'offre, ou {PRICES.featuredPack} les cinq.
          </p>
        </section>
      </div>

      <p className="recr-trust">
        Sur JobRadar, postuler est toujours gratuit pour les candidats. Une offre qui leur demande de l'argent
        est refusée.
      </p>
    </div>
  );
}

// ------------------------------------------------------------ tableau

function Tableau({
  moi,
  onNouvelle,
  onOuvrir,
  onChange,
  onDeconnexion,
}: {
  moi: MoiResponse;
  onNouvelle: () => void;
  onOuvrir: (o: RecruteurOffre) => void;
  onChange: () => Promise<void>;
  onDeconnexion: () => Promise<void>;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const restant = Math.max(0, moi.quota.offres_par_mois - moi.quota.offres_ce_mois);

  async function fermer(o: RecruteurOffre) {
    if (!window.confirm(`Fermer l'offre « ${o.titre ?? "sans titre"} » ? Elle ne sera plus visible.`)) return;
    const r = await recruiterCall("fermer", { offre_id: o.id });
    setMessage(r.ok ? "Offre fermée." : recruiterErrorText(r.error));
    await onChange();
  }

  async function aLaUne(o: RecruteurOffre) {
    const r = await recruiterCall<{ status: string; montant_xof?: number }>("a_la_une", { offre_id: o.id, formule: "une" });
    if (r.ok && r.data.status === "paiement_ferme") {
      setMessage(
        `La mise à la une (${PRICES.featuredOffer}, 7 jours) n'est pas encore ouverte au paiement en ligne. Votre offre reste publiée gratuitement.`,
      );
    } else if (!r.ok) {
      setMessage(recruiterErrorText(r.error));
    }
  }

  const uneActive = new Set(moi.a_la_une.filter((u) => u.statut === "active").map((u) => u.offre_id));

  return (
    <div className="recr">
      <header className="recr-head recr-head--row">
        <div>
          <p className="recr-kicker">Espace recruteur</p>
          <h1>{moi.compte.structure || "Vos offres"}</h1>
          <p className="recr-muted">Connecté avec {moi.compte.email}</p>
        </div>
        <div className="recr-head__actions">
          <button className="btn btnPrimary" type="button" onClick={onNouvelle}>
            Déposer une offre
          </button>
          <button className="recr-linkbtn" type="button" onClick={() => void onDeconnexion()}>
            Se déconnecter
          </button>
        </div>
      </header>

      <p className="recr-quota">
        Rédactions par {GUIDE_NAME} ce mois-ci : {restant} sur {moi.quota.offres_par_mois} encore disponibles.
      </p>
      {!moi.reglages.publication_ouverte && (
        <p className="recr-banner">
          Espace en essai : les offres publiées ici sont enregistrées mais pas encore visibles par les candidats.
        </p>
      )}
      {message && <p className="recr-banner">{message}</p>}

      {moi.offres.length === 0 ? (
        <section className="recr-card recr-empty">
          <h2>Aucune offre pour l'instant</h2>
          <p className="recr-muted">Collez vos TDR et {GUIDE_NAME} vous prépare l'offre en quelques secondes.</p>
          <button className="btn btnPrimary" type="button" onClick={onNouvelle}>
            Déposer ma première offre
          </button>
        </section>
      ) : (
        <ul className="recr-list">
          {moi.offres.map((o) => (
            <li key={o.id} className="recr-item">
              <div className="recr-item__main">
                <span className={`recr-badge recr-badge--${o.statut}`}>{STATUTS[o.statut]}</span>
                {uneActive.has(o.id) && <span className="recr-badge recr-badge--une">À la une</span>}
                <h3>{o.titre || "Offre sans titre"}</h3>
                <p className="recr-muted">
                  {[o.ville, o.contrat, o.date_limite ? `jusqu'au ${formatDate(o.date_limite)}` : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="recr-item__side">
                {(o.statut === "publiee" || o.statut === "publiee_essai") && (
                  <p className="recr-views">
                    <strong>{o.vues ?? 0}</strong> vue{(o.vues ?? 0) > 1 ? "s" : ""}
                  </p>
                )}
                <div className="recr-item__actions">
                  {(o.statut === "brouillon" || o.statut === "refusee") && (
                    <button className="btn" type="button" onClick={() => onOuvrir(o)}>
                      {o.statut === "refusee" ? "Corriger" : "Reprendre"}
                    </button>
                  )}
                  {o.statut === "publiee" && o.job_id && (
                    <Link className="btn" to={`/offres/${o.job_id}`}>
                      Voir l'offre
                    </Link>
                  )}
                  {(o.statut === "publiee" || o.statut === "publiee_essai") && (
                    <>
                      {!uneActive.has(o.id) && (
                        <button className="btn" type="button" onClick={() => void aLaUne(o)}>
                          Mettre à la une
                        </button>
                      )}
                      <button className="recr-linkbtn" type="button" onClick={() => void fermer(o)}>
                        Fermer l'offre
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------ éditeur

function Editeur({
  offre,
  quota,
  structure,
  publicationOuverte,
  onRetour,
}: {
  offre: RecruteurOffre | null;
  quota: QuotaIa;
  structure: string | null;
  publicationOuverte: boolean;
  onRetour: () => Promise<void>;
}) {
  const [courante, setCourante] = useState<RecruteurOffre | null>(offre);
  const [texte, setTexte] = useState(offre?.texte_source ?? "");
  const [champs, setChamps] = useState<OffreChamps>(() => {
    const c = champsDe(offre);
    if (!c.entreprise && structure) c.entreprise = structure;
    return c;
  });
  const [quotaCourant, setQuota] = useState(quota);
  const [lignes, setLignes] = useState<{ missions: Ligne[]; profil: Ligne[] }>(() => ({
    missions: versLignes(offre?.missions ?? ""),
    profil: versLignes(offre?.profil ?? ""),
  }));
  const [questions, setQuestions] = useState<QuestionAma[]>([]);
  const [experience, setExperience] = useState("");
  const [references, setReferences] = useState<number | null>(null);
  const [raisons, setRaisons] = useState<string[]>(offre?.refus_raisons ?? []);
  const [occupe, setOccupe] = useState<null | "rediger" | "enregistrer" | "publier">(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [publiee, setPubliee] = useState<{ essai: boolean; lien?: string } | null>(null);
  // Vrai si Ama a rédigé ce brouillon : on demande alors l'avis du recruteur.
  const [parAma, setParAma] = useState(Boolean(offre?.texte_source));

  const restant = Math.max(0, quotaCourant.offres_par_mois - quotaCourant.offres_ce_mois);
  const peutRediger = courante ? true : restant > 0;

  function maj<K extends keyof OffreChamps>(k: K, v: string) {
    setChamps((c) => ({ ...c, [k]: v }));
  }

  function majLignes(k: "missions" | "profil", l: Ligne[]) {
    setLignes((x) => ({ ...x, [k]: l }));
    maj(k, versTexte(l));
  }

  function ajouterExperience() {
    const t = experience.trim();
    if (!t) return;
    const ligne = { id: prochainId++, texte: `Expérience : ${t}`, suggestion: false };
    const sansAncienne = lignes.profil.filter((l) => !l.texte.startsWith("Expérience : "));
    majLignes("profil", [ligne, ...sansAncienne]);
    setQuestions((q) => q.filter((x) => x.champ !== "experience"));
  }

  // Une question disparaît dès que le champ correspondant est rempli.
  const questionsOuvertes = questions.filter((q) => {
    if (q.champ === "contrat") return !champs.contrat;
    if (q.champ === "ville") return !champs.ville.trim();
    if (q.champ === "date_limite") return !champs.date_limite;
    if (q.champ === "candidature") return !champs.candidature_email.trim() && !champs.candidature_url.trim();
    return true;
  });
  const nbSuggestions = lignes.missions.filter((l) => l.suggestion).length + lignes.profil.filter((l) => l.suggestion).length;

  async function rediger() {
    setErreur(null);
    setOccupe("rediger");
    const r = await recruiterCall<RedactionResponse>("rediger", {
      texte,
      offre_id: courante?.id,
    });
    setOccupe(null);
    if (!r.ok) {
      const q = r.data?.quota as QuotaIa | undefined;
      if (q) setQuota(q);
      return setErreur(recruiterErrorText(r.error));
    }
    setCourante(r.data.offre);
    setParAma(true);
    setChamps(champsDe(r.data.offre));
    setLignes({
      missions: versLignes(r.data.offre.missions ?? "", r.data.suggestions?.missions),
      profil: versLignes(r.data.offre.profil ?? "", r.data.suggestions?.profil),
    });
    setQuestions(r.data.questions ?? []);
    setExperience("");
    setReferences(typeof r.data.references === "number" ? r.data.references : null);
    setQuota(r.data.quota);
    setRaisons([]);
  }

  async function envoyer(action: "enregistrer" | "publier") {
    setErreur(null);
    setOccupe(action);
    const r = await recruiterCall<{ status: string; offre: RecruteurOffre; raisons?: string[]; lien?: string }>(action, {
      offre_id: courante?.id,
      champs,
    });
    setOccupe(null);
    if (!r.ok) return setErreur(recruiterErrorText(r.error));
    if (r.data.offre) setCourante(r.data.offre);
    if (r.data.status === "refusee") {
      setRaisons(r.data.raisons ?? []);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (r.data.status === "publiee" || r.data.status === "publiee_essai") {
      setPubliee({ essai: r.data.status === "publiee_essai", lien: r.data.lien });
      return;
    }
    if (r.data.status === "enregistree") setErreur(null);
  }

  if (publiee) {
    return (
      <div className="recr recr--narrow">
        <section className="recr-card recr-done">
          <h1>{publiee.essai ? "Offre publiée en mode essai" : "Votre offre est en ligne"}</h1>
          <p>
            {publiee.essai
              ? "L'espace recruteur est encore en essai : l'offre est enregistrée et a passé le contrôle, mais les candidats ne la voient pas encore."
              : "Elle apparaît dans les offres de JobRadar et part dans les alertes des candidats qui cherchent ce poste."}
          </p>
          <div className="recr-done__actions">
            {!publiee.essai && publiee.lien && (
              <a className="btn btnPrimary" href={publiee.lien}>
                Voir l'offre
              </a>
            )}
            <button className="btn" type="button" onClick={() => void onRetour()}>
              Retour à mes offres
            </button>
          </div>
        </section>
        {parAma && courante && <AvisAma offreId={courante.id} />}
      </div>
    );
  }

  return (
    <div className="recr recr--narrow">
      <button className="recr-linkbtn recr-back" type="button" onClick={() => void onRetour()}>
        ← Mes offres
      </button>
      <h1 className="recr-title">{courante ? "Votre offre" : "Déposer une offre"}</h1>

      {raisons.length > 0 && (
        <section className="recr-refus" role="alert">
          <h2>L'offre n'a pas pu être publiée</h2>
          <p>Corrigez ces points, puis cliquez à nouveau sur Publier :</p>
          <ul>
            {raisons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="recr-card">
        <h2>1. Collez vos TDR ou votre fiche de poste</h2>
        <p className="recr-muted">
          Quelques lignes suffisent. {GUIDE_NAME} les complète avec ce que demandent les offres proches déjà publiées
          sur JobRadar, et marque chacun de ses ajouts. Le salaire, l'expérience exigée et les conditions du poste
          restent à vous : elle vous les demande.
        </p>
        <textarea
          className="recr-textarea recr-textarea--source"
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Collez ici le texte de votre offre, vos termes de référence ou quelques lignes sur le poste."
          rows={8}
        />
        <div className="recr-row">
          <button
            className="btn btnPrimary"
            type="button"
            disabled={occupe !== null || texte.trim().length < 40 || !peutRediger}
            onClick={() => void rediger()}
          >
            {occupe === "rediger" ? `${GUIDE_NAME} rédige…` : courante ? `Rédiger à nouveau avec ${GUIDE_NAME}` : `Rédiger avec ${GUIDE_NAME}`}
          </button>
          <span className="recr-muted">
            {peutRediger
              ? `${restant} rédaction${restant > 1 ? "s" : ""} offerte${restant > 1 ? "s" : ""} restante${restant > 1 ? "s" : ""} ce mois-ci`
              : "Rédactions du mois utilisées : remplissez l'offre ci-dessous, la publication reste gratuite."}
          </span>
        </div>
        {occupe === "rediger" && (
          <p className="recr-muted recr-small">
            {GUIDE_NAME} lit des offres proches publiées sur JobRadar avant de rédiger. Cela prend en général une à deux minutes.
          </p>
        )}
        {references !== null && occupe !== "rediger" && (
          <p className="recr-muted recr-small">
            {references > 0
              ? `${GUIDE_NAME} s'est appuyée sur ${references} offre${references > 1 ? "s" : ""} proche${references > 1 ? "s" : ""} publiée${references > 1 ? "s" : ""} sur JobRadar.`
              : `${GUIDE_NAME} n'a pas trouvé d'offre proche sur JobRadar : elle a complété avec les missions habituelles de ce métier.`}
          </p>
        )}
      </section>

      {questionsOuvertes.length > 0 && (
        <section className="recr-card recr-questions">
          <h2>{GUIDE_NAME} a besoin de quelques précisions</h2>
          <p className="recr-muted">Elle ne fixe pas ces points à votre place.</p>
          <div className="recr-form recr-questions__list">
            {questionsOuvertes.map((q) => (
              <label key={q.champ}>
                {q.question}
                {q.champ === "contrat" && (
                  <select value={champs.contrat} onChange={(e) => maj("contrat", e.target.value)}>
                    {CONTRATS.map((c) => (
                      <option key={c} value={c}>
                        {c || "Choisir"}
                      </option>
                    ))}
                  </select>
                )}
                {q.champ === "ville" && (
                  <input value={champs.ville} onChange={(e) => maj("ville", e.target.value)} placeholder="Abidjan" />
                )}
                {q.champ === "date_limite" && (
                  <input type="date" value={champs.date_limite} onChange={(e) => maj("date_limite", e.target.value)} />
                )}
                {q.champ === "candidature" && (
                  <input
                    type="email"
                    value={champs.candidature_email}
                    onChange={(e) => maj("candidature_email", e.target.value)}
                    placeholder="recrutement@votre-structure.com"
                  />
                )}
                {q.champ === "experience" && (
                  <span className="recr-row recr-row--tight">
                    <input
                      value={experience}
                      onChange={(e) => setExperience(e.target.value)}
                      placeholder="Par exemple : 5 ans dans la vente en ligne"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          ajouterExperience();
                        }
                      }}
                    />
                    <button className="btn" type="button" disabled={!experience.trim()} onClick={ajouterExperience}>
                      Ajouter au profil
                    </button>
                  </span>
                )}
              </label>
            ))}
          </div>
        </section>
      )}

      <section className="recr-card recr-form">
        <h2>2. Relisez et corrigez</h2>
        <div className="recr-fields">
          <label>
            Intitulé du poste
            <input value={champs.titre} onChange={(e) => maj("titre", e.target.value)} />
          </label>
          <label>
            Structure
            <input value={champs.entreprise} onChange={(e) => maj("entreprise", e.target.value)} />
          </label>
          <label>
            Ville
            <input value={champs.ville} onChange={(e) => maj("ville", e.target.value)} placeholder="Abidjan" />
          </label>
          <label>
            Type de contrat
            <select value={champs.contrat} onChange={(e) => maj("contrat", e.target.value)}>
              {CONTRATS.map((c) => (
                <option key={c} value={c}>
                  {c || "À préciser"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Présentation du poste
          <textarea className="recr-textarea" rows={3} value={champs.presentation} onChange={(e) => maj("presentation", e.target.value)} />
        </label>
        {nbSuggestions > 0 && (
          <p className="recr-hint">
            Les lignes marquées « Ajout d'{GUIDE_NAME} » viennent d'offres proches. Gardez celles qui correspondent à votre
            poste et retirez les autres. Elles sont publiées si vous ne les retirez pas.
          </p>
        )}
        <LignesEditeur titre="Missions" lignes={lignes.missions} onChange={(l) => majLignes("missions", l)} />
        <LignesEditeur titre="Profil recherché" lignes={lignes.profil} onChange={(l) => majLignes("profil", l)} />
        <div className="recr-fields">
          <label>
            Date limite
            <input type="date" value={champs.date_limite} onChange={(e) => maj("date_limite", e.target.value)} />
          </label>
          <label>
            E-mail de candidature
            <input type="email" value={champs.candidature_email} onChange={(e) => maj("candidature_email", e.target.value)} />
          </label>
          <label>
            Ou lien vers votre formulaire
            <input
              type="url"
              value={champs.candidature_url}
              onChange={(e) => maj("candidature_url", e.target.value)}
              placeholder="https://"
            />
          </label>
        </div>
        <label>
          Pièces à envoyer et objet du mail
          <textarea
            className="recr-textarea"
            rows={2}
            value={champs.candidature_consignes}
            onChange={(e) => maj("candidature_consignes", e.target.value)}
            placeholder="CV et lettre de motivation, objet : référence du poste"
          />
        </label>
      </section>

      <section className="recr-card">
        <h2>3. Publiez</h2>
        <p className="recr-muted">
          Avant la mise en ligne, un contrôle automatique vérifie que l'offre décrit un vrai poste et ne demande
          aucun argent aux candidats. Si quelque chose bloque, on vous dit quoi corriger.
          {!publicationOuverte && " L'espace est en essai : l'offre ne sera pas encore visible des candidats."}
        </p>
        <p className="recr-muted recr-small">
          En publiant, vous acceptez les <Link to="/terms#recruteurs">conditions de l'espace recruteur</Link>, dont
          l'usage anonymisé de vos corrections pour améliorer {GUIDE_NAME}.
        </p>
        {erreur && <p className="recr-error">{erreur}</p>}
        <div className="recr-row">
          <button className="btn btnPrimary" type="button" disabled={occupe !== null} onClick={() => void envoyer("publier")}>
            {occupe === "publier" ? "Contrôle en cours…" : "Publier l'offre"}
          </button>
          <button className="btn" type="button" disabled={occupe !== null} onClick={() => void envoyer("enregistrer")}>
            {occupe === "enregistrer" ? "Enregistrement…" : "Enregistrer le brouillon"}
          </button>
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------ lignes

function LignesEditeur({ titre, lignes, onChange }: { titre: string; lignes: Ligne[]; onChange: (l: Ligne[]) => void }) {
  const ajouts = lignes.filter((l) => l.suggestion).length;
  return (
    <fieldset className="recr-lignes">
      <legend>{titre}</legend>
      {lignes.length === 0 && <p className="recr-muted recr-small">Aucune ligne pour l'instant.</p>}
      <ul>
        {lignes.map((l) => (
          <li key={l.id} className={l.suggestion ? "recr-ligne recr-ligne--ajout" : "recr-ligne"}>
            <input
              aria-label={`${titre} : ligne`}
              value={l.texte}
              onChange={(e) => onChange(lignes.map((x) => (x.id === l.id ? { ...x, texte: e.target.value } : x)))}
            />
            {l.suggestion && <span className="recr-badge">Ajout d'{GUIDE_NAME}</span>}
            {l.suggestion && (
              <button
                type="button"
                className="recr-ligne__btn"
                onClick={() => onChange(lignes.map((x) => (x.id === l.id ? { ...x, suggestion: false } : x)))}
              >
                Garder
              </button>
            )}
            <button
              type="button"
              className="recr-ligne__btn recr-ligne__btn--retirer"
              onClick={() => onChange(lignes.filter((x) => x.id !== l.id))}
            >
              Retirer
            </button>
          </li>
        ))}
      </ul>
      <div className="recr-row recr-row--tight">
        <button
          type="button"
          className="recr-linkbtn"
          onClick={() => onChange([...lignes, { id: prochainId++, texte: "", suggestion: false }])}
        >
          + Ajouter une ligne
        </button>
        {ajouts > 1 && (
          <button type="button" className="recr-linkbtn" onClick={() => onChange(lignes.map((x) => ({ ...x, suggestion: false })))}>
            Garder les {ajouts} ajouts
          </button>
        )}
      </div>
    </fieldset>
  );
}

// ------------------------------------------------------------ avis sur Ama

const RAISONS: { code: string; label: string }[] = [
  { code: "trop_long", label: "Trop long" },
  { code: "trop_court", label: "Trop court" },
  { code: "ton", label: "Ton à revoir" },
  { code: "missions_mal_decrites", label: "Missions mal décrites" },
  { code: "profil_mal_decrit", label: "Profil mal décrit" },
  { code: "format_ong", label: "Format ONG ou bailleur non respecté" },
  { code: "infos_inventees", label: "Des informations ajoutées à tort" },
  { code: "infos_oubliees", label: "Des informations oubliées" },
];

function AvisAma({ offreId }: { offreId: string }) {
  const [note, setNote] = useState(0);
  const [raisons, setRaisons] = useState<string[]>([]);
  const [commentaire, setCommentaire] = useState("");
  const [etat, setEtat] = useState<"idle" | "envoi" | "merci" | "erreur">("idle");

  function basculer(code: string) {
    setRaisons((r) => (r.includes(code) ? r.filter((x) => x !== code) : [...r, code]));
  }

  async function envoyer() {
    setEtat("envoi");
    const r = await recruiterCall("noter", { offre_id: offreId, note, raisons, commentaire });
    setEtat(r.ok ? "merci" : "erreur");
  }

  if (etat === "merci") {
    return (
      <section className="recr-card recr-avis">
        <h2>Merci pour votre avis</h2>
        <p className="recr-muted">Vos corrections et votre note aident {GUIDE_NAME} à mieux rédiger les prochaines offres.</p>
      </section>
    );
  }

  return (
    <section className="recr-card recr-avis">
      <h2>Le brouillon d'{GUIDE_NAME} vous a-t-il aidé ?</h2>
      <p className="recr-muted">
        Votre expérience de recruteur nous sert à améliorer {GUIDE_NAME}. Votre avis et les corrections que vous avez
        faites sont utilisés sans votre nom ni vos coordonnées.
      </p>
      <div className="recr-stars" role="radiogroup" aria-label="Note sur 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={note === n}
            aria-label={`${n} sur 5`}
            className={`recr-star${n <= note ? " is-on" : ""}`}
            onClick={() => setNote(n)}
          >
            ★
          </button>
        ))}
      </div>
      {note > 0 && note < 5 && (
        <div className="recr-chips">
          {RAISONS.map((r) => (
            <button
              key={r.code}
              type="button"
              className={`recr-chip${raisons.includes(r.code) ? " is-on" : ""}`}
              onClick={() => basculer(r.code)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
      {note > 0 && (
        <>
          <label>
            Ce qu'un recruteur expérimenté aurait fait autrement (facultatif)
            <textarea
              className="recr-textarea"
              rows={3}
              maxLength={600}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
          </label>
          {etat === "erreur" && <p className="recr-error">L'avis n'a pas pu être envoyé. Réessayez.</p>}
          <button className="btn btnPrimary" type="button" disabled={etat === "envoi"} onClick={() => void envoyer()}>
            {etat === "envoi" ? "Envoi…" : "Envoyer mon avis"}
          </button>
        </>
      )}
    </section>
  );
}
