# 11 — Organigramme des personnages (brouillon à valider)

> **Statut : brouillon v0.3.** Travail sur le fond uniquement. Rien n'est encore intégré à l'application ; on le fera une fois ce document validé.
> Les noms sont des **types de personnages**, pas encore des personnages écrits. Base : **24 joueurs**.

## Vue d'ensemble

![Organigramme (version téléphone)](img/11-organigramme.png)

Cinq groupes de personnages, mais **trois camps** qui s'affrontent pour la victoire (voir « Le cœur du jeu : la course des camps » juste après le schéma).

Les cinq groupes :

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

## Le cœur du jeu : la course des camps

**Principe :** à la fin de la soirée, **le camp qui a le plus avancé vers son objectif gagne**. Tout le monde ne commence pas dans un camp : beaucoup doivent **choisir avec qui marcher**, en regardant qui est en train de gagner. Et ce choix est **définitif**.

### Les trois camps (validé)

| Camp | Objectif | Qui y est dès le départ | Qui peut le rejoindre |
|---|---|---|---|
| **Le Conseil** (l'ordre) | Que le mensonge tienne et que la rébellion soit écrasée | Gouverneur, Épouse | Ministres et relais « loyaux », journaliste « propagande », citoyens qui « grimpent » |
| **Le Réseau** (la vérité) | Révéler le grand secret et faire tomber le Conseil | Chef de cellule, Recruteur, Pirate | Ministres « ralliés », capitaine « déserteur », journaliste « scoop », citoyens qui « résistent » |
| **L'Ombre** (l'argent) | S'enrichir et contrôler les secteurs, quel que soit le régime | Contrebandier, Marchand | Ministres et relais « corrompus », citoyens qui « profitent » |

Les voies déjà prévues pour chaque personnage correspondent donc à un camp : **Loyal = Conseil, Rallié = Réseau, Corrompu = Ombre**.

