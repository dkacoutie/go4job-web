// Articles du blog emploi JobRadar, ecrits dans la voix d'Ama (decembre 2026).
// Fichier genere a partir des textes relus dans le doc "JobRadar : blog conseils
// emploi". Pour corriger un article, modifier le texte ici directement.
//
// Chaque article n'apparait sur le site qu'a partir de sa date publishedAt
// (voir isCareerArticlePublished dans careerArticlesContent.ts) : on peut donc
// en ajouter plusieurs d'avance, ils sortent seuls le jour prevu.

import type { CareerArticle } from "./careerArticlesContent";

export const AMA_BLOG_ARTICLES: CareerArticle[] = [
  {
    "slug": "reconnaitre-fausse-offre-emploi",
    "title": "Fausse offre d'emploi : les signes qui doivent t'arrêter avant d'envoyer ton dossier",
    "description": "Frais de dossier, faux logo, numéro WhatsApp inconnu : comment vérifier une offre avant de donner ton argent ou tes papiers.",
    "category": "Se protéger",
    "author": "ama",
    "publishedAt": "2026-12-17",
    "intro": "En juillet 2026, la CIE a dû démentir une fausse note de recrutement qui tournait sur WhatsApp et Facebook, avec logo, cachet et signature. En janvier, le ministère des Eaux et Forêts démentait un faux concours. Les arnaqueurs copient les vraies entreprises, et leurs annonces ressemblent de plus en plus aux vraies. Voici ce qu'il faut regarder avant de répondre à une offre.",
    "blocks": [
      {
        "kind": "h2",
        "text": "On te demande de l'argent : tu t'arrêtes là"
      },
      {
        "kind": "p",
        "text": "Une vraie entreprise ne fait pas payer pour embaucher. Frais de dossier, visite médicale à régler d'avance, formation obligatoire payante, caution pour le badge ou la tenue : dès qu'un montant apparaît avant la signature du contrat, coupe l'échange. Même pour 2 000 FCFA. La première somme demandée est souvent petite, et la suivante arrive vite."
      },
      {
        "kind": "p",
        "text": "Le dépôt Mobile Money sur un numéro personnel est le signe le plus courant. Aucun recruteur sérieux ne te demandera d'envoyer de l'argent sur Orange Money, MTN MoMo, Moov Money ou Wave pour « valider » ta candidature."
      },
      {
        "kind": "h2",
        "text": "L'offre n'existe nulle part ailleurs"
      },
      {
        "kind": "p",
        "text": "Avant de postuler, cherche sur Google le nom de l'entreprise suivi du mot « recrutement ». Va ensuite sur son site officiel ou sur sa page Facebook, celle qui a un historique de publications depuis des années. Si l'offre n'y figure pas, méfie-toi."
      },
      {
        "kind": "p",
        "text": "Les grandes entreprises recrutent par leur propre espace carrière. La CIE l'a rappelé dans son démenti : ses candidatures d'emploi et de stage passent uniquement par sa plateforme officielle, jamais par une note relayée sur WhatsApp ou Facebook."
      },
      {
        "kind": "h2",
        "text": "Les contacts sonnent faux"
      },
      {
        "kind": "ul",
        "items": [
          "Une grande société qui écrit depuis une adresse en @gmail.com, @yahoo.fr ou @outlook.com. Les vraies entreprises utilisent en général leur propre nom de domaine.",
          "Un seul moyen de contact : un numéro WhatsApp sans nom, parfois étranger.",
          "Un nom d'entreprise presque identique au vrai, avec une lettre en plus ou en moins.",
          "Un recruteur qui refuse de te donner l'adresse des bureaux."
        ]
      },
      {
        "kind": "h2",
        "text": "Tout va trop vite, tout est trop beau"
      },
      {
        "kind": "p",
        "text": "« Recrutement immédiat, 150 postes, sans diplôme, 350 000 FCFA par mois, réponds avant ce soir. » La pression du temps sert à t'empêcher de réfléchir ou de demander conseil à quelqu'un. Un salaire très au-dessus du marché pour un poste qui ne demande rien doit t'alerter."
      },
      {
        "kind": "p",
        "text": "Même chose pour un entretien qui se résume à un message vocal, ou un rendez-vous fixé dans un hôtel, un domicile ou un lieu qui n'a rien d'un bureau."
      },
      {
        "kind": "h2",
        "text": "On te réclame tes papiers trop tôt"
      },
      {
        "kind": "p",
        "text": "Copie de ta CNI, photo de ton passeport, diplômes : entre de mauvaises mains, ces documents servent à ouvrir des comptes ou à monter des fraudes en ton nom. Une entreprise en a besoin au moment de l'embauche, rarement avant le premier entretien. Quant à ton code secret Mobile Money, personne n'en a jamais besoin."
      },
      {
        "kind": "h2",
        "text": "Les faux concours de la fonction publique"
      },
      {
        "kind": "p",
        "text": "Les concours administratifs attirent beaucoup d'arnaques, avec des « places réservées » à acheter. En janvier 2026, le ministère des Eaux et Forêts a démenti un prétendu concours d'agents techniques annoncé sur les réseaux sociaux. Les vraies inscriptions passent par les sites officiels des ministères et des écoles, avec un calendrier publié. Une place à un concours ne s'achète pas."
      },
      {
        "kind": "h2",
        "text": "Tu as un doute ? Voici quoi faire"
      },
      {
        "kind": "ol",
        "items": [
          "N'envoie ni argent ni document tant que tu n'as pas vérifié.",
          "Appelle l'entreprise sur le numéro de son site officiel (pas celui de l'annonce) et demande si ce recrutement existe.",
          "Fais des captures d'écran de l'annonce et de vos échanges.",
          "Si tu as déjà payé ou envoyé tes papiers, va voir la Plateforme de lutte contre la cybercriminalité (PLCC). Elle a enregistré 12 100 affaires en 2024, et l'escroquerie sur Internet est celle qui a coûté le plus cher aux victimes.",
          "Préviens ton entourage : ces annonces circulent beaucoup dans les groupes WhatsApp de famille et d'amis."
        ]
      },
      {
        "kind": "p",
        "text": "Sur JobRadar, chaque offre affiche sa source d'origine, pour que tu puisses vérifier qui publie. Si une annonce te paraît douteuse, le bouton « Signaler cette offre » est sur sa fiche. Et retiens bien ceci : JobRadar ne te demandera jamais d'argent pour obtenir un emploi."
      }
    ]
  },
  {
    "slug": "cv-ats-logiciel-recrutement",
    "title": "ATS : comment faire lire ton CV par le logiciel qui trie les candidatures",
    "description": "De plus en plus d'entreprises reçoivent les CV sur une plateforme en ligne. Voici comment écrire un CV que ces logiciels lisent sans erreur.",
    "category": "CV",
    "author": "ama",
    "publishedAt": "2026-12-23",
    "intro": "Tu postules sur le site carrière d'une grande entreprise, tu remplis le formulaire, tu joins ton CV, puis plus rien. Dans bien des cas, ton dossier est d'abord passé par un ATS. Le mot impressionne. On va voir ce qu'il y a derrière, et comment préparer ton CV pour qu'il passe sans accroc.",
    "blocks": [
      {
        "kind": "h2",
        "text": "Un ATS, c'est quoi ?"
      },
      {
        "kind": "p",
        "text": "ATS veut dire Applicant Tracking System, en français logiciel de suivi des candidatures. L'entreprise y publie ses offres, reçoit les dossiers, les range et les filtre. Quand tu postules depuis un espace carrière avec un formulaire en ligne, il y a de fortes chances qu'un ATS tourne derrière."
      },
      {
        "kind": "p",
        "text": "C'est aussi le cas en Côte d'Ivoire. La CIE, par exemple, reçoit ses candidatures d'emploi et de stage uniquement sur une plateforme en ligne. Beaucoup de multinationales, de banques et d'ONG travaillent de la même façon."
      },
      {
        "kind": "h2",
        "text": "Ce que fait vraiment le logiciel"
      },
      {
        "kind": "p",
        "text": "L'ATS lit ton CV et range ce qu'il y trouve dans des cases : nom, téléphone, postes occupés, dates, diplômes, compétences. Le recruteur fouille ensuite cette base avec des mots-clés comme « comptable », « SYSCOHADA », « Sage » ou « permis B », ou trie selon les réponses au formulaire."
      },
      {
        "kind": "p",
        "text": "Tu liras peut-être que « 75 % des CV sont rejetés par les robots ». Personne n'a jamais montré d'où sort ce chiffre. Le risque réel est plus terre à terre : un CV mal lu arrive devant le recruteur avec des cases vides, ou n'apparaît pas quand il cherche le bon mot."
      },
      {
        "kind": "h2",
        "text": "La mise en page qui passe"
      },
      {
        "kind": "ul",
        "items": [
          "Une seule colonne. Un CV en deux colonnes se lit parfois dans le désordre, et ton expérience se retrouve mélangée avec tes langues.",
          "Aucune information importante dans un tableau, une image, une zone de texte, l'en-tête ou le pied de page. Ton nom et ton numéro écrits dans une jolie bannière en image sont invisibles pour le logiciel.",
          "Des titres de rubrique classiques : « Expérience professionnelle », « Formation », « Compétences », « Langues ». Les titres originaux du genre « Mon aventure » perdent le logiciel.",
          "Une police simple comme Arial ou Calibri, et des puces rondes.",
          "Des dates au même format partout, par exemple « 03/2024 - 11/2025 »."
        ]
      },
      {
        "kind": "h2",
        "text": "Word ou PDF ?"
      },
      {
        "kind": "p",
        "text": "Suis d'abord la consigne de l'offre. Sans consigne, un PDF créé depuis Word ou Google Docs se lit très bien. Un PDF qui n'est qu'une photo ou un scan de ton CV papier ne se lit pas du tout : le logiciel n'y voit qu'une image."
      },
      {
        "kind": "p",
        "text": "Fais ce test : ouvre ton PDF et essaie de sélectionner une phrase. Si tu n'y arrives pas, l'ATS n'y arrivera pas non plus."
      },
      {
        "kind": "h2",
        "text": "Les mots-clés de l'offre"
      },
      {
        "kind": "p",
        "text": "Relis l'annonce et souligne les compétences, les logiciels, les diplômes et les intitulés de poste qui reviennent. Quand ils correspondent à ton parcours, reprends-les avec les mêmes mots. Si l'offre parle d'« assistante de direction », écris « assistante de direction » plutôt que « secrétaire ». Pour les sigles, mets la forme longue une fois : « Gestion axée sur les résultats (GAR) »."
      },
      {
        "kind": "p",
        "text": "Reste honnête. Copier des compétences que tu n'as pas te fera passer le premier tri, et tomber à l'entretien."
      },
      {
        "kind": "h2",
        "text": "Le formulaire compte autant que le CV"
      },
      {
        "kind": "p",
        "text": "Beaucoup de plateformes demandent des champs en plus : niveau d'études, années d'expérience, prétentions salariales, date de disponibilité. Remplis-les tous, avec les mêmes informations que sur ton CV. Un champ vide ou une contradiction, comme cinq ans d'expérience dans le formulaire et trois dans le CV, peut suffire à te sortir de la sélection."
      },
      {
        "kind": "h2",
        "text": "Avant d'envoyer"
      },
      {
        "kind": "p",
        "text": "Nomme ton fichier proprement, par exemple CV_Awa_Kone_Comptable.pdf. Vérifie ton numéro et ton adresse e-mail une dernière fois. Garde aussi une copie de l'offre : quand l'entreprise t'appellera trois semaines plus tard, tu sauras de quel poste elle parle."
      },
      {
        "kind": "p",
        "text": "Sur JobRadar, le guide CV gratuit t'explique comment reprendre les mots-clés d'une offre, et tu le reçois directement sur WhatsApp."
      }
    ]
  },
  {
    "slug": "premier-cv-sans-experience",
    "title": "Premier CV sans expérience : quoi mettre quand tu sors de l'école",
    "description": "Stage, projets d'école, associations, petits boulots : comment remplir un CV d'une page quand tu cherches ton premier emploi ou ton stage.",
    "category": "Premier emploi",
    "author": "ama",
    "publishedAt": "2027-01-07",
    "intro": "Tu viens d'avoir ton BTS, ta licence ou ton master, et la rubrique « Expérience » de ton CV te paraît vide. Elle l'est moins que tu crois. Un recruteur qui embauche un débutant sait très bien que tu n'as pas dix ans de carrière. Il cherche des preuves que tu sais travailler, apprendre et tenir tes engagements.",
    "blocks": [
      {
        "kind": "h2",
        "text": "Une page suffit"
      },
      {
        "kind": "p",
        "text": "Pour un premier emploi ou un stage, une page bien remplie se lit mieux que deux pages gonflées. Le recruteur doit trouver en quelques secondes ce que tu sais faire et ce que tu cherches."
      },
      {
        "kind": "h2",
        "text": "Commence par une phrase qui dit ce que tu cherches"
      },
      {
        "kind": "p",
        "text": "Juste sous ton nom, écris une ligne claire. Par exemple : « Diplômée d'un BTS finance comptabilité, je cherche un stage pré-emploi en cabinet comptable à Abidjan. » Le recruteur sait tout de suite où te placer."
      },
      {
        "kind": "p",
        "text": "Laisse de côté les qualités en série du type « dynamique, rigoureuse, motivée ». Tout le monde les écrit, donc personne ne les lit."
      },
      {
        "kind": "h2",
        "text": "Ce qui compte comme expérience"
      },
      {
        "kind": "p",
        "text": "Tout ce que tu as fait avec de vraies responsabilités peut entrer dans ton CV, même sans fiche de paie :"
      },
      {
        "kind": "ul",
        "items": [
          "Ton stage de fin d'études ou de validation de diplôme, même court.",
          "Un projet d'école ou ton mémoire, surtout s'il touche au métier visé : une étude de marché, une petite application, un audit.",
          "La boutique familiale où tu tenais la caisse ou le cahier de comptes.",
          "Un rôle dans une association, un club, une communauté religieuse ou un mouvement de jeunesse : trésorier, organisatrice d'événements, responsable de la communication.",
          "Les petits boulots : vente, livraison, cours à domicile, saisie de données.",
          "Le bénévolat, par exemple pendant une campagne de santé ou un festival."
        ]
      },
      {
        "kind": "p",
        "text": "Pour chaque ligne, dis ce que tu as fait et ce que ça a donné. « Tenue de la caisse de la boutique familiale, environ 60 clients par jour » en dit beaucoup plus que « aide au commerce familial »."
      },
      {
        "kind": "h2",
        "text": "Ta formation passe en premier"
      },
      {
        "kind": "p",
        "text": "Quand l'expérience est mince, mets la formation en haut. Indique le diplôme, l'école, la ville et l'année. Ajoute les cours qui collent au poste, comme « Fiscalité ivoirienne » ou « Comptabilité SYSCOHADA », et le thème de ton mémoire s'il parle de lui-même."
      },
      {
        "kind": "h2",
        "text": "Des compétences qu'on peut vérifier"
      },
      {
        "kind": "p",
        "text": "Écris des compétences précises : Excel avec les tableaux croisés dynamiques, Sage, Canva, permis B, anglais niveau intermédiaire. On peut te tester dessus en entretien, alors donne ton vrai niveau."
      },
      {
        "kind": "h2",
        "text": "Ce que tu peux retirer"
      },
      {
        "kind": "ul",
        "items": [
          "L'adresse e-mail fantaisiste : prends une adresse du type prenom.nom@gmail.com.",
          "Les informations sans rapport avec le poste, comme le nom de tes parents ou ta religion.",
          "La photo floue ou prise en soirée. Si tu mets une photo, choisis-la nette, sur fond clair, en tenue sobre.",
          "Les fautes d'orthographe. Fais relire ton CV par quelqu'un avant de l'envoyer."
        ]
      },
      {
        "kind": "h2",
        "text": "Le stage pré-emploi, une vraie porte d'entrée"
      },
      {
        "kind": "p",
        "text": "En Côte d'Ivoire, l'Agence Emploi Jeunes propose des stages pré-emploi en entreprise et dans l'administration. Depuis le 1er janvier 2026, la prime de ces stages est passée à 75 000 FCFA, dans le public comme dans le privé. Renseigne-toi auprès de l'antenne de l'agence dans ta région, et inscris-toi uniquement par ses canaux officiels."
      },
      {
        "kind": "p",
        "text": "Sur JobRadar, tape « stage » dans la recherche pour voir les offres du moment. Tu peux aussi créer une alerte gratuite : tu es prévenu dès qu'un stage sort dans ta ville."
      }
    ]
  },
  {
    "slug": "candidature-par-email",
    "title": "Postuler par e-mail : l'objet, le message et les pièces jointes qui font bonne impression",
    "description": "Beaucoup d'offres en Côte d'Ivoire demandent d'envoyer son dossier par e-mail. Voici comment écrire un mail de candidature qu'on a envie d'ouvrir.",
    "category": "Candidature",
    "author": "ama",
    "publishedAt": "2027-01-14",
    "intro": "« Envoyez CV et lettre de motivation à recrutement@... » Beaucoup d'offres publiées en Côte d'Ivoire se terminent par cette phrase. Derrière, le recruteur reçoit des dizaines de mails, parfois des centaines. Le tien doit se retrouver facilement, se lire vite et arriver complet du premier coup.",
    "blocks": [
      {
        "kind": "h2",
        "text": "L'objet du mail"
      },
      {
        "kind": "p",
        "text": "L'objet est la première chose que le recruteur voit, et souvent ce qu'il tape dans sa boîte pour retrouver les candidatures. Reprends l'intitulé de l'offre et sa référence, puis ton nom. Par exemple : « Candidature : Assistant comptable, réf. AC-2026-14, Awa Koné »."
      },
      {
        "kind": "p",
        "text": "Si l'annonce impose un objet précis, recopie-le à la lettre. Certains recruteurs trient les mails uniquement sur ce texte."
      },
      {
        "kind": "h2",
        "text": "Le message"
      },
      {
        "kind": "p",
        "text": "Le corps du mail tient en quelques lignes. Ta lettre de motivation est en pièce jointe, inutile de la recopier. Tu peux suivre ce modèle et l'adapter :"
      },
      {
        "kind": "quote",
        "lines": [
          "Bonjour Madame, Monsieur,",
          "Je vous adresse ma candidature au poste d'assistant comptable (réf. AC-2026-14) publié sur votre site le 9 janvier.",
          "Titulaire d'un BTS finance comptabilité, j'ai fait un stage de six mois en cabinet, où je m'occupais de la saisie des pièces et des rapprochements bancaires.",
          "Vous trouverez ci-joint mon CV et ma lettre de motivation. Je reste disponible pour un entretien aux dates qui vous conviennent.",
          "Cordialement,",
          "Awa Koné",
          "07 00 00 00 00"
        ]
      },
      {
        "kind": "h2",
        "text": "Les pièces jointes"
      },
      {
        "kind": "ul",
        "items": [
          "En PDF, sauf consigne contraire. Un fichier Word peut s'ouvrir avec une mise en page cassée sur le téléphone du recruteur.",
          "Bien nommées : CV_Awa_Kone.pdf et Lettre_Awa_Kone.pdf. Oublie « scan001.pdf » ou « CV final final (2).docx ».",
          "Légères : moins de 2 Mo au total si possible. Une photo de document prise au téléphone pèse lourd, alors passe par une application de scan ou exporte en PDF.",
          "Seulement ce que l'offre demande. Les diplômes et la pièce d'identité viennent plus tard, sauf si l'annonce les exige, et seulement si tu as vérifié que l'entreprise existe."
        ]
      },
      {
        "kind": "h2",
        "text": "Depuis ton téléphone"
      },
      {
        "kind": "p",
        "text": "Beaucoup de candidats envoient leur dossier depuis leur téléphone, et ça marche très bien. Vérifie seulement que les pièces jointes ont fini de se charger avant d'appuyer sur Envoyer. Le mieux est de t'envoyer le mail à toi-même une première fois : tu vois exactement ce que le recruteur recevra."
      },
      {
        "kind": "h2",
        "text": "Les erreurs qui coûtent cher"
      },
      {
        "kind": "ul",
        "items": [
          "Un mail vide avec seulement les pièces jointes.",
          "Plusieurs entreprises en copie du même mail : chacune voit que tu as écrit à tout le monde.",
          "Une adresse d'expéditeur peu sérieuse.",
          "Une lettre recyclée où traîne encore le nom d'une autre entreprise."
        ]
      },
      {
        "kind": "h2",
        "text": "Et après l'envoi ?"
      },
      {
        "kind": "p",
        "text": "Note la date d'envoi quelque part. Sans réponse au bout d'une dizaine de jours, tu peux relancer une fois, poliment : rappelle le poste, la date de ta candidature et redis ton intérêt. Une relance suffit."
      },
      {
        "kind": "p",
        "text": "Sur JobRadar, quand une offre donne une adresse e-mail, le bouton « Préparer ma candidature » sur sa fiche te propose l'objet et le message, écrits à partir de l'annonce. Une candidature prête est offerte chaque semaine. Tu relis, tu ajustes, et c'est toi qui envoies."
      }
    ]
  }
];
