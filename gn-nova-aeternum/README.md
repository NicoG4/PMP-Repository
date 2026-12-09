# Nova Aeternum — GN dystopique augmenté par application web

> *« Le Grand Bal de l'Unité. Ce soir, toute la cité danse. Certains dansent mieux que d'autres. »*

Dossier de conception de référence (itération 1) pour un jeu grandeur nature (GN) de 15 à 30 joueurs, sur 3 à 5 heures, assisté par une application web (PWA) et, en option, par un APK Android.

## Sommaire

| # | Document | Contenu |
|---|----------|---------|
| 00 | [Challenge du besoin et risques](00-challenge-et-risques.md) | Remise en question des besoins, pièges de gameplay, risques pour l'immersion, décisions structurantes |
| 01 | [Vision produit](01-vision-produit.md) | Promesse, expérience recherchée, boucles de jeu, déroulé de la soirée |
| 02 | [Systèmes de jeu](02-systemes-de-jeu.md) | Règles : rôles, factions, influence, statuts sans élimination, indices, déductions, votes, fins |
| 03 | [Cahier des charges fonctionnel](03-cdc-fonctionnel.md) | Fonctionnalités joueur et MJ, règles métier, workflows |
| 04 | [Cahier des charges technique](04-cdc-technique.md) | Architecture logicielle, API REST et temps réel, hébergement, sécurité, exploitation |
| 05 | [Modèle de données](05-modele-de-donnees.md) | Schéma complet (PostgreSQL), format d'import du scénario |
| 06 | [UX/UI et wireframes](06-ux-ui-wireframes.md) | Principes, navigation, wireframes textuels de chaque écran |
| 07 | [Étude Bluetooth et proximité](07-bluetooth-proximite.md) | PWA / Android / iOS, BLE, NFC, recommandation |
| 08 | [MVP V1](08-mvp-v1.md) | Périmètre minimal exact, priorités, ce qui attend |
| 09 | [Roadmap](09-roadmap.md) | V1, V2, V3, estimations, jalons, plan de test |
| 10 | [État du scénario](10-etat-du-scenario.md) | Où en sont les rôles et l'histoire, décisions à prendre |
| 11 | [Organigramme des personnages](11-organigramme-personnages.md) | Brouillon v0.3 : types de personnages, trois camps, jauges, serment, tentatives au dé, dénonciation |
| 12 | [Backlog des fonctionnalités](12-backlog-fonctionnalites.md) | Tableau de suivi : chaque fonctionnalité a un identifiant (ex. `ECO-02`), un statut et une priorité |

## Les 10 décisions structurantes (résumé)

1. **L'application ne donne jamais une réponse complète** : elle donne toujours une piste vers une *personne* ou un *objet*. Cible : moins de 20 % du temps de jeu les yeux sur l'écran.
2. **Pas de messagerie entre joueurs.** Les informations circulent oralement, sur papier, ou par un « transfert » numérique qui exige d'être face à face (scan du badge de l'autre).
3. **Le badge citoyen (QR) est la clé de voûte** : il porte un numéro, pas de nom. Le scanner = « rencontrer » quelqu'un. Il remplace le Bluetooth pour 100 % des mécaniques obligatoires.
4. **Le QR contient une URL** : l'appareil photo natif de n'importe quel téléphone suffit. Aucun joueur n'est obligé d'installer quoi que ce soit.
5. **Vérité fragmentée par déductions** : certaines combinaisons d'indices débloquent automatiquement un fragment de vérité, ce qui oblige à échanger.
6. **Aucun état négatif sans contrepartie** : chaque arrestation, KO ou suspension ouvre une scène ou un contenu (cellule avec indice, formulaire absurde à remplir…).
7. **Scénario en tant que code** : le contenu est écrit dans des fichiers (YAML/JSON) importés en base. Le back-office sert à *piloter* la soirée, pas à écrire le scénario (en V1).
8. **Serveur faisant autorité et monolithe simple** : un seul service Node.js + PostgreSQL + WebSocket, un seul conteneur. 30 joueurs ne justifient aucune architecture distribuée.
9. **Bluetooth = bonus d'accessoire, pas de téléphone personnel** : un « détecteur de signal » est un objet de jeu (un téléphone Android de l'orga avec l'APK) et les cibles portent des balises BLE à 10 €. Les joueurs sur iPhone n'ont aucun désavantage.
10. **Double interface** : l'application officielle (propagande joyeuse et bureaucratique) peut être « piratée » pour révéler l'interface du Réseau clandestin. C'est un très fort gain d'immersion pour un coût de thème CSS.

## Statut

- Itération 1 : fondations (ce dossier).
- Itération 2 : **MVP développé** dans [`app/`](app/README.md). Il comprend le serveur de jeu, l'application joueur (PWA), la régie, la vue PNJ, l'écran public, le scénario de démonstration `mini-bal` et le déploiement Docker.
- Hors périmètre volontaire : personnages détaillés, quêtes finales, intrigues secondaires. Les exemples de contenu sont des **gabarits** destinés à valider les systèmes.
