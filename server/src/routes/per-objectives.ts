import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface PerObjectiveBody {
  code?: string;
  title?: string;
  cycle?: string;
  discipline?: string;
  domain?: string;
}

const CYCLE_1_OBJECTIVES: { code: string; title: string; cycle: string; discipline: string }[] = [
  { code: 'L1 11-12', cycle: 'Cycle 1', discipline: 'Langues', title: "Lire et écrire des textes d'usage familier et scolaire et s'approprier le système de la langue écrite" },
  { code: 'L1 13-14', cycle: 'Cycle 1', discipline: 'Langues', title: "Comprendre et produire des textes oraux d'usage familier et scolaire" },
  { code: 'L1 15', cycle: 'Cycle 1', discipline: 'Langues', title: "Apprécier des ouvrages littéraires" },
  { code: 'L1 16', cycle: 'Cycle 1', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L1 17', cycle: 'Cycle 1', discipline: 'Langues', title: "Identifier l'organisation et le fonctionnement de la langue par l'observation et la manipulation d'autres langues" },
  { code: 'L1 18', cycle: 'Cycle 1', discipline: 'Langues', title: "Découvrir et utiliser la technique de l'écriture et les instruments de la communication" },

  { code: 'MSN 11', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer l'espace" },
  { code: 'MSN 12', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour construire et structurer des représentations des nombres naturels" },
  { code: 'MSN 13', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Résoudre des problèmes additifs" },
  { code: 'MSN 14', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Comparer et sérier des grandeurs" },
  { code: 'MSN 15', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Représenter des phénomènes naturels, techniques ou des situations mathématiques" },
  { code: 'MSN 16', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer des phénomènes naturels et des technologies" },
  { code: 'MSN 17', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Construire son schéma corporel pour tenir compte de ses besoins" },
  { code: 'MSN 18', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer l'unité et la diversité du vivant" },

  { code: 'SHS 11', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "Se situer dans son contexte spatial et social" },
  { code: 'SHS 12', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "Se situer dans son contexte temporel et social" },
  { code: 'SHS 13', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "S'approprier, en situation, des outils pertinents pour découvrir et se questionner sur des problématiques de Sciences humaines et sociales" },

  { code: 'A 11', cycle: 'Cycle 1', discipline: 'Arts', title: "Représenter et exprimer une idée, un imaginaire, une émotion par la pratique des différents langages artistiques" },
  { code: 'A 12', cycle: 'Cycle 1', discipline: 'Arts', title: "Mobiliser ses perceptions sensorielles" },
  { code: 'A 13', cycle: 'Cycle 1', discipline: 'Arts', title: "Explorer diverses techniques plastiques, artisanales et musicales" },
  { code: 'A 14', cycle: 'Cycle 1', discipline: 'Arts', title: "Rencontrer divers domaines et cultures artistiques" },

  { code: 'CM 11', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Expérimenter différentes fonctions et réactions du corps" },
  { code: 'CM 12', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Développer ses capacités psychomotrices et s'exprimer avec son corps" },
  { code: 'CM 13', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Acquérir des habiletés motrices" },
  { code: 'CM 14', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Acquérir des comportements et habiletés élémentaires du jeu" },
  { code: 'CM 15', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Détecter le caractère sensitif des aliments et utiliser un vocabulaire spécifique" },
  { code: 'CM 16', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Percevoir l'importance de l'alimentation" },

  { code: 'EN 11', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "S'initier à un regard sélectif et critique face aux médias" },
  { code: 'EN 12', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "Découvrir la science informatique" },
  { code: 'EN 13', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "Découvrir et utiliser des outils numériques" },

  { code: 'FG 12', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Reconnaître ses besoins fondamentaux en matière de santé et ses possibilités d'action pour y répondre" },
  { code: 'FG 13', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Faire des choix dans des situations scolaires variées" },
  { code: 'FG 14-15', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Participer à la construction de règles facilitant la vie et l'intégration à l'école et les appliquer" },
  { code: 'FG 16-17', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Reconnaître l'incidence des comportements humains sur l'environnement" },
  { code: 'FG 18', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Se situer à la fois comme individu et comme membre de différents groupes" },
];

const CYCLE_2_OBJECTIVES: { code: string; title: string; cycle: string; discipline: string }[] = [
  // Langues - Français
  { code: 'L1 21', cycle: 'Cycle 2', discipline: 'Langues', title: "Lire de manière autonome des textes variés et développer son efficacité en lecture" },
  { code: 'L1 22', cycle: 'Cycle 2', discipline: 'Langues', title: "Écrire des textes variés à l'aide de diverses références" },
  { code: 'L1 23', cycle: 'Cycle 2', discipline: 'Langues', title: "Comprendre des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L1 24', cycle: 'Cycle 2', discipline: 'Langues', title: "Produire des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L1 25', cycle: 'Cycle 2', discipline: 'Langues', title: "Conduire et apprécier la lecture d'ouvrages littéraires" },
  { code: 'L1 26', cycle: 'Cycle 2', discipline: 'Langues', title: "Construire une représentation de la langue pour comprendre et produire des textes" },
  { code: 'L1 27', cycle: 'Cycle 2', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L1 28', cycle: 'Cycle 2', discipline: 'Langues', title: "Utiliser l'écriture et les instruments de la communication pour planifier et réaliser des documents" },

  // Langues - Allemand
  { code: 'L2 21', cycle: 'Cycle 2', discipline: 'Langues', title: "Lire des textes propres à des situations familières de communication" },
  { code: 'L2 22', cycle: 'Cycle 2', discipline: 'Langues', title: "Écrire des textes simples propres à des situations familières de communication" },
  { code: 'L2 23', cycle: 'Cycle 2', discipline: 'Langues', title: "Comprendre des textes oraux brefs propres à des situations familières de communication" },
  { code: 'L2 24', cycle: 'Cycle 2', discipline: 'Langues', title: "Produire des énoncés simples propres à des situations familières de communication" },
  { code: 'L2 26', cycle: 'Cycle 2', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L2 27', cycle: 'Cycle 2', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L2 28', cycle: 'Cycle 2', discipline: 'Langues', title: "Utiliser l'écriture et les instruments de la communication pour planifier et réaliser des documents" },

  // Langues - Anglais
  { code: 'L3 21', cycle: 'Cycle 2', discipline: 'Langues', title: "Lire des textes propres à des situations familières de communication" },
  { code: 'L3 22', cycle: 'Cycle 2', discipline: 'Langues', title: "Écrire des textes simples propres à des situations familières de communication" },
  { code: 'L3 23', cycle: 'Cycle 2', discipline: 'Langues', title: "Comprendre des textes oraux brefs propres à des situations familières de communication" },
  { code: 'L3 24', cycle: 'Cycle 2', discipline: 'Langues', title: "Produire des énoncés simples propres à des situations familières de communication" },
  { code: 'L3 26', cycle: 'Cycle 2', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L3 27', cycle: 'Cycle 2', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L3 28', cycle: 'Cycle 2', discipline: 'Langues', title: "Utiliser l'écriture et les instruments de la communication pour planifier et réaliser des documents" },

  // Mathématiques et Sciences de la nature
  { code: 'MSN 21', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour structurer le plan et l'espace" },
  { code: 'MSN 22', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour construire et structurer des représentations des nombres rationnels" },
  { code: 'MSN 23', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Résoudre des problèmes additifs et multiplicatifs" },
  { code: 'MSN 24', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Utiliser la mesure pour comparer des grandeurs" },
  { code: 'MSN 25', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Représenter des phénomènes naturels, techniques, sociaux ou des situations mathématiques" },
  { code: 'MSN 26', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer des phénomènes naturels et des technologies à l'aide de démarches caractéristiques des sciences expérimentales" },
  { code: 'MSN 27', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Identifier les différentes parties de son corps, en décrire le fonctionnement et en tirer des conséquences pour sa santé" },
  { code: 'MSN 28', cycle: 'Cycle 2', discipline: 'Mathématiques et Sciences de la nature', title: "Déterminer des caractéristiques du monde vivant et de divers milieux et en tirer des conséquences pour la pérennité de la vie" },

  // Sciences humaines et sociales
  { code: 'SHS 21', cycle: 'Cycle 2', discipline: 'Sciences humaines et sociales', title: "Identifier les relations existant entre les activités humaines et l'organisation de l'espace" },
  { code: 'SHS 22', cycle: 'Cycle 2', discipline: 'Sciences humaines et sociales', title: "Identifier la manière dont les hommes ont organisé leur vie collective à travers le temps, ici et ailleurs" },
  { code: 'SHS 23', cycle: 'Cycle 2', discipline: 'Sciences humaines et sociales', title: "S'approprier, en situation, des outils pertinents pour traiter des problématiques de Sciences humaines et sociales" },
  { code: 'SHS 24', cycle: 'Cycle 2', discipline: 'Sciences humaines et sociales', title: "Identifier les formes locales d'organisation politique et sociale" },

  // Arts
  { code: 'A 21', cycle: 'Cycle 2', discipline: 'Arts', title: "Représenter et exprimer une idée, un imaginaire, une émotion en s'appuyant sur les particularités des différents langages artistiques" },
  { code: 'A 22', cycle: 'Cycle 2', discipline: 'Arts', title: "Développer et enrichir ses perceptions sensorielles" },
  { code: 'A 23', cycle: 'Cycle 2', discipline: 'Arts', title: "Expérimenter diverses techniques plastiques, artisanales et musicales" },
  { code: 'A 24', cycle: 'Cycle 2', discipline: 'Arts', title: "S'imprégner de divers domaines et cultures artistiques" },

  // Corps et mouvement
  { code: 'CM 21', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Mobiliser ses capacités physiques pour améliorer sa condition physique et se maintenir en santé" },
  { code: 'CM 22', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Développer ses capacités de coordination et son sens créatif" },
  { code: 'CM 23', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Mobiliser des techniques et des habiletés motrices" },
  { code: 'CM 24', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Développer des comportements et mobiliser des habiletés spécifiques au jeu" },
  { code: 'CM 25', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Identifier les besoins nutritionnels de l'organisme" },
  { code: 'CM 26', cycle: 'Cycle 2', discipline: 'Corps et mouvement', title: "Identifier les notions de base d'une alimentation équilibrée" },

  // Éducation numérique
  { code: 'EN 21', cycle: 'Cycle 2', discipline: 'Éducation numérique', title: "Développer son esprit critique face aux médias" },
  { code: 'EN 22', cycle: 'Cycle 2', discipline: 'Éducation numérique', title: "S'approprier les concepts de base de la science informatique" },
  { code: 'EN 23', cycle: 'Cycle 2', discipline: 'Éducation numérique', title: "Utiliser des outils numériques pour réaliser des projets" },

  // Formation générale
  { code: 'FG 22', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Agir par rapport à ses besoins fondamentaux en mobilisant les ressources utiles" },
  { code: 'FG 23', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Planifier, réaliser et évaluer un projet personnel dans le cadre scolaire" },
  { code: 'FG 24', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Assumer sa part de responsabilité dans la réalisation de projets collectifs" },
  { code: 'FG 25', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Reconnaître l'altérité et développer le respect mutuel dans la communauté scolaire" },
  { code: 'FG 26-27', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Analyser des formes d'interdépendance entre le milieu et l'activité humaine" },
  { code: 'FG 28', cycle: 'Cycle 2', discipline: 'Formation générale', title: "Développer la connaissance de soi et apprendre au contact des autres" },
];

const CYCLE_3_OBJECTIVES: { code: string; title: string; cycle: string; discipline: string }[] = [
  // Langues - Français
  { code: 'L1 31', cycle: 'Cycle 3', discipline: 'Langues', title: "Lire et analyser des textes de genres différents et en dégager les multiples sens" },
  { code: 'L1 32', cycle: 'Cycle 3', discipline: 'Langues', title: "Écrire des textes de genres différents adaptés aux situations d'énonciation" },
  { code: 'L1 33', cycle: 'Cycle 3', discipline: 'Langues', title: "Comprendre et analyser des textes oraux de genres différents et en dégager les multiples sens" },
  { code: 'L1 34', cycle: 'Cycle 3', discipline: 'Langues', title: "Produire des textes oraux de genres différents adaptés aux situations d'énonciation" },
  { code: 'L1 35', cycle: 'Cycle 3', discipline: 'Langues', title: "Apprécier et analyser des productions littéraires diverses" },
  { code: 'L1 36', cycle: 'Cycle 3', discipline: 'Langues', title: "Analyser le fonctionnement de la langue et élaborer des critères d'appréciation pour comprendre et produire des textes" },
  { code: 'L1 37', cycle: 'Cycle 3', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L1 38', cycle: 'Cycle 3', discipline: 'Langues', title: "Exploiter l'écriture et les instruments de la communication pour collecter l'information, pour échanger et pour produire les documents" },

  // Langues - Allemand
  { code: 'L2 31', cycle: 'Cycle 3', discipline: 'Langues', title: "Lire de manière autonome des textes rédigés en langage courant" },
  { code: 'L2 32', cycle: 'Cycle 3', discipline: 'Langues', title: "Écrire des textes variés sur des sujets familiers ou d'intérêt personnel" },
  { code: 'L2 33', cycle: 'Cycle 3', discipline: 'Langues', title: "Comprendre des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L2 34', cycle: 'Cycle 3', discipline: 'Langues', title: "Produire des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L2 36', cycle: 'Cycle 3', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L2 37', cycle: 'Cycle 3', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L2 38', cycle: 'Cycle 3', discipline: 'Langues', title: "Exploiter l'écriture et les instruments de la communication pour collecter l'information, pour échanger et pour produire les documents" },

  // Langues - Anglais
  { code: 'L3 31', cycle: 'Cycle 3', discipline: 'Langues', title: "Lire de manière autonome des textes rédigés en langage courant" },
  { code: 'L3 32', cycle: 'Cycle 3', discipline: 'Langues', title: "Écrire des textes variés sur des sujets familiers ou d'intérêt personnel" },
  { code: 'L3 33', cycle: 'Cycle 3', discipline: 'Langues', title: "Comprendre des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L3 34', cycle: 'Cycle 3', discipline: 'Langues', title: "Produire des textes oraux variés propres à des situations de la vie courante" },
  { code: 'L3 36', cycle: 'Cycle 3', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L3 37', cycle: 'Cycle 3', discipline: 'Langues', title: "Enrichir sa compréhension et sa pratique langagière par l'établissement de liens avec des langues différentes" },
  { code: 'L3 38', cycle: 'Cycle 3', discipline: 'Langues', title: "Exploiter l'écriture et les instruments de la communication pour collecter l'information, pour échanger et pour produire les documents" },

  // Mathématiques et Sciences de la nature
  { code: 'MSN 31', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour modéliser le plan et l'espace" },
  { code: 'MSN 32', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour construire et structurer des représentations des nombres réels" },
  { code: 'MSN 33', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Résoudre des problèmes numériques et algébriques" },
  { code: 'MSN 34', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Mobiliser la mesure pour comparer des grandeurs" },
  { code: 'MSN 35', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Modéliser des phénomènes naturels, techniques, sociaux ou des situations mathématiques" },
  { code: 'MSN 36', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Analyser des phénomènes naturels et des technologies à l'aide de démarches caractéristiques des sciences expérimentales" },
  { code: 'MSN 37', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Analyser les mécanismes des fonctions du corps humain et en tirer des conséquences pour sa santé" },
  { code: 'MSN 38', cycle: 'Cycle 3', discipline: 'Mathématiques et Sciences de la nature', title: "Analyser l'organisation du vivant et en tirer des conséquences pour la pérennité de la vie" },

  // Sciences humaines et sociales
  { code: 'SHS 31', cycle: 'Cycle 3', discipline: 'Sciences humaines et sociales', title: "Analyser des espaces géographiques et les relations établies entre les hommes et entre les sociétés à travers ceux-ci" },
  { code: 'SHS 32', cycle: 'Cycle 3', discipline: 'Sciences humaines et sociales', title: "Analyser l'organisation collective des sociétés humaines d'ici et d'ailleurs à travers le temps" },
  { code: 'SHS 33', cycle: 'Cycle 3', discipline: 'Sciences humaines et sociales', title: "S'approprier, en situation, des outils et des pratiques de recherche appropriés aux problématiques des Sciences humaines et sociales" },
  { code: 'SHS 34', cycle: 'Cycle 3', discipline: 'Sciences humaines et sociales', title: "Saisir les principales caractéristiques d'un système démocratique" },

  // Arts
  { code: 'A 31', cycle: 'Cycle 3', discipline: 'Arts', title: "Représenter et exprimer une idée, un imaginaire, une émotion, une perception dans différents langages artistiques" },
  { code: 'A 32', cycle: 'Cycle 3', discipline: 'Arts', title: "Analyser ses perceptions sensorielles" },
  { code: 'A 33', cycle: 'Cycle 3', discipline: 'Arts', title: "Exercer diverses techniques plastiques, artisanales et musicales" },
  { code: 'A 34', cycle: 'Cycle 3', discipline: 'Arts', title: "Comparer et analyser différentes œuvres artistiques" },

  // Corps et mouvement
  { code: 'CM 31', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Reconnaître les pratiques sportives favorables à l'amélioration de sa condition physique et de son capital santé" },
  { code: 'CM 32', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Consolider ses capacités de coordination et utiliser son corps comme moyen d'expression et de communication" },
  { code: 'CM 33', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Entraîner des techniques et développer des habiletés motrices" },
  { code: 'CM 34', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Adapter son comportement, son rôle et affiner les habiletés spécifiques dans des formes de jeu" },
  { code: 'CM 35', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Distinguer les particularités des nutriments et étudier leurs rôles dans l'alimentation" },
  { code: 'CM 36', cycle: 'Cycle 3', discipline: 'Corps et mouvement', title: "Exercer des savoir-faire culinaires et équilibrer son alimentation" },

  // Éducation numérique
  { code: 'EN 31', cycle: 'Cycle 3', discipline: 'Éducation numérique', title: "Analyser et évaluer des contenus médiatiques" },
  { code: 'EN 32', cycle: 'Cycle 3', discipline: 'Éducation numérique', title: "Poser et résoudre des problèmes en science informatique" },
  { code: 'EN 33', cycle: 'Cycle 3', discipline: 'Éducation numérique', title: "Exploiter des outils numériques pour collecter l'information, pour échanger et pour réaliser des projets" },

  // Formation générale
  { code: 'FG 32', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Répondre à ses besoins fondamentaux par des choix pertinents" },
  { code: 'FG 33', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Construire un ou des projets personnels à visée scolaire et/ou professionnelle" },
  { code: 'FG 34', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Planifier, réaliser, évaluer un projet et développer une attitude participative et responsable" },
  { code: 'FG 35', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Reconnaître l'altérité et la situer dans son contexte culturel, historique et social" },
  { code: 'FG 36', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Prendre une part active à la préservation d'un environnement viable" },
  { code: 'FG 37', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Analyser quelques conséquences, ici et ailleurs, d'un système économique mondialisé" },
  { code: 'FG 38', cycle: 'Cycle 3', discipline: 'Formation générale', title: "Expliciter ses réactions et ses comportements en fonction des groupes d'appartenance et des situations vécues" },
];

async function ensureCycleSeeded(userId: number, cycle: string, objectives: { code: string; title: string; cycle: string; discipline: string }[]): Promise<void> {
  const existing = await (prisma as any).perObjective.findMany({
    where: { user_id: userId, cycle },
  });
  if (existing.length > 0) return;

  for (const obj of objectives) {
    await (prisma as any).perObjective.create({
      data: {
        user_id: userId,
        code: obj.code,
        title: obj.title,
        cycle: obj.cycle,
        discipline: obj.discipline,
        domain: '',
      },
    });
  }
}

// List with optional filters: cycle, discipline, domain, search (code or title)
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    await ensureCycleSeeded(req.user!.userId, 'Cycle 1', CYCLE_1_OBJECTIVES);
    await ensureCycleSeeded(req.user!.userId, 'Cycle 2', CYCLE_2_OBJECTIVES);
    await ensureCycleSeeded(req.user!.userId, 'Cycle 3', CYCLE_3_OBJECTIVES);

    const cycle = req.query.cycle as string | undefined;
    const discipline = req.query.discipline as string | undefined;
    const domain = req.query.domain as string | undefined;
    const search = req.query.search as string | undefined;

    const where: {
      user_id: number;
      cycle?: string;
      discipline?: string;
      domain?: string;
      OR?: { code?: { contains: string }; title?: { contains: string } }[];
    } = { user_id: req.user!.userId };

    if (cycle) where.cycle = cycle;
    if (discipline) where.discipline = discipline;
    if (domain) where.domain = domain;
    if (search) {
      where.OR = [
        { code: { contains: search } },
        { title: { contains: search } },
      ];
    }

    const objectives = await prisma.perObjective.findMany({
      where,
      orderBy: [{ cycle: 'asc' }, { discipline: 'asc' }, { code: 'asc' }],
    });

    return res.json(objectives);
  } catch (err) {
    console.error('Get PER objectives error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Get a single objective
router.get('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const objective = await prisma.perObjective.findUnique({ where: { id } });
    if (!objective) return res.status(404).json({ error: 'Objectif introuvable' });
    if (objective.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    return res.json(objective);
  } catch (err) {
    console.error('Get PER objective error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Create
router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as PerObjectiveBody;

    if (!body.code || !body.title || !body.cycle || !body.discipline) {
      return res.status(400).json({ error: 'Code, titre, cycle et discipline sont obligatoires' });
    }

    const objective = await prisma.perObjective.create({
      data: {
        user_id: req.user!.userId,
        code: body.code,
        title: body.title,
        cycle: body.cycle,
        discipline: body.discipline,
        domain: body.domain ?? '',
      },
    });

    return res.status(201).json(objective);
  } catch (err) {
    console.error('Create PER objective error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Update
router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.perObjective.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Objectif introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as PerObjectiveBody;

    const updated = await prisma.perObjective.update({
      where: { id },
      data: {
        ...(body.code !== undefined && { code: body.code }),
        ...(body.title !== undefined && { title: body.title }),
        ...(body.cycle !== undefined && { cycle: body.cycle }),
        ...(body.discipline !== undefined && { discipline: body.discipline }),
        ...(body.domain !== undefined && { domain: body.domain }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update PER objective error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Delete
router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.perObjective.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Objectif introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.perObjective.delete({ where: { id } });
    return res.json({ message: 'Objectif supprimé avec succès' });
  } catch (err) {
    console.error('Delete PER objective error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
