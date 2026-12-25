import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { usePageMeta } from "../../lib/usePageMeta";
import { useSession } from "../../lib/useSession";
import { ccCall } from "../ccApi";
import { FICHES } from "../parcours/donnees.ts";
import { effacerSouvenir, lireSouvenir } from "../parcours/memoire.ts";
import { dateDuJour, dateLongue } from "../parcours/moteur.ts";
import { Case } from "./champs.tsx";
import { CHEMINS, GARANTIE, IA_OUVERTE, PACK, prixPack } from "./contenu.ts";
import { ajouter, cvDoc, depuisFiche, DOSSIER_VIDE, effacerDossier, garderDossier, lireDossier, profilDepuisReponses, type Candidature, type Dossier, type Profil } from "./dossier.ts";
import VueCandidature, { type Acces, type Seance } from "./EspaceCandidature.tsx";
import VueEnvoi from "./EspaceEnvoi.tsx";
import VueFormations from "./EspaceFormations.tsx";
import VueProfil from "./EspaceProfil.tsx";
import { MESSAGES } from "./messages.ts";
import { enCours } from "./pieces.ts";
import { effacerSuivi, garderSuivi, lireSuivi } from "./suivi.ts";
import { pourLeCompte, reprendre } from "./suiviDonnees.ts";
import { FeuilleCv, Ticks } from "./ui.tsx";

// Dossier de l'etudiant en quatre etapes. Le profil, les choix, la fiche
// famille et l'apercu du CV sont gratuits et sans compte. L'essai d'entretien
// demande un compte. Les textes et le suivi demandent le pack, verifie en base.
// Tant que IA_OUVERTE est faux : ni achat, ni entretien, ni texte par l'IA ; le
// CV, le texte ecrit soi-meme, les pieces et le suivi sont gratuits et sans compte.

type Vue = "profil" | "formations" | "candidature" | "envoi";
const VUES: [Vue, string, string][] = [
  ["profil", "Profil", "Compléter tes réponses"],
  ["formations", "Formations", "Tes choix et le budget"],
  ["candidature", "Candidature", IA_OUVERTE ? "Entretien, CV, textes" : "CV et texte"],
  ["envoi", "Envoi", "Pièces, dépôt, réponse"],
];

const SEANCE_CLE = "capcarriere.seance.v1";
const lireSeance = (): Seance | null => {
  try {
    const s = JSON.parse(window.sessionStorage.getItem(SEANCE_CLE) ?? "null") as Seance | null;
    return s && Array.isArray(s.questions) && s.questions[s.rang] ? s : null;
  } catch {
    return null;
  }
};

/** Au premier passage, le dossier reprend la liste du parcours. */
function ouvrirDossier(): { dossier: Dossier; refusees: Candidature[] } {
  const d = lireDossier();
  const s = lireSouvenir();
  if (!s) return { dossier: d, refusees: [] };
  const neuves = d.candidatures.length ? [] : FICHES.filter((f) => s.choix.includes(f.id)).map(depuisFiche);
  return ajouter({ ...d, profil: profilDepuisReponses(d.profil, s.reponses) }, neuves);
}

