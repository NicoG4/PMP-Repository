# 11 — Organigramme des personnages (brouillon à valider)

> **Statut : brouillon v0.1.** Travail sur le fond uniquement. Rien n'est encore intégré à l'application ; on le fera une fois ce document validé.
> Les noms sont des **types de personnages**, pas encore des personnages écrits. Base : **24 joueurs**.

## Vue d'ensemble

![Organigramme (version téléphone)](img/11-organigramme.png)

Cinq groupes :

1. **Le Pouvoir** : le Conseil de l'Unité, une oligarchie qui tient les secteurs vitaux.
2. **Les Relais** : ceux qui exécutent, informent ou savent, entre le pouvoir et le peuple.
3. **Le Peuple** : les gens de tous les jours, qui travaillent dans les secteurs que le pouvoir contrôle.
4. **Les Rebelles** : le Réseau, qui recrute avant et pendant la soirée.
5. **Les Électrons libres** : ils ne servent personne et vendent au plus offrant.

```mermaid
flowchart TD
  subgraph POUVOIR["LE POUVOIR — Conseil de l'Unité"]
    GOU["Gouverneur"]
    EPO["Épouse du Gouverneur"]
    ARM["Ministre de l'Armement"]
    REN["Ministre du Renseignement"]
    ENE["Ministre de l'Énergie"]
    SUB["Ministre de la Subsistance"]
  end
  subgraph RELAIS["LES RELAIS"]
    CAP["Capitaine de la Garde"]
    JOU["Journaliste"]
    BAN["Trésorier de la Banque"]
    ING["Ingénieure du dôme"]
  end
  subgraph PEUPLE["LE PEUPLE"]
    DOC["Docker"]
    TEC["Technicien du dôme"]
    SER["Serveur du bal"]
    ART["Artisan / commerçant"]
    TIR["Citoyens tirés au sort"]
  end
  subgraph REB["LES REBELLES — le Réseau"]
    CHE["Chef de cellule"]
    REC["Recruteur"]
    PIR["Pirate / imprimeur"]
  end
  subgraph LIB["ÉLECTRONS LIBRES"]
    CON["Contrebandier"]
    MAR["Marchand du marché noir"]
    EMI["Émissaire de l'extérieur"]
  end

  GOU --- EPO
  ARM & REN & ENE & SUB -->|conseillent| GOU
  ARM -->|commande| CAP
  REN -.->|surveille| JOU
  REN -.->|lit le registre| BAN
  ENE -->|dépend de| TEC
  ENE -->|dépend de| ING
  SUB -->|dépend de| DOC
  SUB -->|dépend de| CON
  ARM <-.->|rivalité| REN
  GOU -.->|courtise| JOU
  CHE -.->|courtise| JOU
  REC -.->|recrute| PEUPLE
  CHE -.->|tente de rallier| ENE
  MAR -.->|vend à tous| CAP
  EMI -.->|négocie| SUB
  CON -.->|fournit| MAR
```

Légende : trait plein = hiérarchie ou dépendance ; pointillés = influence, rivalité ou tentative de rapprochement.

---

## 1. Le Pouvoir (6 rôles majeurs)

Les piliers de l'histoire. Les dirigeants ont peu de voies alternatives ; les ministres, si.

| Type | Contrôle | Voies | Actions propres |
|---|---|---|---|
| **Gouverneur** | L'image, les votes, les nominations | **Tenir** (unique) | Discours officiel ; grâcier un prisonnier ; **limoger ou nommer un ministre** |
| **Épouse du Gouverneur** | Les mondanités, les faveurs, les secrets d'alcôve | **Tenir** (unique, mais avec un agenda personnel caché) | Introduire quelqu'un auprès du Gouverneur ; accorder une faveur ; lancer une rumeur |
| **Ministre de l'Armement** | La Garde, les armes | Loyal · Corrompu · Rallié aux rebelles | Délivrer des mandats d'arrêt ; poster ou retirer des gardes ; armer un camp |
| **Ministre du Renseignement** | Les fichiers, la surveillance, le registre des transactions | Loyal · Corrompu · Rallié | Lire le registre ; révéler l'identité secrète de quelqu'un ; mettre un joueur sous surveillance |
| **Ministre de l'Énergie** | Le courant, le dôme | Loyal · Corrompu · Rallié | Provoquer une coupure ; ouvrir ou fermer un accès |
| **Ministre de la Subsistance** | La nourriture, le buffet, les rations | Loyal · Corrompu · Rallié | Rationner ; offrir un repas (corruption) ; contrôler les livraisons |

Les trois voies des ministres :
- **Loyal** : défendre le Conseil et sa propre place, écraser la rébellion.
- **Corrompu** : vendre son secteur au plus offrant (électrons libres, collègue rival, rebelles), s'enrichir.
- **Rallié** : aider les rebelles en secret, en ouvrant un accès, en couvrant quelqu'un ou en sabotant.

Le choix se fait pendant la soirée, selon les rencontres et l'argent proposé. Il n'est pas fixé d'avance.

**Ressorts dramatiques :**
- Les ministres sont **rivaux entre eux** : chacun veut le secteur de l'autre, et le Gouverneur peut en limoger un.
- Chacun **dépend de gens du peuple** : Énergie des techniciens, Subsistance des dockers et du contrebandier.
- Chacun **connaît un morceau du grand secret**, parce que son secteur en dépend. *Le contenu du secret reste à décider.*

---

## 2. Les Relais (4 à 5 rôles secondaires)

