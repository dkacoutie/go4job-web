import { useState } from "react";
import { CAREER_ARTICLE_IMAGES, careerImageUrl } from "../lib/careerArticleImages";
import CareerArticleCover from "./CareerArticleCover";

type Props = {
  slug: string;
  category?: string;
  className?: string;
  /** Rapport largeur / hauteur de l'image affichee. */
  ratio?: number;
  /** Largeur affichee, pour que le navigateur choisisse la bonne taille. */
  sizes: string;
  /** true pour l'image visible des l'ouverture de la page. */
  priority?: boolean;
};

const WIDTHS = [400, 640, 960, 1280];

// Photo d'un article, en plusieurs tailles. Si l'article n'a pas de photo ou
// si elle ne charge pas, l'illustration de sa rubrique s'affiche a la place.
export default function CareerArticleImage({ slug, category, className, ratio = 2, sizes, priority = false }: Props) {
  const image = CAREER_ARTICLE_IMAGES[slug];
  const [failed, setFailed] = useState(false);

  if (!image || failed) {
    return <CareerArticleCover category={category} className={className} />;
  }

  const srcSet = WIDTHS.map((w) => `${careerImageUrl(image.id, w, Math.round(w / ratio))} ${w}w`).join(", ");
  return (
    <img
      className={className}
      src={careerImageUrl(image.id, 960, Math.round(960 / ratio))}
      srcSet={srcSet}
      sizes={sizes}
      alt={image.alt}
      width={960}
      height={Math.round(960 / ratio)}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={() => setFailed(true)}
    />
  );
}
