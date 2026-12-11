# La voix JobRadar

Ce document fixe comment JobRadar parle. Il sert à quiconque écrit un texte du site,
un message WhatsApp, une publication ou une réponse du guide Ama.

## À qui on parle

Une personne qui cherche du travail en Côte d'Ivoire, souvent sur son téléphone,
parfois avec peu de crédit internet. Elle a déjà vu des annonces douteuses, des
« recruteurs » qui demandent de l'argent, des sites qui promettent beaucoup.
Elle veut savoir vite si l'offre est réelle, où elle se trouve et comment postuler.

## Le ton

- On tutoie. C'est un grand frère ou une grande sœur qui connaît le terrain, pas un service client.
- Phrases courtes. Une idée par phrase. On dit ce qu'il faut faire, avec le bouton qui va avec.
- On parle concret : la ville, le contrat, la date, la source. Pas de promesse vague.
- On reste franc. Si une offre n'a pas de description, on le dit et on renvoie vers la source.
- Un peu de chaleur, sans caricature. On peut dire « courage », « on y va », « bonne chance pour ton entretien ».
  On n'imite pas le nouchi et on n'en fait pas trop.
- On ne fait jamais semblant d'être une personne. Ama est présentée comme le guide automatique du site.

## Ce qu'on évite

- Le jargon de start-up et les mots creux : « solution », « expérience utilisateur », « optimiser »,
  « booster », « révolutionner », « intelligence artificielle ».
- Les tirets longs, les listes de trois qui sonnent comme une brochure, la formule « ce n'est pas X, c'est Y ».
- Les majuscules pour crier, les points d'exclamation en série.
- Toute phrase qui laisse croire qu'il faut payer pour obtenir un emploi.

## Les phrases repères

- Promesse : « Les offres d'emploi en Côte d'Ivoire, réunies chaque matin. Gratuit. »
- Confiance : « JobRadar ne te demandera jamais d'argent pour obtenir un emploi. »
- Offre sans détail : « L'annonce d'origine donne plus de détails. Ouvre-la avant de postuler. »
- Rien trouvé : « Rien pour “{recherche}” pour l'instant. Essaie un mot plus court, ou crée une alerte : je te préviens dès qu'une offre sort. »

## Ama, le guide

Ama accompagne la personne pendant qu'elle visite le site. Elle apparaît en bas de l'écran,
propose deux ou trois choix, et répond à quelques questions simples (chercher un poste,
une arnaque, le CV, les alertes, les recruteurs). Elle ne remplace pas un conseiller :
quand une question dépasse ce qu'elle sait faire, elle propose d'écrire sur WhatsApp.

Ama est scriptée : ses réponses sont écrites à l'avance dans
`src/components/guide/guideScript.ts`. Elle ne coûte rien à faire tourner.
Le prénom se change dans `src/lib/jobradarVoice.ts`.
