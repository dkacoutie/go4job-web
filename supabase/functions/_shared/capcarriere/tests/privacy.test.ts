// Ce qui part vers l'IA. Tous les CV sont inventes : noms, numeros et adresses fictifs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { anonymize, masquerContacts, stripLeaks } from "../privacy.ts";

const absent = (out: string, mots: string[]) => mots.forEach((m) => assert.ok(!out.toLowerCase().includes(m.toLowerCase()), `« ${m} » est resté dans : ${out}`));
const present = (out: string, mots: string[]) => mots.forEach((m) => assert.ok(out.includes(m), `« ${m} » a disparu de : ${out}`));

test("CV complet, fiche vide : le nom en tête, les coordonnées et la naissance sortent", () => {
  const out = anonymize(`Maya LORENS
12 rue des Acacias, Valmora
Née le 14/03/2004 à Port-Salines, célibataire
Tél : +000 555 01 42 / 07 12 34 56 78 / 555 0142
maya.lorens@exemple.com
Passeport n° 12AB34567

EXPÉRIENCE
Stagiaire, Coopérative Terres d'Aval, 2024 - 2026 : 320 questionnaires, budget de 12 500 000 FCFA
Stage encadré par Mme Clara Vautrin, responsable des achats

RÉFÉRENCES
Paul Tessier, directeur de la coopérative, 77 123 45 67
Inès Bréval, professeure

LANGUES
Français, anglais B2`);
  absent(out, ["Maya", "Lorens", "Acacias", "14/03/2004", "Port-Salines", "555", "12AB34567", "Vautrin", "Tessier", "Bréval", "77 123"]);
  present(out, ["Coopérative Terres d'Aval", "2024 - 2026", "320 questionnaires", "12 500 000 FCFA", "responsable des achats", "Français, anglais B2"]);
});

test("téléphones locaux de 8 à 10 chiffres, sans indicatif ni mot devant", () => {
  for (const n of ["07 12 34 56", "90 12 34 56", "77 123 45 67", "6 70 12 34 56", "0470 12 34 56", "0470/12.34.56", "079 123 45 67", "06.11.22.33.44", "0712345678", "77123456", "670123456", "514-555-0199", "(514) 555-0199", "+221 77 123 45 67", "00229 01 97 12 34 56"]) {
    const out = anonymize(`Comptable, Valmora\n${n}\nLicence de gestion`);
    assert.ok(!/\d{2}/.test(out), `« ${n} » laisse des chiffres : ${out}`);
    present(out, ["Comptable", "Licence de gestion"]);
  }
});

test("les faits du parcours restent", () => {
  const faits = [
    "Licence, 2021 2024, moyenne 14,2/20, 6e sur 118 étudiants",
    "Master 2022-2024",
    "1 200 ménages suivis, 3 500 000 FCFA gérés, 12000000 FCFA de ventes",
    "Hausse de 35 % en 10 mois, équipe de 25 personnes",
    "Du 01/09/2023 au 30/06/2024, stage de 3 mois",
    "Permis de conduire B, Excel 2019, ISO 9001, Python 3.12",
    "Chef de projet, route nationale 7, 45 km de voirie",
    "Références de chantiers : pont de Valmora, 2023",
    "10 ans d'expérience en santé publique",
    "Adresse e-mail professionnelle gérée pour 40 clients",
  ];
  for (const f of faits) assert.equal(anonymize(f), f);
});

test("adresses, boîtes postales et logements", () => {
  for (const a of ["Adresse : quartier des Lilas, derrière la pharmacie", "45 bis avenue du Port", "01 BP 1234 Valmora 01", "B.P. 512", "Rue 12, porte 45", "Villa 27", "221 Baker Street", "Address: 14 Hill Road, Northfield"]) {
    const out = anonymize(`${a}\nInfirmier diplômé`);
    present(out, ["[adresse]", "Infirmier diplômé"]);
    assert.ok(!/\d{2}/.test(out), out);
  }
});

