import {
  GLOBAL_DREAMS_NAME,
  GLOBAL_DREAMS_PRODUCTS,
  globalDreamsLink,
  globalDreamsSiteLink,
  type GlobalDreamsProduct,
} from "../lib/globalDreamsProducts";
import { trackGlobalDreamsClick } from "../lib/analytics";
import "./GlobalDreamsServices.css";

/**
 * Tuile d'un produit (logo, une phrase, « Découvrir ») sur le modèle des
 * blocs « Nos autres produits » des grandes familles de logiciels : des
 * tuiles de même taille en grille, jamais une bande sur toute la largeur.
 * Toute la tuile est le lien.
 */
export function GlobalDreamsCard({
  product,
  place,
  path,
}: {
  product: GlobalDreamsProduct;
  place: string;
  path?: string;
}) {
  return (
    <a
      className="gd-card"
      href={globalDreamsLink(product, place, path)}
      target="_blank"
      rel="noopener"
      onClick={() => trackGlobalDreamsClick({ productId: product.id, place })}
    >
      <span className="gd-card__logo">
        <img src={product.logo} alt={`Logo ${product.name}`} loading="lazy" />
      </span>
      <span className="gd-card__pitch">{product.pitch}</span>
      <span className="gd-card__cta">
        Découvrir {product.name} <span aria-hidden="true">↗</span>
      </span>
    </a>
  );
}

/** Bloc « Les autres services de Global Dreams & Co. » du pied de page : seulement les autres produits, JobRadar n'y figure pas (on y est déjà). */
export default function GlobalDreamsServices() {
  const others = GLOBAL_DREAMS_PRODUCTS.filter((p) => p.id !== "jobradar");
  if (others.length === 0) return null;
  return (
    <section className="gd-services" aria-label={`Les autres services de ${GLOBAL_DREAMS_NAME}`}>
      <div className="gd-services__title">Les autres services de {GLOBAL_DREAMS_NAME}</div>
      <div className="gd-services__grid">
        {others.map((p) => (
          <GlobalDreamsCard key={p.id} product={p} place="pied-de-page" />
        ))}
      </div>
      <p className="gd-services__agency">
        <a
          href={globalDreamsSiteLink("pied-de-page")}
          target="_blank"
          rel="noopener"
          onClick={() => trackGlobalDreamsClick({ productId: "global-dreams", place: "pied-de-page" })}
        >
          Découvrir {GLOBAL_DREAMS_NAME}, l'agence qui conçoit JobRadar <span aria-hidden="true">↗</span>
        </a>
      </p>
    </section>
  );
}
