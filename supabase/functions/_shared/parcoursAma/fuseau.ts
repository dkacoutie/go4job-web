// Fuseau horaire d'un inscrit, tous pays couverts : pays du profil, sinon indicatif de son numéro WhatsApp,
// sinon Abidjan (UTC+0). Même liste que jobradar_whatsapp. Aucun import propre à Deno.

export const FUSEAUX: Record<string, string> = {
  CI: "Africa/Abidjan", SN: "Africa/Dakar", ML: "Africa/Bamako", BF: "Africa/Ouagadougou", GN: "Africa/Conakry",
  TG: "Africa/Lome", GH: "Africa/Accra", LR: "Africa/Monrovia", SL: "Africa/Freetown", GM: "Africa/Banjul",
  GW: "Africa/Bissau", MR: "Africa/Nouakchott", CV: "Atlantic/Cape_Verde", BJ: "Africa/Porto-Novo", NE: "Africa/Niamey",
  NG: "Africa/Lagos", CM: "Africa/Douala", GA: "Africa/Libreville", CG: "Africa/Brazzaville", CD: "Africa/Kinshasa",
  CF: "Africa/Bangui", TD: "Africa/Ndjamena", MA: "Africa/Casablanca", DZ: "Africa/Algiers", TN: "Africa/Tunis",
  EG: "Africa/Cairo", KE: "Africa/Nairobi", ET: "Africa/Addis_Ababa", RW: "Africa/Kigali", BI: "Africa/Bujumbura",
  MG: "Indian/Antananarivo", DJ: "Africa/Djibouti", KM: "Indian/Comoro", ZA: "Africa/Johannesburg",
  FR: "Europe/Paris", BE: "Europe/Brussels", CH: "Europe/Zurich", LU: "Europe/Luxembourg", DE: "Europe/Berlin",
  ES: "Europe/Madrid", IT: "Europe/Rome", PT: "Europe/Lisbon", NL: "Europe/Amsterdam", GB: "Europe/London",
  CA: "America/Toronto", US: "America/New_York", HT: "America/Port-au-Prince", RE: "Indian/Reunion",
  MQ: "America/Martinique", GP: "America/Guadeloupe", IN: "Asia/Kolkata", AE: "Asia/Dubai",
};

/** Indicatifs téléphoniques vers pays (le plus long qui correspond l'emporte). */
const INDICATIFS: Record<string, string> = {
  "225": "CI", "221": "SN", "223": "ML", "226": "BF", "224": "GN", "228": "TG", "233": "GH", "231": "LR",
  "232": "SL", "220": "GM", "245": "GW", "222": "MR", "238": "CV", "229": "BJ", "227": "NE", "234": "NG",
  "237": "CM", "241": "GA", "242": "CG", "243": "CD", "236": "CF", "235": "TD", "212": "MA", "213": "DZ",
  "216": "TN", "20": "EG", "254": "KE", "251": "ET", "250": "RW", "257": "BI", "261": "MG", "253": "DJ",
  "269": "KM", "27": "ZA", "33": "FR", "32": "BE", "41": "CH", "352": "LU", "49": "DE", "34": "ES", "39": "IT",
  "351": "PT", "31": "NL", "44": "GB", "1": "CA", "509": "HT", "262": "RE", "596": "MQ", "590": "GP",
  "91": "IN", "971": "AE",
};

export function paysDuNumero(numero: string | null | undefined): string | null {
  const d = String(numero ?? "").replace(/\D/g, "");
  for (const n of [3, 2, 1]) {
    const p = INDICATIFS[d.slice(0, n)];
    if (p) return p;
  }
  return null;
}

export function fuseauPour(pays: string | null | undefined, numero?: string | null): string {
  const c = String(pays ?? "").toUpperCase();
  if (FUSEAUX[c]) return FUSEAUX[c];
  const p = paysDuNumero(numero);
  return p && FUSEAUX[p] ? FUSEAUX[p] : "Africa/Abidjan";
}

export function heureLocale(at: number, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(new Date(at));
  return Number(h);
}
