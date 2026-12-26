import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchPublicJobsCount } from "./lib/publicJobsPreview";
import { usePageMeta } from "./lib/usePageMeta";
import TestimonialsSection from "./components/TestimonialsSection";
import "./App.css";
import "./AboutPage.css";

// JR-SEO-audit-20260812, complement du 13/08/2026 (nuit) : trou E-E-A-T
// identifie en verifiant go4jobapp.com -- ni ce domaine ni jobradar.go4jobapp.com
// n'avaient de page "qui sommes-nous" ou d'info credible sur l'entreprise
// derriere le produit. Contenu base UNIQUEMENT sur des faits deja publics et
// verifiables ailleurs sur ce depot (LegalPage.tsx, mentions legales) --
// aucune information inventee : societe, immatriculation, ville, contact.
export default function AboutPage() {
  const [activeCount, setActiveCount] = useState<number | null>(null);

  usePageMeta({
    title: "Qui sommes-nous",
    description:
      "JobRadar réunit chaque matin les offres d'emploi de plusieurs pays. Voici qui le fait : GLOBAL DREAMS & CO, une petite équipe basée à Abidjan.",
    path: "/qui-sommes-nous",
  });

  useEffect(() => {
    let cancelled = false;
    fetchPublicJobsCount().then((count) => {
      if (!cancelled) setActiveCount(count);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const roundedCount = activeCount !== null ? Math.floor(activeCount / 1000) * 1000 : null;

  return (
    <div className="app-narrow aboutPage">
      <h1>Qui sommes-nous</h1>

      <p className="aboutPage__lead">
        Chercher un emploi, c'est souvent ouvrir dix sites chaque jour. JobRadar les lit pour toi et réunit les offres au même endroit.
        {roundedCount !== null && (
          <> Plus de {roundedCount.toLocaleString("fr-FR")} offres sont ouvertes en ce moment, de la Côte d'Ivoire à la France, au Canada et dans beaucoup d'autres pays.</>
        )}
      </p>

      <h2>Ce qu'on fait</h2>
      <p>
        On lit des dizaines de sites : sites d'emploi, pages d'entreprises, agences pour l'emploi. Tu lis chaque offre gratuitement, sans compte. Avec un compte gratuit, les nouvelles offres de ton métier t'arrivent le matin par e-mail, et Ama, notre assistante automatique, prépare tes candidatures.
      </p>
      <p>
        <strong>CapCarrière</strong>, notre autre service, aide ceux qui veulent étudier à l'étranger : formations, bourses, CV, textes et entretien.
      </p>

      <h2>Qui est derrière</h2>
      <p>
        JobRadar et CapCarrière sont opérés par <strong>GLOBAL DREAMS & CO</strong>, SARL immatriculée
        en Côte d'Ivoire (RCCM CI-ABJ-2018-B-04830), basée à Abidjan. Son fondateur est
        Dieudonné Kacoutié Affaly.
      </p>
      <p>
        On est une petite équipe. Si quelque chose ne va pas, dis-le-nous : on préfère le savoir que te laisser bloqué.
      </p>

      <h2>Dans quels pays</h2>
      <p>
        L'équipe est à Abidjan, et JobRadar sert des candidats partout. Les offres viennent surtout de France, de Côte d'Ivoire, des États-Unis et du télétravail, et aussi de dizaines d'autres pays.
      </p>

      <h2>Nos chiffres, ouverts à tous</h2>
      <p>
        Qui recrute, pour quel contrat, combien c'est payé : tout est sur la page{" "}
        <Link to="/observatoire-emploi">Observatoire de l'emploi</Link>, à jour chaque matin.
      </p>

      <TestimonialsSection />

      <h2>Nous contacter</h2>
      <p>
        Une question, une erreur, une idée ? <Link to="/contact">Écris-nous</Link>. On répond sous 24 h les jours ouvrés, souvent plus vite sur WhatsApp. Les informations légales sont sur la page <Link to="/legal">Mentions légales</Link>.
      </p>
    </div>
  );
}
