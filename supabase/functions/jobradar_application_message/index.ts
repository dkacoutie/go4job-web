// Candidature prête : message rédigé par l'IA (Google Gemini) à partir de
// l'offre complète et du CV du candidat, comme le ferait un recruteur ou un
// coach expérimenté. Le candidat relit et envoie lui-même : JobRadar n'envoie
// jamais de mail.
//
// Ce que fait la fonction :
// - lit l'offre ; si la base n'a qu'un extrait (Adzuna, flux RSS), lit le texte
//   complet sur la page d'origine ;
// - lit le CV actif du candidat (texte et analyse), coordonnées retirées avant
//   l'envoi à l'IA ;
// - demande l'objet, le message, la relance et la liste « ce que demande
//   l'offre / ce que montre ton CV », dans la langue de l'offre ;
// - ajoute la signature (nom, téléphone, e-mail) après coup, sans passer par l'IA.
//
// Appel : { id } pour un premier texte, { id, regenerate: true } pour refaire
// le texte (par exemple après l'ajout du CV). La réponse arrive tout de suite
// ({ status: "pending" }) et l'IA travaille en arrière-plan : le site relit la
// candidature toutes les quelques secondes jusqu'au nouveau texte. Pendant le
// travail, match_notes.en_cours porte l'heure de début ; en cas d'échec,
// match_notes.echec porte la raison. Sans GEMINI_API_KEY : 503, le brouillon
// écrit par la base reste en place.

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  anonymiseCv,
  cleanAiText,
  fetchFullJobText,
  geminiJson,
  htmlToText,
  nameFromCv,
  S,
} from "../_shared/jobradarIa.ts";

