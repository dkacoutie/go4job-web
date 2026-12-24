// Domaines d'etudes : libelles, domaines voisins, mots qui les designent et
// intitules proposes pendant la frappe. Les identifiants sont ceux des regles
// de donnees/selection.json. Un domaine sans formation dans la selection reste
// compris : le resultat propose alors ses voisins.

export type Domaine = {
  id: string;
  nom: string;
  /** Pour une phrase : « Tu restes en gestion ». */
  court: string;
  voisins: string[];
  /** Mots sans accent. « * » final : debut de mot. Un chiffre apres « : » donne le poids (2 par defaut). */
  mots: string;
  /** Suites de mots, separees par « | », memes regles. Elles passent avant les mots seuls. */
  expressions: string;
  /** Intitules proposes pendant la frappe, separes par « | ». */
  filieres: string;
  /** Matieres qui comptent, proposees pour la note. */
  matieres: [string, string];
};

export const DOMAINES: Domaine[] = [
  {
    id: "gestion", nom: "Gestion et management", court: "gestion", voisins: ["économie", "logistique", "droit", "communication", "tourisme"],
    mots: "affaires:1 secretariat:3 digital:1 compta:3 gea:4 gestion* management* manager* managerial* comptab* accounting finance* banque* bancaire* assurance* audit* fiscalite marketing* commerc* vente* sales entreprise* entrepreneur* business* administration:1 rh rhcom:4 grh:3 fcge:4 gec:3 cca:3 mba:3 projet*:1 qualite:1 negoci* tresorerie",
    expressions: "administration des affaires:4|ressources humaines:4|controle de gestion:4|gestion de projet*:4|assistant de direction:4|assistante de direction:4|assistanat de direction:4",
    filieres: "Gestion|Gestion des entreprises|Management|Management de projet|Gestion de projet|Management de projets durables|Comptabilité|Comptabilité et finance|Finance|Finance d'entreprise|Banque et assurance|Audit et contrôle de gestion|Marketing|Marketing digital|Gestion commerciale|Commerce international|Techniques de vente|Ressources humaines|Ressources humaines et communication|Entrepreneuriat|Administration des affaires|Management de la qualité|Économie et gestion",
    matieres: ["Mathématiques ou statistiques", "Comptabilité ou gestion"],
  },
  {
    id: "économie", nom: "Économie", court: "économie", voisins: ["gestion", "mathématiques", "sciences sociales"],
    mots: "statistique:2 statistiques:2 eco:3 econom*:3 econometri*:4 microeconom* macroeconom* politique* publique*:2 ses:2 seg:3 cooperation:1",
    expressions: "developpement international:3|developpement economique:4|politiques economiques:4",
    filieres: "Économie|Économie du développement|Économie internationale|Sciences économiques|Économétrie|Économie de la santé|Économie rurale|Coopération et développement international|Analyse des politiques économiques|Économie et gestion",
    matieres: ["Mathématiques ou statistiques", "Économie"],
  },
  {
    id: "informatique", nom: "Informatique et numérique", court: "informatique", voisins: ["mathématiques", "ingénierie"],
    mots: "telecom*:3 info:3 informati*:3 computer*:3 logiciel*:3 software:3 developpeur*:3 programm*:1 cybersecurite:4 cyber*:3 reseau*:3 data:3 donnees:2 ia:3 ai:2 numerique*:2 digital:1 web:2 cloud:3 miage:4 ida:3 multimedia:2 robot*:1 it:2",
    expressions: "reseaux et telecommunications:5|reseaux et telecoms:5|reseaux telecoms:5|reseaux telecom:5|developpement d applications:4|intelligence artificielle:5|developpement logiciel:4|systemes d information:5|securite informatique:4|developpement web:4|machine learning:4|bases de donnees:4|base de donnees:4|genie logiciel:5|big data:4",
    filieres: "Informatique|Génie logiciel|Développement d'applications|Développement web et mobile|Science des données|Intelligence artificielle|Cybersécurité|Réseaux et télécommunications|Systèmes d'information|Administration systèmes et réseaux|MIAGE|Informatique de gestion|Informatique industrielle",
    matieres: ["Mathématiques", "Informatique"],
  },
  {
    id: "ingénierie", nom: "Ingénierie et techniques", court: "ingénierie", voisins: ["informatique", "mathématiques", "physique-chimie", "logistique", "architecture", "agriculture et environnement"],
    mots: "mines:2 qualite:1 elec:2 froid:3 climatisation:5 meca:3 ingenie*:3 engineering:3 genie*:3 civil:1 batiment*:3 btp:4 construction:2 mecani*:3 electri*:3 electro*:3 electrotechnique:4 automati*:3 energi*:3 solaire*:2 petrol*:3 gaz:2 industri*:2 maintenance:3 materiaux:2 aeronauti*:3 telecom*:2 hydrauli*:3 topograph*:3 hse:3 qhse:3 polytechni*:3 thermi*:3 procedes:3 robotique:4 mecatronique:4 automobile:3 technolog*:1",
    expressions: "hygiene securite environnement:4|energies renouvelables:5|travaux publics:4|genie civil:5",
    filieres: "Génie civil|Bâtiment et travaux publics|Génie électrique|Électrotechnique|Électronique|Génie mécanique|Maintenance industrielle|Énergies renouvelables|Génie énergétique|Pétrole et gaz|Génie industriel|Automatique et robotique|Génie des procédés|Qualité, hygiène, sécurité, environnement|Topographie|Hydraulique|Aéronautique",
    matieres: ["Mathématiques", "Physique"],
  },
  {
    id: "mathématiques", nom: "Mathématiques et statistiques", court: "mathématiques", voisins: ["informatique", "économie", "physique-chimie", "ingénierie"],
    mots: "math*:3 statisti*:3 actuari*:4 probabilit*:3 mpi:2 mpsi:3 calcul:1",
    expressions: "recherche operationnelle:4",
    filieres: "Mathématiques|Mathématiques appliquées|Statistiques|Mathématiques et informatique|Actuariat|Statistique et économie appliquée",
    matieres: ["Mathématiques", "Informatique ou physique"],
  },
  {
    id: "physique-chimie", nom: "Physique et chimie", court: "physique-chimie", voisins: ["ingénierie", "mathématiques", "sciences de la terre", "sciences de la vie"],
    mots: "physi*:3 physics:3 chimi*:3 chemistry:3 pcsi:3 nucleaire:2 optique:2",
    expressions: "physique chimie:5",
    filieres: "Physique|Chimie|Physique-chimie|Chimie industrielle|Physique appliquée",
    matieres: ["Physique", "Mathématiques"],
  },
  {
    id: "santé", nom: "Santé", court: "santé", voisins: ["sciences de la vie", "médecine", "sciences sociales"],
    mots: "medical:2 laboratoire:2 biomedical:2 sante*:3 health:3 infirmi*:4 nursing:4 soin*:2 pharmac*:4 paramedical*:3 kine*:3 epidemiolog*:4 nutrition*:2 dietet*:3 biomedical*:3 hospitalier*:2 laborantin*:3 odontolog*:3 dentaire*:3 orthophon*:4",
    expressions: "soins infirmiers:5|sante publique:5|aide soignant*:4|sage femme:5",
    filieres: "Santé publique|Soins infirmiers|Sage-femme|Pharmacie|Épidémiologie|Nutrition et diététique|Kinésithérapie|Analyses biomédicales|Gestion des services de santé|Odontologie",
    matieres: ["Biologie", "Chimie"],
  },
  {
    id: "médecine", nom: "Médecine", court: "médecine", voisins: ["santé", "sciences de la vie"],
    mots: "medecin*:4 medical:2 medicine:4 chirurgi*:4 pediatri*:3 internat:2",
    expressions: "",
    filieres: "Médecine|Médecine générale|Chirurgie",
    matieres: ["Biologie", "Chimie"],
  },
  {
    id: "sciences de la vie", nom: "Biologie et sciences de la vie", court: "biologie", voisins: ["santé", "agriculture et environnement", "physique-chimie"],
    mots: "chimie:2 bio:3 biolog*:3 biochimi*:4 biotech*:4 svt:3 microbiolog*:4 genetique*:3 agroalimentaire*:2 bcpst:3 biodiversite:2 neurosci*:3 zoolog*:3 botani*:3",
    expressions: "sciences naturelles:3|sciences de la vie:5",
    filieres: "Biologie|Biochimie|Biotechnologies|Sciences de la vie et de la Terre|Microbiologie|Génétique|Biologie cellulaire",
    matieres: ["Biologie", "Chimie"],
  },
  {
    id: "agriculture et environnement", nom: "Agriculture et environnement", court: "agriculture et environnement", voisins: ["sciences de la vie", "sciences de la terre", "ingénierie", "économie", "sciences sociales"],
    mots: "hydrolog*:3 qhse:1 halieuti*:4 agro:3 agri*:3 agro*:3 agronom*:4 environnement*:3 environmental:3 ecolog*:3 durab*:3 sustainab*:3 foret*:3 forest*:3 elevage:3 zootech*:3 peche*:2 aquacult*:3 climat*:3 eau:2 dechets:2 biodiversite:3 faune:3 rse:2 agroalimentaire*:3 agrobusiness:4 agribusiness:4 veterinaire*:2",
    expressions: "developpement durable:5",
    filieres: "Agronomie|Agriculture|Agroforesterie|Environnement|Développement durable|Gestion de l'environnement|Eaux et forêts|Agroalimentaire|Agrobusiness|Zootechnie et élevage|Halieutique et aquaculture|Écologie",
    matieres: ["Biologie", "Chimie"],
  },
  {
    id: "sciences de la terre", nom: "Sciences de la Terre", court: "sciences de la Terre", voisins: ["agriculture et environnement", "ingénierie", "physique-chimie"],
    mots: "topograph*:3 geolog*:4 mines:3 minier*:3 miniere*:3 geoscience*:4 hydrogeolog*:4 geophysi*:4 geomatique:3",
    expressions: "sciences de la terre:5",
    filieres: "Géologie|Mines et géologie|Géosciences|Hydrogéologie|Géophysique|Géomatique",
    matieres: ["Physique", "Géologie ou SVT"],
  },
  {
    id: "droit", nom: "Droit et sciences politiques", court: "droit", voisins: ["sciences sociales", "gestion"],
    mots: "droit*:3 juridi*:3 juriste*:3 law:3 legal:2 notari*:3 notaire:3 politique:2 diplomat*:4 gouvernance:3 fiscalite:1 criminolog*:3",
    expressions: "relations internationales:4|administration publique:5|sciences politiques:4|science politique:4|droits de l homme:5|droits humains:5",
    filieres: "Droit|Droit privé|Droit public|Droit des affaires|Droit international|Droits humains|Sciences politiques|Relations internationales|Administration publique|Diplomatie|Carrières judiciaires",
    matieres: ["Droit ou histoire", "Expression écrite"],
  },
  {
    id: "sciences sociales", nom: "Sciences humaines et sociales", court: "sciences sociales", voisins: ["droit", "économie", "éducation", "communication"],
    mots: "cooperation:2 gouvernance:2 socio:3 sociolog*:4 anthropolog*:4 psycholog*:4 psycho:3 histoire*:3 history:3 geographi*:3 philosoph*:3 philo:3 demograph*:4 social*:2 humanitaire*:3 archeolog*:3 genre:1 criminolog*:3 amenagement:2 urbanis*:3 theolog*:3 religi*:1",
    expressions: "science politique:4|sciences politiques:4|relations internationales:4|developpement international:3|administration publique:3|developpement local:4|action humanitaire:5|sciences humaines:4|sciences sociales:5|travail social:5",
    filieres: "Sociologie|Anthropologie|Psychologie|Histoire|Géographie|Philosophie|Démographie|Travail social|Action humanitaire|Développement local|Aménagement du territoire|Urbanisme|Archéologie",
    matieres: ["Histoire ou philosophie", "Expression écrite"],
  },
  {
    id: "éducation", nom: "Éducation et enseignement", court: "éducation", voisins: ["langues", "sciences sociales"],
    mots: "educ:3 educat*:4 education:4 enseign*:3 pedagog*:4 fle:4 didactique*:4 instituteur*:4 staps:3 sport*:2 teaching:4",
    expressions: "francais langue etrangere:5|formation des adultes:4|petite enfance:5",
    filieres: "Sciences de l'éducation|Enseignement|Français langue étrangère|Petite enfance|Didactique|Sport (STAPS)",
    matieres: ["Expression écrite", "Français"],
  },
  {
    id: "langues", nom: "Langues et lettres", court: "langues et lettres", voisins: ["éducation", "communication", "sciences sociales"],
    mots: "fle:3 philosophie:1 langue*:3 lettres:3 litteratur*:3 lea:4 llce:4 traduct*:4 interpret*:2 anglais:3 english:3 espagnol*:3 allemand*:3 chinois:3 arabe:3 portugais:3 linguisti*:4 francais:2 translation:3",
    expressions: "lettres modernes:5|sciences du langage:5|science du langage:5",
    filieres: "Langues étrangères appliquées (LEA)|Anglais|Espagnol|Allemand|Lettres modernes|Traduction et interprétation|Linguistique|Littérature",
    matieres: ["Expression écrite", "Langue étrangère"],
  },
  {
    id: "logistique", nom: "Logistique et transport", court: "logistique", voisins: ["gestion", "ingénierie", "économie"],
    mots: "aerien:2 logisti*:4 transport*:4 transit:3 portuair*:4 maritime*:3 shipping:3 achats:3 approvisionnement*:3 douane*:3",
    expressions: "chaine d approvisionnement:5|import export:4|supply chain:5",
    filieres: "Logistique|Transport et logistique|Supply chain|Transit et douane|Logistique portuaire|Gestion des achats|Commerce international et logistique|Gestion maritime",
    matieres: ["Mathématiques ou statistiques", "Gestion ou logistique"],
  },
  {
    id: "communication", nom: "Communication et médias", court: "communication", voisins: ["sciences sociales", "gestion", "langues", "arts"],
    mots: "digital*:2 communication*:3 journalis*:4 media*:3 medias:3 publicite:3 audiovisuel*:3 evenementiel*:3 community:2",
    expressions: "information et communication:4|relations publiques:4",
    filieres: "Communication|Communication des entreprises|Journalisme|Audiovisuel|Publicité et relations publiques|Communication digitale",
    matieres: ["Expression écrite", "Langue étrangère"],
  },
  {
    id: "arts", nom: "Arts et design", court: "arts", voisins: ["communication", "architecture", "éducation"],
    mots: "art:3 arts:3 design*:3 graphi*:3 infograph*:4 mode:2 stylisme:4 couture:3 musi*:3 cinema*:3 theatre:3 danse:3 culture:2 patrimoine:3 musee*:3 animation:1",
    expressions: "",
    filieres: "Arts plastiques|Design graphique|Infographie|Mode et stylisme|Cinéma|Musique|Médiation culturelle|Arts et culture",
    matieres: ["Pratique artistique", "Histoire de l'art"],
  },
  {
    id: "architecture", nom: "Architecture", court: "architecture", voisins: ["ingénierie", "arts", "sciences sociales"],
    mots: "architect*:4 paysag*:3 interieur:1 urbanis*:3",
    expressions: "",
    filieres: "Architecture|Architecture d'intérieur|Urbanisme et architecture|Paysage",
    matieres: ["Dessin ou projet", "Mathématiques"],
  },
  {
    id: "tourisme", nom: "Tourisme et hôtellerie", court: "tourisme", voisins: ["gestion", "langues", "communication"],
    mots: "touris*:4 hotel*:4 restauration:3 cuisine:3 hospitality:4 loisirs:2 voyage*:2 gastronom*:3",
    expressions: "",
    filieres: "Tourisme|Hôtellerie et restauration|Management du tourisme|Loisirs et événementiel",
    matieres: ["Langue étrangère", "Gestion"],
  },
];

export const DOMAINE: Record<string, Domaine> = Object.fromEntries(DOMAINES.map((d) => [d.id, d]));

export function nomDomaine(id: string): string {
  return DOMAINE[id]?.nom ?? id;
}

/** « gestion », « gestion et économie ». */
export function listeDomaines(ids: string[]): string {
  const noms = ids.map((d) => DOMAINE[d]?.court ?? d);
  // « gestion + agriculture et environnement » : un seul « et » par phrase.
  if (noms.length > 1 && noms.some((n) => n.includes(" et "))) return noms.join(" + ");
  return noms.length < 2 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

export function voisinsDe(ids: string[]): string[] {
  const s = new Set(ids.flatMap((d) => DOMAINE[d]?.voisins ?? []));
  ids.forEach((d) => s.delete(d));
  return [...s];
}
