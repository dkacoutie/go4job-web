// Photos des articles du blog emploi (20/12/2026).
//
// Une photo par article, sur le sujet precis de l'article, choisie sur
// Unsplash parmi les photos gratuites sous licence Unsplash (usage commercial
// autorise, sans obligation de credit ; on credite quand meme le photographe
// sur la page de l'article). Les photos Unsplash+ (payantes) sont exclues.
//
// Les images sont servies par le CDN d'Unsplash (images.unsplash.com), qui
// renvoie du WebP ou de l'AVIF a la taille demandee (auto=format, w, h) :
// pas de fichier lourd dans le depot, une image legere sur chaque ecran.
// Si une photo ne charge pas, l'illustration de la rubrique s'affiche a la
// place (voir CareerArticleImage).
//
// Pour ajouter un article : ajouter une entree ici avec l'identifiant
// "photo-..." de l'image, un texte alternatif qui decrit la scene, et le nom
// du photographe. Sans entree, l'article garde l'illustration de sa rubrique.

export type CareerArticleImage = {
  /** Identifiant de l'image sur images.unsplash.com (photo-...). */
  id: string;
  /** Description de la scene pour les lecteurs d'ecran. */
  alt: string;
  /** Nom du photographe, affiche sous la photo de l'article. */
  credit: string;
  /** Page de la photo sur Unsplash. */
  source: string;
};

export const CAREER_ARTICLE_IMAGES: Record<string, CareerArticleImage> = {
  "reconnaitre-fausse-offre-emploi": {
    id: "photo-1758874385600-1e4d5c49a44c",
    alt: "Un jeune homme lit un message sur son téléphone, assis à son bureau devant son ordinateur.",
    credit: "Vitaly Gariev",
    source: "https://unsplash.com/photos/tqtsAEG4aVc",
  },
  "cv-ats-logiciel-recrutement": {
    id: "photo-1698047681432-006d2449c631",
    alt: "Une recruteuse tient un CV imprimé pendant un entretien, face à une candidate.",
    credit: "Resume Genius",
    source: "https://unsplash.com/photos/9si2noVCVH8",
  },
  "premier-cv-sans-experience": {
    id: "photo-1586281380349-632531db7ed4",
    alt: "Une page de CV encore vide sur un porte-documents, à côté d'un ordinateur portable et d'un stylo.",
    credit: "Markus Winkler",
    source: "https://unsplash.com/photos/white-printer-paper-beside-silver-laptop-computer-1586281380349",
  },
  "candidature-par-email": {
    id: "photo-1758876201566-990fd4e0f3c5",
    alt: "Une femme concentrée écrit sur son ordinateur portable, à son bureau.",
    credit: "Vitaly Gariev",
    source: "https://unsplash.com/photos/Sc2iIlwScic",
  },
  "reussir-entretien-embauche": {
    id: "photo-1758876203819-4cb3eec8e1aa",
    alt: "Une jeune femme souriante passe un entretien en vidéo sur son ordinateur portable.",
    credit: "Vitaly Gariev",
    source: "https://unsplash.com/photos/UHfJI_lZoPo",
  },
  "guide-cv-afrique-francophone": {
    id: "photo-1758520144427-ddb02ac74e9d",
    alt: "Une recruteuse serre la main d'une candidate au début d'un entretien, dans un bureau lumineux.",
    credit: "Vitaly Gariev",
    source: "https://unsplash.com/photos/9TF9pMrCFMo",
  },
};

/** Adresse d'une photo a la taille voulue, recadree, en WebP ou AVIF selon le navigateur. */
export function careerImageUrl(id: string, width: number, height: number): string {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&crop=faces,entropy&w=${width}&h=${height}&q=70`;
}
