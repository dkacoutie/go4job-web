// Rapprochement offre / profil JobRadar (19/12/2026).
//
// Une seule règle pour toutes les alertes, actuelles et futures :
//   1. FILTRES DURS (une offre qui en rate un n'est jamais envoyée) :
//      - le métier demandé est dans l'INTITULÉ de l'offre (avec ses synonymes,
//        féminin/masculin, singulier/pluriel, français/anglais) ;
//      - le pays demandé (ou, à défaut, le pays du profil) ;
//      - le type de contrat quand la personne en a choisi un ;
//      - le niveau (pas de « Senior/Directeur » pour un débutant, pas de stage
//        pour un profil confirmé) ;
//      - les mots exclus de l'alerte (dans l'intitulé) ;
//      - les offres déjà refusées (« Pas pour moi ») et leurs copies.
//   2. CLASSEMENT des offres restantes : précision du métier dans l'intitulé,
//      domaine demandé (ex. « finance »), compétences, fraîcheur.
//   3. NETTOYAGE : une seule copie d'une même offre, 2 offres maximum par
//      employeur.
// Inspiré de France Travail (intitulé exact d'abord, puis intitulés du même
// métier) et de Welcome to the Jungle (contrat, niveau, lieu = filtres durs ;
// l'intitulé = premier critère de classement).
//
// Module sans dépendance : utilisable par l'e-mail, WhatsApp et les tests.

export type RapJob = {
  id: string;
  title?: string | null;
  company_name?: string | null;
  location?: string | null;
  country?: string | null;
  remote_type?: string | null;
  contract_type?: string | null;
  description_text?: string | null;
  official_desc?: string | null;
  tags?: string[] | string | null;
  job_skills?: string[] | null;
  required_skills?: string[] | null;
  optional_skills?: string[] | null;
};

export type RapAlert = {
  id?: string;
  name?: string | null;
  keywords?: string[] | null;
  country?: string | null;
  countries?: string[] | null;
  search_query?: string | null;
  employment_types?: string[] | null;
  work_modes?: string[] | null;
  skills_keywords?: string[] | null;
  excluded_keywords?: string[] | null;
  is_active?: boolean | null;
};

export type RapProfile = {
  location?: string | null;
  skills?: string[] | null;
  jobradar_onboarding?: Record<string, unknown> | null;
};

export type Intent = {
  label: string;
  heads: string[][]; // variantes du métier (jetons racinisés), une suffit
  qualifiers: string[]; // domaine exigé (titre ou description)
  boosts: string[]; // compétences / mots utiles pour classer
  excluded: string[][]; // mots exclus (jetons racinisés)
  countries: Set<string> | null; // null = tous pays
  allowRemote: boolean;
  remoteOnly: boolean;
  contracts: Set<string> | null; // null = tous contrats
  level: "starter" | "junior" | "intermediate" | "senior" | "executive" | null;
  sauf?: string[]; // mots d'intitulé écartés pour ce métier
  texteMetier?: string; // le métier tel qu'écrit, pour le référentiel des métiers
  dico?: boolean; // métier reconnu par la liste METIERS ci-dessous
  ouvert?: boolean; // « Tout types », « Tous les métiers » : toutes les offres du pays et du contrat choisis
  appris?: { mots: Set<string>; pays: Set<string>; pasSenior: boolean; pasStage: boolean }; // appris des « Pas pour moi »
};

export type RapMatch = {
  ok: boolean;
  score: number;
  reasons: string[];
  reject?: string;
  intent?: string;
};

// ---------------------------------------------------------------- texte

export function norm(input: unknown): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, " ")
    .replace(/\b[hfx]\s*\/\s*[hfx](\s*\/\s*[hfx])?\b/g, " ")
    .replace(/[^a-z0-9+#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set([
  "de", "du", "des", "la", "le", "les", "l", "d", "en", "et", "a", "au", "aux", "pour", "par",
  "sur", "dans", "un", "une", "the", "of", "and", "for", "in", "to", "at", "with", "avec",
  "h", "f", "x", "hf", "fh", "m", "w", "e", "er", "ere", "ne", "option", "ou", "or",
]);

// Mots de niveau : jamais comptés comme métier.
const LEVEL_WORDS = new Set([
  "junior", "jr", "senior", "sr", "confirme", "experimente", "debutant", "entry", "level",
  "associate", "starter", "intermediate", "expert", "premier", "first", "mid",
].map((w) => stem(w)));

// Mots qui ne disent rien du métier.
const GENERIC_WORDS = new Set([
  "job", "jobs", "emploi", "offre", "offres", "opportunite", "opportunity", "opportunities",
  "alerte", "poste", "mission", "travail", "work", "recrutement", "cdi", "cdd", "stage",
  "interim", "alternance", "teletravail", "remote", "hybride", "hybrid", "tous", "toutes",
  "contrats", "modes", "pays", "freelance", "freelances", "independant", "independante",
].map((w) => stem(w)));

// Mots faibles : utiles dans un métier à plusieurs mots, jamais seuls.
const WEAK_WORDS = new Set([
  "chef", "responsable", "manager", "directeur", "coordinateur", "superviseur", "assistant",
  "charge", "agent", "technicien", "conseiller", "projet", "equipe", "service", "gestion",
  "suivi", "support", "pilotage", "conducteur", "officer", "specialist", "specialiste",
  "consultant", "employe", "operateur", "gestionnaire", "analyst", "analyste", "ingenieur",
  "collaborateur", "aide", "attache", "hote", "hotesse", "equipier",
].map((w) => stem(w)));

