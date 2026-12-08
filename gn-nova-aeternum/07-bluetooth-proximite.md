# 07 — Étude Bluetooth et proximité

## 1. Besoin reformulé

Le brief veut des **rencontres de proximité** : trouver une cible recherchée, reconnaître un contact secret, approcher une personne. Il pose trois contraintes non négociables :
1. le gameplay ne dépend jamais du Bluetooth ;
2. une alternative existe toujours ;
3. les joueurs sur iPhone ne subissent aucun désavantage.

Il faut distinguer deux besoins qui n'ont pas la même solution :

| Besoin | Nature | Exemple |
|--------|--------|---------|
| **Preuve de rencontre** | Binaire : « A et B étaient face à face » | Valider « Approchez votre contact secret » |
| **Recherche / détection** | Continu : « suis-je plus près ou plus loin ? » | « Un signal suspect se trouve dans cette pièce » |

La **preuve de rencontre** n'a pas besoin de Bluetooth : le scan du badge (QR) ou un contact NFC la fournissent mieux (geste volontaire, sans ambiguïté, sans erreur de distance).
La **détection** est le seul vrai apport du Bluetooth : c'est donc là, et seulement là, qu'il a sa place.

---

## 2. État des lieux par plateforme

### 2.1 PWA (navigateur)

| Capacité | Chrome Android | Safari iOS (et tous navigateurs iOS) | Remarques |
|----------|----------------|---------------------------------------|-----------|
| Web Bluetooth : connexion GATT à un appareil choisi | ✅ (geste utilisateur + sélecteur système) | ❌ WebKit ne l'implémente pas | Permet de se connecter à *un* périphérique choisi dans une liste, pas de détecter l'environnement |
| Scan passif des annonces BLE (`requestLEScan`) | ⚠️ Expérimental, derrière un drapeau de Chrome | ❌ | Inutilisable avec des joueurs : on ne peut pas leur faire activer un drapeau |
| Émettre (advertising) depuis le navigateur | ❌ | ❌ | Un téléphone ne peut pas « être une balise » depuis le web |
| Arrière-plan | ❌ | ❌ | Aucun scan quand l'onglet n'est pas au premier plan |
| Web NFC (lecture/écriture NDEF) | ✅ (Chrome 89+, premier plan) | ❌ | |
| Ouverture d'URL par tag NFC (sans application) | ✅ si NFC activé | ✅ iPhone XS et plus récents (lecture en arrière-plan native) | **Clé : fonctionne sans application sur les deux plateformes** |
| Géolocalisation | ✅ mais imprécise en intérieur | ✅ idem | 10 à 50 m en intérieur, aucune notion de pièce : inutilisable |
| Notifications push | ✅ | ⚠️ seulement PWA installée, iOS 16.4+ | Bonus uniquement |

**Conclusion PWA** : aucune proximité Bluetooth exploitable. En revanche, **NFC par URL** est une vraie alternative « sans contact » équitable entre Android et iPhone récents.

### 2.2 APK Android (Capacitor + plugin BLE natif)

| Capacité | Faisabilité | Contraintes |
|----------|-------------|-------------|
| Scan BLE des balises (iBeacon / Eddystone / annonces personnalisées) | ✅ Fiable | Android 12+ : permission `BLUETOOTH_SCAN` ; pour détecter des **balises**, la permission de localisation (`ACCESS_FINE_LOCATION`) reste nécessaire (avec le marqueur `neverForLocation`, Android filtre une partie des balises) ; avant Android 12 : localisation activée obligatoire |
| Émettre une annonce BLE (le téléphone devient balise) | ✅ sur la plupart des appareils récents | Permission `BLUETOOTH_ADVERTISE` ; support matériel variable sur les modèles anciens ou d'entrée de gamme |
| Estimation de distance (RSSI) | ⚠️ Approximative | Voir § 3 : utilisable en zones « très proche / proche / loin », pas en mètres |
| Scan en arrière-plan | ⚠️ | Service de premier plan avec notification permanente ; Android limite à 5 démarrages de scan par 30 s ; les surcouches constructeur (Xiaomi, Samsung, Huawei…) tuent parfois les services pour économiser la batterie |
| Notifications locales | ✅ | Android 13+ : permission `POST_NOTIFICATIONS` |
| NFC dans l'application | ✅ | Puce NFC requise et activée |
| Retour haptique, écran toujours allumé | ✅ | |
| Distribution | ⚠️ | Installation d'un APK hors Play Store (« sources inconnues ») : friction réelle pour des joueurs non techniciens |
| Batterie | ⚠️ | Scan continu : consommation notable (estimation de 5 à 10 % par heure selon l'appareil et l'intervalle) |

