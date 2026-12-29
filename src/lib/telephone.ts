// Numéro de téléphone comme identifiant de compte (28/12/2026), pour tous les pays.
//
// Même principe que Facturion : un numéro WhatsApp et un mot de passe, sans SMS ni code payant. Le numéro n'est pas
// vérifié à l'inscription ; il l'est quand la personne écrit à Ama depuis WhatsApp (jobradar_whatsapp_links).
// Règles contrôlées avec les exemples de numéros mobiles de libphonenumber pour tous les pays de la liste.

/** Code du pays suivi de son indicatif. */
const INDICATIFS =
  "AD376 AE971 AF93 AG1 AI1 AL355 AM374 AO244 AR54 AS1 AT43 AU61 AW297 AZ994 BA387 BB1 BD880 BE32 BF226 BG359 BH973 BI257 BJ229 BL590 BM1 BN673 BO591 BQ599 BR55 BS1 BT975 BW267 BY375 BZ501 CA1 CD243 CF236 CG242 CH41 CI225 CK682 CL56 CM237 CN86 CO57 CR506 CU53 CV238 CW599 CY357 CZ420 DE49 DJ253 DK45 DM1 DO1 DZ213 EC593 EE372 EG20 ER291 ES34 ET251 FI358 FJ679 FK500 FM691 FO298 FR33 GA241 GB44 GD1 GE995 GF594 GG44 GH233 GI350 GL299 GM220 GN224 GP590 GQ240 GR30 GT502 GU1 GW245 GY592 HK852 HN504 HR385 HT509 HU36 ID62 IE353 IL972 IM44 IN91 IO246 IQ964 IR98 IS354 IT39 JE44 JM1 JO962 JP81 KE254 KG996 KH855 KI686 KM269 KN1 KP850 KR82 KW965 KY1 KZ7 LA856 LB961 LC1 LI423 LK94 LR231 LS266 LT370 LU352 LV371 LY218 MA212 MC377 MD373 ME382 MF590 MG261 MH692 MK389 ML223 MM95 MN976 MO853 MP1 MQ596 MR222 MS1 MT356 MU230 MV960 MW265 MX52 MY60 MZ258 NA264 NC687 NE227 NG234 NI505 NL31 NO47 NP977 NR674 NU683 NZ64 OM968 PA507 PE51 PF689 PG675 PH63 PK92 PL48 PM508 PR1 PS970 PT351 PW680 PY595 QA974 RE262 RO40 RS381 RU7 RW250 SA966 SB677 SC248 SD249 SE46 SG65 SH290 SI386 SK421 SL232 SM378 SN221 SO252 SR597 SS211 ST239 SV503 SX1 SY963 SZ268 TC1 TD235 TG228 TH66 TJ992 TK690 TL670 TM993 TN216 TO676 TR90 TT1 TV688 TW886 TZ255 UA380 UG256 US1 UY598 UZ998 VA39 VC1 VE58 VG1 VI1 VN84 VU678 WF681 WS685 XK383 YE967 YT262 ZA27 ZM260 ZW263";

const DIAL = new Map(INDICATIFS.split(" ").map((item) => [item.slice(0, 2), item.slice(2)]));

// Pays où le 0 du début fait partie du numéro, même avec l'indicatif.
const ZERO_GARDE = new Set(["CI", "CG", "IT", "SM", "VA"]);

export type PaysTelephone = { code: string; nom: string; indicatif: string };

let liste: PaysTelephone[] | null = null;

/** Tous les pays, par ordre alphabétique français. */
export function paysTelephone(): PaysTelephone[] {
  if (liste) return liste;
  let noms: Intl.DisplayNames | null = null;
  try {
    noms = new Intl.DisplayNames(["fr"], { type: "region" });
  } catch {
    // vieux navigateur : le code du pays reste lisible à côté de son indicatif
  }
  liste = [...DIAL].map(([code, indicatif]) => ({ code, indicatif, nom: noms?.of(code) ?? code }));
  liste.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return liste;
}

export function indicatifDe(code: string): string {
  return DIAL.get(code) ?? "";
}

const lettres = (v: string) => v.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
let codes: Map<string, string> | null = null;

/** Code du pays écrit par une source : « CI », « Côte d'Ivoire », « Senegal », « Perú ». Vide si inconnu ou s'il y en a plusieurs. */
export function codeDuPays(nom: string | null | undefined): string {
  const v = (nom ?? "").trim();
  if (DIAL.has(v.toUpperCase())) return v.toUpperCase();
  if (!codes) {
    codes = new Map();
    for (const langue of ["fr", "en", "es", "pt"]) {
      try {
        const noms = new Intl.DisplayNames([langue], { type: "region" });
        for (const code of DIAL.keys()) codes.set(lettres(noms.of(code) ?? code), code);
      } catch {
        // vieux navigateur : seuls les codes à deux lettres sont reconnus
      }
    }
  }
  return codes.get(lettres(v)) ?? "";
}

