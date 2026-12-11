// Textes et liens communs du site CapCarriere (capcarriere.go4jobapp.com).
import { PRICES, whatsappLink } from "../lib/jobradarVoice";
import { jobradarHref } from "../lib/brand";

export const CC_PRICES = {
  cvReview: PRICES.cvReview,
} as const;

export function ccReviewWhatsappLink(): string {
  return whatsappLink("Bonjour CapCarrière, je voudrais faire relire mon CV.");
}

export function ccQuestionWhatsappLink(): string {
  return whatsappLink("Bonjour CapCarrière, j'ai une question.");
}

export const CC_LINKS = {
  offers: jobradarHref("/offres"),
  blog: jobradarHref("/conseils-carriere"),
  readyApplication: jobradarHref("/services#candidature-prete"),
  pass: jobradarHref("/pass"),
} as const;

export const CC_TRUST_LINE =
  "CapCarrière ne vous demandera jamais d'argent pour obtenir un emploi. Si quelqu'un vous en réclame en notre nom, prévenez-nous.";
