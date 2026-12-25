// Ce que Google lit d'une fiche d'offre : titre, description et regles de
// qualite. Partage par la page (PublicJobDetailPage.tsx) et par Cloudflare
// (src/cloudflare/worker.ts), pour que les deux disent la meme chose.
import { formatContract } from "./publicJobFormat";
import type { PublicJobDetail, PublicJobFull } from "./publicJobsPreview";

export const DEFAULT_TITLE = "Offre d'emploi";
export const DEFAULT_DESCRIPTION = "Lis cette offre d'emploi en entier sur JobRadar, avec sa source et le lien pour postuler.";

// Titre et description de la fiche (17/12/2026) : le poste, la ville et
// l'employeur d'abord, car ce sont les mots que les candidats tapent dans
// Google ("comptable Abidjan", "stage Bouaké"). La description n'est plus
// le debut brut du texte de l'offre, souvent une formule d'en-tete.
function firstCity(location: string | null): string | null {
  const city = location?.split(/[,(-]/)[0]?.trim();
  return city ? city : null;
}

export function buildJobMetaTitle(job: PublicJobFull): string {
  const title = job.title?.trim() || DEFAULT_TITLE;
  const city = firstCity(job.location);
  const company = job.company_name?.trim();
  const base = city && !title.toLowerCase().includes(city.toLowerCase()) ? `${title} à ${city}` : title;
  return company ? `${base} - ${company}` : base;
}

export function buildJobMetaDescription(job: PublicJobFull, plainText: string): string {
  const title = job.title?.trim() || "une offre d'emploi";
  const company = job.company_name?.trim();
  const city = firstCity(job.location);
  const contract = formatContract(job.contract_type);
  let lead = company ? `${company} recrute : ${title}` : `Offre d'emploi : ${title}`;
  if (city) lead += ` à ${city}`;
  if (contract) lead += ` (${contract})`;
  lead += ".";
  const rest = plainText ? ` ${plainText.replace(/\s+/g, " ").trim()}` : " Lis l'offre en entier et postule gratuitement sur JobRadar.";
  const full = lead + rest;
  if (full.length <= 158) return full;
  const cut = full.slice(0, 155);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 100 ? cut.lastIndexOf(" ") : 155)}...`;
}

// Qualité des fiches montrées à Google (24/12/2026).
// - Une fiche sans texte (la source n'a rien transmis) n'est pas indexée : elle
//   n'apprend rien de plus que son titre.
// - Google refuse le balisage JobPosting sur une description incomplète
//   (« We don't allow job postings with incomplete job descriptions ») : un
//   extrait coupé reste lisible, sans balisage.
export const MIN_TEXT_TO_INDEX = 120;
export const MIN_TEXT_FOR_SCHEMA = 250;

export function toSchemaInput(job: PublicJobFull, plainText: string, html: string): PublicJobDetail {
  return {
    ...job,
    description_excerpt: plainText ? plainText.slice(0, 5000) : null,
    description_html: html || null,
    expires_at: job.expires_at,
  };
}
