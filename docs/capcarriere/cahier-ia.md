# CapCarrière : cahier des compétences de l'IA

Version du 11 décembre 2026, pour la construction de janvier.

## Le principe

Aucune personne de l'équipe ne relit les dossiers. L'IA prépare le dossier comme le ferait un recruteur ou un coach qui connaît le pays visé. Le candidat relit, corrige s'il le faut et envoie lui-même. Tout ce qui suit sert à rendre ce dossier assez bon pour qu'il puisse partir sans relecture humaine, et à donner au candidat les moyens de vérifier ce qui doit l'être.

## 1. Ce que l'IA reçoit et ce qu'elle rend

Entrées :
- le CV actuel du candidat (PDF ou Word), lu par la fonction `cv_extract` qui existe déjà ;
- l'offre visée (lien ou texte), lue par `job_extract` ;
- le pays ou l'organisation qui recrute, et le type de candidature (emploi, concours, bourse, stage) ;
- les réponses du candidat aux questions que l'IA lui pose quand une information manque.

Sorties, pour chaque dossier :
- le CV au format du pays ou de l'organisation, en Word et en PDF ;
- la lettre écrite pour cette offre ;
- une note de lecture ATS sur 100, avec ce qui la fait baisser ;
- la liste des points que le candidat doit vérifier avant l'envoi ;
- la liste des informations encore manquantes, s'il en reste.

## 2. Les normes de CV par pays et par organisation

Chaque règle ci-dessous sera rangée dans un fichier de règles par pays, modifiable sans toucher au code, avec la source officielle et la date de vérification. Avant la mise en service, chaque fiche doit être confirmée sur la source du pays (service public de l'emploi, site officiel de l'organisation).

### France
- Une page, deux au-delà d'une dizaine d'années d'expérience.
- En haut : le poste visé, en reprenant l'intitulé de l'offre quand il correspond au parcours.
- Expériences de la plus récente à la plus ancienne, avec des résultats concrets.
- Photo, âge et situation familiale facultatifs ; l'IA les retire par défaut et le signale au candidat.
- Langues notées avec les niveaux du cadre européen (A1 à C2).
- Diplômes étrangers : ajouter l'équivalence quand le candidat la connaît, sans l'inventer.

### Belgique
- Proche de la France, une à deux pages.
- Les langues pèsent lourd (français, néerlandais, anglais) : niveau précis pour chacune.
- Pour la fonction publique fédérale, la candidature passe par une plateforme en ligne et des épreuves : l'IA prépare les réponses aux rubriques, pas un CV libre.

### Suisse
- Deux pages courantes, photo fréquente.
- Nationalité et type de permis de travail indiqués quand le candidat les donne.
- Le dossier complet attendu comprend souvent les certificats de travail et les diplômes : l'IA dresse la liste des pièces à joindre.

### Canada et Québec
- Pas de photo, pas d'âge, pas d'état civil : l'IA les retire toujours et explique pourquoi.
- Deux pages, des réalisations chiffrées, des verbes d'action.
- Statut de travail à préciser (permis, résidence permanente) quand le candidat le donne.
- Au Québec, CV et lettre en français.

### Europass
- Format européen standard, utile pour les programmes de l'Union européenne, Erasmus et certaines institutions.
- L'IA le propose seulement quand l'offre ou l'appel le demande.

### Nations unies et grandes ONG
- Nations unies : candidature par formulaire en ligne, rempli rubrique par rubrique. L'IA prépare le texte de chaque rubrique et les réponses aux questions de sélection.
- Les compétences sont décrites avec des exemples précis, dans le vocabulaire des valeurs et compétences de l'organisation.
- ONG internationales : CV de deux à trois pages accepté, avec l'expérience de terrain, les bailleurs connus, les langues et la mobilité.

### Afrique de l'Ouest
- Une à deux pages. La photo et l'état civil restent courants, l'IA laisse le candidat choisir.
- Diplômes et établissements bien visibles.
- Concours de la fonction publique : l'IA lit l'avis de concours et dresse la liste des pièces administratives demandées (extrait de naissance, certificat de nationalité, casier judiciaire, diplômes légalisés). Elle ne fabrique aucune de ces pièces.

### Pays anglophones, bourses et fellowships
- Résumé d'une à deux pages, sans photo ni âge.
- Lettre de motivation ou « statement of purpose » qui répond point par point aux critères de l'appel.
- Respect strict du nombre de mots demandé.

