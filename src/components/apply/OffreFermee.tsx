import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PublicJobCard from "../public/PublicJobCard";
import { dateIso, limitePassee } from "../../lib/applyGuide";
import { stripHtmlToText } from "../../lib/jobDescriptionFormat";
import { countryFromLabel, findCountry, suggestCountryCode, type PublicCountry } from "../../lib/publicCountries";
import { formatLongDate } from "../../lib/publicJobFormat";
import { fetchPublicJobFull, fetchPublicJobsInCountry, type PublicJobSearchResult } from "../../lib/publicJobsPreview";
import { keywordFromJobTitle } from "../../lib/quickAlert";
import "./OffreFermee.css";

// Offre dont la date limite écrite est passée (26/12/2026) : on le dit en haut,
// on ne propose plus de postuler, et on montre des offres proches encore ouvertes.

/** Bandeau du haut. Le lien discret reste là au cas où l'annonce aurait été prolongée. */
export function BandeauFermee({ limite, annonce }: { limite: string | null; annonce: string | null }) {
  return (
    <div className="offreFermee" role="status">
      <p>
        <strong>Cette offre est fermée.</strong>
        {limite && <> La date limite était le {formatLongDate(`${limite}T12:00:00Z`)}.</>}
      </p>
      {annonce && (
        <a href={annonce} target="_blank" rel="noopener noreferrer nofollow">
          Vérifier sur l'annonce d'origine
        </a>
      )}
    </div>
  );
}

/** Le titre entier d'abord, puis ses mots les plus longs : « Stage comptable », puis « comptable ». */
function recherches(titre: string | null | undefined): string[] {
  const entier = keywordFromJobTitle(titre);
  const mots = entier
    .split(/[\s/'’-]+/)
    .filter((m) => m.length >= 5)
    .sort((a, b) => b.length - a.length)
    .slice(0, 2);
  return [...new Set([entier, ...mots].filter(Boolean))];
}

async function encoreOuverte(id: string): Promise<boolean> {
  const offre = await fetchPublicJobFull(id).catch(() => null);
  if (!offre) return false;
  const texte = stripHtmlToText(offre.description_text ?? "");
  return !limitePassee({ limite: dateIso(texte, /\b(?:the|with|and)\b/i.test(texte)) });
}

const VOULUES = 3;

async function offresProches(jobId: string, titre: string | null, pays: PublicCountry) {
  for (const mot of recherches(titre)) {
    const { jobs } = await fetchPublicJobsInCountry(mot, 1, pays, 8);
    const autres = jobs.filter((j) => j.id !== jobId);
    // La liste ne connaît pas les dates écrites dans les annonces : on les relit avant de dire « ouverte ».
    const ouvertes = await Promise.all(autres.map((j) => encoreOuverte(j.id)));
    const gardees = autres.filter((_, i) => ouvertes[i]).slice(0, VOULUES);
    if (gardees.length > 0) return { mot, jobs: gardees };
  }
  return null;
}

type Props = { jobId: string; titre: string | null; pays: string | null };

export default function OffresProches({ jobId, titre, pays }: Props) {
  const [trouvees, setTrouvees] = useState<{ mot: string; jobs: PublicJobSearchResult[] } | null>(null);
  const ou = countryFromLabel(pays);

  useEffect(() => {
    let annule = false;
    setTrouvees(null);
    if (!ou) return;
    offresProches(jobId, titre, ou)
      .then((r) => {
        if (!annule) setTrouvees(r);
      })
      .catch(() => undefined);
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, titre, ou?.code]);

  const suite = ou ? `/offres?pays=${ou.code}${trouvees ? `&q=${encodeURIComponent(trouvees.mot)}` : ""}` : "/offres";

  return (
    <section className="offresProches" aria-label="Offres proches">
      {trouvees && (
        <>
          <h2>Ces offres sont ouvertes</h2>
          {trouvees.jobs.map((job) => (
            <PublicJobCard key={job.id} job={job} compact />
          ))}
        </>
      )}
      <Link className="btn btnPrimary" to={suite}>
        {trouvees ? "Voir d'autres offres" : `Voir les offres${ou ? ` ${ou.inName}` : " ouvertes"}`}
      </Link>
    </section>
  );
}

// Offre retirée de la base (26/12/2026) : on ne connaît plus ni son titre ni son pays.
// Les 40 fiches que Google montrait le plus du 13 au 25 décembre étaient toutes dans ce
// cas : la page propose donc les dernières offres du pays du visiteur. Une seule demande
// à la base par pays, sans relire les annonces : les robots passent souvent ici.
const PAYS_INCONNU = ["CI", "FR", "CA"];

async function dernieresOffres(pays: PublicCountry | null): Promise<PublicJobSearchResult[]> {
  if (pays) return (await fetchPublicJobsInCountry("", 1, pays, 4)).jobs;
  const listes = await Promise.all(PAYS_INCONNU.map((code) => fetchPublicJobsInCountry("", 1, findCountry(code)!, 1)));
  return listes.flatMap((l) => l.jobs);
}

export function DernieresOffres() {
  const [pays] = useState(() => findCountry(suggestCountryCode()));
  const [jobs, setJobs] = useState<PublicJobSearchResult[]>([]);

  useEffect(() => {
    let annule = false;
    dernieresOffres(pays)
      .then((r) => {
        if (!annule) setJobs(r);
      })
      .catch(() => undefined);
    return () => {
      annule = true;
    };
  }, [pays]);

  return (
    <section className="offresProches" aria-label="Dernières offres">
      {jobs.length > 0 && (
        <>
          <h2>Les dernières offres{pays ? ` ${pays.inName}` : ""}</h2>
          {jobs.map((job) => (
            <PublicJobCard key={job.id} job={job} compact />
          ))}
        </>
      )}
      <Link className="btn btnPrimary" to={pays ? `/offres?pays=${pays.code}` : "/offres"}>
        Voir toutes les offres{pays ? ` ${pays.inName}` : ""}
      </Link>
    </section>
  );
}