**Conclusion Android** : tout est faisable pour un **appareil de détection**, mais l'installation d'un APK par chaque joueur est une friction et une source d'inégalité.

### 2.3 iPhone

| Option | Faisabilité | Restrictions |
|--------|-------------|--------------|
| PWA / Safari | ❌ Bluetooth, ❌ Web NFC | WebKit n'expose ni Web Bluetooth ni Web NFC ; tous les navigateurs iOS utilisent WebKit en pratique |
| Navigateurs tiers spécialisés avec Web BLE | ⚠️ Marginal | Existent, mais exiger leur installation revient à exiger une application : écarté |
| PWA en arrière-plan | ❌ | Aucune exécution en arrière-plan ; le WebSocket est coupé au verrouillage |
| Application iOS native | Hors périmètre | Compte développeur Apple payant, distribution TestFlight (builds limités dans le temps) ou App Store (revue) ; et même en natif : l'émission BLE en arrière-plan est restreinte (identifiants de service relégués dans une zone de débordement lisible seulement par des iPhone qui les recherchent), l'émission iBeacon n'est possible qu'au premier plan |
| Lecture de tags NFC par URL | ✅ iPhone XS et ultérieurs | Lecture en arrière-plan native, sans application : une notification propose d'ouvrir l'URL. iPhone 7 à X : via le raccourci du centre de contrôle, moins fluide |
| QR code via l'appareil photo natif | ✅ | Universel |

**Conclusion iPhone** : aucune proximité Bluetooth possible dans le cadre du projet. QR et NFC par URL fonctionnent parfaitement.

### 2.4 Autres technologies examinées et écartées

| Technologie | Raison du rejet |
|-------------|-----------------|
| GPS / géolocalisation | Précision insuffisante en intérieur ; pas de notion de pièce |
| Wi-Fi RTT (Android) | Nécessite des points d'accès compatibles 802.11mc ; natif seulement |
| UWB (ultra-large bande) | Natif uniquement, interopérabilité iPhone/Android complexe, matériel inégal |
| Son ultrasonique | Fragile dans un bal bruyant, gênant pour certains, peu fiable sur les micros de téléphone |
| Bluetooth téléphone ↔ téléphone | Exclut de fait les joueurs sur iPhone : contraire au principe d'équité |

---

## 3. Réalité de la mesure de distance BLE (RSSI)

- La puissance reçue (RSSI) varie de **5 à 10 dB d'un instant à l'autre** sans que rien ne bouge (réflexions, interférences Wi-Fi à 2,4 GHz).
- Le **corps humain absorbe fortement** le 2,4 GHz : une balise dans une poche arrière, côté opposé au détecteur, peut sembler deux fois plus loin.
- Une salle pleine (30 personnes) aggrave ces effets.

Ce qui fonctionne en pratique, avec lissage (moyenne glissante sur 3 à 5 s) et étalonnage sur place :

| Zone | Ordre de grandeur | Fiabilité |
|------|-------------------|-----------|
| **Très proche** | < 1 m | Bonne si la balise est portée visible (badge, broche) |
| **Proche** | 1 à 4 m | Moyenne |
| **Dans la zone** | même pièce | Correcte |
| **Hors de portée** | — | Bonne |