## 3. Les règles ATS (logiciels de tri des recruteurs)

Le CV produit doit toujours :
- être un fichier texte (Word ou PDF texte), jamais une image ;
- tenir sur une colonne, sans tableau, zone de texte ni information clé dans l'en-tête ;
- utiliser des titres de rubrique classiques (Expérience professionnelle, Formation, Compétences, Langues) ;
- garder le même format de date partout ;
- reprendre les mots-clés de l'offre, tels qu'ils sont écrits, partout où ils décrivent un fait vrai du parcours ;
- écrire un sigle une fois en entier ;
- éviter les barres ou étoiles de niveau de compétence.

La note ATS sur 100 tient compte de la part des mots-clés de l'offre présents, de la structure, des rubriques attendues et de la longueur. Elle s'accompagne des trois corrections qui la feraient le plus monter.

## 4. La lettre

- Une page au plus, écrite pour cette offre et cette organisation.
- Une ouverture liée au poste, deux ou trois preuves tirées du parcours, puis ce que le candidat apporte à l'organisation.
- Le ton suit le pays : formule de politesse complète en France et en Belgique, plus directe au Canada.
- Aux Nations unies, la lettre est souvent remplacée par les questions du formulaire : l'IA répond à ces questions.

## 5. LinkedIn

- Titre du profil : le poste visé et le domaine.
- Rubrique « Infos » à la première personne, en quelques phrases.
- Expériences cohérentes avec le CV, sans contradiction de dates ni d'intitulés.
- Profil dans la langue du pays visé.
- La mention « en recherche » reste le choix du candidat.

## 6. L'entraînement à l'entretien

- À partir de l'offre, l'IA prépare huit à douze questions probables : motivation, technique, mises en situation.
- Pour les organisations internationales, des questions par compétences, avec la méthode STAR (situation, tâche, action, résultat).
- Le candidat répond à voix haute depuis son téléphone. La réponse est transcrite.
- Retour sur chaque réponse : structure, preuve donnée, durée, ce qu'il faut ajouter ou couper. Jamais de remarque sur l'accent.
- Suivi d'une séance à l'autre : la note de chaque réponse est gardée, offre par offre. Une question notée sous 7 sur 10 revient en tête de la séance suivante, et le candidat peut reprendre seulement ces questions sans nouvel appel à l'IA. Il voit sa moyenne de départ et sa moyenne du jour. Le texte des réponses n'est pas gardé. Pour l'instant le suivi reste sur l'appareil du candidat ; la table qui le fera suivre d'un appareil à l'autre est en brouillon (docs/capcarriere/migration-suivi-entretien-brouillon.sql).

## 7. Les conventions par secteur

- Santé : diplôme, inscription à l'ordre quand elle existe, stages cliniques.
- Banque et finance : résultats chiffrés, conformité, outils.
- Humanitaire et développement : terrain, bailleurs, gestion de projet, sécurité.
- Numérique : projets, technologies, liens vers les travaux.
- Enseignement et recherche : CV académique plus long accepté, publications.
- Mines, BTP, énergie : certifications sécurité et environnement.
- Administration : concours passés, grade, fonctions exercées.

## 8. Les garde-fous qui remplacent la relecture humaine

1. **Ne jamais inventer.** Aucune expérience, aucun diplôme, aucune date, aucun employeur, aucune langue, aucune certification ni aucun chiffre qui ne vienne pas du candidat. L'IA reformule et réorganise ; elle n'ajoute aucun fait.
2. **Demander ce qui manque.** Avant d'écrire, l'IA pose au candidat les questions utiles (un résultat chiffré, une date, un niveau de langue). Sans réponse, elle laisse le champ de côté et le signale.
3. **Se relire avant de livrer.** Un second passage compare chaque phrase du dossier aux informations du candidat et marque toute affirmation qui n'en vient pas. Une phrase marquée est retirée ou transformée en question.
4. **Vérifier le format.** Le dossier est contrôlé contre la fiche du pays : longueur, rubriques, photo et état civil, langue.
5. **Donner la note ATS** et les corrections qui la font monter.
6. **Remettre la liste des points à vérifier** au candidat : intitulés de poste, dates, noms des employeurs, coordonnées, chiffres, nom de l'organisation et référence de l'offre.
7. **Ne rien envoyer.** Le candidat envoie lui-même. La fonction `create_capcarriere_application_draft` qui existe déjà garde ce principe : rien ne part sans sa validation.
8. **Prévenir des arnaques.** Si l'offre demande de l'argent au candidat, l'IA le signale et ne prépare pas le dossier.
9. **Protéger les données.** Les CV passent par l'offre payante de Gemini, car l'offre gratuite autorise Google à se servir des données. Les fichiers sont supprimés après une durée à fixer.
10. **Limiter les abus.** 5 dossiers et 2 entraînements par jour et par compte.