const FUSEAUX: Record<string, string> = {
  "Africa/Abidjan": "CI", "Africa/Dakar": "SN", "Africa/Ouagadougou": "BF", "Africa/Bamako": "ML", "Africa/Porto-Novo": "BJ",
  "Africa/Lome": "TG", "Africa/Accra": "GH", "Africa/Lagos": "NG", "Africa/Douala": "CM", "Africa/Conakry": "GN",
  "Africa/Niamey": "NE", "Africa/Nouakchott": "MR", "Africa/Libreville": "GA", "Africa/Brazzaville": "CG",
  "Africa/Kinshasa": "CD", "Africa/Lubumbashi": "CD", "Africa/Bangui": "CF", "Africa/Ndjamena": "TD", "Africa/Malabo": "GQ",
  "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Tunis": "TN", "Africa/Cairo": "EG", "Africa/Kigali": "RW",
  "Africa/Bujumbura": "BI", "Africa/Nairobi": "KE", "Africa/Addis_Ababa": "ET", "Africa/Djibouti": "DJ",
  "Africa/Johannesburg": "ZA", "Africa/Monrovia": "LR", "Africa/Freetown": "SL", "Africa/Banjul": "GM", "Africa/Bissau": "GW",
  "Atlantic/Cape_Verde": "CV", "Indian/Antananarivo": "MG", "Indian/Comoro": "KM", "Indian/Mauritius": "MU",
  "Indian/Reunion": "RE", "Indian/Mayotte": "YT", "America/Port-au-Prince": "HT", "America/Martinique": "MQ",
  "America/Guadeloupe": "GP", "America/Cayenne": "GF", "Europe/Paris": "FR", "Europe/Brussels": "BE", "Europe/Zurich": "CH",
  "Europe/Luxembourg": "LU", "Europe/Monaco": "MC", "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Berlin": "DE",
  "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Lisbon": "PT", "Europe/Amsterdam": "NL", "America/Toronto": "CA",
  "America/Montreal": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA",
  "America/Halifax": "CA", "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US",
  "America/Los_Angeles": "US",
};

const PAYS_KEY = "jr_pays_numero";

/** Pays du dernier numéro écrit ici, sinon celui du téléphone. Vide : on le demande, on ne devine pas. */
export function paysDuNumero(): string {
  try {
    const garde = localStorage.getItem(PAYS_KEY) ?? "";
    if (DIAL.has(garde)) return garde;
  } catch {
    // stockage indisponible
  }
  try {
    return FUSEAUX[Intl.DateTimeFormat().resolvedOptions().timeZone] ?? "";
  } catch {
    return "";
  }
}

export function garderPaysDuNumero(code: string) {
  try {
    if (DIAL.has(code)) localStorage.setItem(PAYS_KEY, code);
  } catch {
    // ignore
  }
}

// Côte d'Ivoire, numéros d'avant 2021 (8 chiffres) : le deuxième chiffre donne l'opérateur, donc le début 01, 05 ou 07.
function dixChiffresCI(ancien: string): string {
  const d = Number(ancien[1]);
  return (d <= 3 ? "01" : d <= 6 ? "05" : "07") + ancien;
}

function chiffresNationaux(code: string, saisie: string): string {
  let n = saisie;
  if (code === "CI") return n.length === 8 ? dixChiffresCI(n) : n;
  // Bénin, depuis fin 2024 : 01 devant les 8 chiffres.
  if (code === "BJ") return n.length === 8 ? "01" + n : n;
  if (ZERO_GARDE.has(code)) return n;
  const indicatif = indicatifDe(code);
  if (indicatif === "1" && n.length === 11 && n.startsWith("1")) return n.slice(1);
  if (indicatif === "7" && n.length === 11 && n.startsWith("8")) return n.slice(1);
  if (code === "BY" && n.length === 11 && n.startsWith("80")) return n.slice(2);
  if (code === "TM" && n.length === 9 && n.startsWith("8")) return n.slice(1);
  if (code === "HU" && n.length === 11 && n.startsWith("06")) return n.slice(2);
  n = n.replace(/^0+/, "");
  // Argentine : WhatsApp attend le 9 des mobiles après l'indicatif.
  if (code === "AR" && n.length === 10) return "9" + n;
  return n;
}