export default function EspacePage() {
  usePageMeta({ title: "Mon dossier", description: "Ton dossier pour étudier à l'étranger : profil, formations, CV, texte de motivation, pièces et envoi.", path: CHEMINS.espace, site: "capcarriere", noindex: true });
  const { session, loading } = useSession();
  const user = session?.user.id ?? "";
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [depart] = useState(ouvrirDossier);
  const [d, poser] = useState<Dossier>(depart.dossier);
  const [reponses] = useState(() => lireSouvenir()?.reponses ?? {});
  const [garde, setGarde] = useState(true);
  const [compteOk, setCompteOk] = useState(false);
  const [acces, setAcces] = useState<Acces | null>(null);
  const [accesPerdu, setAccesPerdu] = useState(false);
  /** null : pas encore su. false : l'IA ne repond pas ou le credit manque, rien n'est vendu. */
  const [servi, setServi] = useState<boolean | null>(null);
  const [occupe, setOccupe] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState(depart.refusees.length ? `Ton dossier garde ${PACK.candidatures} candidatures au plus. De côté pour l'instant : ${depart.refusees.map((c) => c.nom).join(", ")}.` : "");
  const [seance, setSeance] = useState<Seance | null>(lireSeance);
  const haut = useRef<HTMLDivElement>(null);
  const verifie = useRef("");

  /** Tout changement est date : la version la plus recente gagne entre deux appareils. */
  const setD = useCallback((f: (x: Dossier) => Dossier) => poser((x) => ({ ...f(x), maj: new Date().toISOString() })), []);

  const demandee = params.get("vue") as Vue | null;
  const vue: Vue = VUES.some((v) => v[0] === demandee) ? demandee! : params.get("essai") || params.get("reference") || params.get("trxref") ? "candidature" : "profil";
  const aller = (v: Vue) => {
    setParams({ vue: v });
    setErreur("");
    haut.current?.scrollIntoView({ block: "start" });
  };

  useEffect(() => {
    const t = setTimeout(() => setGarde(garderDossier(d)), 150);
    return () => clearTimeout(t);
  }, [d]);
  // Quitter la page juste apres une frappe ne perd rien.
  const dernier = useRef(d);
  useEffect(() => {
    dernier.current = d;
  });
  useEffect(() => {
    const garder = () => garderDossier(dernier.current);
    window.addEventListener("pagehide", garder);
    return () => {
      window.removeEventListener("pagehide", garder);
      garder();
    };
  }, []);
  useEffect(() => {
    try {
      if (seance) window.sessionStorage.setItem(SEANCE_CLE, JSON.stringify(seance));
      else window.sessionStorage.removeItem(SEANCE_CLE);
    } catch {
      // la seance reste a l'ecran
    }
  }, [seance]);

  // Suivi du compte : lu a la connexion, puis garde deux secondes apres chaque changement.
  useEffect(() => {
    if (!user) return;
    let vivant = true;
    void lireSuivi().then((s) => {
      if (!vivant || s === undefined) return;
      if (s) poser((x) => (s.maj > x.maj ? reprendre(x, s.donnees, s.maj) : x));
      setCompteOk(true);
    });
    return () => {
      vivant = false;
    };
  }, [user]);
  const suivi = useMemo(() => JSON.stringify(pourLeCompte(d)), [d]);
  useEffect(() => {
    if (!user || !compteOk || !dernier.current.maj) return;
    const t = setTimeout(() => void garderSuivi(user, dernier.current), 2000);
    return () => clearTimeout(t);
  }, [user, compteOk, suivi]);

  const chargerAcces = useCallback(async () => {
    const { data, error } = await supabase.rpc("capcarriere_my_access");
    setAccesPerdu(!!error);
    if (error) return null;
    setAcces(data as Acces);
    return data as Acces;
  }, []);
  useEffect(() => {
    if (session) void chargerAcces();
  }, [session, chargerAcces]);

  /** Le pack peut-il etre servi maintenant ? Sans reponse claire, on ne vend pas. */
  const lireVente = useCallback(async () => {
    const { data } = await supabase.functions.invoke<{ vente?: boolean }>("capcarriere_outil", { body: { etape: "etat" } });
    const ok = data?.vente === true;
    setServi(ok);
    return ok;
  }, []);
  const aVendre = IA_OUVERTE && !!session && acces?.actif === false;
  useEffect(() => {
    if (aVendre) void lireVente();
  }, [aVendre, lireVente]);

  // Retour de la page de paiement : on confirme, puis on relit l'acces.
  useEffect(() => {
    if (!session) return;
    const q = new URLSearchParams(location.search);
    const reference = q.get("reference") || q.get("trxref");
    if (!reference || verifie.current === reference) return;
    verifie.current = reference;
    void (async () => {
      setInfo("Confirmation de ton paiement…");
      await supabase.functions.invoke("paystack_verify", { body: { reference } });
      for (let i = 0; i < 6; i++) {
        if ((await chargerAcces())?.actif) return setInfo("Paiement reçu, ton pack est ouvert. Bonne préparation !");
        await new Promise((r) => setTimeout(r, 3000));
      }
      setInfo("Ton paiement est en cours de confirmation. Recharge cette page dans une minute.");
    })();
  }, [session, location.search, chargerAcces]);

  const lancer = async (titre: string, f: () => Promise<void>) => {
    setErreur("");
    setOccupe(titre);
    try {
      await f();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setOccupe("");
      if (session) void chargerAcces();
    }
  };
  const ia = <T,>(corps: Record<string, unknown>) => ccCall<T>("capcarriere_outil", corps, MESSAGES);

  const profil = (patch: Partial<Profil>) => setD((x) => ({ ...x, profil: { ...x.profil, ...patch } }));
  const c = d.candidatures.find((x) => x.id === d.ouverte) ?? d.candidatures[0];
  const changer = (id: string, patch: Partial<Candidature>) => setD((x) => ({ ...x, candidatures: x.candidatures.map((k) => (k.id === id ? { ...k, ...patch } : k)) }));
  const actif = acces?.actif === true;

  const acheter = () =>
    lancer("Ouverture du paiement…", async () => {
      // Relu juste avant de payer : un pack ouvert sur un autre appareil n'est pas paye deux fois,
      // et rien n'est vendu si la base ne connait pas encore les regles du pack (garantie, limites).
      const avant = await chargerAcces();
      if (!avant?.garantie) throw new Error("Le paiement n'est pas disponible pour le moment. Rien n'a été débité. Réessaie plus tard.");
      if (avant.actif) {
        setInfo("Ton pack est déjà ouvert. Rien n'a été débité.");
        return;
      }
      if (!(await lireVente())) throw new Error("La vente du pack est en pause un moment. Rien n'a été débité. Réessaie plus tard.");
      const { data, error } = await supabase.functions.invoke("paystack_initialize", { body: { plan_code: PACK.planCode, currency: "XOF", payment_method_type: "any" } });
      type R = { authorization_url?: string; reference?: string; error?: string } | null;
      let r = data as R;
      const ctx = (error as { context?: unknown } | null)?.context;
      if (!r?.authorization_url && ctx instanceof Response) r = (await ctx.json().catch(() => null)) as R;
      if (r?.error === "pack_already_active") {
        setInfo("Ton pack est déjà ouvert. Rien n'a été débité.");
        return;
      }
      if (r?.error === "sale_closed") throw new Error("La vente du pack est terminée pour cette saison. Rien n'a été débité.");
      // Un paiement JobRadar commence ailleurs : ne pas l'ouvrir a la place du pack.
      if (r?.error === "payment_pending" && !r.reference?.startsWith(`g4j_${PACK.planCode}_`)) throw new Error("Un autre paiement est déjà ouvert sur ton compte. Termine-le, ou attends 30 minutes, puis réessaie.");
      if (!r?.authorization_url) throw new Error("Le paiement n'a pas pu s'ouvrir. Rien n'a été débité. Réessaie dans un instant.");
      window.location.assign(r.authorization_url);
    });

  const attente = loading || (!!session && !acces);
  const actives = d.candidatures.filter(enCours);
  const seules = actives.filter((x) => x.guidage).length;
  const venteOuverte = dateDuJour() < PACK.finVente;
  const offre = !IA_OUVERTE ? null : !venteOuverte ? (
    <p className="info haut2">La vente du pack est terminée pour cette saison. Tes choix, ta fiche famille et le guide restent gratuits.</p>
  ) : !actives.length ? (
    <div className="better haut2">
      <b>Choisis d'abord une formation</b>
      <p>Le pack sert à préparer des candidatures. Réponds aux questions, c'est gratuit, et vois ce qui te correspond.</p>
      <Link className="btn s haut" to={CHEMINS.parcours}>
        Trouver mes formations
      </Link>
    </div>
  ) : (
    <article className="offer a haut2">
      <h3>{PACK.nom}</h3>
      <p className="price">
        {prixPack()}
        <small>une seule fois, accès jusqu'au {PACK.fin}</small>
      </p>
      <Ticks
        lignes={[
          `Jusqu'à ${PACK.candidatures} candidatures en France, au Canada et en Belgique, bourses comprises`,
          `${PACK.textes} textes écrits pour toi : lettres et projet d'études, avec le CV`,
          `${PACK.seances} séances d'entretien, à voix haute ou au clavier`,
          "Le suivi de tes pièces, de tes dépôts et des réponses",
          `Le Pass JobRadar compris pendant ${PACK.joursJobradar} jours`,
        ]}
      />
      {seules ? (
        <p>
          Pour {seules} de tes {actives.length} candidature{actives.length > 1 ? "s" : ""}, l'école veut que tu écrives seul. On t'aide à trouver tes idées et on contrôle la longueur et les pièces.
        </p>
      ) : null}
      <Case id="majeur-achat" coche={d.majeur} onChange={(majeur) => setD((x) => ({ ...x, majeur }))}>
        J'ai 18 ans ou plus. Le service d'IA que nous utilisons le demande.
      </Case>
      {servi === false ? <p>La vente est en pause un moment&nbsp;: nous vérifions le service d'écriture. Tes choix et ton dossier restent là, reviens un peu plus tard.</p> : null}
      <button type="button" className="btn white" disabled={!!occupe || !d.majeur || servi !== true} onClick={acheter}>
        Payer par Mobile Money ou carte
      </button>
      <p className="small clair">
        {GARANTIE} <Link to="/refund-policy">Voir les règles</Link>. Moins de 18 ans&nbsp;? <a href={CHEMINS.guide}>Le guide gratuit</a> est fait pour toi.
      </p>
    </article>
  );
  const compte = (quoi: string) => (
    <div className="better haut">
      <b>Crée ton compte pour {quoi}</b>
      <p>Il est gratuit. Tu retrouves ton dossier en revenant ici.</p>
      <Link className="btn s haut" to="/auth" state={{ from: `${CHEMINS.espace}?vue=${vue}` }}>
        Créer mon compte ou me connecter
      </Link>
    </div>
  );
  const effacer = async () => {
    const ok = user ? await effacerSuivi(user) : true;
    effacerDossier();
    effacerSouvenir();
    setSeance(null);
    poser(DOSSIER_VIDE);
    return ok;
  };

  // L'apercu du CV aide pendant qu'on ecrit, pas pour choisir ni pour deposer.
  const apercu = vue === "profil" || vue === "candidature";
  return (
    <div className="ccn">
      <div className="app" ref={haut}>
        <div className="w">
        <div className="prog" role="group" aria-label="Étapes de ton dossier">
          {VUES.map(([k, t, s]) => (
            <button type="button" key={k} aria-current={k === vue ? "step" : undefined} onClick={() => aller(k)}>
              <b>{t}</b>
              <span>{k === "formations" && actives.length ? `${actives.length} choix en cours` : s}</span>
            </button>
          ))}
        </div>
        <div className={apercu ? "cols" : "cols seul"}>
          <section className="pane">
            {info ? (
              <p className="info premier" role="status">
                {info}
              </p>
            ) : null}
            {garde ? null : <p className="erreur premier">Ton navigateur ne garde pas ce dossier. Télécharge ta sauvegarde en bas du profil avant de fermer la page.</p>}
            {accesPerdu && !acces ? (
              <p className="erreur premier" role="alert">
                Ton accès n'a pas pu être lu. Vérifie ta connexion.{" "}
                <button type="button" className="lien" onClick={() => void chargerAcces()}>
                  Réessayer
                </button>
              </p>
            ) : null}
            {vue === "profil" && <VueProfil d={d} profil={profil} suite={() => aller("formations")} effacer={effacer} remplacer={(n) => setD(() => n)} connecte={!!user && compteOk} />}
            {vue === "formations" && <VueFormations d={d} setD={setD} reponses={reponses} suite={() => aller("candidature")} retour={() => aller("profil")} />}
            {vue === "candidature" && <VueCandidature {...{ d, c, seance, setSeance, setD, changer, acces, occupe, erreur, lancer, ia, offre, compte }} connecte={!!session} attente={attente} retour={() => aller("formations")} suite={() => aller("envoi")} profilIncomplet={() => aller("profil")} />}
            {vue === "envoi" && (
              <>
                <VueEnvoi {...{ d, c, setD, changer }} ouvert={actif || !IA_OUVERTE} barriere={attente ? <p className="attente">Ouverture…</p> : session ? offre : compte("suivre tes pièces et tes dépôts")} retour={() => aller("candidature")} choisir={() => aller("formations")} />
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
              </>
            )}
            {actif && acces ? <MonPack acces={acces} recharger={chargerAcces} /> : null}
          </section>
          {apercu ? <Apercu profil={d.profil} c={c} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Apercu({ profil, c }: { profil: Profil; c?: Candidature }) {
  const cv = useMemo(() => cvDoc(profil, c ? `Candidature : ${c.nom}` : ""), [profil, c]);
  return (
    <aside className="side">
      <h2>Aperçu de ton CV</h2>
      <FeuilleCv cv={cv} />
      <p className="small">Il change pendant que tu écris.</p>
    </aside>
  );
}

/** Ce qui reste du pack, et la garantie tant qu'elle court. La regle est verifiee par le serveur. */
function MonPack({ acces, recharger }: { acces: Acces; recharger: () => Promise<unknown> }) {
  const [sur, setSur] = useState(false);
  const [etat, setEtat] = useState("");
  const g = acces.garantie;
  const demander = async () => {
    setSur(false);
    setEtat("Envoi de ta demande…");
    try {
      await ccCall("capcarriere_outil", { etape: "remboursement" }, MESSAGES);
      setEtat("");
    } catch (e) {
      setEtat(e instanceof Error ? e.message : String(e));
    }
    await recharger();
  };
  return (
    <div className="grp pack">
      <h2>Ton pack</h2>
      <p>
        {acces.ends_at ? `Ouvert jusqu'au ${dateLongue(acces.ends_at.slice(0, 10))}.` : ""}
        {acces.textes_restants !== undefined ? ` Il te reste ${acces.textes_restants} textes et ${acces.seances_restantes} séances d'entretien.` : ""}
      </p>
      {g?.demandee ? <p className="info">Demande de remboursement reçue. Compte jusqu'à 10 jours ouvrés après notre envoi. Les préparations sont arrêtées en attendant.</p> : null}
      {g?.possible && g.jusqua ? (
        sur ? (
          <div className="better haut">
            <b>Demander le remboursement&nbsp;?</b>
            <p>Les textes et les séances s'arrêtent tout de suite. Ton argent revient sur le moyen de paiement que tu as utilisé.</p>
            <div className="acts haut">
              <button type="button" className="btn s line" onClick={() => void demander()}>
                Oui, demander
              </button>
              <button type="button" className="btn s" onClick={() => setSur(false)}>
                Garder mon pack
              </button>
            </div>
          </div>
        ) : (
          <p className="small haut">
            Remboursement possible jusqu'au {dateLongue(g.jusqua.slice(0, 10))}, tant que tu n'as demandé aucun texte.{" "}
            <button type="button" className="lien" onClick={() => setSur(true)}>
              Demander le remboursement
            </button>
          </p>
        )
      ) : null}
      {etat ? (
        <p className="small" role="status">
          {etat}
        </p>
      ) : null}
    </div>
  );
}