export function stem(word: string): string {
  let w = word;
  if (w.length > 3 && /[sx]$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  const rules: Array<[RegExp, string]> = [
    [/euse$/, "eur"], [/trice$/, "teur"], [/rice$/, "eur"], [/iere$/, "ier"], [/ere$/, "er"],
    [/ienne$/, "ien"], [/elle$/, "el"], [/ive$/, "if"], [/ee$/, "e"],
  ];
  for (const [re, rep] of rules) {
    if (re.test(w) && w.length > 4) {
      w = w.replace(re, rep);
      break;
    }
  }
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

export function tokens(text: unknown): string[] {
  return norm(text).split(" ").filter((t) => t && !STOP.has(t)).map(stem);
}

function tokenSet(text: unknown): Set<string> {
  return new Set(tokens(text));
}

function phraseTokens(phrase: string): string[] {
  return tokens(phrase).filter((t) => !LEVEL_WORDS.has(t) && !GENERIC_WORDS.has(t));
}

// Le métier doit apparaître dans l'ordre, avec au plus un mot entre deux mots
// (« Chef de projet SI » oui, « Manager Oume Project » non).
function phraseIn(needles: string[], hay: string[]): boolean {
  if (needles.length === 0) return false;
  if (needles.length === 1) return hay.includes(needles[0]);
  for (let start = 0; start < hay.length; start++) {
    if (hay[start] !== needles[0]) continue;
    let pos = start;
    let ok = true;
    for (let k = 1; k < needles.length; k++) {
      const next = hay.indexOf(needles[k], pos + 1);
      // Deux mots : côte à côte (« Responsable technique projets » n'est pas « responsable de projet »).
      // Trois mots ou plus : un mot au plus entre deux mots.
      const maxGap = needles.length === 2 ? 1 : 2;
      if (next === -1 || next - pos > maxGap) { ok = false; break; }
      pos = next;
    }
    if (ok) return true;
  }
  return false;
}

function allIn(needles: string[], hay: Set<string>): boolean {
  return needles.length > 0 && needles.every((t) => hay.has(t));
}

// Domaines : formes proches acceptées (ex. « bilingue » = anglais courant).
const QUALIFIER_SYNONYMS: Record<string, string[]> = {
  bilingu: ["anglai", "english", "bilingual"],
  financ: ["financier", "financial", "fintech"],
  batiment: ["btp", "construction"],
};

function qualifierIn(q: string, hay: Set<string>): boolean {
  return prefixIn(q, hay) || (QUALIFIER_SYNONYMS[q] ?? []).some((alt) => prefixIn(alt, hay));
}

function prefixIn(needle: string, hay: Set<string>): boolean {
  if (hay.has(needle)) return true;
  if (needle.length < 5) return false;
  for (const t of hay) if (t.startsWith(needle) || (t.length >= 5 && needle.startsWith(t))) return true;
  return false;
}

// ---------------------------------------------------------------- métiers
// Variantes d'un même métier (comme les appellations d'un code ROME).
// Écrire chaque forme une fois, avec ses accents : la comparaison les retire.
// Ajouter une ligne suffit pour qu'un nouveau métier soit bien reconnu.
const METIERS: string[][] = [
  ["chef de projet", "chef de projets", "project manager", "gestionnaire de projet", "responsable de projet", "pmo", "program manager", "directeur de projet", "cheffe de projet"],
  ["comptable", "accountant", "comptabilité", "accounting", "aide comptable", "assistant comptable", "collaborateur comptable", "chef comptable"],
  ["analyste financier", "financial analyst", "analyste finance", "analyste crédit", "contrôleur de gestion"],
  ["data analyst", "analyste de données", "analyste data", "data analyste", "business intelligence", "bi analyst"],
  ["développeur", "developer", "développeuse", "software engineer", "ingénieur logiciel", "programmeur"],
  ["développeur web", "web developer", "développeur front", "développeur frontend", "développeur full stack", "développeur fullstack", "intégrateur web", "frontend developer", "full stack developer"],
  ["infirmier", "nurse", "ide", "infirmière"],
  ["chauffeur", "driver", "conducteur", "chauffeur livreur"],
  ["poids lourd", "chauffeur pl", "conducteur pl", "spl", "poids lourds", "chauffeur spl", "chauffeur poids lourd", "conducteur poids lourd", "chauffeur routier", "conducteur routier"],
  ["livreur", "coursier", "delivery driver", "chauffeur livreur", "livreur médical"],
  ["facteur", "postier", "agent de distribution", "distributeur de courrier"],
  ["caissier", "caissière", "cashier", "hôte de caisse", "hôtesse de caisse", "employé de caisse"],
  ["vendeur", "vendeuse", "sales associate", "conseiller de vente", "vendeur conseil", "employé de vente"],
  ["commercial", "sales", "business developer", "account executive", "attaché commercial", "technico commercial", "chargé d affaires", "ingénieur commercial", "business development"],
  ["achat", "acheteur", "acheteuse", "approvisionnement", "purchasing", "procurement", "buyer", "approvisionneur"],
  ["marketing", "marketeur", "growth", "chargé de marketing", "marketing manager", "chef de produit marketing"],
  ["communication", "chargé de communication", "communication officer", "communications", "responsable communication", "chargé de communication digitale"],
  ["réseaux sociaux", "community manager", "social media", "social media manager", "gestionnaire de communauté", "community management"],
  ["copywriter", "copywriting", "rédacteur", "rédactrice", "concepteur rédacteur", "content writer", "rédacteur web"],
  ["relation client", "service client", "conseiller clientèle", "customer service", "chargé de clientèle", "téléconseiller", "customer success", "customer support", "relation clients", "gestionnaire relation client", "chargé de relation client"],
  ["assistant de direction", "assistante de direction", "executive assistant", "office manager", "secrétaire de direction", "assistant exécutif"],
  ["assistant administratif", "assistante administrative", "administrative assistant", "secrétaire", "agent administratif", "employé administratif"],
  ["assistant virtuel", "virtual assistant", "assistant administratif à distance", "télésecrétaire"],
  ["électricité", "électricien", "electrician", "électrotechnicien", "électrotechnique", "technicien électrique", "électromécanicien"],
  ["électrotechnique", "électrotechnicien", "électricien", "électromécanicien", "électrotechnique"],
  ["génie civil", "civil engineer", "ingénieur génie civil", "technicien génie civil", "ingénieur btp", "technicien bâtiment", "conducteur de travaux"],
  ["ingénieur des mines", "mining engineer", "ingénieur minier", "géologue", "ingénieur géologue", "ingénieur mines"],
  ["préparateur en pharmacie", "préparatrice en pharmacie", "pharmacy technician", "préparateur pharmacie"],
  ["employé polyvalent", "employée polyvalente", "équipier polyvalent", "agent polyvalent", "équipier", "employé libre service"],
  ["immobilier", "agent immobilier", "négociateur immobilier", "conseiller immobilier", "real estate"],
  ["conseiller en insertion professionnelle", "conseiller insertion", "chargé d insertion", "conseiller emploi", "chargé d accompagnement emploi", "job coach"],
  ["gérant de boutique", "responsable de boutique", "store manager", "responsable de magasin", "gérant de magasin", "directeur de magasin", "gérante boutique", "gérant boutique"],
  ["ressources humaines", "rh", "human resources", "hr", "chargé rh", "gestionnaire rh", "responsable rh"],
  ["logisticien", "logistique", "supply chain", "agent logistique", "gestionnaire logistique"],
  ["juriste", "legal counsel", "legal officer", "juriste d entreprise"],
  ["auditeur", "auditor", "audit", "auditeur financier", "auditeur interne"],
  ["secrétaire", "secretary", "secrétaire médicale", "assistante médicale"],
  ["enseignant", "professeur", "teacher", "formateur", "instituteur"],
  ["médecin", "doctor", "physician", "médecin généraliste"],
  ["aide soignant", "aide soignante", "nursing assistant", "auxiliaire de vie"],
];

// Intitulés écartés pour un métier (ex. un chauffeur poids lourd ne veut pas
// d'offres de mécanicien poids lourd).
const METIER_SAUF: Record<string, string[]> = {
  "poids lourd": ["mécanicien", "mécanique", "technicien", "pneumatique", "carrossier", "atelier", "électricien", "commercial", "vendeur"],
  "chauffeur": ["mécanicien", "technicien", "carrossier"],
  "livreur": ["mécanicien", "technicien"],
};

type Metier = { variants: string[][]; sauf: string[] };
const METIER_INDEX: Metier[] = METIERS.map((list) => ({
  sauf: (METIER_SAUF[list[0]] ?? []).flatMap((w) => tokens(w)),
  variants: Array.from(new Map(list.map((v) => {
    const t = tokens(v);
    return [t.join(" "), t] as [string, string[]];
  })).values()).filter((t) => t.length > 0),
}));

function findMetier(core: string[]): { heads: string[][]; used: Set<string>; sauf: string[] } | null {
  let best: { heads: string[][]; used: Set<string>; size: number; sauf: string[] } | null = null;
  for (const m of METIER_INDEX) {
    for (const v of m.variants) {
      if (v.every((t) => core.includes(t)) && (!best || v.length > best.size)) {
        best = { heads: m.variants, used: new Set(v), size: v.length, sauf: m.sauf };
      }
    }
  }
  return best ? { heads: best.heads, used: best.used, sauf: best.sauf.filter((t) => !core.includes(t)) } : null;
}

// ---------------------------------------------------------------- fautes de frappe

// Saisie approximative (26/12/2026) : « Assitant » ne trouvait aucune offre.
// Un mot du métier absent du vocabulaire connu est remplacé par le mot connu
// le plus proche, à une lettre près (lettre en trop, en moins, changée ou
// inversée), s'il garde la même première et la même dernière lettre et s'il
// n'y a qu'un seul candidat. « acteur » ne devient donc jamais « facteur ».
// Un mot bien écrit ne change jamais. Vaut pour toutes les alertes, tous pays.
const VOCAB = new Map<string, string>();
for (const list of METIERS) {
  for (const v of list) {
    for (const w of norm(v).split(" ")) {
      if (!w || STOP.has(w)) continue;
      const st = stem(w);
      if (!VOCAB.has(st)) VOCAB.set(st, w);
    }
  }
}
for (const st of WEAK_WORDS) if (!VOCAB.has(st)) VOCAB.set(st, st);

function uneLettrePres(a: string, b: string): boolean {
  if (a === b) return false;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    const diff: number[] = [];
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 1) return true;
    // deux lettres inversées (« asistnat »)
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  const [court, long] = la < lb ? [a, b] : [b, a];
  let i = 0;
  while (i < court.length && court[i] === long[i]) i++;
  return court.slice(i) === long.slice(i + 1);
}

export function corrigerJeton(t: string): string {
  if (t.length < 6 || /[0-9]/.test(t) || VOCAB.has(t) || LEVEL_WORDS.has(t) || GENERIC_WORDS.has(t)) return t;
  // Début de mot tapé deux fois (« ImmImmobilier »).
  for (const v of VOCAB.keys()) {
    const debut = t.length - v.length;
    if (v.length >= 6 && debut > 0 && debut <= 4 && t.endsWith(v) && v.startsWith(t.slice(0, debut))) return v;
  }
  let trouve: string | null = null;
  for (const v of VOCAB.keys()) {
    if (v.length < 5 || v[0] !== t[0] || v[v.length - 1] !== t[t.length - 1]) continue;
    if (!uneLettrePres(t, v)) continue;
    if (trouve && trouve !== v) return t; // deux candidats : on ne devine pas
    trouve = v;
  }
  return trouve ?? t;
}

// Le texte du métier avec les mots corrigés (pour le référentiel des métiers).
function corrigerTexte(texte: string): { texte: string; change: boolean } {
  let change = false;
  const mots = norm(texte).split(" ").filter(Boolean).map((w) => {
    if (STOP.has(w)) return w;
    const st = stem(w);
    const c = corrigerJeton(st);
    if (c === st) return w;
    change = true;
    return VOCAB.get(c) ?? c;
  });
  return { texte: mots.join(" "), change };
}

// « Tout types », « Tous les métiers », « N'importe quel poste », « All jobs » :
// la personne veut toutes les offres de son pays et de son contrat.
const OUVERT_DEBUT = /^(tou[st]e?s?|n importe|importe|peu importe|all|any|every|divers|indifferent)\b/;
const OUVERT_MOTS = new Set([
  "tout", "tous", "toute", "toutes", "type", "types", "genre", "genres", "domaine", "domaines",
  "secteur", "secteurs", "metier", "metiers", "poste", "postes", "emploi", "emplois", "offre", "offres",
  "job", "jobs", "confondu", "confondus", "confondue", "confondues", "n", "importe", "quel", "quelle",
  "peu", "les", "le", "la", "de", "des", "d", "all", "any", "every", "kind", "kinds", "field", "fields",
  "sector", "sectors", "work", "position", "positions", "divers", "diverses", "indifferent", "profil",
  "profils", "opportunite", "opportunites", "travail", "travaux", "categorie", "categories", "et",
]);
export function estSaisieOuverte(texte: string): boolean {
  const n = norm(texte);
  if (!n || !OUVERT_DEBUT.test(n)) return false;
  return n.split(" ").every((w) => OUVERT_MOTS.has(w) || OUVERT_MOTS.has(stem(w)));
}

// ---------------------------------------------------------------- pays

const COUNTRY_NAMES: Record<string, string> = {
  "france": "FR", "cote d ivoire": "CI", "cote divoire": "CI", "ivory coast": "CI", "senegal": "SN",
  "benin": "BJ", "cameroun": "CM", "cameroon": "CM", "togo": "TG", "burkina faso": "BF", "mali": "ML",
  "niger": "NE", "guinee": "GN", "guinea": "GN", "gabon": "GA", "congo": "CG", "rdc": "CD",
  "democratic republic of the congo": "CD", "congo the democratic republic of the": "CD",
  "maroc": "MA", "morocco": "MA", "tunisie": "TN", "tunisia": "TN", "algerie": "DZ", "algeria": "DZ",
  "canada": "CA", "belgique": "BE", "belgium": "BE", "suisse": "CH", "switzerland": "CH",
  "luxembourg": "LU", "united states": "US", "usa": "US", "etats unis": "US", "united kingdom": "GB",
  "royaume uni": "GB", "germany": "DE", "allemagne": "DE", "nigeria": "NG", "ghana": "GH",
  "kenya": "KE", "madagascar": "MG", "mauritanie": "MR", "mauritania": "MR", "tchad": "TD", "chad": "TD",
  "rwanda": "RW", "spain": "ES", "espagne": "ES", "italy": "IT", "italie": "IT", "portugal": "PT",
  "netherlands": "NL", "pays bas": "NL", "south africa": "ZA", "afrique du sud": "ZA", "india": "IN",
  "egypt": "EG", "egypte": "EG", "ethiopia": "ET", "liberia": "LR", "sierra leone": "SL",
  "guinea bissau": "GW", "cabo verde": "CV", "gambia": "GM", "centrafrique": "CF",
  "central african republic": "CF", "djibouti": "DJ", "comoros": "KM", "comores": "KM",
  "haiti": "HT", "reunion": "RE", "martinique": "MQ", "guadeloupe": "GP",
};
const CI_PLACES = ["abidjan", "yopougon", "cocody", "plateau", "bouake", "san pedro", "yamoussoukro", "daloa", "korhogo", "marcory", "treichville", "abobo", "adjame", "koumassi", "bingerville", "riviera", "bongouanou", "man", "gagnoa"];


// 27/12/2026 : lieux tapés à la place du métier (« Abidjan ») ou ajoutés au métier
// (« Comptable à Abidjan »). Un lieu n'est jamais un métier : seul, il donne une
// recherche ouverte dans le pays choisi; à la fin d'un métier, il est retiré.
// Les mots qui sont aussi un métier (« Maçon »/« Mâcon ») restent des métiers.
// Les villes ambiguës (Nice, Tours, Orange, Nancy) ne sont pas dans la liste.
const VILLES = [
  ...CI_PLACES.filter((p) => p !== "man" && p !== "plateau"),
  "abengourou", "bondoukou", "divo", "soubre", "odienne", "seguela", "katiola", "ferkessedougou", "agboville",
  "adzope", "dabou", "grand bassam", "bassam", "aboisso", "sassandra", "issia", "duekoue", "guiglo", "toumodi",
  "dimbokro", "songon", "anyama", "port bouet", "attecoube", "angre", "deux plateaux", "bonoua", "jacqueville", "tiassale",
  "dakar", "thies", "saint louis", "touba", "ziguinchor", "cotonou", "porto novo", "parakou", "abomey calavi", "lome", "kara",
  "ouagadougou", "bobo dioulasso", "bamako", "sikasso", "niamey", "conakry", "libreville", "port gentil",
  "brazzaville", "pointe noire", "kinshasa", "lubumbashi", "goma", "douala", "yaounde", "bafoussam", "garoua",
  "abuja", "lagos", "kano", "ibadan", "port harcourt", "accra", "kumasi", "tema", "nairobi", "mombasa", "kampala",
  "kigali", "addis ababa", "addis abeba", "antananarivo", "nouakchott", "ndjamena", "n djamena", "bangui", "moroni",
  "casablanca", "rabat", "marrakech", "tanger", "fes", "agadir", "tunis", "sfax", "sousse", "alger", "oran",
  "le caire", "cairo", "alexandrie", "johannesburg", "le cap", "cape town", "durban", "pretoria", "dar es salaam",
  "lusaka", "harare", "maputo", "luanda", "freetown", "monrovia", "banjul", "bissau", "praia", "bujumbura",
  "paris", "lyon", "marseille", "toulouse", "lille", "bordeaux", "nantes", "strasbourg", "montpellier", "rennes",
  "grenoble", "rouen", "reims", "le havre", "dijon", "angers", "brest", "limoges", "clermont ferrand", "metz",
  "caen", "orleans", "mulhouse", "perpignan", "besancon", "amiens", "ile de france", "idf",
  "bruxelles", "brussels", "liege", "anvers", "antwerp", "namur", "charleroi", "geneve", "geneva", "lausanne",
  "zurich", "berne", "bern", "bale", "basel", "london", "londres", "manchester", "birmingham", "berlin",
  "munich", "francfort", "frankfurt", "hambourg", "madrid", "barcelone", "barcelona", "lisbonne", "lisbon",
  "rome", "milan", "amsterdam", "rotterdam", "montreal", "quebec", "toronto", "ottawa", "vancouver", "calgary",
  "gatineau", "new york", "washington", "los angeles", "chicago", "houston", "miami", "boston", "san francisco",
  "port au prince", "dubai", "doha", "riyad", "riyadh", "mumbai", "bangalore", "delhi",
  "afrique", "africa", "europe", "afrique de l ouest", "west africa", "amerique", "asie", "asia",
];
const LIEUX: string[][] = Array.from(new Set([...Object.keys(COUNTRY_NAMES), ...VILLES]))
  .map((p) => p.split(" ").filter(Boolean))
  .sort((a, b) => b.length - a.length);
const LIEU_LIENS = new Set(["a", "au", "aux", "en", "et", "dans", "sur", "de", "d", "du", "des", "la", "le", "les", "l",
  "ou", "region", "ville", "commune", "zone", "quartier", "environs", "alentours", "pres", "proche", "partout", "in", "near", "around", "and", "or"]);
const FIN_INCOMPLETE = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "a", "au", "aux", "en", "et", "ou", "of", "in", "the", "and"]);

