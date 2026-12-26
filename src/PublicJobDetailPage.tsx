import { useEffect, useMemo, useState } from "react";
import { RegionLockNotice } from "./components/job/RegionLockNotice";
import { getAccountRequired } from "./lib/accountRequired";
import { getRegionLock } from "./lib/regionLock";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { fetchPublicJobFull, type PublicJobDetail, type PublicJobFull } from "./lib/publicJobsPreview";
import { cleanJobTitle, formatContract, formatLongDate, formatSalary } from "./lib/publicJobFormat";
import CopyContactButton from "./components/public/CopyContactButton";
import { findDirectApply, lierMotPostuler, stripHtmlToText } from "./lib/jobDescriptionFormat";
import { formatJobDescription } from "./lib/jobDescriptionPolish";
import { usePageMeta } from "./lib/usePageMeta";
import { breadcrumbSchema, useJsonLd } from "./lib/useJsonLd";
import { jobHubFor, PUBLIC_LOCATIONS, type PublicLocationConfig } from "./lib/publicLocationsConfig";
import { useJobPostingSchema } from "./lib/jobPostingSchema";
import { useSession } from "./lib/useSession";
import { trackSelectContent } from "./lib/analytics";
import { GUIDE_NAME, GUIDE_AVATAR_URL } from "./lib/jobradarVoice";
import { openGuide } from "./components/guide/guideEvents";
import { VerifiedOfferBadge } from "./components/ready/ReadyApplicationPanel";
import { isVerifiedOffer } from "./lib/readyApplication";
import ShareJobButton from "./components/share/ShareJobButton";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";
import "./PublicJobDetailPage.css";
import { countRecruiterOfferView } from "./lib/recruiterOffers";
import ReportJobButton from "./components/report/ReportJobButton";
import VerifiedRecruiterBadge from "./components/recruiter/VerifiedRecruiterBadge";
import QuickAlertCard from "./components/public/QuickAlertCard";
import { keywordFromJobTitle, prepareSignupFromJob, startQuickAlert, trackFunnel } from "./lib/quickAlert";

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
const MIN_TEXT_TO_INDEX = 120;
const MIN_TEXT_FOR_SCHEMA = 250;

function toSchemaInput(job: PublicJobFull, plainText: string, html: string): PublicJobDetail {
  return {
    ...job,
    description_excerpt: plainText ? plainText.slice(0, 5000) : null,
    description_html: html || null,
    expires_at: job.expires_at,
  };
}

