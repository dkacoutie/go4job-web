import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { FEATURED_PRICE_LINE, GUIDE_NAME, PRICES } from "./lib/jobradarVoice";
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
import { extractTextFromFile, isDocx, isPdf } from "./lib/extractFileText";
import "./RecruiterSpacePage.css";

// Espace recruteur (12/12/2026) : un recruteur dépose son offre gratuitement.
// Connexion par un code reçu par e-mail, rédaction aidée par Ama à partir des
// TDR collés, correction, puis publication après un contrôle automatique.
// Aucune offre n'attend de relecture humaine.

const VIDE: OffreChamps = {
  titre: "",
  entreprise: "",
  ville: "",
  modalite: "",
  contrat: "",
  presentation: "",
  objectif: "",
  missions: "",
  profil: "",
  date_limite: "",
  candidature_email: "",
  candidature_url: "",
  candidature_consignes: "",
  candidature_objet: "",
};

const MODALITES: { code: string; label: string }[] = [
  { code: "sur_place", label: "Sur place" },
  { code: "hybride", label: "Hybride" },
  { code: "distance", label: "À distance" },
];

const VILLES = [
  "Abidjan", "Bouaké", "San-Pédro", "Yamoussoukro", "Daloa", "Korhogo", "Man", "Gagnoa",
  "Abengourou", "Divo", "Soubré", "Bondoukou", "Odienné", "Séguéla", "Grand-Bassam", "Toute la Côte d'Ivoire",
];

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

// Une ligne des missions ou du profil, modifiable dans le document.
type Ligne = { id: number; texte: string };
let prochainId = 1;