// Mots de diplôme : jamais un métier (« Bac+2 », « BTS », « Licence »).
const DIPLOMES = /^(bac(\+?\d+)?|bts|dut|but|deug|dts|bep|cap|cqp|licence|license|master|mastere|mba|doctorat|phd|bachelor|maitrise|dea|dess)$/;

function motsNormes(texte: string): Array<{ mot: string; idx: number }> {
  const out: Array<{ mot: string; idx: number }> = [];
  String(texte ?? "").split(/\s+/).forEach((brut, idx) => {
    for (const m of norm(brut).split(" ")) if (m) out.push({ mot: m, idx });
  });
  return out;
}

function lieuEnFin(mots: string[], fin: number): number {
  // Renvoie le début du lieu qui finit à « fin » (exclu), ou -1.
  for (const l of LIEUX) {
    const debut = fin - l.length;
    if (debut < 0) continue;
    let ok = true;
    for (let k = 0; k < l.length; k++) if (mots[debut + k] !== l[k]) { ok = false; break; }
    if (ok) return debut;
  }
  return -1;
}

// « Abidjan » : seul = true. « Comptable à Abidjan » : reste = « Comptable ».
export function analyserLieu(texte: string): { seul: boolean; reste: string | null } {
  const mn = motsNormes(texte);
  const mots = mn.map((m) => m.mot);
  if (!mots.length) return { seul: false, reste: null };
  let fin = mots.length;
  let lieu = false;
  for (;;) {
    while (fin > 0 && LIEU_LIENS.has(mots[fin - 1]) && lieu) fin--;
    const d = lieuEnFin(mots, fin);
    if (d < 0) break;
    // Un mot qui est aussi un métier connu reste un métier.
    if (mots.slice(d, fin).some((w) => VOCAB.has(stem(w)))) break;
    lieu = true;
    fin = d;
  }
  while (fin > 0 && lieu && LIEU_LIENS.has(mots[fin - 1])) fin--;
  if (!lieu) return { seul: false, reste: null };
  if (fin === 0) return { seul: true, reste: null };
  if (FIN_INCOMPLETE.has(mots[fin - 1])) return { seul: false, reste: null };
  const coupe = mn[fin - 1].idx + 1;
  const reste = String(texte).split(/\s+/).slice(0, coupe).join(" ").replace(/[\s,;:\-–—·•|/]+$/, "").trim();
  return { seul: false, reste: reste || null };
}

