// Maya Lorens, candidate fictive : le meme exemple sur toutes les pages.
import type { Profil } from "./dossier.ts";

export const MAYA: Profil = {
  nom: "Maya Lorens",
  ville: "Valmora",
  tel: "+000 555 01 42",
  mail: "maya.lorens@exemple.com",
  profil:
    "Étudiante en troisième année d'économie, je m'intéresse au financement des petites exploitations agricoles. Un stage de terrain et un mémoire d'enquête m'ont donné le goût des données ; je veux maintenant apprendre à évaluer un projet de développement.",
  apres: "",
  etu: [
    { dip: "Licence Économie et gestion, 3e année en cours", eta: "Université centrale de Valmora", an: "2024 – 2027", res: "Moyenne de 14,2/20 en 2e année, 6e sur 118 étudiants\nMatières fortes : statistiques, microéconomie, économie du développement" },
    { dip: "Baccalauréat scientifique, mention Bien", eta: "Lycée des Hauts-Plateaux, Valmora", an: "2024", res: "" },
  ],
  exp: [
    { poste: "Stagiaire, assistante d'enquête", org: "Coopérative agricole Terres d'Aval, Port-Salines", dat: "Juin – août 2026", fait: "Collecte et contrôle de 320 questionnaires auprès de producteurs\nCréation d'un tableau de suivi des prix sur Excel, repris par l'équipe après le stage" },
    { poste: "Mémoire d'enquête : l'accès au crédit des petits commerçants", org: "Projet de licence, en équipe de trois", dat: "2025 – 2026", fait: "45 entretiens menés sur deux marchés, analyse des réponses avec R\nNote obtenue : 16/20" },
    { poste: "Tutrice de mathématiques, bénévole", org: "Association Un cahier de plus, Valmora", dat: "Depuis 2024", fait: "Soutien de 12 lycéens, deux séances par semaine" },
  ],
  comp: "Données : Excel (tableaux croisés, graphiques), R (statistiques descriptives)\nMéthode : Construction de questionnaires, entretiens de terrain, rédaction de synthèses",
  lang: "Français : Langue d'enseignement, TCF niveau C1 (2026)\nAnglais : Niveau B2, lecture d'articles d'économie",
  ancien: "",
};
export const MAYA_VISE = "Master 1 Économie du développement";
export const MAYA_REPONSE =
  "Ce master parle de développement. Moi j'aime l'économie, et j'ai fait un stage dans une coopérative. Et la France a de bonnes universités.";
export const QUESTION_EXEMPLE = "Pourquoi cette formation, et comment prolonge-t-elle votre parcours ?";
