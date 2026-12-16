import {
  GLOBAL_DREAMS_NAME,
  GLOBAL_DREAMS_PRODUCTS,
  globalDreamsLink,
  type GlobalDreamsProduct,
} from "../lib/globalDreamsProducts";
import { trackGlobalDreamsClick } from "../lib/analytics";
import "./GlobalDreamsServices.css";

/** Carte d'un produit : logo, nom et une phrase. Toute la carte est le lien. */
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
      <span className="gd-card__body">
        <span className="gd-card__name">{product.name}</span>
        <span className="gd-card__pitch">{product.pitch}</span>
      </span>
      <span className="gd-card__cta" aria-hidden="true">
        Découvrir ↗
      </span>
    </a>
  );
}

/** Bloc « Les services de Global Dreams & Co. » du pied de page. JobRadar y figure sans lien (on y est déjà). */
export default function GlobalDreamsServices() {
  return (
    <section className="gd-services" aria-label={`Les services de ${GLOBAL_DREAMS_NAME}`}>
      <div className="gd-services__title">Les services de {GLOBAL_DREAMS_NAME}</div>
      <div className="gd-services__grid">
        {GLOBAL_DREAMS_PRODUCTS.map((p) =>
          p.id === "jobradar" ? (
            <div key={p.id} className="gd-card gd-card--here">
              <span className="gd-card__logo">
                <img src={p.logo} alt={`Logo ${p.name}`} loading="lazy" />
              </span>
              <span className="gd-card__body">
                <span className="gd-card__name">
                  {p.name} <span className="gd-card__here">Tu es ici</span>
                </span>
                <span className="gd-card__pitch">{p.pitch}</span>
              </span>
            </div>
          ) : (
            <GlobalDreamsCard key={p.id} product={p} place="pied-de-page" />
          ),
        )}
      </div>
    </section>
  );
}