test("naissance et âge, en français et en anglais", () => {
  for (const n of ["Né le 3 mars 1998 à Valmora", "Née en 2001", "Date de naissance : 03-03-1998", "Date of birth: March 3, 1998", "Born on 3 March 1998", "Âge : 27 ans", "Âgée de 24 ans"]) {
    const out = anonymize(`${n}\nMaster obtenu en 2020`);
    assert.ok(!/1998|2001|27|24/.test(out), out);
    present(out, ["Master obtenu en 2020"]);
  }
});

test("numéros de pièces", () => {
  for (const n of ["CNI : CI0012345678", "Carte d'identité n° 123456789", "Passport number: X1234567", "Numéro étudiant : 20231457", "Matricule 45871 B", "Titre de séjour 9903004512"]) {
    assert.ok(!/\d{4}/.test(anonymize(n)), anonymize(n));
  }
});

test("le nom se retrouve sans accent, en capitales et par morceaux", () => {
  const out = anonymize("KONE Awa. Dossier de Mme Koné. awa a coordonné trois équipes.", { nom: "Awa Koné" });
  absent(out, ["kone", "koné", "awa"]);
  present(out, ["coordonné trois équipes"]);
});

test("un intitulé de poste en tête n'est pas pris pour un nom", () => {
  present(anonymize("Développeur Web Senior\nCinq projets livrés"), ["Développeur Web Senior"]);
  present(anonymize("CURRICULUM VITAE\nInfirmier"), ["CURRICULUM VITAE"]);
});

test("l'offre garde ses informations publiques, sans les coordonnées", () => {
  const out = masquerContacts("ONG Horizon, 12 rue du Port, Valmora. Écrire à rh@exemple.org ou +000 555 01 42 12");
  present(out, ["12 rue du Port", "ONG Horizon"]);
  absent(out, ["rh@exemple.org"]);
});

test("les marques de retrait ne ressortent pas dans les documents", () => {
  assert.equal(stripLeaks("Stage encadré par [personne] [adresse] [naissance]"), "Stage encadré par");
});

