// Analyse du CV JobRadar.
//
// 1. L'IA (Gemini) lit le CV comme un recruteur : intitulé visé, expériences et
//    réalisations, compétences, langues, formation, points forts, ce qu'il faut
//    corriger. Les coordonnées sont retirées avant l'envoi.
// 2. Des contrôles fixes, sans IA, vérifient ce que regardent les logiciels de
//    tri des candidatures (coordonnées, rubriques, dates, résultats chiffrés,
//    longueur). La note sur 100 vient de ces contrôles : elle est stable et
//    explicable, comme le rapport de Jobscan.
// 3. Si l'IA ne répond pas, l'ancienne analyse par règles prend le relais.

import { anonymiseCv, cleanAiText, geminiJson, IA_MODEL, nameFromCv, S, strList } from "../_shared/jobradarIa.ts";
import { analyseParRegles, detectContact } from "./regles.ts";

type Experience = {
  poste: string;
  employeur: string | null;
  lieu: string | null;
  debut: string | null;
  fin: string | null;
  realisations: string[];
};

type IaCv = {
  langue_cv?: string;
  titre?: string | null;
  resume?: string | null;
  localisation?: string | null;
  niveau?: string | null;
  annees_experience?: number | null;
  competences_techniques?: string[];
  outils?: string[];
  competences_humaines?: string[];
  langues?: Array<{ langue: string; niveau?: string | null }>;
  experiences?: Experience[];
  formations?: Array<{ diplome: string; etablissement?: string | null; fin?: string | null }>;
  points_forts?: string[];
  a_ameliorer?: Array<{ point: string; conseil: string }>;
};

const SYSTEM = `Tu es recruteur et coach carrière expérimenté, habitué aux normes internationales et aux logiciels de tri des candidatures (ATS).
Tu lis le CV fourni (coordonnées retirées) et tu renvoies UNIQUEMENT un objet JSON, sans texte autour.
Règles absolues :
- N'invente rien. Chaque information vient du CV. Si une information manque, mets null ou une liste vide.
- Écris dans la langue du CV pour les champs repris du CV, et en français pour "points_forts" et "a_ameliorer" (conseils au candidat, tutoiement).
- Le genre du candidat est inconnu : formulations neutres, aucun accord au masculin ou au féminin (le résumé est écrit sans sujet, ex. "Dernière année d'école d'ingénieurs textile, recherche un stage de 6 mois").
- Écris un français correct avec tous ses accents (é, è, ê, à, ù, ç), y compris sur les majuscules (É, À). Un texte sans accents est refusé.
- Pas de tiret cadratin, pas de markdown.
Schéma :
{
 "langue_cv": "fr" | "en" | autre code,
 "titre": intitulé du métier visé ou exercé, court (ex. "Ingénierie produit chaussure"),
 "resume": 2 phrases factuelles sur le profil,
 "localisation": "ville, pays" si écrit dans le CV, sinon null,
 "niveau": "etudiant" | "debutant" | "junior" | "confirme" | "senior" | "direction",
 "annees_experience": nombre d'années d'expérience professionnelle hors stages, arrondi, ou null si non calculable,
 "competences_techniques": 5 à 15 savoir-faire métier précis présents dans le CV (pas de noms de personnes, lieux, employeurs ou diplômes),
 "outils": logiciels, machines, méthodes nommées dans le CV,
 "competences_humaines": 0 à 6 qualités démontrées par des faits du CV,
 "langues": [{"langue": "...", "niveau": "..." ou null}],
 "experiences": [{"poste": "...", "employeur": "..." ou null, "lieu": ... ou null, "debut": "mois année" ou null, "fin": "mois année" ou "en cours" ou null, "realisations": [phrases courtes reprises du CV, 4 au plus]}],
 "formations": [{"diplome": "...", "etablissement": ... ou null, "fin": "année" ou null}],
 "points_forts": 2 à 4 phrases courtes, chacune appuyée sur un fait précis du CV (chiffre, résultat, responsabilité),
 "a_ameliorer": 3 à 5 objets {"point": ce qui gêne un recruteur ou un logiciel de tri, "conseil": correction concrète avec un exemple réécrit à partir d'une ligne du CV}
}
Pour "a_ameliorer", relis le CV ligne par ligne comme un recruteur exigeant et cherche en priorité :
1. les lignes de mission sans résultat ni chiffre (cite la ligne et propose une version chiffrée sans inventer le chiffre, avec un repère entre crochets, ex. "[nombre]") ;
2. les mots-clés du métier visé qu'un logiciel de tri attend et qui manquent (à ajouter seulement si le candidat les maîtrise) ou sont trop vagues (ex. "Excel avancé" sans dire quoi) ;
3. les formes "(e)", "assistant(e)" ou autres doubles formes : un CV parle d'une seule personne, conseille d'écrire la forme qui correspond au candidat ;
4. les informations utiles mal placées ou sous-exploitées (bénévolat, encadrement, projet) qui prouvent une compétence du poste visé ;
5. tout ce qui gêne la lecture rapide (phrases longues, rubrique au nom vague, intitulés de poste peu clairs).
Ne donne jamais un conseil générique qui pourrait s'appliquer à n'importe quel CV.`;

