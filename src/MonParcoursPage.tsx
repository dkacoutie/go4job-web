import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import "./ThanksPage.css";
import "./MonParcoursPage.css";

// « Mon parcours » : la question d'Ama, une seule à la fois (26/12/2026).
// Ouvrir la page n'enregistre rien : un logiciel qui ouvre les liens d'un e-mail
// ne peut donc pas répondre à la place de la personne. Seul un bouton enregistre.
// Une compétence proposée n'entre dans le profil qu'après « Oui ».

type Choix = { id: string; label: string };
type Question = { id: string; texte: string; choix: Choix[]; plusieurs: boolean; libre: boolean };
type Etat = {
  prenom?: string | null;
  metier?: string;
  question: Question | null;
  proposees: string[];
  confirmees: string[];
};

const FONCTION = "jobradar_mon_parcours";

export default function MonParcoursPage() {
  const [sp] = useSearchParams();
  const u = sp.get("u") ?? "";
  const t = sp.get("t") ?? "";
  const qLien = sp.get("q") ?? "";
  const vLien = sp.get("v") ?? "";
  const [etat, setEtat] = useState<Etat | null>(null);
  const [statut, setStatut] = useState<"chargement" | "pret" | "envoi" | "erreur" | "efface">("chargement");
  const [coches, setCoches] = useState<string[]>([]);
  const [texte, setTexte] = useState("");

  useEffect(() => {
    let actif = true;
    if (!u || !t) {
      setStatut("erreur");
      return;
    }
    supabase.functions.invoke(FONCTION, { body: { u, t, action: "voir" } }).then(({ data, error }) => {
      if (!actif) return;
      if (error || !data?.ok) {
        setStatut("erreur");
        return;
      }
      setEtat(data as Etat);
      // Le choix fait dans l'e-mail est seulement présélectionné, jamais enregistré.
      if (data.question?.id === qLien && vLien) setCoches([vLien]);
      setStatut("pret");
    });
    return () => {
      actif = false;
    };
  }, [u, t, qLien, vLien]);

  async function envoyer(action: string, extra: Record<string, unknown>) {
    setStatut("envoi");
    const { data, error } = await supabase.functions.invoke(FONCTION, { body: { u, t, action, ...extra } });
    if (error || !data?.ok) {
      setStatut("erreur");
      return;
    }
    setEtat(data as Etat);
    setCoches([]);
    setTexte("");
    setStatut(action === "effacer" ? "efface" : "pret");
  }

  function basculer(id: string, plusieurs: boolean) {
    if (!plusieurs) {
      setCoches([id]);
      return;
    }
    setCoches((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c.filter((x) => x !== "aucun"), id]));
  }

  const q = etat?.question ?? null;
  const occupe = statut === "envoi";
  const valeur = q?.libre ? (texte.trim() || coches[0] || "") : q?.plusieurs ? coches : coches[0];
  const peutEnvoyer = Boolean(q && (Array.isArray(valeur) ? valeur.length : valeur));

  return (
    <div className="thanks-shell">
      <div className="thanks-card parcours-card">
        <div className="parcours-ama">
          <img src="/ama/ama-avatar.png" alt="" width={44} height={44} />
          <div>
            <strong>Ama</strong>
            <span>assistante de JobRadar</span>
          </div>
        </div>

        {statut === "chargement" && <p className="thanks-message">Un instant…</p>}

        {statut === "erreur" && (
          <>
            <h1>Lien expiré ou incomplet</h1>
            <p className="thanks-message">Tu peux compléter ton profil depuis ton compte JobRadar.</p>
            <div className="thanks-actions">
              <a className="btn btnPrimary" href="/profile">Mon profil</a>
            </div>
          </>
        )}

        {statut === "efface" && (
          <>
            <h1>Tes réponses sont effacées</h1>
            <p className="thanks-message">Les compétences ajoutées ici sont retirées de ton profil.</p>
          </>
        )}

        {(statut === "pret" || statut === "envoi") && etat && (
          <>
            {etat.proposees.length > 0 ? (
              <>
                <h1>Ce que tu sais sans doute faire</h1>
                <p className="thanks-message">
                  {etat.prenom ? `Merci ${etat.prenom}. ` : "Merci. "}
                  Dis-moi ce qui est vrai. Seules les compétences que tu confirmes sont ajoutées à ton profil.
                </p>
                <ul className="parcours-competences">
                  {etat.proposees.map((c) => (
                    <li key={c}>
                      <span>{c}</span>
                      <div>
                        <button className="btn btnPrimary" type="button" disabled={occupe} onClick={() => envoyer("confirmer", { competence: c, oui: true })}>
                          Oui
                        </button>
                        <button className="btn btnGhost" type="button" disabled={occupe} onClick={() => envoyer("confirmer", { competence: c, oui: false })}>
                          Retirer
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : q ? (
              <>
                <h1>{q.texte}</h1>
                <p className="thanks-message">
                  Ta réponse m'aide à te proposer aussi des métiers proches{etat.metier ? ` de ${etat.metier}` : ""}.
                </p>
                <div className="parcours-choix">
                  {q.choix.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`parcours-chip${coches.includes(c.id) ? " is-on" : ""}`}
                      aria-pressed={coches.includes(c.id)}
                      disabled={occupe}
                      onClick={() => basculer(c.id, q.plusieurs)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                {q.libre && (
                  <input
                    className="parcours-libre"
                    value={texte}
                    maxLength={80}
                    placeholder="Par exemple : vendeuse en boutique"
                    onChange={(e) => {
                      setTexte(e.target.value);
                      setCoches([]);
                    }}
                  />
                )}
                <div className="thanks-actions">
                  <button
                    className="btn btnPrimary"
                    type="button"
                    disabled={!peutEnvoyer || occupe}
                    onClick={() => envoyer("repondre", { question: q.id, valeur })}
                  >
                    {coches.length && !q.plusieurs && !q.libre ? "Oui, c'est ça" : "Enregistrer"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1>Ton profil est à jour</h1>
                <p className="thanks-message">
                  {etat.confirmees.length
                    ? `${etat.confirmees.length} compétence${etat.confirmees.length > 1 ? "s" : ""} ajoutée${etat.confirmees.length > 1 ? "s" : ""} à ton profil. `
                    : ""}
                  Elles servent à trier tes offres, et à préparer ton CV et tes candidatures.
                </p>
                <div className="thanks-actions">
                  <a className="btn btnPrimary" href="/jobradar/feed">Voir mes offres</a>
                </div>
              </>
            )}
            <p className="parcours-note">
              Tu peux changer tes réponses à tout moment.{" "}
              <button type="button" className="parcours-lien" disabled={occupe} onClick={() => envoyer("effacer", {})}>
                Effacer mes réponses
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