C'est **parfait pour un jeu « chaud / froid »**, et inadapté à une preuve. D'où la règle : *le Bluetooth guide, le scan prouve*.

---

## 4. Recommandation argumentée

### 4.1 Architecture en trois niveaux

```
 NIVEAU 0 — Socle universel (V1)              Tous les joueurs, toutes plateformes
 ├─ Badge QR (rencontre), QR sur objets et lieux
 ├─ Code texte à 6 caractères (saisie manuelle)
 ├─ Validation par un PNJ (scan du badge par l'interface PNJ)
 └─ QR temporaire de transfert (face à face)

 NIVEAU 1 — Sans contact équitable (V2)       Android avec NFC + iPhone XS et ultérieurs
 ├─ Autocollant NFC (NTAG213/215) dans le badge et les objets clés
 │   contenant la même URL que le QR : https://<domaine>/s/<CODE>
 ├─ Effet identique au scan QR (aucun avantage, juste un geste plus magique)
 └─ Le QR reste toujours imprimé à côté

 NIVEAU 2 — Détection, en tant qu'ACCESSOIRE DE JEU (V2 / V3)
 ├─ Balises BLE physiques (5 à 15 € pièce, pile bouton) portées par certains
 │   personnages (cibles, contacts secrets) ou cachées dans des objets
 ├─ « Détecteur de signal » : un téléphone Android DE L'ORGANISATION
 │   avec l'APK en mode détecteur, habillé en accessoire (coque, sangle)
 ├─ Le détecteur est un OBJET DE JEU : il se gagne, se vole, se prête
 │   → il peut être tenu par un joueur sur iPhone comme sur Android
 └─ Détection = indication chaud/froid ; confirmation TOUJOURS par scan du badge/objet
```

### 4.2 Pourquoi l'accessoire plutôt que le téléphone personnel

| Critère | BLE sur téléphones des joueurs | Détecteur-accessoire + balises |
|---------|-------------------------------|--------------------------------|
| Équité iPhone / Android | ❌ seuls les joueurs Android en profitent | ✅ l'accès dépend du jeu, pas du téléphone |
| Installation d'APK par les joueurs | Obligatoire | Aucune |
| Permissions de localisation sur des téléphones personnels | Oui (anxiogène) | Non |
| Fiabilité | Variable selon 30 modèles différents | Un ou deux appareils connus, étalonnés |
| Batterie des joueurs | Consommée | Préservée |
| Immersion | Fonction cachée dans un menu | **Objet de jeu convoité**, scène visible (« il a le détecteur ! ») |
| Coût | 0 € | 1 ou 2 téléphones Android d'occasion (ou prêtés) + 4 à 8 balises : environ 100 à 200 € |

### 4.3 Et les joueurs qui ont un Android et veulent l'APK ?

Ils peuvent l'installer. Ils obtiennent uniquement du **confort** : retour haptique, écran maintenu allumé, notifications locales, NFC dans l'application. Le **mode détecteur** de leur APK ne s'active que **s'ils détiennent l'objet « Détecteur de signal »** dans le jeu, exactement comme pour un joueur sur iPhone qui emprunterait l'appareil de l'organisation. Aucun avantage d'information n'est donc lié à la plateforme.

### 4.4 Scénarios de proximité et leurs alternatives

| Mécanique | Avec détecteur (bonus) | Sans détecteur (socle) | Validation |
|-----------|------------------------|------------------------|------------|
| **Cible recherchée** | Le détenteur du détecteur suit le signal de la balise portée par la cible | Avis de recherche avec photo (niveau Aperçu pour tous) + indices de lieu diffusés par la Garde toutes les 10 min | Scan du badge de la cible |
| **Contact secret** | Le détecteur vibre quand le contact (balise) est « très proche » | Phrase de reconnaissance + signe distinctif (fleur à la boutonnière) donnés dans la mission | Scan mutuel des badges → étape validée |
| **Personne à approcher** | — (inutile) | Mission « Approchez X » | Scan du badge de X |
| **Objet caché** (données volées) | Balise dans l'objet : chasse au signal | Indices de localisation (« sous quelque chose de doré ») | Scan du QR de l'objet |
| **Zone surveillée** | Balise fixe : le détecteur de la Garde signale « présence dans la zone » | PNJ de la Garde posté physiquement | Scan du QR de lieu |

