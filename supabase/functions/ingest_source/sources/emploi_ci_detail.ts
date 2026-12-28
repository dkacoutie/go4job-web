// supabase/functions/ingest_source/sources/emploi_ci_detail.ts
//
// Texte de l'annonce et moyen de postuler, lus sur la page d'une offre
// Educarrière (28/12/2026). La liste ne donne que le titre : 546 offres
// ouvertes s'affichaient sans texte, et des candidats ne savaient pas où
// envoyer leur CV alors que la page l'écrit tout en bas.
//
// Repères de la page, lus sur de vraies annonces :
//   « Détails de l'offre » ... « Veuillez transmettre votre candidature ... »
//   puis un lien (e-mail, WhatsApp ou site) ... « Avis important aux candidats ».
// Si un repère manque, on ne devine rien : la fiche reste sans texte.

export type EmploiCiDetail = {
  description_html: string;
  description_text: string;
};

const AGENT =
  "Mozilla/5.0 (compatible; JobRadarBot/1.0; +https://jobradar.go4jobapp.com)";
const DELAI_MS = 10_000;
const MIN_TEXTE = 40;
const MAX_TEXTE = 15_000;

const DEBUT = /D(?:é|&eacute;|e)tails\s+de\s+l(?:'|’|&#0?39;|&rsquo;|&apos;)\s*offre/i;
const CANDIDATURE = /Veuillez\s+transmettre\s+votre\s+candidature/i;
const FIN = /Avis\s+important\s+aux\s+candidats|Mots-cl(?:é|&eacute;)s\s*:|Offre\s+publi(?:é|&eacute;)e\s+sur/i;

const ENTITES: Record<string, string> = {
  nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", rsquo: "’", lsquo: "‘",
  ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—",
  bull: "•", deg: "°", euro: "€", oelig: "œ", OElig: "Œ",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", agrave: "à", acirc: "â", auml: "ä",
  icirc: "î", iuml: "ï", ocirc: "ô", ouml: "ö", ugrave: "ù", ucirc: "û", uuml: "ü", ccedil: "ç",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Agrave: "À", Acirc: "Â", Icirc: "Î", Ocirc: "Ô", Ccedil: "Ç",
};

function decoder(t: string): string {
  return t
    .replace(/&#x([0-9a-f]{1,6});/gi, (_m, h) => caractere(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_m, n) => caractere(Number(n)))
    .replace(/&([a-z]+);/gi, (m, nom) => ENTITES[nom] ?? ENTITES[nom.toLowerCase()] ?? m);
}

function caractere(code: number): string {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
}

function echapper(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Adresse masquée par l'hébergeur de la page (« [email protected] »). */
function demasquer(hex: string): string | null {
  if (!/^[0-9a-f]{6,}$/i.test(hex) || hex.length % 2) return null;
  const cle = parseInt(hex.slice(0, 2), 16);
  let sortie = "";
  for (let i = 2; i < hex.length; i += 2) sortie += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ cle);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sortie) ? sortie : null;
}

function nettoyer(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|ins|iframe|svg|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<a\b[^>]*data-cfemail=["']([0-9a-f]+)["'][^>]*>[\s\S]*?<\/a>/gi, (m, hex) => demasquer(hex) ?? m)
    .replace(/<span\b[^>]*data-cfemail=["']([0-9a-f]+)["'][^>]*>[\s\S]*?<\/span>/gi, (m, hex) => demasquer(hex) ?? m);
}

type Ligne = { texte: string; puce: boolean };

function enLignes(html: string): Ligne[] {
  const t = decoder(
    html
      .replace(/<li\b[^>]*>/gi, "\n\u0001")
      .replace(/<br\s*\/?>|<\/?(?:p|div|ul|ol|li|h[1-6]|table|tr|section|article|blockquote)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  );
  const lignes: Ligne[] = [];
  for (const brut of t.split("\n")) {
    const texte = brut.replace(/\u0001/g, "").replace(/\s+/g, " ").trim();
    if (!/[\p{L}\p{N}]/u.test(texte)) continue;
    const signe = /^[-•·▪➢✓✔*–]\s+/.exec(texte);
    lignes.push({ texte: signe ? texte.slice(signe[0].length) : texte, puce: brut.includes("\u0001") || Boolean(signe) });
  }
  return lignes;
}

function enHtml(lignes: Ligne[]): string {
  let html = "";
  let liste = false;
  for (const l of lignes) {
    if (l.puce !== liste) {
      html += l.puce ? "<ul>" : "</ul>";
      liste = l.puce;
    }
    html += l.puce ? `<li>${echapper(l.texte)}</li>` : `<p>${echapper(l.texte)}</p>`;
  }
  return liste ? `${html}</ul>` : html;
}

/** « 07 01 02 03 04 » (Côte d'Ivoire) devient « 2250701020304 » : sans l'indicatif, WhatsApp n'ouvre rien. */
export function numeroWhatsApp(brut: string): string | null {
  let n = brut.replace(/\D/g, "").replace(/^00/, "");
  if (/^0[1579]\d{8}$/.test(n)) n = `225${n}`;
  return /^[1-9]\d{9,14}$/.test(n) ? n : null;
}

type Moyen = { href: string; bouton: string; phrase: string };

function moyenDePostuler(html: string): Moyen | null {
  const email = (t: string) => /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i.exec(t)?.[0] ?? null;
  const interdit = /(^|\.)(educarriere\.(ci|net)|facebook\.com|twitter\.com|x\.com|linkedin\.com|youtube\.com)$/i;

  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const href = decoder(m[1]).trim();
    if (/^mailto:/i.test(href)) {
      let adresse = email(href.slice(7));
      try {
        adresse = email(decodeURIComponent(href.slice(7))) ?? adresse;
      } catch {
        // adresse déjà lisible
      }
      if (adresse && !interdit.test(adresse.split("@")[1])) return parMail(adresse);
    }
    const wa = /^https?:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?(?:[^#]*&)?phone=)\+?([\d\s%.-]{8,24})/i.exec(href);
    if (wa) {
      const numero = numeroWhatsApp(wa[1].replace(/%20/g, ""));
      if (numero) return parWhatsApp(numero);
      continue;
    }
    if (/^https?:\/\//i.test(href)) {
      try {
        const u = new URL(href);
        if (interdit.test(u.hostname) || /whatsapp/i.test(u.hostname)) continue;
        return {
          href: u.toString(),
          bouton: "Postuler en ligne",
          phrase: "La candidature se fait en ligne, sur le site indiqué par le recruteur.",
        };
      } catch {
        // lien illisible
      }
    }
  }
  const ecrite = email(decoder(html.replace(/<[^>]+>/g, " ")));
  return ecrite && !interdit.test(ecrite.split("@")[1]) ? parMail(ecrite) : null;
}

function parMail(adresse: string): Moyen {
  return {
    href: `mailto:${adresse}`,
    bouton: "Postuler par mail",
    phrase: `Envoyez votre candidature à ${adresse}.`,
  };
}

function parWhatsApp(numero: string): Moyen {
  return {
    href: `https://wa.me/${numero}`,
    bouton: "Postuler par WhatsApp",
    phrase: `Envoyez votre candidature par WhatsApp au +${numero}.`,
  };
}

/** null : la page ne ressemble pas à une annonce, on n'en garde rien. */
export function parseEmploiCiDetail(page: string): EmploiCiDetail | null {
  const html = nettoyer(page);
  // Le dernier « Détails de l'offre » suivi de la fin attendue : les menus peuvent reprendre ces mots.
  const debut = [...html.matchAll(new RegExp(DEBUT.source, "gi"))]
    .filter((m) => FIN.test(html.slice(m.index)))
    .pop();
  if (!debut) return null;
  let corps = html.slice(debut.index + debut[0].length).replace(/^\s*(?:<\/[^>]+>\s*)+/, "");
  const fin = FIN.exec(corps);
  if (!fin) return null;
  corps = corps.slice(0, fin.index);
  const coupe = CANDIDATURE.exec(corps);
  const texte = enLignes(coupe ? corps.slice(0, coupe.index) : corps);
  const moyen = coupe ? moyenDePostuler(corps.slice(coupe.index)) : null;

  const longueur = texte.reduce((n, l) => n + l.texte.length, 0);
  if (longueur > MAX_TEXTE || (longueur < MIN_TEXTE && !moyen)) return null;

  let description_html = enHtml(texte);
  if (moyen) {
    description_html += `<h3>Comment postuler</h3><p>${echapper(moyen.phrase)}</p>` +
      `<p><a href="${echapper(moyen.href)}">${moyen.bouton}</a></p>`;
  }
  // Une seule ligne : la fiche publique préfère alors le HTML, qui garde les listes.
  const description_text = [...texte.map((l) => l.texte), ...(moyen ? [moyen.phrase] : [])].join(" ");
  return { description_html, description_text };
}

/** Lit la page d'une offre. Une redirection vers l'accueil compte comme « pas d'annonce ». */
export async function fetchEmploiCiDetail(url: string): Promise<{ statut: number; detail: EmploiCiDetail | null }> {
  if (!/^https:\/\/emploi\.educarriere\.ci\/offre-\d+-/i.test(url)) return { statut: 0, detail: null };
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(DELAI_MS),
      headers: { "User-Agent": AGENT, "Accept": "text/html,*/*;q=0.8" },
    });
    const page = await r.text();
    return { statut: r.status, detail: r.ok ? parseEmploiCiDetail(page) : null };
  } catch {
    return { statut: 0, detail: null };
  }
}

const PAR_PASSAGE = 40;
const PAUSE_MS = 1_000;
const BUDGET_MS = 75_000;
const ABSENT = "educarriere_annonce_introuvable";

/**
 * Complète les offres ouvertes encore sans texte, les plus récentes d'abord.
 * Rythme doux : 40 pages au plus par passage, l'une après l'autre. Une page
 * lue sans annonce reconnue est notée une fois et n'est plus demandée ; un
 * refus ou une panne du site arrête le passage.
 */
// deno-lint-ignore no-explicit-any
export async function completerAnnoncesEmploiCi(db: any, jobSourceId: string) {
  const bilan = { lues: 0, completees: 0, sans_annonce: 0, arret: "fini" };
  const debut = Date.now();
  const { data, error } = await db
    .from("jobs")
    .select("id, source_url")
    .eq("job_source_id", jobSourceId)
    .eq("is_active", true)
    .eq("is_expired", false)
    .is("description_html", null)
    .is("desc_last_error", null)
    .order("posted_at", { ascending: false, nullsFirst: false })
    .limit(PAR_PASSAGE);
  if (error) return { ...bilan, arret: "lecture_base_refusee" };

  for (const offre of (data ?? []) as { id: string; source_url: string | null }[]) {
    if (Date.now() - debut > BUDGET_MS) return { ...bilan, arret: "temps_ecoule" };
    if (bilan.lues > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const { statut, detail } = await fetchEmploiCiDetail(offre.source_url ?? "");
    bilan.lues++;
    if (statut === 403 || statut === 429 || statut >= 500) return { ...bilan, arret: `site_${statut}` };
    if (statut === 0) continue;
    const { error: refus } = await db
      .from("jobs")
      .update(detail ? { ...detail, desc_updated_at: new Date().toISOString() } : { desc_last_error: ABSENT })
      .eq("id", offre.id);
    if (refus) return { ...bilan, arret: "ecriture_refusee" };
    if (detail) bilan.completees++;
    else bilan.sans_annonce++;
  }
  return bilan;
}
