# 00 — Challenge du besoin, risques et pièges

Ce document passe en premier. Il remet en question le brief avant toute solution, et chaque risque identifié débouche sur une **décision de conception** reprise dans les documents suivants.

---

## 1. Challenge du besoin

### 1.1 « L'application doit soutenir et non remplacer »… mais le brief demande beaucoup d'écrans

Le brief liste une douzaine d'écrans (tableau de bord, profil, missions, inventaire, journal, contacts, relations, factions, votes, événements…). Chacun est légitime, mais **leur somme fabrique une application qu'on consulte en permanence**. C'est le risque n° 1 du projet : trente personnes en costume, tête baissée sur leur téléphone, dans une salle de bal.

**Décisions :**
- **Règle des 20 %** : objectif de conception de moins de 20 % du temps de jeu passé sur l'écran. Chaque fonctionnalité est évaluée selon une question : *« Est-ce que cela provoque une interaction humaine, ou est-ce que cela la remplace ? »*
- **Pas de messagerie joueur ↔ joueur.** C'est la fonctionnalité qui tue le plus sûrement un GN : les complots se feraient par SMS depuis les toilettes. Seuls les MJ et le « système » (le régime, le Réseau) écrivent aux joueurs.
- **L'application ne donne jamais une réponse complète.** Un indice dit toujours *qui* ou *quoi* aller voir, jamais la conclusion finale.
- **Notifications rares et signifiantes** : au plus une notification « forte » (vibration + son) toutes les 10 minutes par joueur, hors crises déclenchées par le MJ.
- **Navigation à 4 onglets + 1 bouton Scanner**. Les écrans secondaires (factions, relations, votes) sont accessibles, mais jamais au premier plan sauf quand ils sont actifs (vote ouvert).

### 1.2 « Accessible aux débutants » et « asymétrie forte » sont en tension

Les joueurs majeurs ont des intrigues complexes, les citoyens presque rien. Danger : les citoyens s'ennuient dès la 45e minute, et les majeurs sont submergés.

**Décisions :**
- Les citoyens **détiennent** quelque chose dont les majeurs ont besoin (un objet, un fait, un vote). Les majeurs viennent donc à eux : c'est la demande qui crée l'implication, pas la charge de jeu.
- Les citoyens ont un **choix de camp progressif** qui pèse dans les votes : on les courtise.
- Les majeurs reçoivent leurs secrets **par paliers** (déblocage par chapitre) plutôt que tous au début. Une fiche de 4 pages lue à 19 h est oubliée à 21 h.
- Budget de contenu par niveau (voir [02 — Systèmes de jeu](02-systemes-de-jeu.md)) : un citoyen ne doit pas avoir plus de 3 éléments à retenir au départ.

### 1.3 Le Bluetooth est une fausse bonne idée pour le cœur du jeu

Voir l'étude complète dans [07 — Bluetooth](07-bluetooth-proximite.md). En résumé : impossible depuis une PWA sur iPhone, impossible en arrière-plan sur un navigateur, et peu fiable en distance même en natif Android (± plusieurs mètres en intérieur, le corps humain absorbe le signal). Il ne peut donc s'agir que d'un **bonus d'accessoire**. Le badge QR fait le travail principal.

### 1.4 « Découverte progressive des personnages » et badges nominatifs sont incompatibles

En GN, chacun porte souvent un badge à son nom. Si c'est le cas ici, le niveau « ??? Citoyen inconnu » perd tout sens.

**Décision :** le badge porte un **numéro de citoyen** et un QR code, **jamais le nom**. Exemple : « CITOYEN N° 0427 — Classe C — Conformité : Satisfaisante ». C'est cohérent avec le régime (humour administratif) et cela fait de l'identification un vrai jeu : on se présente oralement (et on peut mentir), on scanne pour obtenir l'identité *déclarée* officiellement.

### 1.5 Le réseau sur place est le risque technique majeur, pas le code

Trente téléphones dans une vieille demeure ou une salle louée, c'est : couverture 4G aléatoire, Wi-Fi de la salle saturé ou à portail captif, batteries qui tombent à 20 % vers 22 h.

**Décisions :**
- Visite technique du lieu à J-14 (test de débit dans chaque pièce de jeu).
- Un routeur 4G/5G dédié de secours (environ 60 €), SSID immersif (`NOVA-AETERNUM-CIVIQUE`), sans portail captif.
- Application **tolérante aux coupures** : lecture hors ligne de tout ce que le joueur a déjà débloqué, file d'attente des actions avec message diégétique (« Transmission au Ministère en attente… »).
- **Station de recharge citoyenne** (multiprise et câbles USB-C / Lightning) intégrée au décor.
- **Mode dégradé papier** documenté : chaque mécanique doit pouvoir être tenue à la main par le MJ pendant 15 minutes (voir § 3).