### 4.5 Fonctionnement technique du mode détecteur (Niveau 2)

```
APK (Capacitor) – mode Détecteur
 ├─ Condition d'activation : le joueur connecté détient l'objet « Détecteur de signal »
 │   (vérifié par l'API ; l'objet est un exemplaire avec son propre code)
 ├─ Liste des balises recherchées : GET /api/me/detector → [{beaconId, label, kind}]
 │   (seulement celles autorisées par le chapitre et les missions du détenteur)
 ├─ Scan BLE au premier plan (écran allumé, keep-awake), intervalle 1 s
 ├─ Lissage RSSI (moyenne glissante 4 s) + seuils étalonnés sur place
 │   → zone : HORS DE PORTÉE / DANS LA ZONE / PROCHE / TRÈS PROCHE
 ├─ Interface : jauge « chaud/froid », vibration croissante, son de compteur Geiger
 ├─ TRÈS PROCHE pendant 3 s → « Signal verrouillé : scannez le badge pour confirmer »
 └─ Aucune donnée de distance envoyée au serveur (pas de suivi des joueurs)
```

Extension du modèle de données (V2) :

```sql
CREATE TABLE beacons (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  hardware_id   text NOT NULL,              -- UUID/major/minor iBeacon ou namespace/instance Eddystone
  label         text NOT NULL,              -- « Signal anormal », « Contact »
  character_id  uuid REFERENCES characters(id),
  item_instance_id uuid REFERENCES item_instances(id),
  active_from_chapter int,
  calibration   jsonb NOT NULL DEFAULT '{"very_close":-60,"close":-72,"zone":-85}',
  UNIQUE (game_id, hardware_id)
);
```

### 4.6 Matériel recommandé (Niveau 1 et 2)

| Élément | Spécification | Quantité (30 joueurs) | Coût indicatif |
|---------|---------------|-----------------------|----------------|
| Autocollants NFC | NTAG213 ou NTAG215, format rond 25 mm | 50 (badges + objets clés + marge) | 15 à 30 € |
| Balises BLE | iBeacon/Eddystone configurables (puissance, intervalle 100 à 200 ms), pile bouton | 4 à 8 | 40 à 100 € |
| Détecteurs | Téléphone Android 10+ d'occasion | 1 à 2 | 0 à 120 € |
| Batteries externes | Pour les détecteurs | 2 | 20 € |

### 4.7 Protocole d'étalonnage (le jour J, 15 min)

1. Placer une balise portée en badge sur une personne.
2. Avec le détecteur, relever le RSSI lissé à 0,5 m, 2 m, 5 m, et dans la pièce voisine.
3. Reporter les seuils dans la régie (`calibration`).
4. Tester une fois avec la balise en poche (cas défavorable) : si la détection « proche » n'est plus fiable, imposer le port visible des balises (broche, badge).

---

## 5. Synthèse

| Question | Réponse |
|----------|---------|
| Peut-on faire de la proximité Bluetooth en PWA ? | **Non** (iOS : impossible ; Android : seulement expérimental, premier plan) |
| Et en APK Android ? | **Oui**, fiable pour une détection en zones, pas pour une distance précise |
| Et sur iPhone ? | **Non** sans application native, et même en natif les restrictions d'arrière-plan sont fortes |
| Que faire pour la preuve de rencontre ? | **Badge QR** (V1), **NFC par URL** (V2), équitables |
| Où mettre le Bluetooth ? | Dans un **accessoire de jeu** (détecteur Android de l'organisation + balises), activé par la possession d'un objet de jeu |
| Priorité ? | V1 : niveau 0 seulement. V2 : NFC. V2/V3 : détecteur. Le jeu est complet sans le niveau 2 |
