import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { RegionLockNotice } from "./components/job/RegionLockNotice";
import { getAccountRequired } from "./lib/accountRequired";
import { getRegionLock } from "./lib/regionLock";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { fetchPublicJobFull, type PublicJobDetail, type PublicJobFull } from "./lib/publicJobsPreview";
import { cleanJobTitle, formatContract, formatLongDate, formatSalary } from "./lib/publicJobFormat";
import ApplyBox from "./components/apply/ApplyBox";
import StickyApply from "./components/apply/StickyApply";
import OffresProches, { BandeauFermee, DernieresOffres } from "./components/apply/OffreFermee";
import { countryFromLabel, isKnownCity } from "./lib/publicCountries";
import { codeDuPays } from "./lib/telephone";
import ApresPostuler from "./components/apply/ApresPostuler";
import { useApresPostuler } from "./components/apply/useApresPostuler";
import AvantDePartir from "./components/apply/AvantDePartir";
import { useFeuilleRetour } from "./components/apply/useFeuilleRetour";
import { noterNumeroPropose, numeroDejaPropose, useEssaiNumero } from "./lib/essaiNumero";
import { allerAPostuler, useCandidature } from "./components/apply/useCandidature";
import { etapesPostuler, oublierDepart } from "./lib/applySteps";
import { limitePassee, lireConsignes } from "./lib/applyGuide";
import { sourceLabel } from "./lib/sourceLabel";
import { findDirectApply, lierMotPostuler, sansLienPostuler, stripHtmlToText } from "./lib/jobDescriptionFormat";
import { formatJobDescription } from "./lib/jobDescriptionPolish";
import { usePageMeta } from "./lib/usePageMeta";
import { breadcrumbSchema, useJsonLd } from "./lib/useJsonLd";
import { jobHubFor, PUBLIC_LOCATIONS, type PublicLocationConfig } from "./lib/publicLocationsConfig";
import { useJobPostingSchema } from "./lib/jobPostingSchema";
import { useSession } from "./lib/useSession";
import { trackSelectContent } from "./lib/analytics";
import { GUIDE_NAME, GUIDE_AVATAR_URL } from "./lib/jobradarVoice";
import { openGuide } from "./components/guide/guideEvents";
import { wantsApplication } from "./lib/wantsApplication";
import { VerifiedOfferBadge } from "./components/ready/ReadyApplicationPanel";
import { isVerifiedOffer } from "./lib/readyApplication";
import ShareJobButton from "./components/share/ShareJobButton";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";
import "./PublicJobDetailPage.css";
import { countRecruiterOfferView } from "./lib/recruiterOffers";
import ReportJobButton from "./components/report/ReportJobButton";
import VerifiedRecruiterBadge from "./components/recruiter/VerifiedRecruiterBadge";
import QuickAlertCard from "./components/public/QuickAlertCard";
import {
  compterEssaiNumero,
  entrerDansEssaiNumero,
  keywordFromJobTitle,
  prepareSignupFromJob,
  savePendingAlert,
  startQuickAlert,
  trackApplyClick,
  trackApplyOutcome,
  trackFunnel,
} from "./lib/quickAlert";

// Fiche publique d'une offre. Depuis l'audit du 11/12/2026, l'offre se lit en
// entier sans compte : description complete, lien pour postuler, source et
// date. Les personnes connectees gardent leur fiche habituelle dans l'app.

const DEFAULT_TITLE = "Offre d'emploi";
const DEFAULT_DESCRIPTION = "Lis cette offre d'emploi en entier sur JobRadar, avec sa source et le lien pour postuler.";