function cors(origin: string | null) {
  const allowed = new Set(["http://localhost:5173", "http://127.0.0.1:5173", "https://jobradar.go4jobapp.com"]);
  return {
    "Access-Control-Allow-Origin": origin && allowed.has(origin) ? origin : "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(status: number, body: unknown, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

const SCHEMA = S.obj(
  {
    langue_cv: S.str(),
    titre: S.str(true),
    resume: S.str(true),
    localisation: S.str(true),
    niveau: S.str(true),
    annees_experience: S.num(true),
    competences_techniques: S.list(S.str()),
    outils: S.list(S.str()),
    competences_humaines: S.list(S.str()),
    langues: S.list(S.obj({ langue: S.str(), niveau: S.str(true) }, ["langue"])),
    experiences: S.list(
      S.obj(
        {
          poste: S.str(),
          employeur: S.str(true),
          lieu: S.str(true),
          debut: S.str(true),
          fin: S.str(true),
          realisations: S.list(S.str()),
        },
        ["poste", "realisations"],
      ),
    ),
    formations: S.list(S.obj({ diplome: S.str(), etablissement: S.str(true), fin: S.str(true) }, ["diplome"])),
    points_forts: { ...S.list(S.str()), minItems: 2, maxItems: 4 },
    a_ameliorer: { ...S.list(S.obj({ point: S.str(), conseil: S.str() })), minItems: 3, maxItems: 5 },
  },
  ["langue_cv", "titre", "competences_techniques", "outils", "langues", "experiences", "formations", "points_forts", "a_ameliorer"],
);

// Le modèle léger oublie parfois les accents (surtout sur les majuscules).
// Corrections sûres, seulement pour du texte en français.
const ACCENTS: Array<[RegExp, string]> = [
  [/\bEtudiant/g, "Étudiant"],
  [/\bEtude/g, "Étude"],
  [/\bEcole/g, "École"],
  [/\bEquipe/g, "Équipe"],
  [/\bEvaluation/g, "Évaluation"],
  [/\bElaboration/g, "Élaboration"],
  [/\bEvite/g, "Évite"],
  [/\bEcris/g, "Écris"],
  [/\bExperience/g, "Expérience"],
  [/\bexperience/g, "expérience"],
  [/\bcompetence/g, "compétence"],
  [/\bCompetence/g, "Compétence"],
  [/\breference/g, "référence"],
  [/\bstrategie/g, "stratégie"],
  [/\bIngenieur/g, "Ingénieur"],
  [/\bingenieur/g, "ingénieur"],
  [/\bIngenierie/g, "Ingénierie"],
  [/\bingenierie/g, "ingénierie"],
];

/** Part des lettres accentuées : un texte français normal en a 2 à 4 %. */
function partAccents(t: string): number {
  const lettres = (t.match(/\p{L}/gu) ?? []).length;
  if (!lettres) return 1;
  return (t.match(/[àâäéèêëîïôöùûüçÀÂÉÈÊËÎÏÔÙÛÇ]/g) ?? []).length / lettres;
}

function texteConseils(ia: IaCv): string {
  return [
    ...(ia.points_forts ?? []),
    ...(ia.a_ameliorer ?? []).flatMap((a) => [a?.point ?? "", a?.conseil ?? ""]),
  ].join(" ");
}
function accentsFr(t: string): string {
  return ACCENTS.reduce((acc, [re, rep]) => acc.replace(re, rep), t);
}

type Controle = { id: string; ok: boolean; titre: string; detail: string; points: number; max: number };

/** Contrôles fixes de lisibilité par un recruteur et un logiciel de tri. */
function controles(text: string, ia: IaCv | null, contact: { email: string | null; phone: string | null }): Controle[] {
  const norm = text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const words = (text.match(/\S+/g) ?? []).length;
  const bullets = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-•*·▪●]/.test(l) || l.length > 60);
  const withNumbers = bullets.filter((l) => /\d/.test(l.replace(/\b(19|20)\d{2}\b/g, "")));
  const ratio = bullets.length ? withNumbers.length / bullets.length : 0;
  const hasExp = /\b(experiences?|work history|employment|parcours professionnel)\b/.test(norm);
  const hasEdu = /\b(formations?|education|diplomes?|etudes)\b/.test(norm);
  const hasSkills = /\b(competences|skills|savoir-faire|aptitudes)\b/.test(norm);
  const dates = (text.match(/\b(19|20)\d{2}\b/g) ?? []).length;
  const firstPerson = (norm.match(/(^|\s)(je|j'|moi|mon|ma|mes)\s/g) ?? []).length;
  const skillCount = (ia?.competences_techniques?.length ?? 0) + (ia?.outils?.length ?? 0);

  const c: Controle[] = [];
  const add = (id: string, ok: boolean, titre: string, detail: string, max: number, points = ok ? max : 0) =>
    c.push({ id, ok, titre, detail, points, max });

  const missing = !contact.email && !contact.phone
    ? "l'e-mail et le téléphone"
    : !contact.email
      ? "l'e-mail"
      : "le téléphone";
  add(
    "coordonnees",
    Boolean(contact.email && contact.phone),
    "Coordonnées lisibles",
    contact.email && contact.phone
      ? "E-mail et téléphone trouvés en texte : un logiciel de tri peut les lire."
      : `Il manque ${missing} en texte. Écris-les en haut du CV, pas dans une image ni dans l'en-tête de page.`,
    15,
    (contact.email ? 8 : 0) + (contact.phone ? 7 : 0),
  );
  const rubriques = [hasExp, hasEdu, hasSkills].filter(Boolean).length;
  const manquantes = [
    !hasExp && "« Expérience professionnelle »",
    !hasEdu && "« Formation »",
    !hasSkills && "« Compétences »",
  ].filter(Boolean).join(", ");
  add(
    "rubriques",
    rubriques === 3,
    "Rubriques standard",
    rubriques === 3
      ? "Expérience, Formation et Compétences sont nommées clairement."
      : `Nomme clairement ${manquantes} : les logiciels de tri cherchent ces titres.`,
    15,
    rubriques * 5,
  );
  add(
    "dates",
    dates >= 2,
    "Dates des expériences",
    dates >= 2 ? "Les périodes sont datées." : "Ajoute le mois et l'année de début et de fin de chaque expérience.",
    10,
  );
  add(
    "chiffres",
    ratio >= 0.4,
    "Résultats chiffrés",
    ratio >= 0.4
      ? `${withNumbers.length} lignes sur ${bullets.length} donnent un chiffre : c'est ce qui convainc un recruteur.`
      : `${withNumbers.length} ligne(s) sur ${bullets.length} donnent un chiffre. Ajoute des volumes, des délais, des montants ou des résultats (ex. « 40 essais menés », « coût réduit de 8 % »).`,
    20,
    Math.round(Math.min(1, ratio / 0.4) * 20),
  );
  add(
    "longueur",
    words >= 200 && words <= 900,
    "Longueur",
    words < 200
      ? `${words} mots : c'est court. Décris tes missions et tes résultats.`
      : words > 900
        ? `${words} mots : c'est long. Garde l'essentiel, une à deux pages.`
        : `${words} mots, une longueur qu'un recruteur lit en entier.`,
    10,
  );
  add(
    "competences",
    skillCount >= 6,
    "Compétences nommées",
    skillCount >= 6
      ? `${skillCount} compétences et outils précis repérés.`
      : "Nomme tes savoir-faire et tes outils avec les mots des offres (logiciels, méthodes, normes).",
    10,
  );
  add(
    "titre",
    Boolean(ia?.titre),
    "Intitulé du poste visé",
    ia?.titre
      ? `Le CV annonce clairement : ${cleanAiText(ia.titre)}.`
      : "Écris sous ton nom l'intitulé du poste que tu vises, avec les mots des offres.",
    10,
  );
  add(
    "style",
    firstPerson <= 3,
    "Style",
    firstPerson <= 3
      ? "Phrases courtes, sans « je » répété."
      : "Évite « je », « mon », « ma » dans les missions : commence chaque ligne par un verbe d'action.",
    10,
  );
  return c;
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" }, headers);

  let body: { cv_text?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, error: "invalid_json_body" }, headers);
  }
  const rawCv = typeof body?.cv_text === "string" ? body.cv_text : "";
  if (!rawCv || rawCv.trim().length < 30) {
    return json(400, { ok: false, error: "cv_text_missing_or_too_short" }, headers);
  }

  const base = analyseParRegles(rawCv);
  const contact = detectContact(rawCv);
  const name = nameFromCv(rawCv);

  const ai = await geminiJson<IaCv>(SYSTEM, `CV :\n${anonymiseCv(rawCv).slice(0, 12000)}`, {
    maxTokens: 3000,
    temperature: 0.2,
    timeoutMs: 25000,
    fallbackTimeoutMs: 45000,
    schema: SCHEMA,
    ordre: "leger",
  });
  let ia = ai.ok ? ai.data : null;
  if (!ai.ok) console.warn("cv_ia_echec", ai.error);
  // Le modèle rapide rend parfois un texte sans aucun accent. On lui demande
  // alors seulement de remettre les accents sur ses propres phrases (court et
  // rapide), et on garde la version la mieux accentuée.
  if (ia && texteConseils(ia).length > 200 && partAccents(texteConseils(ia)) < 0.025) {
    const p1 = partAccents(texteConseils(ia));
    const aCorriger = {
      titre: ia.titre ?? null,
      resume: ia.resume ?? null,
      points_forts: ia.points_forts ?? [],
      a_ameliorer: ia.a_ameliorer ?? [],
    };
    const fix = await geminiJson<typeof aCorriger>(
      "Tu es correcteur. Tu remets les accents français manquants (é, è, ê, à, ù, ç, É, À) et corriges l'orthographe. Tu ne changes aucun mot, aucun chiffre, aucune idée. Tu renvoies le même JSON.",
      JSON.stringify(aCorriger),
      {
        maxTokens: 2000,
        temperature: 0,
        timeoutMs: 12000,
        fallbackTimeoutMs: 25000,
        ordre: "leger",
        schema: S.obj(
          {
            titre: S.str(true),
            resume: S.str(true),
            points_forts: S.list(S.str()),
            a_ameliorer: S.list(S.obj({ point: S.str(), conseil: S.str() })),
          },
          ["points_forts", "a_ameliorer"],
        ),
      },
    );
    const p2 = fix.ok ? partAccents(texteConseils(fix.data as IaCv)) : 0;
    if (fix.ok && p2 > p1 && (fix.data.points_forts?.length ?? 0) >= 2) {
      ia = {
        ...ia,
        titre: fix.data.titre || ia.titre,
        resume: fix.data.resume || ia.resume,
        points_forts: fix.data.points_forts,
        a_ameliorer: fix.data.a_ameliorer?.length ? fix.data.a_ameliorer : ia.a_ameliorer,
      };
    }
    console.log("cv_accents_fix", p1, fix.ok ? p2 : fix.error);
  }

  const checks = controles(rawCv, ia, contact);
  const note = checks.reduce((s, c) => s + c.points, 0);

  if (!ia) {
    return json(
      200,
      {
        ok: true,
        ia: false,
        contact: { ...contact, name },
        skills: base.skills,
        skills_by_category: base.skills_by_category,
        sections: base.sections,
        stats: base.stats,
        truncated: base.truncated,
        analysis: { version: 2, ia: false, note, controles: checks },
        match: { keyword_score: null },
      },
      headers,
    );
  }

  const tech = strList(ia.competences_techniques, 15);
  const tools = strList(ia.outils, 12);
  const soft = strList(ia.competences_humaines, 6);
  const langs = (Array.isArray(ia.langues) ? ia.langues : [])
    .map((l) => ({ langue: cleanAiText(l?.langue), niveau: l?.niveau ? cleanAiText(l.niveau) : null }))
    .filter((l) => l.langue)
    .slice(0, 8);
  const experiences = (Array.isArray(ia.experiences) ? ia.experiences : [])
    .map((e) => ({
      poste: cleanAiText(e?.poste),
      employeur: e?.employeur ? cleanAiText(e.employeur) : null,
      lieu: e?.lieu ? cleanAiText(e.lieu) : null,
      debut: e?.debut ? cleanAiText(e.debut) : null,
      fin: e?.fin ? cleanAiText(e.fin) : null,
      realisations: strList(e?.realisations, 4, 260),
    }))
    .filter((e) => e.poste)
    .slice(0, 10);
  const formations = (Array.isArray(ia.formations) ? ia.formations : [])
    .map((f) => ({
      diplome: cleanAiText(f?.diplome),
      etablissement: f?.etablissement ? cleanAiText(f.etablissement) : null,
      fin: f?.fin ? cleanAiText(f.fin) : null,
    }))
    .filter((f) => f.diplome)
    .slice(0, 6);
  const years =
    typeof ia.annees_experience === "number" && ia.annees_experience >= 0 && ia.annees_experience < 60
      ? Math.round(ia.annees_experience)
      : null;

  const analysis = {
    version: 2,
    ia: true,
    modele: ai.ok ? ai.model : IA_MODEL,
    duree_ms: ai.ok ? ai.ms : null,
    langue_cv: ia.langue_cv ?? null,
    titre: ia.titre ? (ia.langue_cv === "fr" ? accentsFr(cleanAiText(ia.titre)) : cleanAiText(ia.titre)) : null,
    resume: ia.resume ? (ia.langue_cv === "fr" ? accentsFr(cleanAiText(ia.resume)) : cleanAiText(ia.resume)) : null,
    localisation: ia.localisation ? cleanAiText(ia.localisation) : null,
    niveau: ia.niveau ?? null,
    annees_experience: years,
    experiences,
    formations,
    langues: langs,
    points_forts: strList(ia.points_forts, 4, 300).map(accentsFr),
    a_ameliorer: (Array.isArray(ia.a_ameliorer) ? ia.a_ameliorer : [])
      .map((a) => ({ point: accentsFr(cleanAiText(a?.point)), conseil: accentsFr(cleanAiText(a?.conseil)) }))
      .filter((a) => a.point && a.conseil)
      .slice(0, 5),
    note,
    controles: checks,
  };

  return json(
    200,
    {
      ok: true,
      ia: true,
      contact: { ...contact, name },
      headline: analysis.titre,
      location: analysis.localisation,
      experience_years_min: years,
      experience_years_max: years,
      skills: [...tech, ...tools],
      skills_by_category: { hard: tech, tools, soft, languages: langs.map((l) => l.langue), other: [] },
      sections: base.sections,
      stats: base.stats,
      truncated: base.truncated,
      analysis,
      match: { keyword_score: null },
    },
    headers,
  );
});