export default function PublicJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session } = useSession();
  const location = useLocation();
  // Arrivee par un lien de partage (?par=) : quelqu'un a pense a cette personne.
  const viaShare = new URLSearchParams(location.search).has("par");
  const [job, setJob] = useState<PublicJobFull | null | undefined>(undefined);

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
    fetchPublicJobFull(id)
      .then((data) => {
        if (!cancelled) setJob(data);
        if (data) countRecruiterOfferView(id);
      })
      .catch(() => {
        if (!cancelled) setJob(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, session]);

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
  const directApply = useMemo(() => findDirectApply(descriptionHtml), [descriptionHtml]);

  const plainText = useMemo(() => (descriptionHtml ? stripHtmlToText(descriptionHtml) : ""), [descriptionHtml]);
  const schemaInput = useMemo(() => (job ? toSchemaInput(job, plainText, descriptionHtml) : null), [job, plainText, descriptionHtml]);

  usePageMeta({
    title: job ? buildJobMetaTitle(job) : DEFAULT_TITLE,
    description: job ? buildJobMetaDescription(job, plainText) : DEFAULT_DESCRIPTION,
    path: `/offres/${id ?? ""}`,
    noindex: job === null || (job !== undefined && plainText.length < MIN_TEXT_TO_INDEX),
  });

  const fullText = !formatted.truncated && plainText.length >= MIN_TEXT_FOR_SCHEMA;
  useJobPostingSchema(fullText ? schemaInput : null);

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
        <p className="jobDetail__notFound">
          Cette offre n'est plus en ligne. Elle a sans doute été pourvue ou retirée par le recruteur.
        </p>
        <Link to="/offres" className="jobDetail__backLink">
          Voir les offres ouvertes
        </Link>
      </div>
    );
  }

  const salary = formatSalary(job);
  const contract = formatContract(job.contract_type);
  const posted = formatLongDate(job.posted_at);
  const applyHref = directApply?.href ?? job.apply_url ?? job.source_url;
  const regionLock = getRegionLock(job.apply_url, job.source_url);
  const isMail = Boolean(applyHref?.toLowerCase().startsWith("mailto:"));
  const account = getAccountRequired(applyHref);
  const applyLabel =
    account?.label ?? directApply?.label ?? (isMail ? "Postuler par e-mail" : job.apply_url ? "Postuler" : "Voir l'annonce d'origine");
  const applyHint =
    account?.hint ??
    directApply?.hint ??
    (isMail
      ? "Ta messagerie s'ouvre avec l'adresse du recruteur."
      : "Tu postules directement sur le site qui a publié l'offre. C'est gratuit.");
  const readMoreHref = [job.source_url, job.apply_url].find((u) => /^https?:\/\//i.test(u ?? "")) ?? null;
  const { title, company } = cleanJobTitle(job.title, job.company_name);
  const alertKeyword = keywordFromJobTitle(job.title);
  const alertCountry = /^[a-z]{2}$/i.test(job.country ?? "") ? (job.country as string).toUpperCase() : null;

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

      {viaShare && (
        <div className="jobDetail__shared">
          <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={40} height={40} decoding="async" />
          <div>
            <p>
              <strong>Quelqu'un a pensé à toi pour cette offre.</strong> Tu peux la lire en entier et postuler
              gratuitement, sans compte.
            </p>
            <p className="jobDetail__sharedMore">
              Avec un compte gratuit, je te préviens des offres comme celle-ci et je prépare ta candidature.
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

      <div className="jobDetail__layout">
      <header className="jobDetail__head">
        <h1>{title}</h1>
        {company && <p className="jobDetail__company">{company}</p>}
        <div className="jobDetail__tags">
          {job.location && <span>{job.location}</span>}
          {contract && <span className="is-contract">{contract}</span>}
          {salary && <span className="is-salary">{salary}</span>}
        </div>
        <p className="jobDetail__origin">
          {posted ? `Publiée le ${posted}` : "Date de publication non précisée"}
          {job.source_name ? ` · Source : ${job.source_name}` : ""}
        </p>
        <VerifiedRecruiterBadge jobId={job.id} explain />
        {isVerifiedOffer({
          publishedAt: job.posted_at,
          sourceName: job.source_name,
          hasApplyChannel: Boolean(applyHref),
        }) && (
          <p className="jobDetail__verified">
            <VerifiedOfferBadge /> Ne paie jamais personne pour obtenir un emploi.
          </p>
        )}
      </header>

      <aside className="jobDetail__side" aria-label="Postuler à cette offre">
      {applyHref && (
        <div className="jobDetail__apply" id="postuler">
          <p className="jobDetail__applyTitle">Intéressé par ce poste ?</p>
          <a
            className="btn btnPrimary"
            href={applyHref}
            target={/^https?:/i.test(applyHref) ? "_blank" : undefined}
            rel="noopener noreferrer nofollow"
            onClick={() => trackSelectContent({ itemId: job.id })}
          >
            {applyLabel}
          </a>
          <span>{applyHint}</span>
          {directApply?.contact && (
            <p className="jobDetail__contact">
              {directApply.kind === "mail" ? "Rien ne s'ouvre ? Écris à" : "Numéro :"} <strong>{directApply.contact}</strong>
              <CopyContactButton value={directApply.contact} />
            </p>
          )}
          {regionLock && <RegionLockNotice lock={regionLock} title={job.title} company={job.company_name} compact />}
        </div>
      )}

      <div className="rap-teaser">
        <p>
          <strong>Candidature prête</strong> : crée ton compte JobRadar gratuit et{" "}
          {isMail
            ? "je prépare l'e-mail pour cette offre, avec l'adresse du recruteur, l'objet et un court message adapté au poste."
            : "je prépare un court message adapté à cette offre."}{" "}
          Tu le relis et tu l'envoies toi-même. Une par semaine est offerte.
        </p>
        <Link
          className="btn btnGhost"
          to="/auth?inscription=1&candidature=1"
          state={{ from: `/jobradar/jobs/${job.id}` }}
          onClick={() => prepareSignupFromJob(alertKeyword)}
        >
          Préparer ma candidature
        </Link>
      </div>

      <QuickAlertCard keyword={alertKeyword} country={alertCountry} place="offre_fiche" />
      </aside>

      <section className="jobDetail__body" aria-label="Description de l'offre">
        {descriptionHtml ? (
          <div
            className="jobDetail__desc"
            onClick={(e) => {
              const lien = (e.target as HTMLElement).closest("a[data-postuler]");
              if (!lien) return;
              if (lien.getAttribute("href") === "#postuler") {
                e.preventDefault();
                document.getElementById("postuler")?.scrollIntoView({ behavior: "smooth", block: "center" });
                return;
              }
              trackSelectContent({ itemId: job.id });
            }}
            dangerouslySetInnerHTML={{ __html: descriptionHtml }}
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
            Le site d'origine ne nous a pas transmis le texte de cette offre.{" "}
            {applyHref ? "L'annonce d'origine donne plus de détails. Ouvre-la avant de postuler." : ""}
          </p>
        )}
      </section>

      <aside className="jobDetail__guide" aria-label={`Conseil de ${GUIDE_NAME}`}>
        <span className="jobDetail__guideAvatar" aria-hidden="true">
          <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
        </span>
        <div>
          <p>
            Avant d'envoyer ta candidature, vérifie que l'entreprise existe et adapte ton CV aux mots de
            l'annonce. Et si on te demande de l'argent pour un entretien ou une formation, c'est une arnaque.
          </p>
          <div className="jobDetail__guideActions">
            <button type="button" className="jobDetail__textBtn" onClick={() => openGuide("cv")}>
              Des conseils pour mon CV
            </button>
          </div>
          <ReportJobButton jobId={job.id} />
        </div>
      </aside>

      <WhatsAppChannelButton
        place="offre_publique"
        className="jobDetail__waChannel"
        text="D'autres offres comme celle-ci passent sur la chaîne WhatsApp JobRadar."
      />

      <div className="jobDetail__more">
        <ShareJobButton job={job} />
        <button
          type="button"
          className="btn"
          onClick={() => startQuickAlert((path) => navigate(path), alertKeyword, alertCountry, "offre_bas")}
        >
          Être prévenu des offres similaires
        </button>
      </div>
      </div>

      {applyHref && (
        <div className="jobDetail__stickyApply">
          <a
            className="btn btnPrimary btnLg"
            href={applyHref}
            target={/^https?:/i.test(applyHref) ? "_blank" : undefined}
            rel="noopener noreferrer nofollow"
            onClick={() => trackSelectContent({ itemId: job.id })}
          >
            {applyLabel}
          </a>
        </div>
      )}
    </article>
  );
}