const SCHEMA = S.obj({
  langue: S.str(),
  paragraphes: S.list(S.str()),
  relance: S.list(S.str()),
  exigences: S.list(S.obj({ exigence: S.str(), preuve: S.str(true) })),
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

type IaMessage = {
  langue?: string;
  paragraphes?: string[];
  relance?: string[] | string;
  exigences?: Array<{ exigence?: string; preuve?: string | null }>;
  // anciens noms, gardés si le modèle les renvoie quand même
  message?: string;
};

const SYSTEM = `Tu es un recruteur et coach carrière expérimenté, aux normes internationales. Tu prépares la candidature d'une personne à l'offre fournie. Elle relira et enverra elle-même.

Langue : écris l'objet, le message et la relance dans la langue de l'offre (français, anglais, espagnol, portugais, allemand...). La liste "exigences" est toujours en français.

Règles absolues :
- N'invente rien. Utilise seulement les faits du CV et de l'offre fournis. Aucun chiffre, employeur, diplôme, outil ou qualité qui n'est pas écrit dans le CV.
- Si le CV est absent ou très court, n'affirme aucune expérience : écris un message plus court, centré sur l'offre et l'envie d'en parler.
- Le genre de la personne est inconnu : aucun accord au masculin ou au féminin quand elle parle d'elle, et aucune forme inclusive pour elle (jamais "motivé", "motivé(e)", "ravi(e)", "convaincu(e)", "diplômée", "Forte de"). Reformule : "Votre projet me parle", "J'ai mené...", "Ce serait un plaisir d'échanger avec vous".
- Orthographe et grammaire impeccables : relis chaque phrase avant de répondre.
- Reprends l'intitulé du poste tel qu'il est donné dans "Intitulé" (casse normale), sans "H/F" ni "F/H", avec la forme inclusive de l'offre si elle en a une (ex. "Ingénieur(e)").
- Ne cite jamais le site où l'offre a été trouvée par son nom technique. Tu peux dire "votre annonce".
- Pas de nom, pas de signature, pas de coordonnées, pas de crochets à remplir : la signature est ajoutée après.
- Texte simple : pas de liste à puces, pas de markdown, pas de tiret cadratin, pas d'émoji.

Le message (130 à 200 mots), comme un e-mail de candidature qu'un recruteur lit en entier :
1. Formule d'appel selon l'usage du pays de l'offre ("Madame, Monsieur," en français ; "Dear Hiring Team," en anglais ; le nom du contact si l'offre en donne un).
2. Accroche : le poste précis et ce qui, dans la mission ou l'entreprise décrite par l'offre, motive la candidature. Une idée concrète tirée du texte de l'offre, pas une phrase passe-partout.
3. Deux ou trois preuves : chacune relie une exigence ou une mission précise de l'offre à un fait du CV (résultat chiffré, projet, outil, responsabilité). Une preuve par phrase ou deux.
4. Si c'est utile et écrit dans le CV : disponibilité, durée de stage, langue demandée.
5. Appel à l'action : proposition d'échange, CV joint.
6. Formule de politesse courte et adaptée au pays.

Chaque étape ci-dessus est un paragraphe séparé dans la liste "paragraphes" (4 à 6 éléments : formule d'appel seule, accroche, une ou deux preuves, disponibilité et appel à l'action, formule de politesse).

La relance (60 à 100 mots), à envoyer une semaine après sans réponse : rappelle le poste, redonne en une phrase la preuve la plus forte, demande poliment où en est le recrutement. Même langue que le message, même formule d'appel, pas de signature. Elle aussi en liste de paragraphes.

"exigences" : les 3 à 6 attentes principales de l'offre (diplôme, expérience, compétences, outils, langues), chacune avec la preuve trouvée dans le CV en quelques mots, ou null si le CV ne montre rien.

Réponds uniquement avec ce JSON :
{"langue": "fr", "paragraphes": ["Madame, Monsieur,", "...", "..."], "relance": ["Madame, Monsieur,", "...", "..."], "exigences": [{"exigence": "...", "preuve": "..." ou null}]}`;

const OBJET: Record<string, string> = {
  fr: "Candidature : ",
  en: "Application: ",
  es: "Candidatura: ",
  pt: "Candidatura: ",
  de: "Bewerbung: ",
  it: "Candidatura: ",
  nl: "Sollicitatie: ",
};

function joinParas(v: unknown): string {
  if (Array.isArray(v)) {
    return v
      .map((p) => cleanAiText(p))
      .filter(Boolean)
      .join("\n\n");
  }
  return cleanAiText(v);
}

function sansAccents(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/** Défauts qu'un recruteur relèverait : formes inclusives, accords, longueur, un seul bloc. */
function defauts(message: string, titre: string): string[] {
  const out: string[] = [];
  const titreNorm = sansAccents(titre);
  const inclusives = [...message.matchAll(/[\p{L}]+\((?:e|ne|le|se|euse|rice|ice)\)|[\p{L}]+·e/giu)]
    .map((m) => m[0])
    .filter((w) => !titreNorm.includes(sansAccents(w)));
  if (inclusives.length) out.push(`formes inclusives à reformuler sans accord : ${[...new Set(inclusives)].join(", ")}`);
  const genres = message.match(/(?<![\p{L}])(convaincue?|motivée?|ravie?|diplômée?|passionnée?|heureuse?|intéressée?|forte? de)(?![\p{L}])/giu);
  if (genres) out.push(`mots accordés au masculin ou au féminin : ${[...new Set(genres)].join(", ")}`);
  const mots = (message.match(/\S+/g) ?? []).length;
  if (mots < 110) out.push(`message trop court (${mots} mots, viser 130 à 200)`);
  if (mots > 240) out.push(`message trop long (${mots} mots, viser 130 à 200)`);
  if (message.split(/\n\n/).length < 4) out.push("message en un seul bloc : un paragraphe par étape");
  return out;
}

/** Retire les mentions « H/F », « (F/H) », « H/F/X » reprises d'un intitulé d'annonce. */
function sansHF(s: string): string {
  return s.replace(/\s*\(?\b(?:H\s*\/\s*F|F\s*\/\s*H|M\s*\/\s*F|F\s*\/\s*M|M\s*\/\s*W|W\s*\/\s*M)(?:\s*\/\s*[XD])?\b\)?/gi, "");
}

function stripPlaceholders(s: string): string {
  return sansHF(s)
    .split("\n")
    .filter((l) => !/\[[^\]]{2,40}\]/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });
  if (!Deno.env.get("GEMINI_API_KEY")) return json(503, { error: "AI_NOT_CONFIGURED" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";

  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: userData } = await userClient.auth.getUser();
  const user = userData?.user;
  if (!user?.id) return json(401, { error: "AUTH_REQUIRED" });

  let id: string | undefined;
  let regenerate = false;
  try {
    const b = await req.json();
    id = b?.id;
    regenerate = b?.regenerate === true;
  } catch {
    return json(400, { error: "BAD_REQUEST" });
  }
  if (!id) return json(400, { error: "BAD_REQUEST" });

  const admin = createClient(url, service);
  const { data: app } = await admin
    .from("jobradar_ready_applications")
    .select("id, user_id, job_id, reference, generation_model, status, updated_at, match_notes")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!app) return json(404, { error: "NOT_FOUND" });
  const isDraft = app.generation_model === "modele-redige-v1";
  if (!isDraft && !regenerate) return json(200, { status: "already_done" });
  if (regenerate && app.status !== "ready") return json(409, { error: "ALREADY_SENT" });
  // deno-lint-ignore no-explicit-any
  const enCours = (app.match_notes as any)?.en_cours;
  if (enCours && Date.now() - new Date(enCours).getTime() < 150000) return json(202, { status: "pending" });
  if (regenerate && !isDraft && Date.now() - new Date(app.updated_at).getTime() < 15000) {
    return json(429, { error: "TOO_SOON" });
  }
  const startedAt = new Date().toISOString();
  await admin
    .from("jobradar_ready_applications")
    .update({ match_notes: { ...((app.match_notes as Record<string, unknown>) ?? {}), en_cours: startedAt, echec: null } })
    .eq("id", app.id);

  const work = rediger(admin, user, app, startedAt).catch(async (e) => {
    console.error("message_ia_crash", String(e));
    await marquerEchec(admin, app, "AI_ERROR");
    return { ok: false as const, error: "AI_ERROR" };
  });
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) {
    rt.waitUntil(work);
    return json(202, { status: "pending" });
  }
  const r = await work;
  return r.ok ? json(200, { status: "ok", application: r.application }) : json(502, { error: r.error });
});