// Douze CV inventes, de formes et de pays differents : [texte, ce qui part, ce qui reste].
const NOMS = ["Baraka Nsimba", "Léa Fontanel", "Aminata Sow", "John Okoro", "Tiana Rabe", "Yassine Amrani", "Oumou Diarisso", "Tomasz Wielki", "Paul-Henri Nguema", "Priya Raman", "Fatou Kante", "Hassan Mahamat Idriss"];
const CVS: [string, string[], string[]][] = [
["CURRICULUM VITAE\nNom : Baraka Nsimba\nSexe : M\nEtat civil : célibataire\nNé à Lumora, le 22 août 1999\nTel 0812 345 678\nBaraka_nsimba@exemple.cd\nLicence en droit 2018-2022, Université de Lumora\nStage au cabinet Mbuyi & Associés (2023), 40 dossiers",["Baraka","Nsimba","22 août 1999","0812 345 678"],["Licence en droit 2018-2022","40 dossiers","Mbuyi & Associés"]],
["Léa Fontanel – Assistante RH\nRés. Les Oliviers, bât. C, 3e étage, 13200 Montclair\n06 12 34 56 78 · lea.fontanel@exemple.fr · 26 ans\nPermis B\n2021-2024 : Assistante RH, Groupe Sorel, 120 salariés\nRéférence : Marc Duvallon (DRH) 04 91 00 00 00",["Fontanel","Oliviers","06 12","26 ans","Duvallon","04 91"],["Groupe Sorel, 120 salariés","Permis B"]],
["SOW Aminata\nHLM Grand Large villa n° 114 Port-Salines\n(+000) 77 555 12 34\nCNI 1 234 1998 05678\nTechnicienne de laboratoire, 2020 à 2025, 300 analyses par semaine",["SOW","Aminata","villa n° 114","77 555","1 234 1998 05678"],["300 analyses par semaine","2020 à 2025"]],
["John Okoro\n14, Hill Crescent, Northfield NF2 8QT\nMobile 07700 900123\nDOB 04.02.1997\nNationality: fictional\nData analyst, Northfield Bank, 2019-2024, cut reporting time by 30%\nReferees: Dr Helen Marsh, Head of Data, helen.marsh@example.org",["Okoro","Hill Crescent","07700 900123","04.02.1997","Marsh"],["cut reporting time by 30%","2019-2024"]],
["Je m'appelle Tiana Rabe, j'habite au lot II J 45 à Valmora, joignable au 034 12 345 67. J'ai travaillé 2 ans chez Terres d'Aval avec mon chef Hery Solofo. J'ai vendu 1 500 sacs en 2024.",["Tiana","Rabe","lot II J 45","034 12 345 67","Hery Solofo"],["1 500 sacs en 2024","2 ans"]],
["Yassine Amrani | Ingénieur génie civil | 0661-234567 | yamrani@exemple.ma | Hay Salam rue 7 n 12\nCIN BK123456\n2020 – 2025 Bureau Atlas : 18 ponts, 45 M MAD\nEncadrant : Pr. Naji Belkadi",["Amrani","0661-234567","rue 7","BK123456","Belkadi"],["18 ponts, 45 M MAD","2020 – 2025"]],
["Prénom : Oumou\nNom : Diarisso\nContact : 65 43 21 09 ou 98.76.54.32\noumou.d@exemple.ml\nBamagan, quartier Hippodrome 2, rue 224, porte 18\nSage-femme d'État, promotion 2019\n2019-2023 CSCOM de Lumora : 45 accouchements par mois",["Oumou","Diarisso","65 43 21 09","98.76.54.32","Hippodrome","rue 224","porte 18"],["promotion 2019","45 accouchements par mois","CSCOM de Lumora"]],
["Tomasz Wielki\nRue des Tilleuls 48 boîte 3\n1050 Montbrume\nGSM 0499/45.67.89\nDate de naissance 5/7/2000\nN° de registre national 00.07.05-123.45\nBachelier en comptabilité, Haute école du Parc, 2022\nJob étudiant : 16 h par semaine chez Boulangerie Paulin",["Tomasz","Wielki","Tilleuls","0499/45.67.89","5/7/2000","00.07.05-123.45"],["Bachelier en comptabilité, Haute école du Parc, 2022","16 h par semaine"]],
["CV – NGUEMA Paul-Henri\nBP : 8842 Port-Clair\nTél. (+000) 066 12 34 56 / 074 98 76 54\nMarié, 3 enfants, 34 ans\nComptable principal, 2016 à ce jour, clôture en 5 jours\nPersonnes à contacter\nEssono Martine, chef comptable, 066 55 44 33\nAbbé Luc Moretti",["NGUEMA","Paul-Henri","8842","066 12 34 56","074 98 76 54","34 ans","Essono","Moretti"],["2016 à ce jour, clôture en 5 jours"]],
["Priya Raman\n(647) 555-0133 | priya.raman@example.ca | 88 Elm Ridge Drive, Unit 4, Northfield, ON M4B 1B3\nStudent ID 1004567890\nEDUCATION\nBSc Biology, Northfield University, 2021-2025, GPA 3.6/4\nLab assistant under Prof. Alan Whitcombe, 12 experiments",["Priya","Raman","555-0133","Elm Ridge","M4B 1B3","1004567890","Whitcombe"],["GPA 3.6/4","12 experiments","2021-2025"]],
["Bonjour, moi c'est Fatou Kante, 22 ans, étudiante en L3 de géographie. Mon numéro c'est le 78 456 12 30. J'ai fait 4 mois à la mairie de Port-Salines avec Monsieur Diop Alioune, où j'ai classé 600 dossiers.",["Fatou","Kante","22 ans","78 456 12 30","Alioune"],["L3 de géographie","4 mois à la mairie de Port-Salines","600 dossiers"]],
["HASSAN MAHAMAT IDRISS\nVillage de Koro, à côté du marché\n+000 63 45 67 89\nNationalité fictive, né en 1995\nChauffeur logistique, permis C, 8 ans, 120 000 km sans accident",["HASSAN","MAHAMAT","Koro","63 45 67 89","1995"],["8 ans, 120 000 km sans accident","permis C"]],
];

test("douze CV inventés, avec le nom rempli dans la fiche", () => {
  CVS.forEach(([texte, part, reste], i) => {
    const out = anonymize(texte, { nom: NOMS[i] });
    absent(out, part);
    present(out, reste);
  });
});
