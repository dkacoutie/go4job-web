// La fiche pour la famille : ce que ca coute, quand, et ce qui n'est pas sur.
// Fabriquee sur l'appareil, en image et en PDF. Montants et sources lus le
// 24/12/2026 (regles des trois pays) ; jamais un total cache : si le prix de
// l'ecole n'est pas annuel, le total s'arrete a ce qui est connu.
import { FICHES } from "../parcours/donnees.ts";
import { bourseDe, codePays, dateDuJour, dateLongue, prixDe } from "../parcours/moteur.ts";
import type { Fiche, PaysEtude, Reponses } from "../parcours/types.ts";
import type { Candidature } from "./dossier.ts";

type Devise = "€" | "$ CA";
type Nature = "officiel" | "estimation";
type Poste = { nom: string; min: number; max: number; devise: Devise; nature: Nature; note: string };
const p = (nom: string, min: number, max: number, devise: Devise, nature: Nature, note: string): Poste => ({ nom, min, max, devise, nature, note });

const CHER = /\bParis\b|Palaiseau|Orsay|Guyancourt|Saclay/;
const QUEBEC = /Qu[ée]bec|Montr[ée]al|Sherbrooke|Rimouski|Rouyn|Trois-Rivi|Saguenay|Gatineau/;

/** Vie sur place et demarches de la premiere annee, hors droits de l'ecole. */
export function postes(f: Fiche | undefined, pays: PaysEtude, ville: string): Poste[] {
  if (/à distance/.test(ville)) return [];
  if (pays === "France") {
    const cher = CHER.test(ville);
    const vie = cher ? 13028 : 8690;
    return [
      p("Vie sur place, 10 mois", vie, vie, "€", "estimation", cher ? "logement, courses, transport, région de Paris" : "logement, courses, transport, ville moyenne"),
      p("Démarches", 255, 255, "€", "officiel", "visa, sa validation et contribution étudiante (2026-2027). Les frais de l'espace Campus France de ton pays s'ajoutent"),
    ];
  }
  if (pays === "Belgique") {
    const bac = !!f && /bachelier/i.test(`${f.niveau} ${f.nom}`);
    return [
      p("Vie sur place, 12 mois", 12000, 15600, "€", "estimation", "repère de Study in Belgium"),
      p("Installation et voyage", 1400, 2300, "€", "estimation", "garantie du logement, billet, assurance, papiers"),
      p("Démarches", bac ? 651 : 501, bac ? 651 : 501, "€", "officiel", bac ? "visa, redevance et équivalence du bac (2026-2027)" : "visa et redevance (2026-2027)"),
    ];
  }
  const quebec = QUEBEC.test(ville);
  const vie = quebec ? 24617 : 23448;
  return [
    p("Vie sur place, 1 an", vie, vie, "$ CA", "officiel", quebec ? "minimum fixé par le Québec pour 2026, le montant 2027 n'est pas publié" : "minimum fixé par le Canada hors Québec depuis le 1er septembre 2026"),
    p("Voyage aller-retour", 2000, 2000, "$ CA", "estimation", "à vérifier depuis ta ville"),
    p("Démarches", quebec ? 374 : 235, quebec ? 374 : 235, "$ CA", "officiel", quebec ? "certificat du Québec (tarif 2027), permis et biométrie" : "permis et biométrie"),
  ];
}
/** L'argent a montrer, avec la page officielle. Le meme texte pour tous. */
export const A_MONTRER: Record<PaysEtude, { texte: string; url: string }> = {
  France: { texte: "891,80 € par mois, soit 10 701,60 € pour 12 mois (notre calcul), en plus des droits de l'école.", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2231" },
  Canada: { texte: "24 617 $ CA au Québec (demandes de 2026) ou 23 448 $ CA ailleurs, en plus de la première année d'études et du voyage. Le programme pilote francophone a ses propres montants, sur la page officielle.", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html" },
  Belgique: { texte: "1 062 € net par mois en 2026-2027. Une bourse, un compte bloqué ou un garant peuvent le prouver.", url: "https://france.diplomatie.belgium.be/fr/venir-en-belgique/visa-long-sejour-plus-de-90-jours" },
};

const nombre = (t: string) => Number(t.replace(/[\s\u00a0\u202f]/g, ""));
/** Prix d'une annee, seulement quand le texte court le dit sans condition. */
export function prixAnnuel(texte: string): { montant: number; devise: Devise } | null {
  const m = /^(?:environ )?(\d[\d\s\u00a0\u202f]*) (€|\$ CA)(?: par an| la 1re année)(?: avec ta nationalité)?$/.exec(texte);
  return m ? { montant: nombre(m[1]), devise: m[2] as Devise } : null;
}
/** Montant d'une bourse pour dix mois ou une annee, seulement s'il est simple. */
export function montantBourse(texte: string): { montant: number; devise: Devise } | null {
  const mois = /^(\d[\d\s\u00a0]*) (€) par mois$/.exec(texte);
  if (mois) return { montant: nombre(mois[1]) * 10, devise: "€" };
  const an = /^(\d[\d\s\u00a0]*) (€|\$ CA)(?: par an(?: pendant le master)?| pour l'année)$/.exec(texte);
  return an ? { montant: nombre(an[1]), devise: an[2] as Devise } : null;
}

const ZONE_FCFA = ["BJ", "BF", "CI", "GW", "ML", "NE", "SN", "TG", "CM", "CF", "CG", "GA", "GQ", "TD"];
const joli = (n: number) => Math.round(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
const fourchette = (a: number, b: number, d: Devise) => (a === b ? `${joli(a)} ${d}` : `${joli(a)} à ${joli(b)} ${d}`);
/** L'euro et le franc CFA ont une parite fixe. Le dollar canadien bouge : pas de conversion. */
function enFcfa(a: number, b: number, d: Devise, zone: boolean): string {
  if (!zone || d !== "€") return "";
  const x = (n: number) => joli(Math.round((n * 655.957) / 10_000) * 10_000);
  return ` (environ ${a === b ? x(a) : `${x(a)} à ${x(b)}`} FCFA)`;
}

export type Bloc =
  | { t: "titre" | "partie" | "nom" | "texte" | "petit"; x: string }
  | { t: "ligne"; a: string; b: string; petit?: string; fort?: boolean; url?: string };

export function fiche(prenom: string, candidatures: Candidature[], r: Reponses, jour = dateDuJour()): Bloc[] {
  const zone = ZONE_FCFA.includes(r.residence ?? "") || ZONE_FCFA.includes(codePays(r.residence ?? "") ?? "");
  const utiles = candidatures.filter((c) => c.statut !== "refus" && c.statut !== "silence");
  const formations = utiles.filter((c) => c.type === "formation").slice(0, 3);
  const bourses = utiles.filter((c) => c.type === "bourse");
  const de = (c: Candidature) => FICHES.find((f) => f.id === c.id);
  const out: Bloc[] = [{ t: "titre", x: prenom.trim() ? `Le projet d'études de ${prenom.trim()}` : "Mon projet d'études à l'étranger" }];
  out.push({ t: "texte", x: "Combien ça coûte la première année, quand agir, et ce qui n'est pas encore sûr." });
  if (formations.length) out.push({ t: "partie", x: "Le coût de la première année" });
  for (const c of formations) {
    const f = de(c);
    out.push({ t: "nom", x: `${c.nom}, ${c.etablissement}${c.ville && !/non trouvé/.test(c.ville) ? `, ${c.ville}` : ""} (${c.pays})` });
    const prix = f ? prixDe(f, r).texte : "";
    out.push({ t: "ligne", a: "Études", b: prix || "à demander à l'école", petit: f ? `prix de l'école, lu le ${dateLongue(f.verifie_le)}` : undefined });
    const l = postes(f, c.pays, `${c.ville}`);
    for (const x of l) out.push({ t: "ligne", a: x.nom, b: fourchette(x.min, x.max, x.devise), petit: `${x.nature} : ${x.note}` });
    const an = prixAnnuel(prix);
    const devise = l[0]?.devise ?? an?.devise;
    if (!devise || (!an && !l.length)) continue;
    const complet = an?.devise === devise;
    const min = l.reduce((s, x) => s + x.min, complet ? an!.montant : 0);
    const max = l.reduce((s, x) => s + x.max, complet ? an!.montant : 0);
    out.push({ t: "ligne", a: complet ? "Total estimé" : "Total sans le prix des études", b: `${fourchette(min, max, devise)}${enFcfa(min, max, devise, zone)}`, fort: true });
    if (!complet || !f) continue;
    for (const b of bourses) {
      const fb = de(b);
      const m = fb && bourseDe(fb, f) ? montantBourse(prixDe(fb, r).texte) : null;
      if (m && m.devise === devise) {
        const [x, y] = [Math.max(0, min - m.montant), Math.max(0, max - m.montant)];
        out.push({ t: "petit", x: `Si la bourse « ${b.nom} » est obtenue, il resterait environ ${fourchette(x, y, devise)}${enFcfa(x, y, devise, zone)}.` });
      }
    }
  }
  if (bourses.length) {
    out.push({ t: "partie", x: "Les bourses demandées" });
    for (const c of bourses) {
      const f = de(c);
      out.push({ t: "ligne", a: c.nom, b: f ? prixDe(f, r).texte : "montant à vérifier", petit: f ? `date limite : ${f.date_limite}` : undefined });
    }
    out.push({ t: "petit", x: "Une bourse n'est jamais sûre avant la réponse écrite. Elle n'est donc pas retirée des totaux." });
  }
  const pays = [...new Set(formations.map((c) => c.pays))];
  if (pays.length) out.push({ t: "partie", x: "L'argent à montrer pour le visa" });
  for (const x of pays) out.push({ t: "ligne", a: x, b: "", petit: A_MONTRER[x].texte, url: A_MONTRER[x].url });
  const dates = utiles
    .map((c) => ({ c, iso: de(c)?.regles.date_limite_iso ?? "" }))
    .filter((x) => x.iso >= jour && x.iso)
    .sort((a, b) => a.iso.localeCompare(b.iso))
    .slice(0, 3);
  if (dates.length) {
    out.push({ t: "partie", x: "Les prochaines dates" });
    for (const { c, iso } of dates) out.push({ t: "ligne", a: dateLongue(iso), b: "", petit: `${c.nom}, ${c.etablissement}${de(c)?.statut_date === "2027 confirmée" ? "" : ". Date à confirmer sur la page de l'école"}` });
  }
  const doutes = [...formations, ...bourses].flatMap((c) => {
    const f = de(c);
    if (!f) return [`${c.etablissement} : prix, date et conditions à lire sur la page de l'école.`];
    const l = f.regles.points_a_dire.slice(0, 2).map((x) => `${c.etablissement} : ${x}${/[.!?]$/.test(x) ? "" : "."}`);
    if (f.statut_date !== "2027 confirmée") l.unshift(`${c.etablissement} : la date 2027 n'est pas entièrement confirmée.`);
    return l;
  });
  if (doutes.length) {
    out.push({ t: "partie", x: "Ce qui n'est pas sûr" });
    for (const x of [...new Set(doutes)].slice(0, 8)) out.push({ t: "texte", x });
  }
  out.push({ t: "petit", x: "Non compris : tests de langue, traductions, équipement et vacances. Les prix changent chaque année." });
  out.push({ t: "petit", x: "Personne ne peut garantir une admission, une bourse ou un visa. CapCarrière ne reçoit aucune commission des écoles." });
  out.push({ t: "petit", x: `Fiche faite avec CapCarrière le ${dateLongue(jour)}.` });
  // Un montant ne se coupe jamais de sa devise en fin de ligne.
  const lie = (x: string) => x.replace(/ (?=€|\$ ?CA|FCFA|%)/g, "\u00a0").replace(/\$ CA/g, "$\u00a0CA").replace(/(\d) (?=\d{3})/g, "$1\u00a0");
  return out.map((b) => (b.t === "ligne" ? { ...b, b: lie(b.b), ...(b.petit ? { petit: lie(b.petit) } : {}) } : { ...b, x: lie(b.x) }));
}
export const ficheTexte = (l: Bloc[]) =>
  l.map((b) => (b.t === "ligne" ? `${b.fort ? "*" : ""}${b.a}${b.b ? ` : ${b.b}` : ""}${b.fort ? "*" : ""}${b.petit ? `\n${b.petit}` : ""}${b.url ? `\nPage officielle : ${b.url}` : ""}` : b.t === "partie" ? `\n*${b.x.toUpperCase()}*` : b.t === "nom" ? `\n*${b.x}*` : b.t === "titre" ? `*${b.x}*` : b.x)).join("\n");

// ---------------------------------------------------------------- dessin

/** Une feuille ou ecrire : la meme mise en page sert a l'image et au PDF. */
type Feuille = {
  largeur: number;
  couper: (x: string, taille: number, gras: boolean, l: number) => string[];
  ecrire: (x: string, taille: number, gras: boolean, couleur: string, X: number, Y: number) => void;
  bande: (couleur: string, X: number, Y: number, l: number, h: number) => void;
  /** Rend la nouvelle hauteur s'il faut changer de page. */
  place: (y: number, h: number) => number;
};
const NAVY = "#0d1f45";
const GRIS = "#4a5876";
const BLEU = "#1d5cf2";
/** Dessine la fiche et rend la hauteur utilisee. u : unite de base (taille du texte courant). */
function poser(l: Bloc[], F: Feuille, u: number, marge: number): number {
  const large = F.largeur - 2 * marge;
  let y = marge;
  const para = (x: string, taille: number, gras: boolean, couleur: string, retrait = 0) => {
    for (const s of F.couper(x, taille, gras, large - retrait)) {
      y = F.place(y, taille * 1.4);
      y += taille;
      F.ecrire(s, taille, gras, couleur, marge + retrait, y);
      y += taille * 0.4;
    }
  };
  for (const b of l) {
    if (b.t === "titre") para(b.x, u * 1.9, true, NAVY);
    else if (b.t === "partie") {
      y = F.place(y + u * 1.3, u * 5);
      F.bande(BLEU, marge, y, u * 2.4, u * 0.22);
      y += u * 0.7;
      para(b.x, u * 1.3, true, NAVY);
    } else if (b.t === "nom") {
      y = F.place(y + u * 0.7, u * 4);
      para(b.x, u, true, NAVY);
    } else if (b.t === "texte") {
      y += u * 0.25;
      para(b.x, u, false, NAVY);
    } else if (b.t === "petit") {
      y += u * 0.3;
      para(b.x, u * 0.84, false, GRIS);
    } else if (b.t === "ligne") {
      y = F.place(y + u * 0.45, u * 2.6);
      if (b.fort) {
        F.bande(BLEU, marge, y, large, u * 0.08);
        y += u * 0.4;
      }
      para(b.b ? `${b.a} : ${b.b}` : b.a, u, true, b.fort ? BLEU : NAVY);
      if (b.petit) para(b.petit, u * 0.84, false, GRIS);
      // Une image ne se touche pas : le nom du site suffit pour le retrouver.
      if (b.url) para(`Page officielle : ${new URL(b.url).hostname.replace("www.", "")}`, u * 0.84, false, GRIS);
    }
  }
  return y + marge;
}

export async function ficheImage(l: Bloc[]): Promise<Blob> {
  const police = (taille: number, gras: boolean) => `${gras ? 700 : 400} ${taille}px "Plus Jakarta Sans", system-ui, sans-serif`;
  await Promise.all([document.fonts?.load(police(30, false)), document.fonts?.load(police(30, true))]).catch(() => undefined);
  const L = 1080;
  const mesure = document.createElement("canvas").getContext("2d")!;
  const couper = (x: string, taille: number, gras: boolean, l: number) => {
    mesure.font = police(taille, gras);
    const lignes: string[] = [];
    let s = "";
    // Une adresse plus large que la page se coupe au caractere.
    for (const mot of x.split(" ").flatMap((m) => (mesure.measureText(m).width > l ? (m.match(/.{1,30}/g) ?? [m]) : [m]))) {
      const essai = s ? `${s} ${mot}` : mot;
      if (s && mesure.measureText(essai).width > l) {
        lignes.push(s);
        s = mot;
      } else s = essai;
    }
    return s ? [...lignes, s] : lignes;
  };
  const vide: Feuille = { largeur: L, couper, ecrire: () => undefined, bande: () => undefined, place: (y) => y };
  const c = document.createElement("canvas");
  c.width = L;
  c.height = Math.ceil(poser(l, vide, 34, 64));
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, L, c.height);
  poser(l, { ...vide, ecrire: (x, taille, gras, couleur, X, Y) => { g.font = police(taille, gras); g.fillStyle = couleur; g.fillText(x, X, Y); }, bande: (couleur, X, Y, w, h) => { g.fillStyle = couleur; g.fillRect(X, Y, w, h); } }, 34, 64);
  return new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error("L'image n'a pas pu être faite. Essaie le PDF."))), "image/png"));
}
export async function fichePdf(l: Bloc[], titre: string): Promise<Blob> {
  const { FAMILLE, nouveauPdf, textePolice } = await import("../cvPdf.ts");
  const pdf = await nouveauPdf(titre, "fr");
  const L = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const f = (taille: number, gras: boolean) => {
    pdf.setFont(FAMILLE, gras ? "700" : "400");
    pdf.setFontSize(taille);
  };
  poser(
    l,
    {
      largeur: L,
      couper: (x, taille, gras, l) => {
        f(taille, gras);
        return pdf.splitTextToSize(textePolice(x), l) as string[];
      },
      ecrire: (x, taille, gras, couleur, X, Y) => {
        f(taille, gras);
        pdf.setTextColor(couleur);
        pdf.text(x, X, Y);
      },
      bande: (couleur, X, Y, w, h) => {
        pdf.setFillColor(couleur);
        pdf.rect(X, Y, w, h, "F");
      },
      place: (y, h) => {
        if (y + h <= H - 46) return y;
        pdf.addPage();
        return 50;
      },
    },
    10.5,
    50,
  );
  return pdf.output("blob");
}