// deno-lint-ignore no-explicit-any
type Admin = any;
// deno-lint-ignore no-explicit-any
type App = any;

async function marquerEchec(admin: Admin, app: App, error: string) {
  await admin
    .from("jobradar_ready_applications")
    .update({ match_notes: { ...((app.match_notes as Record<string, unknown>) ?? {}), en_cours: null, echec: error } })
    .eq("id", app.id);
}

async function rediger(
  admin: Admin,
  // deno-lint-ignore no-explicit-any
  user: any,
  app: App,
  startedAt: string,
): Promise<{ ok: true; application: unknown } | { ok: false; error: string }> {

  const [{ data: job }, { data: prof }, { data: cvRow }] = await Promise.all([
    admin
      .from("jobs")
      .select(
        "title, company_name, location, country, contract_type, description_text, description_html, official_desc, ai_description, apply_url, source_url, required_skills, experience_years_min, degree_required",
      )
      .eq("id", app.job_id)
      .maybeSingle(),
    admin.from("profiles").select("full_name, phone, email, headline, cv_skills, skills").eq("user_id", user.id).maybeSingle(),
    admin
      .from("user_cvs")
      .select("cv_text, cv_json, contact")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle(),
  ]);
  if (!job) {
    await marquerEchec(admin, app, "JOB_NOT_FOUND");
    return { ok: false, error: "JOB_NOT_FOUND" };
  }

  // Texte de l'offre : le plus complet possible.
  let description = [job.description_text, job.official_desc, job.description_html ? htmlToText(job.description_html) : ""]
    .map((t) => String(t ?? "").trim())
    .sort((a, b) => b.length - a.length)[0];
  let descriptionSource = "base";
  let fetchMs = 0;
  if (description.length < 1200) {
    const tf = Date.now();
    const full = await fetchFullJobText(job.apply_url ?? job.source_url, description.length + 300);
    if (full) {
      description = full;
      descriptionSource = "page_origine";
    }
    fetchMs = Date.now() - tf;
  }
  if (description.length < 300 && job.ai_description) description = `${description}\n${job.ai_description}`;
  description = description.replace(/\s+\n/g, "\n").slice(0, 8000);

  // CV : texte complet si possible, sinon l'analyse, sinon les compétences du profil.
  const cvText = String(cvRow?.cv_text ?? "").trim();
  // deno-lint-ignore no-explicit-any
  const analysis: any = (cvRow?.cv_json as any)?.analysis ?? null;
  let cvForAi = "";
  if (cvText.length >= 200) {
    cvForAi = anonymiseCv(cvText).slice(0, 7000);
  } else if (analysis?.ia) {
    cvForAi = JSON.stringify({
      titre: analysis.titre,
      experiences: analysis.experiences,
      formations: analysis.formations,
      langues: analysis.langues,
    }).slice(0, 7000);
  } else {
    const skills = (prof?.cv_skills?.length ? prof.cv_skills : prof?.skills ?? []).slice(0, 15);
    if (prof?.headline || skills.length) {
      cvForAi = `Titre : ${prof?.headline ?? "non précisé"}\nCompétences : ${skills.join(", ")}`;
    }
  }

  // Intitulé propre (casse normale, sans « H/F ») : c'est lui que l'IA reprend.
  const titre = String(job.title ?? "");
  const { data: titrePropre } = await admin.rpc("jobradar_titre_propre", { p_title: titre });
  const intitule = String(titrePropre ?? titre).trim() || titre;

  const offre = [
    `Intitulé : ${intitule}`,
    `Entreprise : ${job.company_name ?? "non précisée"}`,
    `Lieu : ${[job.location, job.country].filter(Boolean).join(", ") || "non précisé"}`,
    job.contract_type ? `Contrat : ${job.contract_type}` : "",
    app.reference ? `Référence : ${app.reference}` : "",
    job.degree_required ? `Diplôme demandé : ${job.degree_required}` : "",
    job.experience_years_min ? `Expérience demandée : ${job.experience_years_min} an(s) minimum` : "",
    job.required_skills?.length ? `Compétences demandées : ${job.required_skills.slice(0, 15).join(", ")}` : "",
    `Texte de l'offre :\n${description || "(texte non disponible)"}`,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = `OFFRE\n${offre}\n\nCV DU CANDIDAT (coordonnées retirées)\n${cvForAi || "(aucun CV fourni)"}`;

  const ai = await geminiJson<IaMessage>(SYSTEM, prompt, {
    maxTokens: 2000,
    temperature: 0.5,
    timeoutMs: 70000,
    fallbackTimeoutMs: 50000,
    schema: SCHEMA,
  });
  if (!ai.ok) {
    console.error("message_ia_echec", ai.error);
    await marquerEchec(admin, app, ai.error);
    return { ok: false, error: ai.error };
  }

  let res = ai;
  let message = stripPlaceholders(joinParas(ai.data.paragraphes ?? ai.data.message));
  let problemes = defauts(message, titre);
  if (problemes.length) {
    // Un seul second jet, avec les défauts nommés : on garde le meilleur des deux.
    const retry = await geminiJson<IaMessage>(
      SYSTEM,
      `${prompt}\n\nTon premier jet avait ces défauts, corrige-les tous : ${problemes.join(" ; ")}.\nPremier jet :\n${message}`,
      { maxTokens: 2000, temperature: 0.3, timeoutMs: 50000, fallbackTimeoutMs: 40000, schema: SCHEMA },
    );
    if (retry.ok) {
      const m2 = stripPlaceholders(joinParas(retry.data.paragraphes ?? retry.data.message));
      const p2 = defauts(m2, titre);
      if (m2.length >= 200 && p2.length < problemes.length) {
        res = retry;
        message = m2;
        problemes = p2;
      }
    }
  }
  const relance = stripPlaceholders(joinParas(res.data.relance));
  if (message.length < 200) {
    await marquerEchec(admin, app, "AI_EMPTY");
    return { ok: false, error: "AI_EMPTY" };
  }
  const langue = String(res.data.langue ?? "fr").slice(0, 2).toLowerCase();
  const objet = `${OBJET[langue] ?? OBJET.fr}${intitule}${app.reference ? ` (réf. ${app.reference})` : ""}`.slice(0, 180);

  // Signature ajoutée ici, jamais envoyée à l'IA.
  // deno-lint-ignore no-explicit-any
  const contact: any = cvRow?.contact ?? {};
  const fullName = String(prof?.full_name ?? "").trim() || String(contact?.name ?? "").trim() || nameFromCv(cvText) || "";
  const phone = String(prof?.phone ?? "").trim() || String(contact?.phone ?? "").trim();
  const email = String(prof?.email ?? "").trim() || String(contact?.email ?? "").trim() || String(user.email ?? "").trim();
  const signature = [fullName, phone, email].filter(Boolean).join("\n");
  const withSignature = (t: string) => (signature ? `${t}\n\n${signature}` : t);

  const exigences = (Array.isArray(res.data.exigences) ? res.data.exigences : [])
    .map((e) => ({
      exigence: cleanAiText(e?.exigence).slice(0, 140),
      preuve: e?.preuve ? cleanAiText(e.preuve).slice(0, 200) : null,
    }))
    .filter((e) => e.exigence)
    .slice(0, 6);

  const update: Record<string, unknown> = {
    body: withSignature(message),
    generation_model: `gemini-v2:${res.model}`,
    updated_at: new Date().toISOString(),
    match_notes: {
      version: 2,
      langue,
      defauts_restants: problemes,
      exigences,
      cv_utilise: Boolean(cvForAi),
      texte_offre: descriptionSource,
      duree_ms: res.ms,
      en_cours: null,
      echec: null,
      commence: startedAt,
    },
  };
  update.subject = objet;
  if (relance.length >= 80) update.followup_body = withSignature(relance);

  const { data: updated, error } = await admin
    .from("jobradar_ready_applications")
    .update(update)
    .eq("id", app.id)
    .eq("user_id", user.id)
    .select("*")
    .single();
  if (error) {
    console.error("message_save_failed", error.message);
    await marquerEchec(admin, app, "SAVE_FAILED");
    return { ok: false, error: "SAVE_FAILED" };
  }
  console.log(
    "message_ia_ok",
    JSON.stringify({ ms: res.ms, model: res.model, second_jet: res !== ai, defauts: problemes.length, offre: descriptionSource, desc_len: description.length, cv: Boolean(cvForAi), fetch_ms: fetchMs }),
  );
  return { ok: true, application: updated };
}