### 1.6 Le MJ va être submergé

Trente joueurs, des dizaines d'objets, des votes, des crises : un MJ seul qui valide tout à la main ne tient pas.

**Décisions :**
- **Automatiser tout ce qui est prévisible** : un scan, une combinaison d'indices ou une étape de quête déclenche ses effets sans intervention.
- Le MJ ne traite qu'une **file de demandes** priorisée (validations de photos, demandes d'arbitrage, actions marquées « validation requise »).
- **Équipe recommandée** : 1 MJ en régie (ordinateur portable), 1 MJ sur le terrain (téléphone, interface mobile simplifiée), et idéalement 1 ou 2 PNJ (le Bureau des Formalités et la Garde).
- **Chapitres préparés** : un clic sur « Lancer l'acte II » déclenche une série d'effets scénarisés (annonce, crise, nouveaux secrets distribués).

### 1.7 « Aucun joueur éliminé » : la vraie difficulté est l'élimination *de fait*

On peut supprimer la mort et laisser exister l'élimination de fait : arrêté trois fois d'affilée, KO pendant 15 minutes, privé de vote, ou simplement oublié dans un coin.

**Décisions :**
- Durées plafonnées : KO 3 min, arrestation 5 à 8 min, suspension de privilège jusqu'au prochain chapitre au maximum.
- **Immunité** de 20 à 30 min après une arrestation.
- **Tout état négatif ouvre du contenu** : la cellule contient un indice, l'interrogatoire est une scène de jeu, la suspension du droit de vote se lève en remplissant un formulaire absurde au Bureau des Formalités (scène comique avec un PNJ).
- **Indicateur « joueur inactif »** côté MJ : un joueur sans scan ni action depuis 25 min remonte dans la régie, et le MJ peut lui envoyer une « relance » (message, objet, visite d'un PNJ).

---

## 2. Pièges de gameplay identifiés

| # | Piège | Symptôme pendant la soirée | Parade |
|---|-------|----------------------------|--------|
| P1 | **Collecte compulsive de QR** | Les joueurs scannent tout le monde en 10 minutes, la découverte progressive est vidée | Le scan d'un badge ne donne que l'identité *publique* (niveau « Identifié »). Le dossier complet exige des indices. Mission d'ouverture « Recensement : scannez 5 citoyens » pour canaliser ce réflexe en brise-glace |
| P2 | **QR photographiés et partagés** | Un joueur photographie le QR d'un document et l'envoie à son allié | Pour un document, la fuite d'information *est* du gameplay, c'est accepté. Les objets-ressources ont des codes à **usage limité** ou à **détenteur unique** (le scan transfère la détention). Rate limiting sur la saisie manuelle |
| P3 | **Murs de texte** | Indices de 400 mots illisibles debout un verre à la main | Indice ≤ 280 caractères + titre ≤ 40 caractères. Les détails longs passent sur un document physique |
| P4 | **Vérité trouvée trop tôt** | Deux joueurs majeurs mettent leurs fiches en commun et résolvent tout à 20 h | Secrets distribués par chapitre. Fragments clés verrouillés jusqu'à l'acte II ou III (condition de chapitre sur les codes et déductions) |
| P5 | **Vérité jamais trouvée** | À 22 h 30, personne n'a compris | Mécanisme de **filet de sécurité** : le MJ peut forcer la révélation d'un fragment (« fuite » diffusée par le Réseau) ; chaque fragment existe en 2 ou 3 chemins indépendants |
| P6 | **Harcèlement mécanique** | La Garde arrête le même citoyen en boucle | Immunité post-arrestation, mandats en nombre limité, annulation MJ |
| P7 | **Spirale de domination** | Une faction prend la tête au premier vote et écrase la suite | Influence avec rendement décroissant et événements de rattrapage (scandale qui frappe le leader) |
| P8 | **Fin décidée par un seul vote binaire** | Moitié de la salle frustrée | Fins multiples composées : vote final + drapeaux du monde + objectifs personnels. Chacun a une conclusion personnelle à l'épilogue |
| P9 | **Le traître est évident** | Le double agent est démasqué en 15 minutes | Les doubles agents ont une « couverture » cohérente dans l'application (faction publique ≠ faction secrète, données publiques crédibles) et un objet de « brouillage » |
| P10 | **Joueurs absents ou en retard** | 3 joueurs manquent, leurs indices disparaissent | Chaque information critique est portée par au moins 2 sources. Le MJ peut réattribuer un personnage ou basculer ses objets vers un PNJ en un clic |
| P11 | **Téléphone volé ou confisqué en jeu** | Un joueur « fouille » le téléphone d'un autre | **Interdit** : le téléphone est un « implant », il ne se vole pas. La fouille numérique passe par une mécanique de l'application (copie d'un indice non protégé) |
| P12 | **Arbitrage lent** | File d'attente de joueurs devant le MJ | Les règles sont tranchées dans l'application (effets automatiques) ; le MJ de terrain a une interface mobile |

---

## 3. Risques pour l'immersion et le rythme

| Risque | Impact | Probabilité | Mitigation |
|--------|--------|-------------|------------|
| Réseau instable | Fort | Moyenne | Routeur dédié, cache hors ligne, file d'actions, mode papier |
| Batteries vides | Moyen | Forte | Recharge sur place, mode sombre par défaut, pas de géolocalisation ni de Bluetooth permanent, consigne « chargé à 100 % à l'arrivée » |
| Joueur sans smartphone ou réfractaire | Moyen | Faible à moyenne | **Terminal public** (tablette « Borne citoyenne ») où l'on se connecte en scannant son badge ; rôle citoyen jouable avec carnet papier |
| Onboarding trop long | Fort | Moyenne | Connexion en 1 scan, tutoriel jouable de 3 écrans, accueil diégétique (« Bureau de l'Identité ») |
| Bug bloquant en plein jeu | Fort | Moyenne | Le MJ peut forcer n'importe quel effet à la main (donner un indice, valider une étape) ; répétition générale obligatoire |
| Téléphone = rupture esthétique | Moyen | Certaine | Le téléphone est diégétique : c'est l'implant civique « CIVIX ». Habillage visuel fort, vocabulaire du régime |
| Ton trop sombre | Moyen | Faible | Le régime est **absurde avant d'être cruel** : formulaires, slogans, indice de conformité, messages officiels ridicules |
| Données personnelles (photos) | Moyen | Certaine | Consentement explicite, stockage sans tiers, suppression à J+30, pas de traceur |

### Mode dégradé papier (plan B)

Le MJ imprime avant la soirée, depuis le back-office :
- la liste des codes et de leurs effets (feuille de régie) ;
- les indices sous forme de cartes ;
- un bulletin de vote papier par joueur ;
- le tableau d'influence des factions (affiché, mis à jour au feutre).

Ainsi, une panne totale de 30 minutes dégrade la soirée sans l'arrêter.

---

## 4. Points de vigilance (sécurité des participants)

- **Aucun contact physique non consenti** : le KO se fait par remise d'une carte, l'arrestation par l'annonce « Au nom de l'Unité, vous êtes en état d'arrestation » + scan, la fouille est simulée (la personne fouillée remet elle-même ce qui est demandé).
- **Mot de sécurité hors jeu** (« Hors jeu » + main sur la tête) et **bouton « Hors jeu / Besoin d'un MJ »** discret dans l'application.
- **Alcool** : les mécaniques ne doivent pas exiger de précision (pas de mini-jeux d'adresse sur téléphone).
- **Lignes rouges** déclarées à l'inscription (thèmes à éviter) et prises en compte dans l'attribution des rôles.

---

## 5. Hypothèses retenues (à valider avec l'organisateur)

| Hypothèse | Valeur retenue | Effet si elle change |
|-----------|----------------|----------------------|
| Nombre de joueurs | 15 à 30, cible 24 | Les ratios de rôles s'adaptent (voir 02) |
| Équipe d'organisation | 2 MJ + 1 à 2 PNJ | Avec un seul MJ : désactiver les arrestations applicatives, simplifier les crises |
| Lieu | Intérieur, 2 à 4 pièces | Plus de pièces = plus de scènes cachées, et un besoin de réseau plus fort |
| Connexion | 4G ou Wi-Fi disponible, testé avant | Sans aucune connexion : déployer le serveur sur un ordinateur portable local (voir 04 § 8) |
| Réutilisation | La soirée peut être rejouée avec d'autres groupes | Justifie le format « scénario en tant que code » et les parties multiples en base |
| Développement | 1 ou 2 développeurs, à temps partiel | Le MVP est dimensionné en conséquence (voir 08) |
