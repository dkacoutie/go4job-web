import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import "./ThanksPage.css";

// « Pas pour moi » depuis l'e-mail d'alerte JobRadar.
// La page demande de confirmer : un logiciel qui ouvre les liens d'un e-mail
// ne peut donc pas refuser une offre à la place de la personne.
// La raison (facultative) aide le tri des alertes à apprendre.

type Offre = { titre?: string | null; employeur?: string | null; lieu?: string | null };

const RAISONS: { id: string; label: string }[] = [
  { id: "metier", label: "Pas mon métier" },
  { id: "lieu", label: "Pas le bon pays ou la bonne ville" },
  { id: "niveau", label: "Pas mon niveau" },
  { id: "autre", label: "Autre raison" },
];

export default function PasPourMoiPage() {
  const [sp] = useSearchParams();
  const u = sp.get("u") ?? "";
  const j = sp.get("j") ?? "";
  const t = sp.get("t") ?? "";
  const [offre, setOffre] = useState<Offre | null>(null);
  const [etat, setEtat] = useState<"chargement" | "pret" | "envoi" | "fait" | "erreur">("chargement");

  useEffect(() => {
    let actif = true;
    if (!u || !j || !t) {
      setEtat("erreur");
      return;
    }
    supabase.functions
      .invoke("jobradar_pas_pour_moi", { body: { u, j, t, action: "voir" } })
      .then(({ data, error }) => {
        if (!actif) return;
        if (error || !data?.ok) {
          setEtat("erreur");
          return;
        }
        setOffre((data.offre ?? null) as Offre | null);
        setEtat("pret");
      });
    return () => {
      actif = false;
    };
  }, [u, j, t]);

  async function refuser(reason: string) {
    setEtat("envoi");
    const { data, error } = await supabase.functions.invoke("jobradar_pas_pour_moi", {
      body: { u, j, t, action: "refuser", reason },
    });
    setEtat(error || !data?.ok ? "erreur" : "fait");
  }

  return (
    <div className="thanks-shell">
      <div className="thanks-card">
        <div className="thanks-kicker">Alerte JobRadar</div>
        {etat === "chargement" && <p className="thanks-message">Un instant…</p>}
        {etat === "erreur" && (
          <>
            <h1>Lien expiré ou incomplet</h1>
            <p className="thanks-message">
              Tu peux masquer l’offre depuis ta liste d’offres, avec le bouton « Pas pour moi ».
            </p>
          </>
        )}
        {(etat === "pret" || etat === "envoi") && (
          <>
            <h1>Cette offre n’est pas pour toi ?</h1>
            {offre?.titre && (
              <p className="thanks-message">
                <strong>{offre.titre}</strong>
                {[offre.employeur, offre.lieu].filter(Boolean).length > 0 && (
                  <>
                    <br />
                    {[offre.employeur, offre.lieu].filter(Boolean).join(" · ")}
                  </>
                )}
              </p>
            )}
            <p className="thanks-message">Dis-nous pourquoi, et tes prochaines alertes en tiendront compte.</p>
            <div className="thanks-actions" style={{ flexDirection: "column", alignItems: "stretch" }}>
              {RAISONS.map((r) => (
                <button
                  key={r.id}
                  className="btn btnGhost"
                  type="button"
                  disabled={etat === "envoi"}
                  onClick={() => refuser(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </>
        )}
        {etat === "fait" && (
          <>
            <h1>C’est noté</h1>
            <p className="thanks-message">
              Tu ne reverras plus cette offre, et le tri de tes alertes apprend de ton choix.
            </p>
          </>
        )}
        {(etat === "fait" || etat === "erreur") && (
          <div className="thanks-actions">
            <a className="btn btnPrimary" href="/jobradar/feed">
              Voir mes offres
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