function longueurValable(code: string, national: string): boolean {
  if (code === "CI") return /^(01|05|07)\d{8}$/.test(national);
  if (code === "BJ") return /^01\d{8}$/.test(national);
  if (code === "GA") return /^[67]\d{7}$/.test(national);
  if (code === "FR") return /^[67]\d{8}$/.test(national);
  if (indicatifDe(code) === "1" || indicatifDe(code) === "7") return national.length === 10;
  const total = indicatifDe(code).length + national.length;
  return national.length >= 4 && total >= 7 && total <= 15;
}

/**
 * Numéro complet « +2250700000000 » à partir du pays choisi et de ce que la personne écrit.
 * Un numéro écrit avec + ou 00 garde son propre indicatif. null : numéro à corriger.
 */
export function composerNumero(pays: string, saisie: string): string | null {
  const texte = saisie.trim();
  if (!texte || /[a-z@]/i.test(texte)) return null;
  let chiffres = texte.replace(/\D/g, "");
  const complet = texte.startsWith("+") || chiffres.startsWith("00");
  if (complet) {
    chiffres = chiffres.replace(/^00/, "");
    const autre = [...DIAL].filter(([, ind]) => chiffres.startsWith(ind)).sort((a, b) => b[1].length - a[1].length)[0];
    if (!autre) return null;
    // Même indicatif pour plusieurs pays : celui choisi dans la liste passe d'abord.
    const code = DIAL.get(pays) === autre[1] ? pays : autre[0];
    const reste = chiffresNationaux(code, chiffres.slice(autre[1].length));
    return longueurValable(code, reste) ? `+${autre[1]}${reste}` : null;
  }
  const indicatif = DIAL.get(pays);
  if (!indicatif) return null;
  // Indicatif écrit sans le + (« 225 07… ») : on ne l'ajoute pas une deuxième fois.
  if (chiffres.startsWith(indicatif) && indicatif.length > 1) {
    const reste = chiffresNationaux(pays, chiffres.slice(indicatif.length));
    const tel = chiffresNationaux(pays, chiffres);
    if (longueurStricte(pays, reste) && !longueurStricte(pays, tel)) return `+${indicatif}${reste}`;
  }
  const national = chiffresNationaux(pays, chiffres);
  return longueurValable(pays, national) ? `+${indicatif}${national}` : null;
}

// Longueurs exactes des pays où l'indicatif est souvent recopié devant le numéro ; ailleurs, au plus 10 chiffres.
function longueurStricte(code: string, national: string): boolean {
  const huit = ["TG", "BF", "ML", "NE", "MR", "GA", "TN", "TD", "CF"];
  const neuf = ["SN", "CM", "GN", "CD", "MA", "DZ", "BE", "CH", "RW", "MG", "CG"];
  if (huit.includes(code)) return national.length === 8;
  if (neuf.includes(code)) return national.length === 9;
  return longueurValable(code, national) && national.length <= 10;
}

/** « +225 07 00 00 00 00 » : lisible, à partir du numéro gardé par le compte (avec ou sans +). */
export function afficherNumero(numero: string | null | undefined): string {
  const d = (numero ?? "").replace(/\D/g, "");
  if (!d) return "";
  const ind = [...new Set(DIAL.values())].filter((i) => d.startsWith(i)).sort((a, b) => b.length - a.length)[0] ?? "";
  const reste = d.slice(ind.length);
  const groupes = reste.length % 2 === 0 ? reste.replace(/(\d{2})(?=\d)/g, "$1 ") : reste.slice(0, 1) + " " + reste.slice(1).replace(/(\d{2})(?=\d)/g, "$1 ");
  return `+${ind} ${groupes}`.trim();
}

/** Ce que la personne a écrit est un numéro et pas une adresse e-mail. */
export function ressembleANumero(saisie: string): boolean {
  return /^[+\d][\d\s().-]*$/.test(saisie.trim()) && saisie.replace(/\D/g, "").length >= 2;
}

const FACILES = new Set([
  "12345678", "123456789", "1234567890", "87654321", "0123456789", "password", "motdepasse", "azertyui", "azerty123",
  "qwertyui", "jobradar", "abcdefgh", "jobradar1",
]);

/** Le mot de passe protège seul un compte par numéro : on refuse ceux qui se devinent. null = bon mot de passe. */
export function motDePasseAChanger(motDePasse: string, numero: string | null): string | null {
  if (motDePasse.length < 8) return "Choisis un mot de passe d'au moins 8 caractères.";
  const bas = motDePasse.toLowerCase();
  const chiffres = (numero ?? "").replace(/\D/g, "");
  const estLeNumero = /^\d+$/.test(bas) && chiffres !== "" && (chiffres.endsWith(bas) || bas.endsWith(chiffres));
  if (/^(.)\1+$/.test(motDePasse) || FACILES.has(bas) || estLeNumero) {
    return "Ce mot de passe est trop facile à deviner. Évite ton numéro et les suites comme 12345678.";
  }
  return null;
}