## 9. Ce qui existe déjà et ce qu'il faut construire

Existe : `cv_extract` (lecture du CV), `job_extract` (lecture de l'offre), `jobradar_application_message` (message de candidature JobRadar), `create_capcarriere_application_draft` (brouillon validé par le candidat), la page « Mon CV ».

Écrit le 11 décembre 2026 (branche de l'aperçu, rien d'activé en ligne) :
- les fiches pays et la note ATS : `supabase/functions/_shared/capcarriere/` (countries, ats, grounding) ;
- la préparation du dossier en trois passes (lecture de l'offre avec questions au candidat, rédaction, relecture par une seconde passe de l'IA), puis un dernier filet sans IA qui retire tout chiffre ou employeur absent des informations du candidat : `pipeline.ts`, fonction `capcarriere_outil` (étapes analyser et preparer) ;
- l'entraînement à l'entretien (questions de ce recruteur, retour noté sur chaque réponse, réponse dictée dans le navigateur) : même fonction, étapes questions et retour ;
- le nom, le téléphone et l'e-mail retirés avant chaque appel à l'IA, remis ensuite en haut du CV (`privacy.ts`) ;
- les limites de la formule (10 dossiers et 10 entraînements par semaine), en brouillon de migration non appliqué : `docs/capcarriere/migration-quotas-brouillon.sql` ;
- l'atelier d'essai `/atelier`, visible seulement sur l'aperçu et réservé aux comptes admin ;
- des tests sans IA : `node --experimental-strip-types --test supabase/functions/_shared/capcarriere/tests/pipeline.test.ts`.

Reste à construire :
- le suivi des candidatures et les relances prêtes à envoyer (pas promis sur le site tant qu'il n'existe pas) ;
- le calendrier des concours et des bourses avec rappels (pas promis sur le site tant qu'il n'existe pas) ;
- le profil LinkedIn réécrit (pas promis sur le site tant qu'il n'existe pas) ;
- un jeu d'essai d'une vingtaine de profils fictifs, pour tester chaque pays avant l'ouverture ;
- la vérification de chaque fiche pays sur sa source officielle (champ `verifiedOn`).

## 10. Coût

Au prix de Gemini Flash payant en vigueur à partir du 1er janvier 2027, un dossier coûte entre 25 et 50 FCFA selon sa longueur, et une séance d'entretien de 10 à 20 FCFA. Un utilisateur très actif (100 dossiers et 30 entraînements dans le mois) coûte au plus 5 600 FCFA. Le pire cas, un compte qui atteint chaque jour la limite de 5 dossiers et 2 entraînements, reste sous 9 000 FCFA par mois. Le second passage de vérification et la note ATS peuvent tourner sur Gemini Flash-Lite, moins cher, pour garder de la marge.

## Calendrier des concours et des bourses (aperçu, 12/12)

- 11 pages officielles (calendrierSources.ts). Une lecture IA par page, à température 0, puis des contrôles sans IA (calendrier.ts) : chaque date, âge, diplôme et lien doit se retrouver sur la page lue, sinon il est retiré et le retrait est noté.
- Sans jour annoncé : dernier jour du mois. Sans année : prochaine occurrence, affichée « date habituelle ».
- Une bourse annoncée sur une page de concours est classée bourse d'après son intitulé (typeSelonIntitule). Corrigé dans le code et dans l'instantané ; la fonction déployée (v6) aura la correction au prochain déploiement.
- Première collecte (12/12) : 8 sources lues, 10 entrées, 8 à venir affichées. Non lues : annonces de l'AIP (délai dépassé), Mandela Washington (page refusée 404 au robot), jeunes professionnels BAD (403).
- Table capcarriere_calendrier et fonction capcarriere_calendrier_nuit en place (accord du 12/12), deux passages par nuit, rien n'est effacé, aucun e-mail. La page lit la table et garde l'instantané en secours.
- Rappels proposés : glisser les dates limites des 14 prochains jours dans les alertes JobRadar déjà envoyées, donc aucun e-mail en plus sur le quota Resend.