// Texte sans aucun mot de métier : lieu, contrat, diplôme, niveau, « tout type ».
export function sansMetier(texte: string): boolean {
  const n = norm(texte);
  if (!n) return true;
  if (analyserLieu(texte).seul) return true;
  if (estSaisieOuverte(texte)) return true;
  return n.split(" ").every((w) => !w || STOP.has(w) || LIEU_LIENS.has(w) || DIPLOMES.test(w) ||
    GENERIC_WORDS.has(stem(w)) || LEVEL_WORDS.has(stem(w)) || /^(cdi|cdd|stage|stages|stagiaire|alternance|interim|freelance|teletravail|remote|plein|temps|partiel|full|time|part|\d+)$/.test(w));
}

export type JobGeo = { codes: Set<string>; remote: boolean };

export function jobGeo(job: RapJob): JobGeo {
  const codes = new Set<string>();
  let remote = /remote|teletravail|full remote|anywhere|worldwide/.test(norm(job.remote_type));
  const raw = String(job.country ?? "");
  for (const part of raw.split(/[,;/|]/)) {
    const p = part.trim();
    if (!p) continue;
    if (/^[A-Z]{2}$/.test(p)) { codes.add(p); continue; }
    const n = norm(p);
    if (/^(remote|global|worldwide|anywhere)/.test(n)) { remote = true; continue; }
    if (COUNTRY_NAMES[n]) codes.add(COUNTRY_NAMES[n]);
  }
  const loc = norm(job.location);
  if (/global remote|^remote|worldwide|anywhere/.test(loc)) remote = true;
  if (codes.size === 0 && loc) {
    for (const [name, code] of Object.entries(COUNTRY_NAMES)) {
      if (loc.includes(name)) codes.add(code);
    }
    if (codes.size === 0 && CI_PLACES.some((p) => new RegExp(`\\b${p}\\b`).test(loc))) codes.add("CI");
  }
  return { codes, remote };
}

function countryCode(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  const n = norm(v);
  if (n === "all" || n === "tous les pays") return "ALL";
  if (n === "remote") return "REMOTE";
  return COUNTRY_NAMES[n] ?? null;
}

export function profileCountry(location: string | null | undefined): string | null {
  const loc = String(location ?? "");
  if (!loc.trim()) return null;
  const parts = loc.split("/").map((p) => p.trim()).filter(Boolean);
  for (const p of parts.reverse()) {
    const c = countryCode(p);
    if (c && c !== "ALL" && c !== "REMOTE") return c;
  }
  const geo = jobGeo({ id: "", location: loc });
  return geo.codes.size === 1 ? Array.from(geo.codes)[0] : null;
}

// ---------------------------------------------------------------- contrat & niveau

function contractOf(value: string): string | null {
  const n = norm(value);
  if (!n) return null;
  if (/\bcdi\b|permanent/.test(n)) return "cdi";
  if (/\bcdd\b|fixed term|^contract$|temporary/.test(n)) return "cdd";
  if (/stage|intern|stagiaire/.test(n)) return "stage";
  if (/alternan|apprenti/.test(n)) return "alternance";
  if (/interim/.test(n)) return "interim";
  if (/freelance|consultance|independant|contractor/.test(n)) return "freelance";
  return null;
}

function jobContracts(job: RapJob): Set<string> {
  const t0 = norm(job.title);
  // Un intitulé « Stagiaire … » ou « Alternance … » décide, quel que soit le contrat affiché.
  if (/\b(stage|stagiaire|intern|internship)\b/.test(t0)) return new Set(["stage"]);
  if (/\b(alternance|alternant|apprenti|apprentissage)\b/.test(t0)) return new Set(["alternance"]);
  const out = new Set<string>();
  for (const part of String(job.contract_type ?? "").split(/[,/]/)) {
    const c = contractOf(part);
    if (c) out.add(c);
  }
  const t = norm(job.title);
  if (/\b(stage|stagiaire|intern|internship)\b/.test(t)) out.add("stage");
  if (/\b(alternance|alternant|apprenti|apprentissage)\b/.test(t)) out.add("alternance");
  if (/\binterim\b/.test(t)) out.add("interim");
  if (/\bcdd\b/.test(t)) out.add("cdd");
  if (/\bcdi\b/.test(t)) out.add("cdi");
  if (/\bfreelance\b|independant/.test(t)) out.add("freelance");
  return out;
}

const SENIOR_TITLE = /\b(senior|sr|lead|principal|head|director|directeur|directrice|vp|vice president|chief|cto|cfo|ceo|coo|cco|chef de service|manager senior|staff)\b/;

function levelOf(value: string): Intent["level"] {
  const n = norm(value);
  if (/starter|debutant|entry|premier poste|stagiaire/.test(n)) return "starter";
  if (/junior/.test(n)) return "junior";
  if (/intermediate|confirme|mid/.test(n)) return "intermediate";
  if (/executive|direction generale/.test(n)) return "executive";
  if (/senior|expert/.test(n)) return "senior";
  return null;
}

// ---------------------------------------------------------------- intentions

function clean(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values.map((v) => String(v ?? "").trim()).filter(Boolean);
}

function readOnboarding(profile: RapProfile | null) {
  const raw = profile?.jobradar_onboarding;
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const p = (src.profile && typeof src.profile === "object" ? src.profile : {}) as Record<string, unknown>;
  const pref = (src.preferences && typeof src.preferences === "object" ? src.preferences : {}) as Record<string, unknown>;
  return {
    desiredRole: String(p.desiredRole ?? "").trim(),
    countryCodes: clean(p.countryCodes),
    employmentTypes: clean(p.employmentTypes),
    experienceLevel: String(p.experienceLevel ?? "").trim(),
    workModes: clean(pref.workModes),
    keywords: clean(pref.keywords),
  };
}

function nameSegments(name: string): { core: string; rest: string[] } {
  const parts = name.split(/[·•|]/).map((s) => s.trim()).filter(Boolean);
  const core = (parts.shift() ?? "").replace(/^alerte\s+/i, "").trim();
  return { core, rest: parts };
}

type Built = { heads: string[][]; qualifiers: string[]; contractHint: string | null; sauf?: string[]; texte: string; dico: boolean };

/** Sigle formé des initiales des autres mots (« RRH » dans « Responsable des Ressources Humaines -RRH- ») :
 *  il répète le métier, ce n'est pas un domaine à exiger dans le titre de l'offre. */
function estSigleDuReste(t: string, tokens: string[]) {
  if (t.length < 2 || t.length > 5 || !/^[a-z]+$/.test(t)) return false;
  const initiales = tokens.filter((x) => x !== t).map((x) => x[0]).join("");
  let i = 0;
  for (const ch of initiales) if (ch === t[i]) i++;
  return i === t.length;
}