function versLignes(texte: string): Ligne[] {
  return texte
    .split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean)
    .map((t) => ({ id: prochainId++, texte: t }));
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
      "Publiez votre offre d'emploi gratuitement. Collez votre fiche de poste, Ama rédige une offre claire, vous la relisez et vous publiez.",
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
    return <div className="recr recr--center">Un instant, on ouvre votre espace…</div>;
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
      onOuvrir={async (o) => {
        // La liste ne contient qu'un résumé : on charge l'offre entière.
        const r = await recruiterCall<{ offre: RecruteurOffre }>("offre", { offre_id: o.id });
        setVue({ type: "editeur", offre: r.ok ? r.data.offre : o });
      }}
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
          Collez votre fiche de poste ou vos termes de référence (TDR). {GUIDE_NAME}, l'assistante automatique
          de JobRadar, en fait une offre claire. Vous la relisez, vous publiez, et elle part dans les alertes des
          candidats qui cherchent ce métier.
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
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="prenom.nom@entreprise.com"
                />
              </label>
              <label>
                Structure qui recrute
                <input value={structure} onChange={(e) => setStructure(e.target.value)} placeholder="Entreprise, ONG, cabinet…" autoComplete="organization" />
              </label>
              <div className="recr-fields">
                <label>
                  Votre nom
                  <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="name" placeholder="Prénom et nom" />
                </label>
                <label>
                  Téléphone
                  <input value={telephone} onChange={(e) => setTelephone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="+225 07 00 00 00 00" />
                </label>
              </div>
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
            <li>Vous collez une fiche de poste, des termes de référence ou quelques lignes.</li>
            <li>{GUIDE_NAME} complète l'offre avec ce que demandent les offres proches, et vous demande ce qu'elle ne peut pas deviner.</li>
            <li>Vous corrigez ce qui ne va pas et vous cliquez sur Publier.</li>
            <li>Un contrôle automatique vérifie qu'aucun argent n'est demandé aux candidats, puis l'offre est en ligne.</li>
            <li>Une offre qui passe le contrôle porte le badge « Recruteur vérifié » : les candidats savent que votre adresse e-mail a été confirmée et que l'offre a été vérifiée contre les arnaques.</li>
          </ol>
          <p className="recr-muted">
            Publier est gratuit. {GUIDE_NAME} rédige 3 offres par mois offertes, et vous pouvez toujours remplir
            l'offre vous-même au-delà.
          </p>
          <div className="recr-une-info">
            <p className="recr-une-info__title">
              <span className="recr-une-pill">À la une</span> Option payante, pour être vu en premier
            </p>
            <AvantagesALaUne />
            <p className="recr-une-info__price">{FEATURED_PRICE_LINE}. Paiement unique, sans abonnement.</p>
          </div>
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

  // Retour de Paystack : on vérifie le paiement et on affiche le résultat, puis on nettoie l'adresse.
  const verifie = useRef(false);
  useEffect(() => {
    if (verifie.current) return;
    const ref = new URLSearchParams(window.location.search).get("une");
    if (!ref) return;
    verifie.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      setMessage("Vérification de votre paiement…");
      const r = await recruiterCall<{ status: string }>("a_la_une_verifier", { reference: ref });
      if (r.ok && r.data.status === "activee") {
        setMessage("Paiement reçu. Votre offre est à la une pendant 7 jours.");
        await onChange();
      } else if (r.ok && r.data.status === "en_attente") {
        setMessage("Votre paiement n'est pas encore confirmé. Dès qu'il l'est, l'offre passe à la une toute seule.");
      } else {
        setMessage(r.ok ? "Le paiement n'a pas abouti. Rien n'a été débité, vous pouvez réessayer." : recruiterErrorText(r.error));
      }
    })();
  }, [onChange]);

  const [choixUne, setChoixUne] = useState<RecruteurOffre | null>(null);
  const [paiementEnCours, setPaiementEnCours] = useState(false);

  async function aLaUne(o: RecruteurOffre) {
    setPaiementEnCours(true);
    const r = await recruiterCall<{ status: string; montant_xof?: number; authorization_url?: string }>("a_la_une", {
      offre_id: o.id,
      formule: "une",
    });
    if (r.ok && r.data.status === "paiement" && r.data.authorization_url) {
      setMessage("Ouverture du paiement sécurisé…");
      window.location.assign(r.data.authorization_url);
      return;
    }
    setPaiementEnCours(false);
    setChoixUne(null);
    if (r.ok && r.data.status === "paiement_ferme") {
      setMessage(
        `La mise à la une (${FEATURED_PRICE_LINE}) n'est pas encore ouverte au paiement en ligne. Votre offre reste publiée gratuitement.`,
      );
    } else if (!r.ok) {
      setMessage(recruiterErrorText(r.error));
    }
  }

  const unesActives = moi.a_la_une.filter((u) => u.statut === "active");
  const uneActive = new Set(unesActives.map((u) => u.offre_id));
  const finUne = new Map(unesActives.map((u) => [u.offre_id, u.fin]));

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

      {choixUne && (
        <section className="recr-card recr-une-panel" aria-labelledby="recr-une-panel-title">
          <p className="recr-une-pill">À la une</p>
          <h2 id="recr-une-panel-title">Mettre « {choixUne.titre || "votre offre"} » à la une</h2>
          <p className="recr-une-panel__lead">Votre offre est vue en premier par les candidats pendant 30 jours.</p>
          <AvantagesALaUne />
          <div className="recr-une-panel__price">
            {PRICES.featuredLaunchActive ? (
              <>
                <strong>{PRICES.featuredOffer}</strong> <s>{PRICES.featuredOfferNormal}</s>
                <span>Prix de lancement jusqu'au {PRICES.featuredLaunchEnd}</span>
              </>
            ) : (
              <strong>{PRICES.featuredOffer}</strong>
            )}
            <span>Pour 30 jours. Paiement unique par carte ou Mobile Money, sans abonnement ni renouvellement.</span>
          </div>
          <p className="recr-muted">
            Pas encore inclus : l'envoi dans les alertes e-mail du matin. À la fin des 30 jours (ou 45 avec la
            garantie), votre offre reste publiée gratuitement, à sa place habituelle.
          </p>
          <div className="recr-une-panel__actions">
            <button className="btn btnPrimary" type="button" disabled={paiementEnCours} onClick={() => void aLaUne(choixUne)}>
              {paiementEnCours ? "Ouverture du paiement…" : `Payer ${PRICES.featuredOffer}`}
            </button>
            <button className="recr-linkbtn" type="button" disabled={paiementEnCours} onClick={() => setChoixUne(null)}>
              Annuler
            </button>
          </div>
          <p className="recr-muted recr-une-panel__note">Le paiement se fait sur la page sécurisée de Paystack. Vous recevez un e-mail de confirmation.</p>
        </section>
      )}

      {moi.offres.length === 0 ? (
        <section className="recr-card recr-empty">
          <h2>Aucune offre pour l'instant</h2>
          <p className="recr-muted">Collez votre fiche de poste et {GUIDE_NAME} vous prépare l'offre en quelques secondes.</p>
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
                {uneActive.has(o.id) && (
                  <span className="recr-badge recr-badge--une">
                    À la une{finUne.get(o.id) ? ` jusqu'au ${formatDate(finUne.get(o.id))}` : ""}
                  </span>
                )}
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
                      {o.statut === "publiee" && !uneActive.has(o.id) && (
                        <button
                          className="btn recr-btn-une"
                          type="button"
                          onClick={() => setChoixUne(o)}
                        >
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

type Partie = "entete" | "cadre" | "contexte" | "objectif" | "missions" | "profil" | "candidature";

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
  const [occupe, setOccupe] = useState<null | "rediger" | "enregistrer" | "publier" | "fichier">(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [publiee, setPubliee] = useState<{ essai: boolean; lien?: string } | null>(null);
  const [edition, setEdition] = useState<Partie | null>(null);
  // Vrai si Ama a rédigé ce brouillon : on demande alors l'avis du recruteur.
  const [parAma, setParAma] = useState(Boolean(offre?.texte_source));
  const docRef = useRef<HTMLElement | null>(null);

  const restant = Math.max(0, quotaCourant.offres_par_mois - quotaCourant.offres_ce_mois);
  const peutRediger = courante ? true : restant > 0;
  const aUnDocument = Boolean(champs.titre || champs.presentation || lignes.missions.length || lignes.profil.length);

  function maj<K extends keyof OffreChamps>(k: K, v: string) {
    setChamps((c) => ({ ...c, [k]: v }));
    setInfo(null);
  }

  function majLignes(k: "missions" | "profil", l: Ligne[]) {
    setLignes((x) => ({ ...x, [k]: l }));
    maj(k, versTexte(l));
  }

  function ajouterExperience() {
    const t = experience.trim();
    if (!t) return;
    const ligne = { id: prochainId++, texte: `Expérience : ${t}` };
    const sansAncienne = lignes.profil.filter((l) => !l.texte.startsWith("Expérience : "));
    majLignes("profil", [ligne, ...sansAncienne]);
    setQuestions((q) => q.filter((x) => x.champ !== "experience"));
    setExperience("");
  }

  // Ce qui reste à préciser : un point disparaît dès qu'il est rempli.
  const aPreciser = questions.filter((q) => {
    if (q.champ === "contrat") return !champs.contrat;
    if (q.champ === "ville") return !champs.ville.trim();
    if (q.champ === "modalite") return !champs.modalite;
    if (q.champ === "date_limite") return !champs.date_limite;
    if (q.champ === "candidature") return !champs.candidature_email.trim() && !champs.candidature_url.trim();
    return !lignes.profil.some((l) => l.texte.startsWith("Expérience : "));
  });
  const partieDe = (champ: QuestionAma["champ"]): Partie =>
    champ === "candidature" || champ === "date_limite" ? "candidature" : champ === "experience" ? "profil" : "cadre";

  function ouvrir(p: Partie) {
    setEdition(p);
    window.setTimeout(() => {
      document.getElementById(`recr-partie-${p}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  }

  async function importerFichier(f: File | undefined) {
    if (!f) return;
    if (!isPdf(f) && !isDocx(f)) return setErreur("Choisissez un fichier PDF ou Word (.docx).");
    setErreur(null);
    setOccupe("fichier");
    try {
      const t = (await extractTextFromFile(f)).slice(0, 12000);
      if (t.length < 40) setErreur("Ce fichier ne contient pas de texte lisible. Collez le texte à la place.");
      else setTexte((x) => (x.trim() ? `${x.trim()}\n\n${t}` : t));
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Collez le texte à la place.");
    }
    setOccupe(null);
  }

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
      missions: versLignes(r.data.offre.missions ?? ""),
      profil: versLignes(r.data.offre.profil ?? ""),
    });
    setQuestions(r.data.questions ?? []);
    setExperience("");
    setEdition(null);
    setReferences(typeof r.data.references === "number" ? r.data.references : null);
    setQuota(r.data.quota);
    setRaisons([]);
    window.setTimeout(() => docRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function envoyer(action: "enregistrer" | "publier") {
    setErreur(null);
    setInfo(null);
    setEdition(null);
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
    if (r.data.status === "enregistree") setInfo("Brouillon enregistré.");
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

  const modaliteLabel = MODALITES.find((m) => m.code === champs.modalite)?.label ?? "";
  const vide = (t: string) => <span className="recr-doc__vide">{t}</span>;

  return (
    <div className="recr recr--narrow">
      <button className="recr-linkbtn recr-back recr-noprint" type="button" onClick={() => void onRetour()}>
        ← Mes offres
      </button>
      <h1 className="recr-title recr-noprint">{courante ? "Votre offre" : "Déposer une offre"}</h1>

      {raisons.length > 0 && (
        <section className="recr-refus recr-noprint" role="alert">
          <h2>L'offre n'a pas pu être publiée</h2>
          <p>Corrigez ces points dans le document, puis cliquez à nouveau sur Publier :</p>
          <ul>
            {raisons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="recr-card recr-noprint">
        <h2>1. Donnez l'idée du poste</h2>
        <p className="recr-muted">
          Quelques lignes suffisent, ou vos TDR complets. {GUIDE_NAME} rédige le document entier en s'appuyant sur les
          offres proches déjà publiées sur JobRadar. Le salaire et l'expérience exigée restent à vous : elle ne les
          invente pas.
        </p>
        <textarea
          className="recr-textarea recr-textarea--source"
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Par exemple : nous cherchons un commercial senior à Abidjan, sur place, en CDI, pour vendre nos abonnements en ligne. Candidatures à recrutement@exemple.ci, objet « Commercial senior », avant le 15 janvier."
          rows={7}
        />
        <label className="recr-fichier">
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            disabled={occupe !== null}
            onChange={(e) => {
              void importerFichier(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <span>{occupe === "fichier" ? "Lecture du fichier…" : "Ou importez vos TDR (PDF ou Word)"}</span>
        </label>
        <div className="recr-row">
          <button
            className="btn btnPrimary"
            type="button"
            disabled={occupe !== null || texte.trim().length < 40 || !peutRediger}
            onClick={() => void rediger()}
          >
            {occupe === "rediger" ? `${GUIDE_NAME} rédige…` : courante ? `Rédiger à nouveau avec ${GUIDE_NAME}` : `Rédiger les TDR avec ${GUIDE_NAME}`}
          </button>
          <span className="recr-muted">
            {peutRediger
              ? `${restant} rédaction${restant > 1 ? "s" : ""} offerte${restant > 1 ? "s" : ""} restante${restant > 1 ? "s" : ""} ce mois-ci`
              : "Rédactions du mois utilisées : remplissez le document ci-dessous, la publication reste gratuite."}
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
              : `${GUIDE_NAME} n'a pas trouvé d'offre proche sur JobRadar : elle a rédigé avec les missions habituelles de ce métier.`}
          </p>
        )}
        {erreur && occupe === null && !aUnDocument && <p className="recr-error">{erreur}</p>}
      </section>

      <div className="recr-doc-bar recr-noprint">
        <h2>2. Vos TDR</h2>
        <span className="recr-muted recr-small">Touchez une partie pour la modifier.</span>
        {aUnDocument && (
          <button className="recr-linkbtn" type="button" onClick={() => window.print()}>
            Imprimer ou enregistrer en PDF
          </button>
        )}
      </div>

      {aPreciser.length > 0 && (
        <section className="recr-apreciser recr-noprint">
          <p>
            <strong>
              {aPreciser.length === 1 ? "Un point reste à préciser" : `${aPreciser.length} points restent à préciser`}
            </strong>{" "}
            : {GUIDE_NAME} ne les fixe pas à votre place.
          </p>
          <div className="recr-chips">
            {aPreciser.map((q) => (
              <button key={q.champ} className="recr-chip" type="button" onClick={() => ouvrir(partieDe(q.champ))}>
                {q.libelle.charAt(0).toUpperCase() + q.libelle.slice(1)}
              </button>
            ))}
          </div>
        </section>
      )}

      <article className="recr-doc" ref={docRef}>
        <PartieDoc
          id="entete"
          edition={edition}
          setEdition={setEdition}
          apercu={
            <header className="recr-doc__head">
              <p className="recr-doc__kicker">Termes de référence</p>
              <h2 className="recr-doc__titre">{champs.titre || vide("Intitulé du poste")}</h2>
              <p className="recr-doc__structure">{champs.entreprise || vide("Structure qui recrute")}</p>
            </header>
          }
          editeur={
            <div className="recr-fields">
              <label>
                Intitulé du poste
                <input value={champs.titre} onChange={(e) => maj("titre", e.target.value)} autoFocus />
              </label>
              <label>
                Structure
                <input value={champs.entreprise} onChange={(e) => maj("entreprise", e.target.value)} />
              </label>
            </div>
          }
        />

        <PartieDoc
          id="cadre"
          edition={edition}
          setEdition={setEdition}
          apercu={
            <dl className="recr-doc__fiche">
              <div>
                <dt>Lieu</dt>
                <dd>{champs.ville || vide("À préciser")}</dd>
              </div>
              <div>
                <dt>Travail</dt>
                <dd>{modaliteLabel || vide("À préciser")}</dd>
              </div>
              <div>
                <dt>Contrat</dt>
                <dd>{champs.contrat || vide("À préciser")}</dd>
              </div>
              <div>
                <dt>Date limite</dt>
                <dd>{champs.date_limite ? formatDate(champs.date_limite) : vide("À préciser")}</dd>
              </div>
            </dl>
          }
          editeur={
            <div className="recr-fields">
              <label>
                Ville
                <input list="recr-villes" value={champs.ville} onChange={(e) => maj("ville", e.target.value)} placeholder="Abidjan" />
                <datalist id="recr-villes">
                  {VILLES.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </label>
              <div className="recr-field">
                <span>Lieu de travail</span>
                <div className="recr-chips">
                  {MODALITES.map((m) => (
                    <button
                      key={m.code}
                      type="button"
                      className={champs.modalite === m.code ? "recr-chip is-on" : "recr-chip"}
                      onClick={() => maj("modalite", champs.modalite === m.code ? "" : m.code)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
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
              <label>
                Date limite de candidature
                <input type="date" value={champs.date_limite} onChange={(e) => maj("date_limite", e.target.value)} />
              </label>
            </div>
          }
        />

        <PartieDoc
          id="contexte"
          titre="Contexte"
          edition={edition}
          setEdition={setEdition}
          apercu={<Paragraphes texte={champs.presentation} vide="Présentez la structure et la raison du recrutement." />}
          editeur={
            <textarea className="recr-textarea" rows={5} value={champs.presentation} onChange={(e) => maj("presentation", e.target.value)} autoFocus />
          }
        />

        <PartieDoc
          id="objectif"
          titre="Objectif du poste"
          edition={edition}
          setEdition={setEdition}
          apercu={<Paragraphes texte={champs.objectif} vide="Dites ce que la personne recrutée doit apporter." />}
          editeur={
            <textarea className="recr-textarea" rows={3} value={champs.objectif} onChange={(e) => maj("objectif", e.target.value)} autoFocus />
          }
        />

        <PartieDoc
          id="missions"
          titre="Missions et responsabilités"
          edition={edition}
          setEdition={setEdition}
          apercu={<ListeDoc lignes={lignes.missions} vide="Ajoutez les missions du poste." />}
          editeur={<LignesEditeur titre="Mission" lignes={lignes.missions} onChange={(l) => majLignes("missions", l)} />}
        />

        <PartieDoc
          id="profil"
          titre="Profil recherché"
          edition={edition}
          setEdition={setEdition}
          apercu={
            <>
              {!lignes.profil.some((l) => l.texte.startsWith("Expérience : ")) && questions.some((q) => q.champ === "experience") && (
                <p>{vide("Expérience demandée : à préciser")}</p>
              )}
              <ListeDoc lignes={lignes.profil} vide="Décrivez la formation, l'expérience et les compétences attendues." />
            </>
          }
          editeur={
            <>
              {!lignes.profil.some((l) => l.texte.startsWith("Expérience : ")) && (
                <label className="recr-field">
                  Expérience demandée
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
                      Ajouter
                    </button>
                  </span>
                </label>
              )}
              <LignesEditeur titre="Point du profil" lignes={lignes.profil} onChange={(l) => majLignes("profil", l)} />
            </>
          }
        />

        <PartieDoc
          id="candidature"
          titre="Comment postuler"
          edition={edition}
          setEdition={setEdition}
          apercu={
            <div className="recr-doc__postuler">
              {champs.candidature_consignes && <p>{champs.candidature_consignes}</p>}
              <p>
                {champs.candidature_email ? (
                  <>
                    Envoyez votre dossier à <strong>{champs.candidature_email}</strong>
                    {champs.candidature_url ? (
                      <>
                        {" "}
                        ou postulez en ligne : <strong>{champs.candidature_url}</strong>
                      </>
                    ) : null}
                    .
                  </>
                ) : champs.candidature_url ? (
                  <>
                    Postulez en ligne : <strong>{champs.candidature_url}</strong>
                  </>
                ) : (
                  vide("Adresse e-mail de candidature à préciser")
                )}
              </p>
              {champs.candidature_objet && (
                <p>
                  Objet du mail : <strong>{champs.candidature_objet}</strong>
                </p>
              )}
              <p>
                Date limite : {champs.date_limite ? <strong>{formatDate(champs.date_limite)}</strong> : vide("à préciser")}
              </p>
            </div>
          }
          editeur={
            <div className="recr-fields">
              <label>
                E-mail de candidature
                <input
                  type="email"
                  value={champs.candidature_email}
                  onChange={(e) => maj("candidature_email", e.target.value)}
                  placeholder="recrutement@votre-structure.com"
                  autoFocus
                />
              </label>
              <label>
                Objet du mail exigé
                <input
                  value={champs.candidature_objet}
                  onChange={(e) => maj("candidature_objet", e.target.value)}
                  placeholder="Candidature au poste de …"
                />
              </label>
              <label>
                Ou lien vers votre formulaire
                <input type="url" value={champs.candidature_url} onChange={(e) => maj("candidature_url", e.target.value)} placeholder="https://" />
              </label>
              <label>
                Date limite
                <input type="date" value={champs.date_limite} onChange={(e) => maj("date_limite", e.target.value)} />
              </label>
              <label className="recr-fields__full">
                Pièces à envoyer
                <textarea
                  className="recr-textarea"
                  rows={2}
                  value={champs.candidature_consignes}
                  onChange={(e) => maj("candidature_consignes", e.target.value)}
                  placeholder="Envoyez un CV à jour et une lettre de motivation."
                />
              </label>
            </div>
          }
        />
        <p className="recr-doc__pied">Postuler est gratuit : ne payez jamais personne pour obtenir un emploi.</p>
      </article>

      <section className="recr-card recr-noprint">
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
        {erreur && (occupe !== null || aUnDocument) && <p className="recr-error">{erreur}</p>}
        {info && <p className="recr-muted">{info}</p>}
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

// ------------------------------------------------------------ document

// Une partie du document : affichée comme dans l'offre publiée, elle passe
// en modification quand on la touche.
function PartieDoc({
  id,
  titre,
  edition,
  setEdition,
  apercu,
  editeur,
}: {
  id: Partie;
  titre?: string;
  edition: Partie | null;
  setEdition: (p: Partie | null) => void;
  apercu: ReactNode;
  editeur: ReactNode;
}) {
  const ouverte = edition === id;
  return (
    <section id={`recr-partie-${id}`} className={ouverte ? "recr-doc__partie is-edit" : "recr-doc__partie"}>
      {titre && <h3>{titre}</h3>}
      {ouverte ? (
        <div className="recr-doc__edit">
          {editeur}
          <div className="recr-row recr-row--tight">
            <button className="btn btnPrimary" type="button" onClick={() => setEdition(null)}>
              Terminé
            </button>
          </div>
        </div>
      ) : (
        <div
          className="recr-doc__apercu"
          role="button"
          tabIndex={0}
          aria-label={`Modifier : ${titre ?? (id === "entete" ? "intitulé et structure" : "lieu, travail, contrat et date")}`}
          onClick={() => setEdition(id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setEdition(id);
            }
          }}
        >
          {apercu}
          <span className="recr-doc__modifier recr-noprint">Modifier</span>
        </div>
      )}
    </section>
  );
}

function Paragraphes({ texte, vide }: { texte: string; vide: string }) {
  const paras = texte.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) return <p className="recr-doc__vide">{vide}</p>;
  return (
    <>
      {paras.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </>
  );
}

function ListeDoc({ lignes, vide }: { lignes: Ligne[]; vide: string }) {
  const pleines = lignes.filter((l) => l.texte.trim());
  if (!pleines.length) return <p className="recr-doc__vide">{vide}</p>;
  return (
    <ul>
      {pleines.map((l) => (
        <li key={l.id}>{l.texte}</li>
      ))}
    </ul>
  );
}

function LignesEditeur({ titre, lignes, onChange }: { titre: string; lignes: Ligne[]; onChange: (l: Ligne[]) => void }) {
  function deplacer(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= lignes.length) return;
    const copie = [...lignes];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    onChange(copie);
  }
  return (
    <div className="recr-lignes">
      <ul>
        {lignes.map((l, i) => (
          <li key={l.id} className="recr-ligne">
            <textarea
              aria-label={`${titre} ${i + 1}`}
              rows={2}
              value={l.texte}
              onChange={(e) => onChange(lignes.map((x) => (x.id === l.id ? { ...x, texte: e.target.value } : x)))}
            />
            <span className="recr-ligne__actions">
              <button type="button" className="recr-ligne__btn" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)}>
                ↑
              </button>
              <button
                type="button"
                className="recr-ligne__btn"
                aria-label="Descendre"
                disabled={i === lignes.length - 1}
                onClick={() => deplacer(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className="recr-ligne__btn recr-ligne__btn--retirer"
                aria-label="Supprimer la ligne"
                onClick={() => onChange(lignes.filter((x) => x.id !== l.id))}
              >
                Supprimer
              </button>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="recr-linkbtn" onClick={() => onChange([...lignes, { id: prochainId++, texte: "" }])}>
        + Ajouter une ligne
      </button>
    </div>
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

/** Ce que comprend « À la une », dit de la même façon partout dans l'espace recruteur. */
function AvantagesALaUne() {
  return (
    <ul className="recr-une-list">
      <li>
        <strong>30 jours en tête</strong> de l'accueil, des recherches qui correspondent, des pages ville et du fil
        des candidats, avec le badge « À la une ».
      </li>
      <li>
        <strong>Un partage</strong> sur la page Facebook et la chaîne WhatsApp de JobRadar.
      </li>
      <li>
        <strong>Le nombre de vues</strong> de votre offre, suivi ici, dans votre espace.
      </li>
      <li>
        <strong>Garantie :</strong> moins de {PRICES.featuredGuaranteeViews} vues en 30 jours, et votre offre reste à
        la une {PRICES.featuredGuaranteeDays} jours de plus, sans frais.
      </li>
    </ul>
  );
}
