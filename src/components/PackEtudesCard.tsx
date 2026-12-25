import { useEffect, useState } from "react";
import logo from "../assets/capcarriere-logo.png";
import { formatCheckoutXof } from "../lib/premiumPricing";
import { supabase } from "../lib/supabaseClient";
import "./PackEtudesCard.css";

const LIEN = "https://capcarriere.go4jobapp.com/etudes?utm_source=jobradar&utm_medium=page-pass#prix";

type Prix = { currency: string; amount_minor: number; is_active: boolean };

/**
 * Pack « Étudier à l'étranger » de CapCarrière, présenté à part des Pass
 * JobRadar (oui de Dieudonné, 24/12/2026, 23 h 57). Le prix et la date viennent
 * de la base : offre arrêtée, carte absente. L'achat se fait sur CapCarrière,
 * qui vérifie d'abord que le service répond.
 */
export default function PackEtudesCard() {
  const [pack, setPack] = useState<{ prix: number; fin: string } | null>(null);
  useEffect(() => {
    let vivant = true;
    void supabase
      .from("billing_plans")
      .select("access_until, is_active, billing_plan_prices(currency, amount_minor, is_active)")
      .eq("code", "cc_eef")
      .eq("is_active", true)
      .maybeSingle()
      .then(({ data }) => {
        const prix = ((data?.billing_plan_prices ?? []) as Prix[]).find((p) => p.currency === "XOF" && p.is_active);
        const fin = data?.access_until ? new Date(data.access_until as string) : null;
        // Comme sur CapCarrière : plus de vente dans les deux derniers mois.
        if (!vivant || !prix || !fin || fin.getTime() - Date.now() < 60 * 86_400_000) return;
        setPack({ prix: prix.amount_minor, fin: fin.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) });
      });
    return () => {
      vivant = false;
    };
  }, []);
  if (!pack) return null;
  return (
    <section className="pack-etudes" aria-labelledby="pack-etudes-titre">
      <div className="pack-etudes__texte">
        <img src={logo} alt="CapCarrière" width="72" height="55" loading="lazy" decoding="async" />
        <div>
          <h2 id="pack-etudes-titre">Tu veux plutôt étudier à l'étranger ?</h2>
          <p>
            CapCarrière, notre service pour les études, te montre sans payer les formations et les bourses qui te
            correspondent en France, au Canada et en Belgique. Son pack prépare ensuite ton CV, tes textes et ton entretien.
          </p>
        </div>
      </div>
      <div className="pack-etudes__achat">
        <p className="pack-etudes__prix">{formatCheckoutXof(pack.prix)}</p>
        <p className="pack-etudes__note">Une seule fois, accès jusqu'au {pack.fin}. Pass JobRadar de 30 jours compris.</p>
        <a className="pack-etudes__lien" href={LIEN}>
          Voir le pack Études
        </a>
      </div>
    </section>
  );
}