function buildHeadAndQualifiers(coreText: string, allowWeak = false): Built | null {
  const texteBrut = coreText.replace(/^\s*(stage|stagiaire|alternance|alternant)\s+(en\s+|de\s+|d\s*'\s*)?/i, "").trim();
  const contractHint = /^\s*(stage|stagiaire)\b/i.test(coreText) ? "stage"
    : /^\s*(alternance|alternant)\b/i.test(coreText) ? "alternance" : null;
  const brut0 = phraseTokens(coreText).filter((t) => !DIPLOMES.test(t));
  const brut = brut0.length > 2 ? brut0.filter((t) => !estSigleDuReste(t, brut0)) : brut0;
  if (brut.length === 0) return null;
  // Fautes de frappe : le mot mal écrit est remplacé, et gardé aussi comme
  // variante (une offre au titre mal écrit reste trouvée).
  const core = brut.map(corrigerJeton);
  const corrige = core.some((t, i) => t !== brut[i]);
  const texte = corrige ? corrigerTexte(texteBrut).texte : texteBrut;
  const garderBrut = (heads: string[][]) => corrige && brut.length <= 3 ? [...heads, brut] : heads;
  if (allowWeak && core.length === 1 && WEAK_WORDS.has(core[0])) {
    // « Assistant » seul : le mot doit ouvrir l'intitulé de l'offre.
    return { heads: garderBrut([core]), qualifiers: [], contractHint, texte, dico: false };
  }
  const metier = findMetier(core);
  if (metier) {
    const qualifiers = core.filter((t) => !metier.used.has(t) && !WEAK_WORDS.has(t));
    return { heads: garderBrut(metier.heads), qualifiers, contractHint, sauf: metier.sauf, texte, dico: true };
  }
  // Métier inconnu du dictionnaire : les 2 premiers mots forment le métier,
  // le reste sert de domaine.
  if (core.length <= 2) {
    if (core.length === 1 && WEAK_WORDS.has(core[0])) return null;
    return { heads: garderBrut([core]), qualifiers: [], contractHint, texte, dico: false };
  }
  return { heads: garderBrut([core.slice(0, 2)]), qualifiers: core.slice(2).filter((t) => !WEAK_WORDS.has(t)), contractHint, texte, dico: false };
}

export function buildIntents(profile: RapProfile | null, alerts: RapAlert[]): Intent[] {
  const onb = readOnboarding(profile);
  const homeCountry = profileCountry(profile?.location);
  const onbCountries = onb.countryCodes.map(countryCode).filter(Boolean) as string[];
  const intents: Intent[] = [];

  const geo = (codes: string[], workModes: string[]) => {
    const wantsRemote = workModes.some((m) => /remote|teletravail/.test(norm(m)));
    const list = codes.length ? codes : onbCountries.length ? onbCountries : homeCountry ? [homeCountry] : [];
    if (list.includes("ALL") || list.length === 0) {
      return { countries: null, allowRemote: true, remoteOnly: false };
    }
    const real = list.filter((c) => c !== "REMOTE");
    const remoteChosen = list.includes("REMOTE");
    return {
      countries: real.length ? new Set(real) : null,
      allowRemote: wantsRemote || remoteChosen,
      remoteOnly: remoteChosen && real.length === 0,
    };
  };

  const contractsFrom = (values: string[], hint: string | null) => {
    const set = new Set<string>();
    for (const v of values) {
      const c = contractOf(v === "internship" ? "stage" : v);
      if (c) set.add(c);
    }
    if (hint) set.add(hint);
    return set.size ? set : null;
  };

  const alertIntents: Intent[] = [];
  for (const alert of alerts.filter((a) => a.is_active !== false)) {
    const seg = nameSegments(String(alert.name ?? alert.search_query ?? ""));
    const rest = seg.rest;
    const lieuCore = analyserLieu(seg.core);
    const core = lieuCore.reste ?? seg.core;
    // Alerte qui décrit une façon de travailler (« Télétravail », « Freelance »,
    // « Stage ») et pas un métier : on garde le métier du profil et on applique
    // cette façon de travailler comme filtre.
    const modeWords = norm(core).split(" ").filter(Boolean);
    const MODE = new Set(["teletravail", "remote", "freelance", "freelances", "independant", "stage", "stages", "alternance", "interim", "a", "distance", "en", "full", "100"]);
    const isModeAlert = modeWords.length > 0 && modeWords.every((w) => MODE.has(w));
    const modeContract = isModeAlert ? (/freelance|independant/.test(norm(core)) ? "freelance" : /stage/.test(norm(core)) ? "stage" : /alternance/.test(norm(core)) ? "alternance" : /interim/.test(norm(core)) ? "interim" : null) : null;
    const modeRemote = isModeAlert && /teletravail|remote|distance/.test(norm(core));
    const kw = clean(alert.keywords).map((k) => analyserLieu(k).reste ?? k);
    // « Tout types », « Tous les métiers » : aucune restriction de métier.
    // Un lieu seul (« Abidjan ») ou un diplôme seul (« BTS ») non plus.
    const ouvertBase = !isModeAlert && (estSaisieOuverte(core) || sansMetier(core)) &&
      !kw.some((k) => !sansMetier(k) && phraseTokens(k).length > 0);
    // Lieu ou diplôme seul, avec un métier dans le profil : le métier du profil.
    const roleProfil = onb.desiredRole && !sansMetier(onb.desiredRole) ? (analyserLieu(onb.desiredRole).reste ?? onb.desiredRole) : "";
    const ouvert = ouvertBase && !(roleProfil && !estSaisieOuverte(core));
    const coreSansMetier = sansMetier(core);
    let built = isModeAlert || ouvert || coreSansMetier ? null : buildHeadAndQualifiers(core);
    if (!built && !ouvert) {
      // Nom vide ou générique (« Télétravail », « Freelance ») : essayer les
      // mots-clés à plusieurs mots, puis le métier du profil.
      const phrase = kw.find((k) => phraseTokens(k).length >= 2 && !sansMetier(k)) ?? roleProfil;
      built = phrase ? buildHeadAndQualifiers(phrase) : null;
      // Dernier recours : un mot seul comme « Assistant » ou « Agent » devient le métier.
      if (!built && !isModeAlert && !coreSansMetier) built = buildHeadAndQualifiers(core, true);
      const kw0 = kw.find((k) => !sansMetier(k));
      if (!built && kw0) built = buildHeadAndQualifiers(kw0, true);
    }
    // Contrat, lieu ou diplôme seul, sans métier nulle part : toutes les offres du pays.
    const ouvertFinal = ouvert || (!built && (isModeAlert || coreSansMetier));
    if (ouvertFinal) built = { heads: [], qualifiers: [], contractHint: coreSansMetier ? contractOf(core) : null, texte: "", dico: false };
    if (!built) continue;
    const restText = rest.join(" ");
    const alertCodes = [...clean(alert.countries), String(alert.country ?? "")]
      .map(countryCode).filter(Boolean) as string[];
    const restCodes = rest.map(countryCode).filter((c) => c && c !== "REMOTE") as string[];
    const workModes = [...clean(alert.work_modes), ...onb.workModes, ...(modeRemote ? ["remote"] : [])];
    const g0 = geo(Array.from(new Set([...alertCodes, ...restCodes])), workModes);
    const g = modeRemote ? { countries: null, allowRemote: true, remoteOnly: true } : g0;
    // Sans métier et sans pays choisi : pas d'offres du monde entier au hasard.
    if (ouvertFinal && !ouvert && !g.countries && !g.remoteOnly) continue;
    const restContracts = /tous les contrats/i.test(restText) ? [] : rest;
    const contracts = contractsFrom([...clean(alert.employment_types), ...restContracts, ...(modeContract ? [modeContract] : [])], built.contractHint);
    const boosts = Array.from(new Set([...kw, ...clean(alert.skills_keywords)]
      .flatMap((k) => phraseTokens(k))
      .filter((t) => t.length >= 3 && !WEAK_WORDS.has(t))));
    alertIntents.push({
      label: isModeAlert ? `${core} (${onb.desiredRole || "profil"})` : (coreSansMetier && built.texte ? built.texte : (core || String(alert.name ?? ""))),
      heads: built.heads,
      qualifiers: built.qualifiers,
      boosts,
      excluded: clean(alert.excluded_keywords).map(phraseTokens).filter((t) => t.length > 0),
      ...g,
      contracts,
      level: levelOf(rest.join(" ")) ?? levelOf(onb.experienceLevel),
      sauf: built.sauf ?? [],
      texteMetier: built.texte,
      dico: built.dico,
      ouvert: ouvertFinal,
    });
  }
  intents.push(...alertIntents);

  // Le métier du profil compte aussi, sauf s'il est déjà contenu dans une
  // alerte plus précise (« chef de projet » dans « Chef de projet finance »).
  const roleOuvert = estSaisieOuverte(onb.desiredRole) || (Boolean(onb.desiredRole) && sansMetier(onb.desiredRole));
  const roleTexte = analyserLieu(onb.desiredRole).reste ?? onb.desiredRole;
  const gRole = geo([], onb.workModes);
  if (roleOuvert && !alertIntents.length && (estSaisieOuverte(onb.desiredRole) || gRole.countries)) {
    // Métier du profil « Tout types » et aucune alerte : toutes les offres du pays.
    // Un lieu, un contrat ou un diplôme seul : pareil, seulement si un pays est choisi.
    const g = gRole;
    intents.push({
      label: onb.desiredRole, heads: [], qualifiers: [], boosts: [], excluded: [], ...g,
      contracts: contractsFrom(onb.employmentTypes, null), level: levelOf(onb.experienceLevel),
      sauf: [], texteMetier: "", dico: false, ouvert: true,
    });
  }
  if (onb.desiredRole && !roleOuvert) {
    const roleTokens = phraseTokens(roleTexte);
    const covered = alertIntents.some((i) => i.heads.some((h) => roleTokens.length > 0 && h.every((t) => roleTokens.includes(t))) ||
      roleTokens.every((t) => i.heads.some((h) => h.includes(t))));
    const built = covered ? null : (buildHeadAndQualifiers(roleTexte) ?? buildHeadAndQualifiers(roleTexte, true));
    if (built) {
      const g = geo([], onb.workModes);
      intents.push({
        label: roleTexte,
        heads: built.heads,
        qualifiers: built.qualifiers,
        boosts: Array.from(new Set([...onb.keywords, ...clean(profile?.skills)].flatMap(phraseTokens).filter((t) => t.length >= 3 && !WEAK_WORDS.has(t)))),
        excluded: [],
        ...g,
        contracts: contractsFrom(onb.employmentTypes, built.contractHint),
        level: levelOf(onb.experienceLevel),
        sauf: built.sauf ?? [],
        texteMetier: built.texte,
        dico: built.dico,
      });
    }
  }
  return intents;
}

// ---------------------------------------------------------------- évaluation

function descText(job: RapJob): string {
  return String(job.description_text || job.official_desc || "").slice(0, 4000);
}

export function matchJobIntent(job: RapJob, intent: Intent, nowMs = Date.now(), freshnessMs = 0): RapMatch {
  const reasons: string[] = [];
  const titleArr = tokens(job.title);
  const titleSet = new Set(titleArr);
  const titleNorm = norm(job.title);

  // 1. Métier dans l'intitulé. Un métier d'un seul mot (« communication »,
  // « achat ») doit ouvrir l'intitulé (3 premiers mots utiles) : dans
  // « Assistant RH, développement et communication », le métier est assistant RH.
  const usefulTitle = titleArr.filter((t) => /[a-z]/.test(t) && !GENERIC_WORDS.has(t) && !LEVEL_WORDS.has(t));
  const head = intent.ouvert ? [] as string[] : intent.heads.find((h) => h.length === 1
    ? usefulTitle.slice(0, 3).includes(h[0])
    : phraseIn(h, titleArr));
  if (!head) return { ok: false, score: 0, reasons, reject: "metier_absent_du_titre" };
  if (intent.sauf && intent.sauf.some((t) => titleSet.has(t))) return { ok: false, score: 0, reasons, reject: "autre_metier" };
  const appris = intent.appris;
  if (appris && appris.mots.size && titleArr.some((t) => appris.mots.has(t) && !head.includes(t))) {
    return { ok: false, score: 0, reasons, reject: "appris_pas_pour_moi" };
  }
  // Saisie ouverte : toute offre du pays et du contrat convient, classée après
  // les offres qui citent un vrai métier demandé.
  let score = intent.ouvert ? 40 : 50;
  reasons.push(intent.ouvert ? "toutes_offres" : "metier_dans_titre");
  if (intent.heads[0] && intent.heads[0] === head) score += 5;

  // 2. Mots exclus (intitulé + employeur)
  const exclHay = tokenSet(`${job.title ?? ""} ${job.company_name ?? ""}`);
  if (intent.excluded.some((e) => allIn(e, exclHay))) return { ok: false, score: 0, reasons, reject: "mot_exclu" };

  // 3. Lieu
  const geo = jobGeo(job);
  if (intent.remoteOnly) {
    if (!geo.remote) return { ok: false, score: 0, reasons, reject: "pas_teletravail" };
    score += 5;
  } else if (intent.countries) {
    const inCountry = Array.from(intent.countries).some((c) => geo.codes.has(c));
    if (inCountry) {
      score += 5;
      reasons.push("pays");
    } else if (!(intent.allowRemote && geo.remote && geo.codes.size === 0)) {
      return { ok: false, score: 0, reasons, reject: "hors_pays" };
    } else {
      reasons.push("teletravail");
    }
  }

  if (appris && appris.pays.size && geo.codes.size && Array.from(geo.codes).every((c) => appris.pays.has(c))) {
    return { ok: false, score: 0, reasons, reject: "appris_pays" };
  }

  // 4. Contrat
  const jc = jobContracts(job);
  if (appris?.pasStage && (jc.has("stage") || jc.has("alternance")) && !(intent.contracts && (intent.contracts.has("stage") || intent.contracts.has("alternance")))) {
    return { ok: false, score: 0, reasons, reject: "appris_niveau" };
  }
  if (appris?.pasSenior && SENIOR_TITLE.test(titleNorm)) return { ok: false, score: 0, reasons, reject: "appris_niveau" };
  if (intent.contracts) {
    if (jc.size > 0 && !Array.from(jc).some((c) => intent.contracts!.has(c))) {
      return { ok: false, score: 0, reasons, reject: "contrat" };
    }
    // Qui cherche seulement un stage (ou une alternance) ne reçoit que des stages.
    const onlyTraining = Array.from(intent.contracts).every((c) => c === "stage" || c === "alternance");
    if (onlyTraining && !Array.from(jc).some((c) => intent.contracts!.has(c))) {
      return { ok: false, score: 0, reasons, reject: "contrat" };
    }
    if (jc.size > 0) { score += 5; reasons.push("contrat"); }
  } else if ((jc.has("stage") || jc.has("alternance")) && intent.level && ["intermediate", "senior", "executive"].includes(intent.level)) {
    return { ok: false, score: 0, reasons, reject: "niveau_stage" };
  }

  // 5. Niveau : un débutant ne reçoit ni poste senior ni poste d'encadrement
  // (« Responsable comptable », « Business Development Manager »), sauf si ce mot
  // fait partie du métier demandé (« Community manager », « Chef de projet »).
  if ((intent.level === "starter" || intent.level === "junior") && SENIOR_TITLE.test(titleNorm)) {
    return { ok: false, score: 0, reasons, reject: "niveau_trop_haut" };
  }
  if (intent.level === "starter" || intent.level === "junior") {
    const encadrement = ["responsabl", "manager", "chef", "head", "superviseur"].map(stem);
    if (titleArr.some((t) => encadrement.includes(t) && !head.includes(t))) {
      return { ok: false, score: 0, reasons, reject: "niveau_trop_haut" };
    }
  }

  // 6. Domaine demandé (ex. « finance » dans « Chef de projet finance »)
  //    Un seul mot de domaine : il est exigé. Plusieurs (« Chauffeur véhicules légers et 4x4 ») : la personne
  //    décrit son métier en détail, les offres reprennent rarement tous ces mots ; un seul suffit (28/12/2026).
  if (intent.qualifiers.length) {
    const tous = intent.qualifiers.length === 1;
    const trouve = (hay: Set<string>) => tous
      ? intent.qualifiers.every((q) => qualifierIn(q, hay))
      : intent.qualifiers.some((q) => qualifierIn(q, hay));
    const inTitle = trouve(titleSet);
    if (inTitle) {
      score += 20;
      reasons.push("domaine_dans_titre");
    } else {
      const descSet = tokenSet(`${descText(job)} ${(job.required_skills ?? []).join(" ")} ${(job.job_skills ?? []).join(" ")}`);
      if (trouve(descSet)) {
        score += 8;
        reasons.push("domaine_dans_description");
      } else {
        return { ok: false, score: 0, reasons, reject: "domaine_absent" };
      }
    }
  }

  // 7. Compétences et mots utiles
  const extra = intent.boosts.filter((b) => !head.includes(b));
  const inTitle = extra.filter((b) => titleSet.has(b)).length;
  if (inTitle) { score += Math.min(15, inTitle * 5); reasons.push("competences_titre"); }
  if (extra.length) {
    const descSet = tokenSet(descText(job));
    const inDesc = extra.filter((b) => descSet.has(b)).length;
    if (inDesc) { score += Math.min(8, inDesc * 2); reasons.push("competences_description"); }
  }

  // 8. Fraîcheur
  if (freshnessMs) {
    const days = (nowMs - freshnessMs) / 86_400_000;
    if (days <= 3) score += 10;
    else if (days <= 7) score += 7;
    else if (days <= 21) score += 3;
  }

  return { ok: true, score: Math.min(100, score), reasons, intent: intent.label };
}

export function matchJob(job: RapJob, intents: Intent[], nowMs = Date.now(), freshnessMs = 0): RapMatch {
  let best: RapMatch | null = null;
  let firstReject: string | undefined;
  for (const intent of intents) {
    const m = matchJobIntent(job, intent, nowMs, freshnessMs);
    if (m.ok && (!best || m.score > best.score)) best = m;
    if (!m.ok && !firstReject) firstReject = m.reject;
  }
  return best ?? { ok: false, score: 0, reasons: [], reject: firstReject ?? "aucune_alerte" };
}

// Clé d'une offre pour repérer ses copies (même intitulé, même employeur).
export function duplicateKey(job: { title?: string | null; company_name?: string | null }): string {
  const title = tokens(job.title).filter((t) => !/^\d+$/.test(t)).sort().join(" ");
  return `${title}|${norm(job.company_name)}`;
}

export function titleKey(title: string | null | undefined): string {
  return tokens(title).filter((t) => !/^\d+$/.test(t)).sort().join(" ");
}

// Garde une seule copie de chaque offre et 2 offres maximum par employeur,
// en conservant l'ordre (les meilleures d'abord).
export function dedupeAndDiversify<T extends { title?: string | null; company_name?: string | null }>(
  ranked: T[],
  maxPerCompany = 2,
): { kept: T[]; dropped: number } {
  const seen = new Set<string>();
  const perCompany = new Map<string, number>();
  const kept: T[] = [];
  const keptTitles: Set<string>[] = [];
  let dropped = 0;
  for (const job of ranked) {
    const key = duplicateKey(job);
    const company = norm(job.company_name);
    const count = company ? perCompany.get(company) ?? 0 : 0;
    // Même offre relayée par deux sites (intitulé long presque identique, employeur différent).
    const words = new Set(tokens(job.title).filter((t) => !/^\d+$/.test(t)));
    const sameAd = words.size >= 4 && keptTitles.some((k) => {
      let common = 0;
      for (const w of words) if (k.has(w)) common += 1;
      return common / (words.size + k.size - common) >= 0.8;
    });
    if (seen.has(key) || sameAd || (company && count >= maxPerCompany)) {
      dropped += 1;
      continue;
    }
    seen.add(key);
    keptTitles.push(words);
    if (company) perCompany.set(company, count + 1);
    kept.push(job);
  }
  return { kept, dropped };
}

// Apprendre des « Pas pour moi » d'une personne (comme le pouce vers le bas
// d'Indeed ou « Pas intéressé » de LinkedIn) :
//  - un mot de l'intitulé refusé deux fois (ou une fois avec la raison
//    « pas mon métier ») n'est plus proposé, sauf s'il fait partie du métier demandé ;
//  - « pas le bon pays » écarte ce pays, sauf s'il a été choisi dans l'alerte ;
//  - « pas mon niveau » sur un stage écarte les stages, sur un poste senior
//    (deux fois) écarte les postes seniors.
export type Refus = { title?: string | null; country?: string | null; location?: string | null; reason?: string | null };

export function apprendreDesRefus(intents: Intent[], refus: Refus[]): void {
  if (!refus.length) return;
  const poids = new Map<string, number>();
  const pays = new Set<string>();
  let stage = 0;
  let senior = 0;
  for (const r of refus) {
    const raison = norm(r.reason);
    const t = norm(r.title);
    if (raison === "lieu") {
      for (const c of jobGeo({ id: "", country: r.country, location: r.location }).codes) pays.add(c);
      continue;
    }
    if (raison === "niveau") {
      if (/\b(stage|stagiaire|intern|internship|alternance|alternant)\b/.test(t)) stage += 1;
      if (SENIOR_TITLE.test(t)) senior += 1;
      continue;
    }
    const w = raison === "metier" ? 2 : 1;
    for (const tok of new Set(phraseTokens(String(r.title ?? "")))) {
      if (tok.length < 4 || WEAK_WORDS.has(tok) || /^\d+$/.test(tok)) continue;
      poids.set(tok, (poids.get(tok) ?? 0) + w);
    }
  }
  for (const intent of intents) {
    const proteges = new Set<string>([...intent.heads.flat(), ...intent.qualifiers, ...intent.boosts]);
    const mots = new Set<string>();
    for (const [tok, p] of poids) if (p >= 2 && !proteges.has(tok)) mots.add(tok);
    const paysAppris = new Set(Array.from(pays).filter((c) => !(intent.countries && intent.countries.has(c))));
    intent.appris = { mots, pays: paysAppris, pasSenior: senior >= 2, pasStage: stage >= 1 };
  }
}

// Référentiel des métiers (France Travail ROME 4.0 + ESCO, table
// public.jobradar_metiers) : ajoute les autres intitulés du même métier, en
// français et en anglais (« sage-femme » = « maïeuticien » = « midwife »).
// La règle ne change pas : un de ces intitulés doit être dans l'intitulé de l'offre.
// Pour un métier hors de la liste METIERS, l'intitulé exact remplace la règle
// « 2 premiers mots + domaine » (« pilote de ligne aérienne » entier).
export type VarianteMetier = { libelle: string; source: string };

export function ajouterVariantes(intent: Intent, variantes: VarianteMetier[], max = 24): void {
  if (!variantes.length) return;
  const vues = new Set(intent.heads.map((h) => h.join(" ")));
  const ajouts: string[][] = [];
  for (const v of variantes) {
    // Métier connu : on n'ajoute que les intitulés ESCO (un métier précis, fr et en).
    if (intent.dico && v.source !== "esco") continue;
    const t = phraseTokens(v.libelle);
    if (t.length === 0) continue;
    if (t.length === 1 && (WEAK_WORDS.has(t[0]) || t[0].length < 4)) continue;
    const k = t.join(" ");
    if (vues.has(k)) continue;
    vues.add(k);
    ajouts.push(t);
  }
  if (!ajouts.length) return;
  if (!intent.dico) {
    const entier = phraseTokens(intent.texteMetier ?? "");
    if (entier.length >= 2) {
      intent.heads = [entier, ...intent.heads.filter((h) => h.join(" ") !== entier.join(" "))];
      intent.qualifiers = [];
    }
  }
  intent.heads = [...intent.heads, ...ajouts].slice(0, max);
}

// Faute de frappe sur un métier que la liste METIERS ne connaît pas (« Rayonist »
// pour « rayonniste ») : on corrige avec les mots des intitulés d'offres réelles,
// tous pays. Seulement quand le mot de la personne n'apparaît dans aucun intitulé,
// et quand un seul mot des offres est à une lettre près (même première et même
// dernière lettre). Le mot d'origine est gardé.
export function vocabulaireDesTitres(titres: Array<string | null | undefined>): Set<string> {
  const v = new Set<string>();
  for (const t of titres) for (const w of tokens(t ?? "")) if (w.length >= 4) v.add(w);
  return v;
}

export type CorrectionTitre = { metier: string; de: string; vers: string };

// Mots des lieux des offres (« Abidjan », « Cocody », « Lyon ») : un mot qui
// sert plus souvent de lieu que de mot d'intitulé n'est jamais corrigé en métier.
export function compterMots(textes: Array<string | null | undefined>): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of textes) for (const w of new Set(tokens(t ?? ""))) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

// Alerte dont tous les mots du métier sont des lieux d'offres (petite ville absente
// de la liste VILLES) : recherche ouverte dans le pays, comme « Abidjan ».
export function ouvrirSiLieu(intents: Intent[], titres: Map<string, number>, lieux: Map<string, number>): string[] {
  const ouverts: string[] = [];
  for (const intent of intents) {
    if (intent.ouvert || !intent.heads.length || !intent.countries) continue;
    const mots = Array.from(new Set(intent.heads.flat()));
    const lieu = mots.every((w) => !VOCAB.has(w) && (lieux.get(w) ?? 0) >= 2 && (lieux.get(w) ?? 0) > (titres.get(w) ?? 0));
    if (!lieu) continue;
    intent.ouvert = true;
    intent.heads = [];
    intent.qualifiers = [];
    intent.texteMetier = "";
    ouverts.push(intent.label);
  }
  return ouverts;
}

export function corrigerAvecTitres(intents: Intent[], vocab: Set<string>, max = 24, lieux?: Map<string, number>): CorrectionTitre[] {
  const faites: CorrectionTitre[] = [];
  if (!vocab.size) return faites;
  for (const intent of intents) {
    if (intent.ouvert) continue;
    const vues = new Set(intent.heads.map((h) => h.join(" ")));
    const ajouts: string[][] = [];
    for (const head of intent.heads) {
      const nouv = head.map((t) => {
        if (t.length < 5 || /[0-9]/.test(t) || vocab.has(t) || VOCAB.has(t) || LEVEL_WORDS.has(t) || GENERIC_WORDS.has(t) || STOP.has(t) || lieux?.has(t)) return t;
        let trouve: string | null = null;
        for (const v of vocab) {
          if (v.length < 5 || v[0] !== t[0] || v[v.length - 1] !== t[t.length - 1]) continue;
          if (!uneLettrePres(t, v)) continue;
          if (trouve && trouve !== v) return t; // deux candidats : on ne devine pas
          trouve = v;
        }
        // Jamais corrigé vers un lieu (« Bingervile » n'est pas un métier).
        if (trouve && (lieux?.get(trouve) ?? 0) >= 1) return t;
        if (trouve) faites.push({ metier: intent.label, de: t, vers: trouve });
        return trouve ?? t;
      });
      const k = nouv.join(" ");
      if (!vues.has(k)) {
        vues.add(k);
        ajouts.push(nouv);
      }
    }
    if (ajouts.length) intent.heads = [...intent.heads, ...ajouts].slice(0, max);
  }
  return faites;
}

// Termes pour aller chercher en base les offres dont l'intitulé contient le
// métier (motif ILIKE ; « _ » remplace une lettre accentuée).
export function titleSearchPatterns(intents: Intent[], max = 14): string[] {
  const out: string[] = [];
  for (const intent of intents) {
    for (const head of intent.heads) {
      const strong = head.filter((t) => !WEAK_WORDS.has(stem(t)) && !WEAK_WORDS.has(t));
      const longest = [...(strong.length ? strong : head)].sort((a, b) => b.length - a.length)[0];
      if (!longest || longest.length < 3) continue;
      const frag = longest.length > 6 ? longest.slice(0, Math.max(5, longest.length - 2)) : longest;
      if (!out.includes(frag)) out.push(frag);
      if (out.length >= max) return out;
    }
  }
  return out;
}

// Valeurs de la colonne jobs.country pour un code pays (filtre en base).
export function countryColumnValues(codes: Set<string> | null): string[] | null {
  if (!codes) return null;
  const out: string[] = [];
  for (const code of codes) {
    out.push(code);
    for (const [name, c] of Object.entries(COUNTRY_NAMES)) {
      if (c === code) {
        out.push(name.replace(/\b\w/g, (m) => m.toUpperCase()));
      }
    }
  }
  if (codes.has("CI")) out.push("Cote d'Ivoire", "Côte d'Ivoire", "Côte d’Ivoire");
  if (codes.has("SN")) out.push("Sénégal");
  if (codes.has("BJ")) out.push("Bénin");
  return Array.from(new Set(out));
}

// ---------------------------------------------------------------- métiers proches

// Métiers proches (26/12/2026, accord de Dieudonné) : quand une alerte n'a aucune
// offre exacte, on propose des métiers voisins qui gardent le même travail de base,
// comme le service « Changer de métier » de France Travail. Liste écrite et relue
// à la main (les groupes ROME importés sont mélangés, on ne s'en sert pas ici).
// Chaque famille : les métiers d'alerte qu'elle couvre, ses métiers proches, et la
// raison, qui parle du métier et jamais de la personne.
// Ventes qui demandent une formation du métier (pharmacie, optique, boucherie…) :
// jamais proposées comme « poste proche » d'un commercial ou d'une caissière.
const VENTE_DE_METIER = ["pharmacie", "pharmaceutique", "parapharmacie", "optique", "opticien", "boucherie", "charcuterie",
  "boulangerie", "patisserie", "poissonnerie", "fromagerie", "audioprothese", "medical", "medicale", "dentaire", "veterinaire"];
const PROCHES: Array<{ pour: string[]; proches: string[]; raison: string; sauf?: string[] }> = [
  { pour: ["dessinateur projeteur", "dessinateur", "projeteur", "dessinateur dao"], proches: ["technicien btp", "métreur", "technicien bureau d'études", "dessinateur"], raison: "même domaine : le bâtiment et ses plans", sauf: ["chaudronnerie", "tuyauterie", "industriel", "industrielle", "mecanique", "electrique", "informatique"] },
  { pour: ["vente en ligne", "agent commercial", "e-commerce", "commercial", "vendeur", "sales"], proches: ["assistant commercial", "conseiller de vente", "téléconseiller", "chargé de clientèle", "commercial"], raison: "même domaine : la vente et la relation client", sauf: VENTE_DE_METIER },
  { pour: ["assistant virtuel", "virtual assistant"], proches: ["assistant administratif", "télésecrétaire", "secrétaire"], raison: "même travail : la gestion administrative", sauf: ["general", "generale"] },
  { pour: ["assistant administratif", "secrétaire", "agent administratif"], proches: ["assistant de direction", "réceptionniste", "agent administratif", "secrétaire"], raison: "même travail : la gestion administrative", sauf: ["general", "generale"] },
  { pour: ["responsable rh", "ressources humaines", "responsable des ressources humaines"], proches: ["assistant rh", "chargé de recrutement", "gestionnaire de paie"], raison: "même domaine : les ressources humaines" },
  { pour: ["enseignant", "enseignement", "professeur"], proches: ["formateur", "animateur", "répétiteur"], raison: "même travail : transmettre des savoirs", sauf: ["hse", "commercial", "commerciale", "vente", "securite", "qualite", "reseau", "plateau", "radio"] },
  { pour: ["communication officer", "chargé de communication", "communication"], proches: ["community manager", "chargé de communication", "assistant communication"], raison: "même domaine : la communication" },
  { pour: ["ingénieur des mines", "mines", "géologue"], proches: ["géologue", "technicien géologue", "géotechnicien"], raison: "même domaine : les mines et le sous-sol" },
  { pour: ["comptable", "aide comptable"], proches: ["assistant comptable", "aide comptable", "gestionnaire de paie"], raison: "même domaine : la comptabilité" },
  { pour: ["caissier", "hôte de caisse"], proches: ["vendeur", "hôte de caisse", "employé libre service"], raison: "même travail : l'accueil et la vente en magasin", sauf: VENTE_DE_METIER },
  { pour: ["chauffeur poids lourds", "chauffeur"], proches: ["chauffeur livreur", "chauffeur", "conducteur"], raison: "même travail : la conduite" },
  { pour: ["aide soignant"], proches: ["auxiliaire de vie", "agent de service hospitalier", "garde malade"], raison: "même travail : le soin et l'aide aux personnes" },
  { pour: ["assistant éducatif", "éducateur", "assistante éducative"], proches: ["animateur", "auxiliaire de puériculture", "éducateur"], raison: "même travail : accompagner les enfants", sauf: ["hse", "commercial", "commerciale", "vente", "securite", "qualite", "reseau", "plateau", "radio"] },
  { pour: ["immobilier", "agent immobilier"], proches: ["conseiller immobilier", "négociateur immobilier", "gestionnaire locatif", "commercial immobilier"], raison: "même domaine : l'immobilier" },
  { pour: ["community manager"], proches: ["chargé de communication", "assistant marketing"], raison: "même domaine : la communication en ligne" },
  { pour: ["magasinier", "logisticien"], proches: ["gestionnaire de stock", "préparateur de commandes", "magasinier"], raison: "même domaine : la logistique" },
];

export type IntentProche = Intent & { proche: { de: string; alerte: string; raison: string } };

export function intentsProches(intents: Intent[]): IntentProche[] {
  const out: IntentProche[] = [];
  const vus = new Set<string>();
  for (const intent of intents) {
    if (intent.ouvert) continue;
    const coeur = phraseTokens(intent.texteMetier || intent.label).map(corrigerJeton);
    let pourTexte = "";
    const famille = PROCHES.find((f) => f.pour.some((p) => {
      const t = phraseTokens(p);
      const ok = t.length > 0 && t.every((x) => coeur.includes(x));
      if (ok) pourTexte = p;
      return ok;
    }));
    if (!famille) continue;
    // Le métier tel que la personne l'a écrit (« Assistante virtuelle »), sauf s'il
    // contient une faute ou plusieurs métiers : on prend alors le nom de la famille.
    const propre = String(intent.label).split(/[·•|]/)[0].replace(/^alerte\s+/i, "")
      .replace(/\s*-\s*[A-Z]{2,}\s*-?\s*$/, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
    const brut = phraseTokens(propre);
    const sansFaute = brut.length > 0 && brut.every((t) => corrigerJeton(t) === t);
    const deTexte = propre && sansFaute && !/[,;/]/.test(propre) && propre.length <= 40 ? propre : pourTexte;
    const exact = new Set(intent.heads.map((h) => h.join(" ")));
    for (const label of famille.proches) {
      const built = buildHeadAndQualifiers(label);
      if (!built) continue;
      const heads = built.heads.filter((h) => !exact.has(h.join(" ")));
      const cle = `${label}|${Array.from(intent.countries ?? []).join(",")}`;
      if (!heads.length || vus.has(cle)) continue;
      vus.add(cle);
      out.push({
        ...intent,
        label,
        heads,
        qualifiers: [],
        sauf: [...(built.sauf ?? []), ...(famille.sauf ?? []).flatMap((w) => tokens(w))],
        texteMetier: label,
        dico: built.dico,
        ouvert: false,
        proche: { de: deTexte, alerte: intent.label, raison: famille.raison },
      });
    }
  }
  return out;
}

export type Exigences = { diplome: string | null; experience: string | null; bac: number | null; ans: number | null; limite: string | null };

// Diplôme, expérience et date limite tels qu'écrits dans l'annonce.
export function exigencesOffre(job: RapJob, todayIso = new Date().toISOString().slice(0, 10)): Exigences & { fermee: boolean } {
  const texte = norm(`${job.title ?? ""} ${descText(job)}`);
  const bacM = texte.match(/\bbac\s*\+?\s*(\d)\b/);
  const bac = bacM ? Number(bacM[1]) : /\b(bts|dut)\b/.test(texte) ? 2 : /\b(licence|bachelor)\b/.test(texte) ? 3 : /\b(master|ingenieur diplome)\b/.test(texte) ? 5 : null;
  const expM = texte.match(/\b(\d{1,2})\s*(?:a|à)?\s*(?:\d{1,2}\s*)?(ans|annees|an|years?)\s*(d\s*)?(experience|exp|minimum|of experience)/);
  const ans = expM ? Number(expM[1]) : null;
  const debutant = /\b(debutants? acceptes?|debutantes? acceptees?|sans experience|aucune experience (requise|exigee)|entry level)\b/.test(texte);
  const limM = String(job.description_text ?? "").match(/limite\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  const limite = limM ? `${limM[3]}-${limM[2]}-${limM[1]}` : null;
  return {
    bac,
    ans,
    diplome: bac !== null ? (bac === 0 ? "Bac" : `Bac+${bac}`) : null,
    experience: ans !== null ? `${ans} an${ans > 1 ? "s" : ""} d'expérience` : debutant ? "débutant accepté" : null,
    limite,
    fermee: limite !== null && limite < todayIso,
  };
}

// Une offre proche est écartée si elle est fermée ou nettement au-dessus du profil.
// Annonce rédigée en français (pour une offre à distance sans pays précis).
export function annonceEnFrancais(job: RapJob): boolean {
  const mots = ` ${norm(`${job.title ?? ""} ${descText(job)}`)} `;
  const fr = [" vous ", " nous ", " le ", " la ", " les ", " des ", " et ", " pour ", " une ", " poste "].filter((w) => mots.includes(w)).length;
  const en = [" you ", " we ", " the ", " and ", " for ", " with ", " our ", " your "].filter((w) => mots.includes(w)).length;
  return fr >= 3 && fr > en;
}

export function procheAcceptable(job: RapJob, intent: Intent, ex: Exigences & { fermee: boolean }, anneesProfil: number | null): boolean {
  if (ex.fermee) return false;
  // Offre à distance sans pays : seulement si elle est écrite en français (une
  // offre en anglais demande en général l'anglais et souvent un pays précis).
  const geo = jobGeo(job);
  if (geo.remote && geo.codes.size === 0 && !annonceEnFrancais(job)) return false;
  const haut = intent.level === "senior" || intent.level === "executive";
  if (!haut && SENIOR_TITLE.test(norm(job.title))) return false;
  if (!haut && ex.bac !== null && ex.bac >= 5) return false;
  const debutant = intent.level === "starter" || intent.level === "junior";
  const inconnu = intent.level === null && (anneesProfil === null || anneesProfil === 0);
  if (ex.ans !== null) {
    if (inconnu && ex.ans >= 3) return false;
    if (debutant && ex.ans >= 2) return false;
    if (anneesProfil !== null && anneesProfil > 0 && ex.ans > anneesProfil + 2) return false;
    if (ex.ans >= 5 && !haut) return false;
  }
  return true;
}