Pourquoi un troisième camp : avec seulement deux camps, tout se résume à « pour ou contre le Gouverneur ». L'Ombre donne une vraie place à ceux qui trahissent pour de l'argent, et crée des alliances de circonstance (l'Ombre peut financer les rebelles un moment, puis les vendre).

*L'Émissaire reste à part pour l'instant : il pourrait être un quatrième camp caché (voir questions ouvertes).*

### Les jauges : voir qui gagne

Chaque camp a une **jauge d'avancement**, affichée sur l'écran TV et dans l'application.

Ce qui fait avancer chaque jauge :

| Conseil | Réseau | Ombre |
|---|---|---|
| Rebelles arrêtés | Fragments du secret révélés publiquement | Argent accumulé par le camp |
| Votes gagnés, discours applaudis | Membres recrutés | Objets précieux détenus |
| Objets sensibles confisqués | Diffusions pirates réussies | Secteurs « achetés » (ministres corrompus) |
| Fragments du secret détruits ou étouffés | Lieux ou accès pris | Dettes et chantages en cours |

**Le doute est voulu.** Pour que le choix reste difficile :
- les jauges s'affichent **par paliers** (une barre approximative), pas en chiffres exacts ;
- **la jauge du Conseil diffusée sur la TV est l'officielle**, donc potentiellement gonflée par la propagande (journaliste, Écho Officiel). Le Pirate peut afficher la « vraie » jauge par une diffusion pirate.

### Choisir son camp : un serment définitif

- Au début, les citoyens et une partie des relais sont **indécis**. Ils peuvent agir, parler, vendre des informations, mais ne marquent aucun point.
- Pour rejoindre un camp, il faut **prêter serment** : accepter une lettre ou une proposition de recrutement (scan du badge d'un recruteur, signature d'un pacte). **C'est irréversible.**
- **Rejoindre tôt rapporte plus** : chaque membre fait avancer la jauge de son camp, et les premiers ralliés comptent davantage que ceux qui arrivent quand l'issue est presque jouée. Attendre est plus sûr, mais rapporte moins.
- **Date limite** : à la fin du chapitre 2 (à caler), ceux qui n'ont pas choisi restent **spectateurs** : ils ne peuvent pas gagner avec un camp, seulement réussir leurs objectifs personnels.
- L'appartenance reste **secrète** : personne ne voit dans l'application à quel camp appartient un autre joueur.

### Dénoncer et neutraliser (forme à décider)

Annoncer « je suis rebelle » est dangereux, car on peut être dénoncé.

1. **Dénoncer** : n'importe qui peut signaler un joueur à la Garde, en vrai ou dans l'application.
2. **Vérifier** : la dénonciation doit être confirmée par le Ministre du Renseignement, le Capitaine, ou une preuve (indice, transaction du registre, objet trouvé sur lui).
3. **Neutraliser** : le joueur confirmé est freiné pendant un temps : il ne peut plus scanner, payer, voter ni recruter. Il continue de parler et de négocier.
4. **En sortir** : grâce du Gouverneur, caution, aide de son camp, garde corrompu, ou simple fin de la peine.

Trois formes possibles pour la neutralisation, à choisir :

| Forme | En vrai | Pour | Contre |
|---|---|---|---|
| **La cellule** | Le joueur va dans un lieu précis | Très visuel, crée des scènes (interrogatoire, évasion) | Le joueur est isolé de la fête |
| **Sous surveillance** | Il reste où il veut, avec un brassard ou un badge rouge ; l'application bloque ses actions | Il reste dans la soirée ; tout le monde sait qu'il est suspect | Moins spectaculaire |
| **Sous escorte** | Un garde (PNJ ou joueur) le suit partout | Drôle, crée du jeu pour les gardes | Demande des gardes disponibles |

Les garde-fous, quelle que soit la forme :
- **Une fausse dénonciation coûte cher** : réputation perdue, et le dénonciateur peut lui-même être soupçonné.
- **Pas d'élimination** : un joueur n'est jamais sorti du jeu, seulement freiné.
- **Le marché** : on peut proposer au joueur neutralisé « donne tes complices et tu es libéré ». Il reste dans son camp (le serment est définitif), mais il trahit ses amis.
- Neutraliser un rebelle fait avancer la jauge du Conseil ; libérer un membre fait avancer celle de son camp.

### Forcer la main : les tentatives

Quand quelqu'un ne lâche rien en discutant, on peut **tenter sa chance** dans l'application. Le hasard tranche, mais les chances dépendent de qui on est.

**Quatre tentatives possibles :**

| Tentative | Ce qu'on obtient si ça marche | Ce que ça coûte si ça rate |
|---|---|---|
| **Persuader** | La cible doit faire une chose précise demandée : répondre honnêtement à une question, remettre un objet, voter dans un sens, quitter son poste | Rien de plus que l'échec |
| **Intimider** | Pareil, mais on s'appuie sur la peur (un secret sur la cible, une arme, son rang) | On perd de la réputation, la cible est prévenue |
| **Soudoyer** | Pareil, en payant : plus on met d'argent, plus la chance monte | L'argent est perdu, et la transaction reste dans le registre |
| **Voler** | Un objet ou de l'argent de la cible, transféré automatiquement | La cible est prévenue (« X a tenté de vous voler ») et peut le dénoncer avec preuve |

**Comment ça se passe en vrai :**
1. On discute d'abord. Si la cible refuse, on annonce : « je tente ».
2. On scanne son badge, on choisit la tentative et on dit précisément ce qu'on veut.
3. L'application affiche la chance de réussite, par exemple « 65 % ».
4. On confirme : le dé roule **en même temps sur les deux téléphones**.
5. Si ça réussit, la cible joue le jeu et obéit. Pour un vol, l'objet change de main tout seul.

**Ce qui fait monter ou baisser la chance :**
- **la réputation** de chacun : un notable persuade plus facilement qu'un inconnu ;
- **la relation** : on persuade mieux un allié qu'un rival ;
- **l'argent** offert (pour soudoyer) ;
- **un levier** : un indice compromettant sur la cible donne un gros bonus pour l'intimider ;
- **le rang** : les rôles majeurs résistent mieux ;
- **la protection** : un garde du corps, ou un lieu protégé, rend le vol plus difficile.

La chance reste toujours **entre 10 % et 90 %** : rien n'est jamais garanti, rien n'est jamais impossible.

**Les règles qui empêchent les abus :**
- **Un échec est définitif** : on ne peut plus retenter la même chose sur la même personne de la soirée.
- **Nombre limité de tentatives** : par exemple 3 par chapitre, pour que chacune compte.
- **Ce qu'un dé ne peut pas forcer** : changer de camp (le serment est définitif) ; révéler son camp (à décider) ; et rien qui mette quelqu'un mal à l'aise dans la vraie vie.
- **Réussites et échecs critiques** (option) : un 1 ou un 100 provoquent un effet spécial, comme un vol réussi sans que personne ne le sache, ou une tentative ratée qui alerte la Garde.

### Ce que ça change pour chaque groupe

- **Le Pouvoir** : le Gouverneur et l'Épouse sont liés au Conseil. Les ministres ont un serment à prêter, et le Conseil ne sait pas lesquels l'ont trahi.
- **Les Relais** : ils sont les plus courtisés, car chacun vaut beaucoup pour le camp qui l'obtient.
- **Le Peuple** : c'est lui qui fait basculer la partie. Il observe les jauges, reçoit les lettres et choisit au bon moment.
- **Les Rebelles** : ils doivent recruter sans se faire repérer. Chaque recrue est un risque.
- **Les Électrons libres** : ils vendent à tous, mais leur camp a aussi besoin de gagner.

### Fin de partie

- Le camp le plus avancé gagne. Ses membres partagent la victoire, même ceux qui ont passé la fin de soirée en cellule.
- Chaque joueur a aussi des **objectifs personnels**. Un joueur du camp perdant peut réussir sa soirée (sauver quelqu'un, obtenir un scoop, devenir riche).
- L'épilogue raconte ce que devient le dôme selon le camp vainqueur, et le destin de chaque personnage.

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
| **Dénoncer** | Signaler quelqu'un à la Garde | Si c'est confirmé : arrestation et jauge du Conseil qui avance ; si c'est faux : le dénonciateur perd en réputation |
| **Prendre un objet** | Le prendre physiquement et le scanner | Changement de possession |
| **Recruter** | Convaincre, puis faire scanner une proposition | Serment prêté : camp choisi, définitif et secret |
| **Tenter** (persuader, intimider, soudoyer, voler) | Discuter d'abord, puis lancer le dé dans l'application | Réussite : la cible obéit ; échec : impossible de retenter sur elle |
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
7. **Les jauges** : approximatives par paliers, ou chiffres exacts ? Et la jauge officielle peut-elle mentir ?
8. **Le serment** : jusqu'à quand peut-on rester indécis ? Les indécis peuvent-ils gagner quelque chose ?
9. **La neutralisation** : cellule, surveillance ou escorte ? Pour combien de temps ? Qui confirme une dénonciation ?
10. **L'Émissaire** : simple électron libre, ou quatrième camp caché (par exemple « ouvrir le dôme ») ?
11. **Les tentatives** : combien par chapitre ? Peut-on forcer quelqu'un à révéler son camp ?
12. **Le dé** : visible par la cible (les deux téléphones) ou seulement par celui qui tente ?