| Type | Rattaché à | Voies | Actions propres |
|---|---|---|---|
| **Capitaine de la Garde** | Ministre de l'Armement | Loyal · Corrompu (la scène de la bière) · Déserteur | Arrêter ; fouiller ; garder un lieu ou un objet ; quitter son poste |
| **Journaliste** | Personne (courtisé de toutes parts) | **Propagande** · **Scoop** | Publier un article (diffusion) ; interviewer ; enquêter sur le registre |
| **Trésorier de la Banque** | Le Conseil | Intègre · Complice · Lanceur d'alerte | Tient la monnaie ; peut auditer une collecte ; détient une copie du registre |
| **Ingénieure du dôme** | Ministre de l'Énergie | Étouffer · Révéler | Lire les relevés ; réparer ou saboter |

---

## 3. Le Peuple (6 à 8 rôles citoyens)

Des gens ordinaires qui travaillent dans les secteurs du pouvoir, et en savent donc plus qu'on ne croit.

| Type | Secteur | Ce qu'il sait ou possède |
|---|---|---|
| **Docker** | Subsistance | Ce qui arrive vraiment par les quais |
| **Technicien du dôme** | Énergie | Où sont les vraies vannes, les vrais accès |
| **Serveur du bal** | Subsistance | Il entend tout, il circule partout |
| **Artisan / commerçant** | Économie | Il a besoin d'argent, il a des dettes |
| **Citoyens tirés au sort** (2 à 3) | Aucun | Rien, et c'est justement pour ça qu'on les courtise |

**Les lettres d'avant-soirée.** Chaque citoyen reçoit **2 ou 3 lettres** de courtisans (pouvoir, rebelles, électron libre). À son arrivée, il choisit la proposition qu'il suit, et peut changer en cours de soirée.

**Les trois voies du peuple :**
- **Grimper** : dénoncer quelqu'un, servir un ministre, devenir **auxiliaire de la Garde** (un brassard, un petit pouvoir d'arrestation).
- **Résister** : rejoindre le Réseau, transmettre ce qu'il sait.
- **Profiter** : vendre ses informations au plus offrant, s'enrichir, survivre.

---

## 4. Les Rebelles (2 à 3 rôles fixes, plus les recrues)

| Type | Voies | Actions propres |
|---|---|---|
| **Chef de cellule** | **Révéler** la vérité · **Renverser** le pouvoir · **Négocier** une place | Recruter ; rallier un ministre ; décider de la grande action finale |
| **Recruteur** | Suit le chef ou fait sécession | Recruter (avant la soirée par lettre, pendant par scan de badge) |
| **Pirate / imprimeur** | Suit le chef | Pirater les diffusions ; imprimer des tracts ; voler des extraits du registre |

Le Réseau **grossit pendant la soirée** : son nombre de membres en fin de partie est un enjeu en soi.

---

## 5. Les Électrons libres (2 à 3 rôles)

| Type | Ce qu'il veut | Actions propres |
|---|---|---|
| **Contrebandier** | L'argent ; il est le lien avec l'extérieur | Faire entrer ou sortir des objets ; vendre des informations |
| **Marchand du marché noir** (joueur ou PNJ) | Faire tourner le commerce | Vendre des objets, des faux papiers, des cautions |
| **Émissaire de l'extérieur** (identité cachée) | *À décider : contact pacifique ou menace* | Négocier avec un ministre ; se révéler ou non |

---

## 6. Les actions communes à tous

| Action | En vrai | Trace laissée |
|---|---|---|
| **Rencontrer** | Se présenter, scanner le badge de l'autre | Ajouté aux contacts |
| **Payer / corrompre** | Proposer un verre, un service, de l'argent | Transaction dans le **registre** |
| **Lancer une collecte** | Faire un appel aux dons, avec un motif annoncé de vive voix (vrai ou faux) | Collecte dans le registre |
| **Discourir** | Prendre la parole devant la salle | Vote de soutien : réputation de l'orateur et de sa faction |
| **Dénoncer** | Signaler quelqu'un à la Garde | Le dénonciateur gagne en réputation auprès du pouvoir |
| **Prendre un objet** | Le prendre physiquement et le scanner | Changement de possession |
| **Recruter** | Convaincre, puis faire scanner une proposition | Changement de faction (secret) |
| **Voter** | Bulletin dans l'application | Résultat officiel… éventuellement truqué |

## 7. Deux façons de gagner de l'influence

- **La réputation** : discours applaudis, missions accomplies, dénonciations, scoops.
- **L'argent** : collectes, corruption, commerce. L'argent n'achète pas la victoire, il achète des **occasions** (un objet, un silence, un garde absent). Et chaque gros transfert laisse une trace que quelqu'un peut exploiter.

---

## Répartition proposée pour 24 joueurs

| Groupe | Rôles | Niveau |
|---|---|---|
| Le Pouvoir | 6 | Majeurs |
| Les Relais | 4 | Secondaires |
| Les Rebelles | 3 | Secondaires |
| Les Électrons libres | 3 | Secondaires |
| Le Peuple | 8 | Citoyens |

Les gardes de base et le marchand peuvent être tenus par des **PNJ** (organisateurs).

---

## Questions ouvertes

1. **Le grand secret** : on garde l'idée d'un « dehors » habité, ou autre chose ? (Chaque ministre en connaît un morceau.)
2. **L'épouse du Gouverneur** : quel agenda caché ? Lui succéder, le protéger, le trahir ?
3. **L'Émissaire** : pacifique, menaçant, ou double ?
4. **Le Trésorier** : rôle à part entière, ou le registre revient seulement au Renseignement ?
5. **Les auxiliaires de la Garde** : un citoyen peut vraiment être promu en cours de soirée ?
6. **Un religieux, un artiste, un médecin ?** D'autres figures du peuple ou des relais à ajouter ?