// Titre et description de la fiche (17/12/2026) : le poste, la ville et
// l'employeur d'abord, car ce sont les mots que les candidats tapent dans
// Google ("comptable Abidjan", "stage Bouaké"). La description n'est plus
// le debut brut du texte de l'offre, souvent une formule d'en-tete.
function firstCity(location: string | null): string | null {
  const city = location?.split(/[,(-]/)[0]?.trim();
  return city ? city : null;
}

function buildJobMetaTitle(job: PublicJobFull): string {
  const title = job.title?.trim() || DEFAULT_TITLE;
  const city = firstCity(job.location);
  const company = job.company_name?.trim();
  const base = city && !title.toLowerCase().includes(city.toLowerCase()) ? `${title} à ${city}` : title;
  return company ? `${base} - ${company}` : base;
}

function buildJobMetaDescription(job: PublicJobFull, plainText: string): string {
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

// Page ville ou pays qui correspond a l'offre, pour le fil d'Ariane et un
// lien interne vers les autres offres du meme endroit.
function locationPageFor(job: PublicJobFull): PublicLocationConfig | null {
  const loc = (job.location ?? "").toLowerCase();
  const city = PUBLIC_LOCATIONS.find(
    (l) => l.locationPattern && loc.includes(l.locationPattern.replaceAll("%", "")),
  );
  if (city) return city;
  const country = (job.country ?? "").toLowerCase();
  return (
    PUBLIC_LOCATIONS.find(
      (l) => !l.locationPattern && l.countries.some((c) => c.toLowerCase() === country),
    ) ?? null
  );
}

// Qualité des fiches montrées à Google (24/12/2026).
// - Une fiche sans texte (la source n'a rien transmis) n'est pas indexée : elle
//   n'apprend rien de plus que son titre.
// - Google refuse le balisage JobPosting sur une description incomplète
//   (« We don't allow job postings with incomplete job descriptions ») : un
//   extrait coupé reste lisible, sans balisage.
// - Un court extrait coupé, le même que sur dix autres sites, n'est plus proposé à
//   Google (26/12/2026) : ses affichages ont chuté le jour où s'est terminée sa mise à
//   jour contre les pages copiées en masse. Le visiteur, lui, lit toujours la fiche.
const MIN_TEXT_TO_INDEX = 120;
const MIN_CUT_TEXT_TO_INDEX = 1000;
const MIN_TEXT_FOR_SCHEMA = 250;

function toSchemaInput(job: PublicJobFull, plainText: string, html: string, limite: string | null): PublicJobDetail {
  return {
    ...job,
    description_excerpt: plainText ? plainText.slice(0, 5000) : null,
    description_html: html || null,
    // Sans date de fin donnée par la source, celle que le recruteur a écrite dans l'annonce.
    expires_at: job.expires_at ?? (limite ? `${limite}T23:59:59Z` : null),
  };
}

export default function PublicJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session } = useSession();
  const location = useLocation();
  // Arrivee par un lien de partage (?par=) : quelqu'un a pense a cette personne.
  const viaShare = new URLSearchParams(location.search).has("par");
  // undefined = en cours, null = offre retirée (confirmé par la base).
  const [job, setJob] = useState<PublicJobFull | null | undefined>(undefined);
  // La base ne répond pas : on ne sait rien de l'offre, donc on ne dit pas qu'elle est partie.
  const [panne, setPanne] = useState(false);
  const [essai, setEssai] = useState(0);

  // Une personne connectee retrouve la fiche de l'app (sauvegarde, suivi).
  useEffect(() => {
    if (session && id) navigate(`/jobradar/jobs/${id}`, { replace: true });
  }, [session, id, navigate]);

  useEffect(() => {
    if (!session) trackFunnel("visite_offre");
  }, [session]);

  useEffect(() => {
    if (!id || session) return;
    let cancelled = false;
    setJob(undefined);
    setPanne(false);
    fetchPublicJobFull(id)
      .then((data) => {
        if (!cancelled) setJob(data);
        if (data) countRecruiterOfferView(id);
      })
      .catch(() => {
        if (!cancelled) setPanne(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, session, essai]);

  // 20/12/2026 : description complète quand la source la donne (la base renvoie
  // le HTML d'origine plutôt que le court résumé du flux), rangée en sections,
  // sans le bandeau de la source ni le titre répété.
  const formatted = useMemo(() => {
    const raw = job?.description_text?.trim();
    if (!raw || !job) return { html: "", truncated: false };
    const res = formatJobDescription(raw, {
      title: job.title,
      // Plusieurs sources mettent l'entreprise dans le titre et laissent le champ vide.
      company: job.company_name || cleanJobTitle(job.title, job.company_name).company,
      location: job.location,
      contract: formatContract(job.contract_type),
      sourceName: job.source_name,
    });
    return { html: lierMotPostuler(res.html, job.apply_url ?? job.source_url), truncated: res.truncated };
  }, [job]);
  const descriptionHtml = formatted.html;
  const directApply = useMemo(() => {
    const dansAnnonce = findDirectApply(descriptionHtml, codeDuPays(job?.country));
    if (dansAnnonce) return dansAnnonce;
    const lien = job?.apply_url ?? "";
    return /^mailto:/i.test(lien) ? findDirectApply(`<a href="${lien.replace(/"/g, "%22")}">Postuler</a>`) : null;
  }, [descriptionHtml, job]);
  const titreCourt = useMemo(() => cleanJobTitle(job?.title, job?.company_name).title, [job]);
  // Consignes du recruteur, montrées près du bouton, et e-mail prêt à partir.
  const guide = useMemo(() => lireConsignes(descriptionHtml, directApply, titreCourt), [descriptionHtml, directApply, titreCourt]);
  const candidature = useCandidature(guide, directApply, titreCourt);
  const apres = useApresPostuler(id);
  const groupeEssai = useEssaiNumero(!session);
  const feuille = useFeuilleRetour();

  // Date limite écrite dans l'annonce et déjà passée : plus rien ne pousse à postuler.
  const fermee = limitePassee(guide);

  const plainText = useMemo(() => (descriptionHtml ? stripHtmlToText(descriptionHtml) : ""), [descriptionHtml]);
  const schemaInput = useMemo(() => (job ? toSchemaInput(job, plainText, descriptionHtml, guide.limite) : null), [job, plainText, descriptionHtml, guide.limite]);

  const tropCourte = plainText.length < (formatted.truncated ? MIN_CUT_TEXT_TO_INDEX : MIN_TEXT_TO_INDEX);

  // Pendant une panne, job reste undefined : la fiche garde sa place dans Google.
  usePageMeta({
    title: job ? buildJobMetaTitle(job) : DEFAULT_TITLE,
    description: job ? buildJobMetaDescription(job, plainText) : DEFAULT_DESCRIPTION,
    path: `/offres/${id ?? ""}`,
    noindex: job === null || (job !== undefined && (fermee || tropCourte)),
  });

  const fullText = !formatted.truncated && plainText.length >= MIN_TEXT_FOR_SCHEMA;
  useJobPostingSchema(fullText && !fermee ? schemaInput : null);

  const locationPage = job ? locationPageFor(job) : null;
  const jobHub = job ? jobHubFor(job.title, job.country) : null;
  useJsonLd(
    "breadcrumb",
    job
      ? breadcrumbSchema([
          { name: "Offres d'emploi", path: "/offres" },
          ...(locationPage ? [{ name: locationPage.breadcrumbLabel, path: `/offres/${locationPage.slug}` }] : []),
          { name: job.title ?? DEFAULT_TITLE, path: `/offres/${job.id}` },
        ])
      : null,
  );

  if (session) return null;

  if (panne) {
    return (
      <div className="jobDetail">
        <div className="offreFermee" role="alert">
          <p>
            <strong>Cette offre ne s'affiche pas pour le moment.</strong> Le problème vient de chez nous. Réessaie dans
            quelques minutes.
          </p>
          <button type="button" className="btn btnPrimary" onClick={() => setEssai((n) => n + 1)}>
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (job === undefined) {
    return (
      <div className="jobDetail jobDetail--loading" aria-busy="true">
        <div className="jobDetail__skeletonLine jobDetail__skeletonLine--title" />
        <div className="jobDetail__skeletonLine" />
        <div className="jobDetail__skeletonLine" />
      </div>
    );
  }

  if (job === null) {
    return (
      <div className="jobDetail">
        <div className="offreFermee" role="status">
          <p>
            <strong>Cette offre n'est plus en ligne.</strong> Elle a été pourvue ou retirée.
          </p>
        </div>
        <DernieresOffres />
        <QuickAlertCard place="fiche_retiree" />
      </div>
    );
  }

  const salary = formatSalary(job);
  const contract = formatContract(job.contract_type);
  const posted = formatLongDate(job.posted_at);
  const applyHref = directApply?.href ?? job.apply_url ?? job.source_url;
  const source = sourceLabel(job.source_name);
  const regionLock = getRegionLock(job.apply_url, job.source_url);
  const account = getAccountRequired(applyHref);
  const sansTexte = !descriptionHtml;
  const { label: applyLabel, etapes, enBref } = etapesPostuler({
    direct: directApply,
    account,
    aChoisir: guide.champs.some((champ) => champ.type !== "nom"),
    plusieursPieces: guide.aEnvoyer.length > 1 || guide.pieces.length > 1,
    sansTexte,
    site: source,
  });
  // E-mail à préparer, choix à faire, compte à créer ailleurs, annonce sans texte : on passe d'abord par le bloc.
  const passerParLeBloc = Boolean(
    directApply?.kind === "mail" || (directApply && !candidature.href) || account || regionLock || (sansTexte && !directApply),
  );
  const readMoreHref = [job.source_url, job.apply_url].find((u) => /^https?:\/\//i.test(u ?? "")) ?? null;
  const { title, company } = cleanJobTitle(job.title, job.company_name);
  const alertKeyword = keywordFromJobTitle(job.title);
  const alertCode = countryFromLabel(job.country)?.code ?? null;
  const alertCountry = alertCode?.length === 2 ? alertCode : null;

  const partirVersOffre = () => {
    trackSelectContent({ itemId: job.id });
    trackApplyClick();
    compterEssaiNumero("depart");
    apres.partir();
  };
  // Essai du 02/01/2027 : seulement quand « Postuler » ouvre un autre site. Un e-mail, un numéro
  // ou un compte à créer ailleurs demandent déjà un effort : on n'ajoute rien devant.
  const dansEssai = Boolean(
    groupeEssai && (!directApply || directApply.kind === "web") && !account && !regionLock && alertKeyword.length >= 2 && !isKnownCity(alertKeyword),
  );
  const countApply = (e: MouseEvent<HTMLAnchorElement>) => {
    if (groupeEssai && dansEssai) {
      entrerDansEssaiNumero(groupeEssai);
      if (groupeEssai === "b" && !numeroDejaPropose()) {
        e.preventDefault();
        noterNumeroPropose();
        feuille.ouvrir(e.currentTarget.href);
        return;
      }
    }
    partirVersOffre();
  };

  return (
    <article className="jobDetail">
      <nav className="jobDetail__crumbs" aria-label="Fil d'Ariane">
        <Link to="/offres" className="jobDetail__backLink">
          Toutes les offres
        </Link>
        {locationPage && (
          <Link to={`/offres/${locationPage.slug}`} className="jobDetail__cityLink">
            Offres {locationPage.locationPattern ? "à" : "en"} {locationPage.breadcrumbLabel}
          </Link>
        )}
        {jobHub && (
          <Link to={`/offres/${jobHub.slug}`} className="jobDetail__cityLink">
            Offres {jobHub.breadcrumbLabel.toLowerCase()}
          </Link>
        )}
      </nav>

      {fermee && <BandeauFermee limite={guide.limite} annonce={readMoreHref} />}

      {viaShare && !fermee && (
        <div className="jobDetail__shared">
          <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={40} height={40} decoding="async" />
          <div>
            <p>
              <strong>Quelqu'un a pensé à toi pour cette offre.</strong> Tu peux la lire en entier et postuler
              gratuitement, sans compte.
            </p>
            <p className="jobDetail__sharedMore">
              Avec un compte gratuit, je t'envoie les offres comme celle-ci et j'écris ta candidature.
            </p>
            <Link
              className="btn btnPrimary jobDetail__sharedCta"
              to="/auth?inscription=1&candidature=1"
              state={{ from: `/jobradar/jobs/${job.id}` }}
              onClick={() => prepareSignupFromJob(alertKeyword)}
            >
              Créer mon compte gratuit
            </Link>
          </div>
        </div>
      )}

      {!viaShare && !fermee && wantsApplication() && (
        <div className="jobDetail__shared">
          <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={40} height={40} decoding="async" />
          <div>
            <p>
              <strong>Cette offre te plaît ?</strong> J'écris ta candidature. Tu la relis et tu l'envoies.
            </p>
            <Link
              className="btn btnPrimary jobDetail__sharedCta"
              to="/auth?inscription=1&candidature=1"
              state={{ from: `/jobradar/jobs/${job.id}` }}
              onClick={() => prepareSignupFromJob(alertKeyword)}
            >
              {GUIDE_NAME} écrit ma candidature
            </Link>
          </div>
        </div>
      )}

      <div className={`jobDetail__layout${fermee ? " jobDetail__layout--fermee" : ""}`}>
      <header className="jobDetail__head">
        <h1>{title}</h1>
        {company && <p className="jobDetail__company">{company}</p>}
        <div className="jobDetail__tags">
          {job.location && <span>{job.location}</span>}
          {contract && <span className="is-contract">{contract}</span>}
          {salary && <span className="is-salary">{salary}</span>}
        </div>
        {!fermee && (
          <p className="jobDetail__origin">
            {posted ? `Publiée le ${posted}` : "Date de publication non précisée"}
          </p>
        )}
        <VerifiedRecruiterBadge jobId={job.id} explain />
        {!fermee && isVerifiedOffer({
          publishedAt: job.posted_at,
          sourceName: job.source_name,
          hasApplyChannel: Boolean(applyHref),
        }) && (
          <p className="jobDetail__verified">
            <VerifiedOfferBadge /> Ne paie jamais personne pour obtenir un emploi.
          </p>
        )}
      </header>

      <aside className="jobDetail__side" aria-label={fermee ? "Offres proches" : "Postuler à cette offre"}>
      {fermee && <OffresProches jobId={job.id} titre={title} pays={job.country} />}

      {applyHref && !fermee && (
        <ApplyBox
          candidature={candidature}
          hrefSite={applyHref}
          label={applyLabel}
          etapes={etapes}
          onPostuler={countApply}
        >
          {apres.visible && (
            <ApresPostuler
              key={job.id}
              direct={directApply}
              connecte={false}
              defiler={apres.defiler}
              onEnvoyee={() => oublierDepart(job.id)}
              onMessage={() => {
                prepareSignupFromJob(alertKeyword);
                navigate("/auth?inscription=1&candidature=1", { state: { from: `/jobradar/jobs/${job.id}` } });
              }}
            >
              {/* Déjà demandé avant le départ : on ne redemande pas au retour. */}
              {!(groupeEssai === "b" && numeroDejaPropose()) && (
              <div className="apresPostuler__alerte">
                <strong>Reçois les offres comme celle-ci</strong>
                <button
                  type="button"
                  className="btn btnPrimary"
                  onClick={() => {
                    trackApplyOutcome("alerte");
                    startQuickAlert((path) => navigate(path), alertKeyword, alertCountry, "apres_postuler");
                  }}
                >
                  Recevoir les offres
                </button>
                <span>Tu crées ton compte gratuit. Tu arrêtes quand tu veux.</span>
              </div>
              )}
            </ApresPostuler>
          )}
          {regionLock && <RegionLockNotice lock={regionLock} title={job.title} company={job.company_name} compact />}
        </ApplyBox>
      )}

      {!fermee && (
      <div className="rap-teaser">
        <p>
          <strong>Ama écrit ta candidature à partir de ton CV.</strong> Tu relis, tu envoies. Elle en écrit une par semaine gratuitement, avec un compte.
        </p>
        <Link
          className="btn btnGhost"
          to="/auth?inscription=1&candidature=1"
          state={{ from: `/jobradar/jobs/${job.id}` }}
          onClick={() => prepareSignupFromJob(alertKeyword)}
        >
          Ama écrit ma candidature
        </Link>
      </div>
      )}

      {!apres.visible && <QuickAlertCard keyword={alertKeyword} country={alertCountry} place="offre_fiche" />}
      </aside>

      <section className="jobDetail__body" aria-label="Description de l'offre">
        {guide.bodyHtml ? (
          <div
            className="jobDetail__desc"
            onClick={(e) => {
              const lien = (e.target as HTMLElement).closest("a[data-postuler]");
              if (!lien) return;
              if (lien.getAttribute("href") === "#postuler") {
                e.preventDefault();
                allerAPostuler();
                return;
              }
              trackSelectContent({ itemId: job.id });
            }}
            dangerouslySetInnerHTML={{ __html: fermee ? sansLienPostuler(guide.bodyHtml) : guide.bodyHtml }}
          />
        ) : null}
        {descriptionHtml && formatted.truncated && (
          <p className="jobDetail__readMore">
            {regionLock
              ? `${regionLock.source} ne transmet que le début de l'annonce. Le texte complet est sur le site de l'employeur.`
              : "Le site d'origine ne nous a transmis que le début de l'annonce."}{" "}
            {!regionLock && readMoreHref && (
              <a href={readMoreHref} target="_blank" rel="noopener noreferrer nofollow" onClick={() => trackSelectContent({ itemId: job.id })}>
                Lire l'offre complète
              </a>
            )}
          </p>
        )}
        {!descriptionHtml && (
          <p className="jobDetail__noDesc">
            Le texte de cette offre est sur {source ?? "le site d'origine"}.{" "}
            {applyHref && !fermee ? "Lis-le en entier : il dit ce que le recruteur demande et où envoyer ton CV." : ""}
          </p>
        )}
      </section>

      <aside className="jobDetail__guide" aria-label={`Conseil de ${GUIDE_NAME}`}>
        <span className="jobDetail__guideAvatar" aria-hidden="true">
          <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
        </span>
        <div>
          {!fermee && (
          <p>
            Avant d'envoyer ta candidature, vérifie que l'entreprise existe et adapte ton CV aux mots de
            l'annonce. Et si on te demande de l'argent pour un entretien ou une formation, c'est une arnaque.
          </p>
          )}
          <div className="jobDetail__guideActions">
            <button type="button" className="jobDetail__textBtn" onClick={() => openGuide("cv")}>
              Améliorer mon CV
            </button>
          </div>
          <ReportJobButton jobId={job.id} />
        </div>
      </aside>

      {directApply?.kind !== "whatsapp" && !sansTexte && (
        <WhatsAppChannelButton place="offre_publique" variant="lien" className="jobDetail__waChannel" />
      )}

      {!fermee && (
      <div className="jobDetail__more">
        <ShareJobButton job={job} />
        <button
          type="button"
          className="btn"
          onClick={() => startQuickAlert((path) => navigate(path), alertKeyword, alertCountry, "offre_bas")}
        >
          Recevoir les offres comme celle-ci
        </button>
      </div>
      )}
      </div>

      {source && (
        <p className="jobDetail__source">
          Source : {source}
          {directApply && !fermee && readMoreHref && (
            <>
              {" · "}
              <a href={readMoreHref} target="_blank" rel="noopener noreferrer nofollow">
                Voir l'annonce d'origine
              </a>
            </>
          )}
        </p>
      )}

      {applyHref && (
        <StickyApply
          depassee={fermee}
          label={applyLabel}
          href={passerParLeBloc ? null : (candidature.href ?? applyHref)}
          enBref={enBref}
          onPostuler={countApply}
        />
      )}

      {feuille.href && (
        <AvantDePartir
          metier={alertKeyword}
          href={feuille.href}
          onFermer={feuille.fermer}
          onSansCompte={() => {
            partirVersOffre();
            feuille.quitter();
          }}
          onNumero={(pays, numero) => {
            compterEssaiNumero("numero");
            trackFunnel("clic_alerte");
            savePendingAlert(alertKeyword, alertCountry, "avant_postuler", job.id);
            // Remplace l'étape ouverte : « Retour » depuis l'inscription ramène à l'offre.
            navigate("/auth?inscription=1", { replace: true, state: { numero, pays } });
          }}
        />
      )}
    </article>
  );
}
