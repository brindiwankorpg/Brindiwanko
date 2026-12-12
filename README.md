<a id="fr-top"></a>

<div align="center">

  <img src="assets/img/system/AppIcon-512.png" alt="Logo Brindiwanko" width="128" />

  # 🌿 Brindiwanko

  **Un moteur de MMORPG 2D jouable dans le navigateur, avec un éditeur de monde intégré qui fonctionne en temps réel**

  [![Version](https://img.shields.io/badge/version-1.0.0--rc.1-2563eb?style=for-the-badge)](package.json)
  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24.0.0-16a34a?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
  [![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![Socket.io](https://img.shields.io/badge/Socket.io-4.x-0f172a?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
  [![SQLite](https://img.shields.io/badge/SQLite-WAL%20%2B%20better--sqlite3-0369a1?style=for-the-badge&logo=sqlite&logoColor=white)](https://github.com/WiseLibs/better-sqlite3)
  [![Tests](https://img.shields.io/badge/tests-410%20passed-15803d?style=for-the-badge&logo=node.js&logoColor=white)](tests/)
  [![License](https://img.shields.io/badge/License-Apache_2.0-475569?style=for-the-badge)](LICENSE)

  <br />

  **🇫🇷 Français** &nbsp;·&nbsp; [🇬🇧 Switch to English](#en-top)

  <br />

  [✨ Fonctionnalités](#fr-fonctionnalites) •
  [🚀 Installation](#fr-demarrage) •
  [🕹️ Jouer](#fr-jouer) •
  [🗺️ Éditeur](#fr-editeur) •
  [🛡️ Administration](#fr-administration) •
  [⚙️ Configuration](#fr-configuration) •
  [🌐 Déploiement](#fr-deploiement) •
  [📜 Nouveautés](#fr-changelog)

</div>

---

> [!TIP]
> 🎉 **La RC 1 est disponible !** &nbsp;`1.0.0-rc.1` · 06/12/2026
> Au programme : gains par point de caractéristique configurables dans l'onglet Système avec réinitialisation automatique des points, conservation de la direction d'un événement lors d'un changement de page en cours de dialogue, consultation en lecture seule sur carte verrouillée, et améliorations de l'éditeur d'événements (curseur dans les blocs composés, synchronisation de plage, champs masqués dans `Point de réapparition`, 6 choix d'annulation, résumé K.O. et libellés clarifiés). Le tout est vérifié par **407 tests**.
> 💾 Vous venez de la bêta 2 ? La base de données reste compatible *(les pages déjà ouvertes se rechargent d'elles-mêmes en `v7`)*. Depuis la bêta 1, il faut repartir d'une base neuve.
> 👉 [Télécharger la RC 1](https://github.com/brindiwankorpg/Brindiwanko/releases/tag/v1.0.0-rc.1) · [Les nouveautés](#fr-changelog) · [Le journal complet](CHANGELOG.md#fr-rc-1)

> 🎮 **Un monde persistant, directement dans le navigateur :** dessinez vos cartes, écrivez vos quêtes, placez vos monstres… et vos joueurs découvrent chaque modification **en direct**, sans avoir à recharger la page.

**Brindiwanko** rassemble dans **un seul processus Node.js**, adossé à **une seule base SQLite**, tout ce qu'il faut pour lancer et administrer un monde en ligne complet : cartes en tuiles, cinématiques, quêtes en plusieurs étapes, combats en temps réel, groupes, guildes, donjons instanciés et raids. Aucun serveur de base de données externe n'est à installer ni à configurer.

> [!NOTE]
> **Un projet écrit par une IA et validé par un humain**  
> L'intégralité du code (serveur, client, éditeur, générateurs SVG et tests) a été écrite par une intelligence artificielle, sous une direction technique et artistique humaine. Elle est vérifiée par **410 tests automatisés** (`npm test`), par un test de charge qui simule de nombreux joueurs connectés en même temps et par des campagnes de tests menées dans un vrai navigateur. Comme pour tout logiciel, il est conseillé de relire le code et de faire des essais sur un serveur de préproduction avant d'ouvrir votre jeu au public.

---

<a id="fr-fonctionnalites"></a>

## ✨ Les fonctionnalités en un coup d'œil

| Domaine | Principales fonctionnalités |
| :--- | :--- |
| 🗺️ **Éditeur en temps réel** | Palettes A à E qui mémorisent la sélection de chaque onglet, couches automatiques, autotiles, ombres dynamiques, régions, passabilité réglable case par case, cartes toroïdales (qui bouclent sur elles-mêmes), historique des versions et bouton *« Tester la carte »*. |
| 🧩 **Événements et cinématiques** | Événements à plusieurs pages soumises à conditions, déclencheurs variés (action, contact, automatique, parallèle), éditeur visuel de commandes, fondus, teintes, flashs, tremblements d'écran, images, météo, mouvements de caméra et minuteurs. |
| ⚔️ **Combat en temps réel** | Affrontements directement sur la carte, compétences, altérations d'état, affinités élémentaires, coups critiques, monstres dont l'IA reste cantonnée à leur région, et tables de butin. |
| 📜 **Quêtes et progression** | Étapes successives, objectifs variés (parler à un personnage, vaincre, collecter, atteindre un lieu), marqueurs `!` et `?` sur la carte, récompenses et journal de quêtes. |
| 🎒 **Personnage et économie** | Points de caractéristiques à répartir, inventaire en grille, équipement, marchands, auberges et coffre à la banque, avec fermeture automatique de ces fenêtres en cas de K.O. ou de changement de carte pour empêcher toute duplication d'objets. |
| 💬 **Social et guildes** | Canaux de discussion (Monde, Carte, Groupe, Guilde, Système et messages privés), listes d'amis et de joueurs ignorés, échanges sécurisés entre joueurs, émoticônes ; guildes avec rangs et permissions, banque, journal et blason généré automatiquement. |
| 🏰 **Donjons et raids** | Instances privées pour chaque groupe, boss à plusieurs phases scriptées, vérification à l'entrée que tout le groupe est bien présent, verrouillages hebdomadaires (*lockouts*) et partage du butin aux dés. |
| 👑 **Administration** | Tableau de bord en direct (processeur, latence, instances), sanctions (`/kick`, `/mute`, `/ban`), outils de maître du jeu, journaux d'audit, sauvegardes automatiques et restauration vérifiée. |
| 🎨 **Graphismes 100 % générés** | Tilesets, personnages, portraits, monstres, boss, icônes et habillages de fenêtres sont générés en pixel art vectoriel à partir de `assets/generators/` (`npm run assets:build`) : ils sont libres et ne dépendent d'aucune ressource tierce. |
| 📱 **Mobile et bilingue** | Joystick virtuel, boutons `A` et `B`, compétences disposées en arc de cercle, bascule automatique entre l'affichage mobile et l'affichage PC, application web (PWA) en plein écran ; le logiciel comme le contenu sont disponibles en **français et en anglais**. |

### 🏗️ L'architecture technique en bref

```mermaid
flowchart LR
  Browser["🌐 Navigateur / PWA<br/>Canvas 2D + Éditeur Live"] <-- "HTTP + Socket.io 4" --> Server["⚙️ Serveur Node.js + Express 5<br/>Simulation 20 Hz · Auth · Admin"]
  Server --> SQLite[("🗄️ SQLite WAL<br/>data/game.db")]
  Server -. "Scripts isolés (--permission)" .-> Sandbox["🧪 Sandbox VM"]
  Server -. "Vérification asynchrone" .-> Worker["🧵 Worker PRAGMA"]
```

<details>
<summary>📁 Arborescence du dépôt</summary>

```text
Brindiwanko/
├── server/       # Serveur Node.js (Express 5, Socket.io, boucle de jeu, dépôts SQLite, migrations)
├── client/       # Client web TypeScript (Canvas 2D, UI RPG modulaire, éditeur visuel intégré)
├── shared/       # Contrats partagés (protocole Socket.io typé, schémas, formules, i18n)
├── assets/       # Générateurs procéduraux SVG de pixel art et ressources compilées
├── views/        # Gabarits EJS des pages web (authentification, personnages, compte, admin)
├── locales/      # Dictionnaires de traduction fr.json et en.json (2 411 clés)
├── scripts/      # Pipeline de build, serveur dev, load-test, export démo, vérifications CI
└── tests/        # Suite de 410 tests automatisés (node --test)
```

</details>

---

<a id="fr-screenshots"></a>

## 📸 Captures d'écran

> 💡 **Une interface 100 % adaptative :** le jeu, l'éditeur de cartes, la base de données et l'éditeur d'événements s'adaptent automatiquement aux écrans d'ordinateur, de tablette et de téléphone.

### Connexion et personnages

**Connexion (PC / mobile)**
![Connexion](docs/screenshots/pc/01-login.png)
<img src="docs/screenshots/mobile/01-login-mobile.png" alt="Connexion sur mobile" width="260">

**Inscription (PC / mobile)**
![Inscription](docs/screenshots/pc/02-register.png)
<img src="docs/screenshots/mobile/02-register-mobile.png" alt="Inscription sur mobile" width="260">

**Création d'un personnage (PC / mobile)**
![Création d'un personnage](docs/screenshots/pc/03-character-creation.png)
<img src="docs/screenshots/mobile/03-character-creation-mobile.png" alt="Création d'un personnage sur mobile" width="260">

**Choix du personnage (PC / mobile)**
![Choix du personnage](docs/screenshots/pc/04-character-selection.png)
<img src="docs/screenshots/mobile/04-character-selection-mobile.png" alt="Choix du personnage sur mobile" width="260">

### En jeu

**Le monde et l'interface de jeu (PC / mobile)**
![Le monde et l'interface de jeu](docs/screenshots/pc/05-ingame-world-hud.png)
<img src="docs/screenshots/mobile/05-ingame-world-hud-mobile.png" alt="Le monde et l'interface de jeu sur mobile" width="260">

**Caractéristiques du personnage (PC / mobile)**
![Caractéristiques du personnage](docs/screenshots/pc/06-ingame-character-stats.png)
<img src="docs/screenshots/mobile/06-ingame-character-stats-mobile.png" alt="Caractéristiques du personnage sur mobile" width="260">

**Dialogue avec un PNJ (PC / mobile)**
![Dialogue avec un PNJ](docs/screenshots/pc/07-ingame-npc-dialogue.png)
<img src="docs/screenshots/mobile/07-ingame-npc-dialogue-mobile.png" alt="Dialogue avec un PNJ sur mobile" width="260">

### Éditeur de monde, base de données et événements

**Éditeur de cartes : les tuiles (PC / mobile)**
![Éditeur de cartes : les tuiles](docs/screenshots/pc/08-map-editor-tiles.png)
<img src="docs/screenshots/mobile/08-map-editor-tiles-mobile.png" alt="Éditeur de cartes, les tuiles, sur mobile" width="260">

**Éditeur de cartes : les événements (PC / mobile)**
![Éditeur de cartes : les événements](docs/screenshots/pc/09-map-editor-events.png)
<img src="docs/screenshots/mobile/09-map-editor-events-mobile.png" alt="Éditeur de cartes, les événements, sur mobile" width="260">

**Base de données : les objets (PC / mobile)**
![Base de données : les objets](docs/screenshots/pc/10-database-items.png)
<img src="docs/screenshots/mobile/10-database-items-mobile.png" alt="Base de données, les objets, sur mobile" width="260">

**Base de données : les ennemis (PC / mobile)**
![Base de données : les ennemis](docs/screenshots/pc/11-database-enemies.png)
<img src="docs/screenshots/mobile/11-database-enemies-mobile.png" alt="Base de données, les ennemis, sur mobile" width="260">

**Ajout rapide d'un événement (PC / mobile)**
![Ajout rapide d'un événement](docs/screenshots/pc/12-quick-event-editor.png)
<img src="docs/screenshots/mobile/12-quick-event-editor-mobile.png" alt="Ajout rapide d'un événement sur mobile" width="260">

**Éditeur d'événements complet (PC / mobile)**
![Éditeur d'événements complet](docs/screenshots/pc/13-full-event-editor.png)
<img src="docs/screenshots/mobile/13-full-event-editor-mobile.png" alt="Éditeur d'événements complet sur mobile" width="260">

**Choix d'une commande d'événement (PC / mobile)**
![Choix d'une commande d'événement](docs/screenshots/pc/14-event-command-picker.png)
<img src="docs/screenshots/mobile/14-event-command-picker-mobile.png" alt="Choix d'une commande d'événement sur mobile" width="260">

---

<a id="fr-demarrage"></a>

## 🚀 Installation et lancement en local (PC / Mac / Linux)

Vous voulez essayer Brindiwanko ou créer votre jeu directement sur votre ordinateur ? Il suffit de suivre ces deux étapes.

### 1. Installer Node.js (et Git)

Brindiwanko a besoin de **Node.js 26 LTS** *(recommandé)*, ou au minimum de **Node.js 24**.

| Système | Où télécharger et installer Node.js |
| :--- | :--- |
| 🪟 **Windows** | Téléchargez le programme d'installation **`.msi` (LTS)** sur **[nodejs.org/fr/download](https://nodejs.org/fr/download)** *(ou, dans PowerShell : `winget install OpenJS.NodeJS.LTS`)*, puis ouvrez un nouveau terminal. Pour cloner le dépôt, installez aussi Git depuis **[git-scm.com](https://git-scm.com/downloads/win)** *(ou téléchargez simplement l'archive ZIP depuis GitHub)*. |
| 🍎 **macOS** | Téléchargez le programme d'installation **`.pkg` (LTS)** sur **[nodejs.org/fr/download](https://nodejs.org/fr/download)** *(ou, avec Homebrew : `brew install node git`)*. |
| 🐧 **Linux (Ubuntu / Debian / etc.)** | Utilisez le sélecteur officiel sur **[nodejs.org/fr/download](https://nodejs.org/fr/download)** ou **`nvm`** *(voir [la procédure pour un VPS Linux](#fr-nvm))*. Évitez un simple `sudo apt install nodejs`, qui installe souvent une version trop ancienne. Installez aussi `git` s'il n'est pas déjà présent (`sudo apt install -y git`). |

Vérifiez ensuite dans votre terminal que Node.js est bien reconnu *(la commande doit afficher `v24...` ou `v26...`)* :

```bash
node -v
npm -v
```

### 2. Télécharger, compiler et démarrer le jeu en local

Ouvrez un terminal (PowerShell sous Windows, Terminal sous macOS ou celui de votre distribution Linux) et tapez :

```bash
# 1. Télécharger le projet (ou décompressez le ZIP puis placez-vous dans le dossier)
git clone https://github.com/brindiwankorpg/Brindiwanko.git
cd Brindiwanko

# 2. Installer les dépendances
npm install

# 3. Générer les ressources graphiques et compiler le jeu (à faire au moins une fois)
npm run build

# 4. Lancer le serveur local
npm start
```

> [!NOTE]
> Le fichier `.npmrc` du dépôt empêche les dépendances d'exécuter leurs scripts d'installation : `better-sqlite3` et `bcrypt` s'installent directement à partir de leurs binaires précompilés (Windows, Linux, macOS). Vous n'avez donc besoin d'aucun compilateur C++.

🌐 Ouvrez ensuite **<http://localhost:3000>** dans votre navigateur !  
Au tout premier lancement, le terminal vous demande dans quelle langue créer le monde de démonstration (`EN` ou `FR`). Le serveur crée ensuite la base `data/game.db` et génère le village de départ.

- **Pour développer ou modifier le code :** lancez `npm run dev` au lieu de `npm start`. Le jeu est alors recompilé et relancé automatiquement à chaque modification.
- **Pour arrêter le serveur local :** appuyez sur <kbd>Ctrl</kbd>+<kbd>C</kbd> dans le terminal. *(Pour le relancer plus tard, un simple `npm start` suffit : inutile de refaire `npm install`.)*

### 👑 Premier compte administrateur

Le **tout premier compte** inscrit reçoit automatiquement le rôle d'**administrateur**. Les comptes suivants sont créés comme simples joueurs. Les promotions et rétrogradations faites depuis `/admin` prennent effet immédiatement, même pour un joueur en pleine partie.

> [!IMPORTANT]
> **Protection en production (`NODE_ENV=production`) :** tant que la base ne contient aucun compte, la première inscription exige un **code d'installation** (`SETUP_CODE`). Ce code est lu dans la variable d'environnement du même nom ou, à défaut, affiché une seule fois dans le journal de démarrage du serveur.

---

<a id="fr-jouer"></a>

## 🕹️ Commandes et guide du joueur

<details open>
<summary>🎮 Raccourcis clavier, commandes tactiles et fenêtres de l'interface</summary>

| Action | Clavier / souris | Mobile / tactile |
| :--- | :--- | :--- |
| **Se déplacer** | <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>, <kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd>, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ou clic gauche | Joystick virtuel |
| **Interagir / attaquer droit devant** | <kbd>Espace</kbd> ou <kbd>Entrée</kbd> | Bouton <kbd>A</kbd> |
| **Attaquer** | <kbd>F</kbd> | Bouton d'attaque |
| **Barre d'actions (1 à 8)** | <kbd>1</kbd> à <kbd>8</kbd> | Compétences disposées en arc |
| **Menu principal / annuler** | <kbd>Échap</kbd> | Bouton <kbd>B</kbd> / menu |

| Fenêtre | Touche | Fenêtre | Touche |
| :--- | :---: | :--- | :---: |
| 🎒 **Sac (inventaire)** | <kbd>I</kbd> | 📜 **Journal de quêtes** | <kbd>J</kbd> |
| 👤 **Fiche du personnage** | <kbd>C</kbd> | 👥 **Amis et joueurs ignorés** | <kbd>L</kbd> |
| 🔮 **Compétences** | <kbd>K</kbd> | 🛡️ **Guilde** | <kbd>G</kbd> |
| ⚔️ **Groupe** | <kbd>P</kbd> | 🗺️ **Carte du monde** | <kbd>M</kbd> |
| ⚙️ **Options** | <kbd>O</kbd> | 💬 **Écrire dans la discussion** | <kbd>Entrée</kbd> |

</details>

- **Premiers pas :** chaque compte ne peut jouer qu'un seul personnage à la fois. La page **Mon compte** permet de changer de mot de passe ou d'adresse e-mail, et de supprimer définitivement son compte. En cas d'oubli, le lien **Mot de passe oublié ?** envoie par e-mail un lien de réinitialisation valable 1 heure *(nécessite `SMTP_URL`)*.
- **Barre d'actions et vie sociale :** glissez une compétence ou un objet sur la barre 1 à 8. Cliquez sur un joueur, ou sur son pseudo dans la discussion, pour lui écrire en privé, lui proposer un échange, l'inviter, l'inspecter, l'ignorer ou le signaler *(anti-spam : 10 s minimum entre deux invitations, 1 min après un refus)*.
- **Expérience, butin et raids :** l'expérience et l'or sont partagés au prorata des dégâts infligés *(+10 % par membre du groupe présent)*, et le butin revient à celui qui a infligé le plus de dégâts. Un boss de raid reste invulnérable tant que tout le groupe n'a pas franchi l'entrée.
- **Protection de l'économie :** les boutiques, les auberges et les coffres se ferment automatiquement si le personnage tombe K.O. ou change de carte.

---

<a id="fr-editeur"></a>

## 🗺️ Prise en main de l'éditeur de monde

Les administrateurs ouvrent l'éditeur directement depuis le jeu, via **Administration** 👑 ➔ **« Ouvrir l'éditeur de cartes »**. Chaque sauvegarde s'applique **en temps réel** au monde, sous les yeux des joueurs connectés.

| Module | À quoi il sert |
| :--- | :--- |
| **Cartes et passabilité** | Arborescence des cartes, couches automatiques et autotiles, ombres, régions, cartes qui bouclent sur elles-mêmes, verrou d'édition lorsque plusieurs administrateurs travaillent en même temps, et passabilité modifiable case par case. |
| **Propriétés et apparitions** | Dimensions, tileset, activation du PvP, carte instanciée (donjon), musique (BGM) et ambiance sonore (BGS), zones d'apparition des monstres et nombre de monstres par zone. |
| **Événements et base de données** | Création rapide d'événements (PNJ, coffres, téléporteurs), pages et conditions ; fiches des classes, sorts, objets, monstres, quêtes et raids ; import et export JSON sans aucune perte. |

- ▶️ **« Tester la carte » :** enregistre vos modifications, ferme l'éditeur et téléporte votre personnage sur la dernière case cliquée.
- 🖼️ **Ressources et imports :** le type et les dimensions de chaque fichier sont vérifiés, un envoi interrompu ne peut pas abîmer un fichier existant, et tout script importé est automatiquement mis en **quarantaine** jusqu'à ce qu'un administrateur l'approuve dans *« Scripts à vérifier »*.
- 🗑️ **Des suppressions sans mauvaise surprise :** avant de supprimer quoi que ce soit, l'éditeur affiche la liste de tout ce qui l'utilise. Les identifiants supprimés (comptes, personnages, cartes, fiches) ne sont jamais réattribués.
- 🪜 **Cases spéciales et interrupteurs :** sur une tuile **échelle**, le personnage regarde toujours vers le haut ; un **sol dangereux** retire 10 PV à chaque pas, sans jamais mettre K.O. ; les **interrupteurs d'instance** (onglet Système) gardent un état propre à chaque partie de donjon.

---

<a id="fr-administration"></a>

## 🛡️ Administration et modération

### 📊 Le panneau `/admin`
- **Tableau de bord en direct :** charge du processeur (mesurée à intervalles réguliers), latence de la boucle d'événements de Node.js, joueurs en ligne et instances actives.
- **Comptes et outils de maître du jeu :** gestion des rôles, avertissements, mises en sourdine, bannissements et réinitialisation des mots de passe *(les modérateurs ne voient ni les adresses IP ni les e-mails en clair, et le propriétaire du serveur ne peut pas être rétrogradé)* ; téléportation, invisibilité, dons d'objets ou d'or, modification des interrupteurs et des variables, et annonces.
- **Journaux et sauvegardes :** historique des connexions, des échanges, des ventes, des butins rares et des actions de modération ; export de la base `.db` débarrassée des sessions et des secrets ; restauration soumise à une double vérification du schéma SQLite et à une nouvelle saisie du mot de passe administrateur.

### 💬 Commandes de modération en jeu

| Commande | Rôle minimum | Effet |
| :--- | :---: | :--- |
| `/kick <joueur> [motif]` | Modérateur | Déconnecte immédiatement le joueur. |
| `/mute <joueur> [durée] [motif]` | Modérateur | Empêche le joueur d'écrire dans la discussion (`30m`, `2h`, `7j`). |
| `/unmute <joueur>` | Modérateur | Lève une mise en sourdine. |
| `/ban <joueur> [durée\|perm] [motif]` | Modérateur | Suspend le compte : 7 jours au maximum pour un modérateur ; durée libre, ou bannissement définitif, pour un administrateur. |
| `/unban <joueur>` | Modérateur | Lève un bannissement en cours (un modérateur ne peut lever que les bannissements qu'un modérateur aurait pu prononcer). |
| `/all <message>` | Modérateur | Publie une annonce sur le canal Monde, lu par tous les joueurs et réservé à l'équipe de modération. |
| `/pkick <joueur>` | Joueur (chef de groupe) | Exclut un membre de son groupe. |

> [!TIP]
> **Conservation des données et vie privée :** une sauvegarde automatique est faite chaque nuit (à 4 h par défaut) et conservée selon une rotation de 1, 7, 14 et 31 jours ; les journaux de plus de 90 jours sont purgés chaque jour ; et la suppression d'un compte efface définitivement ses adresses IP.

---

## 🌳 Monde de démonstration

Toute nouvelle base démarre avec un monde jouable complet : le **Village de Brindiwanko**, la **Forêt de Bruyère**, les **Intérieurs** des maisons, la **Grotte de Bruyère** *(un donjon instancié où vous attend le Roi Gobelin)* et les quêtes du **Chapitre 1**.

```bash
# Exporter le monde de démonstration vers demo/
npm run demo:export
```

> **Pour réinitialiser le monde :** arrêtez le serveur, supprimez les fichiers `data/game.db*` (y compris `-wal` et `-shm`), puis relancez-le. Si le serveur tourne sans terminal interactif (pm2, Docker…), définissez `CONTENT_LANGUAGE=fr` ou `en` pour choisir la langue du monde.

---

<a id="fr-configuration"></a>

## ⚙️ Configuration

Toutes les variables d'environnement sont facultatives :

| Variable | Par défaut | Rôle |
| :--- | :---: | :--- |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Port et adresse d'écoute du serveur (`127.0.0.1` conseillé derrière nginx). |
| `DB_PATH` | `data/game.db` | Chemin de la base SQLite, absolu ou relatif au dossier du projet (les sauvegardes sont rangées à côté). |
| `DATA_DIR` / `UPLOADS_DIR` | `data/` / `uploads/` | Dossier des données et dossier des ressources importées. |
| `NODE_ENV` | — | `production` active les cookies `Secure`, l'en-tête HSTS et la mise en cache des fichiers statiques. |
| `SESSION_SECRET` | généré automatiquement | Clé secrète qui sert à signer les sessions HTTP. |
| `TRUST_PROXY` | `false` | À mettre à `1` ou `true` derrière un proxy inverse (`0` ou `false` pour désactiver ; toute autre valeur empêche le démarrage). |
| `PUBLIC_URL` | — | Adresse publique du jeu (ex. `https://mondomaine.fr`), indispensable pour bloquer les attaques CSWSH (détournement de WebSocket depuis un autre site). |
| `SETUP_CODE` | aléatoire | Code demandé en production pour créer le premier compte administrateur (à définir vous-même si vos journaux sont centralisés). |
| `CONTENT_LANGUAGE` | question dans le terminal | `fr` ou `en` : langue du monde de démonstration, choisie sans passer par la question du terminal. |
| `REGISTRATIONS_PER_HOUR` | `10` *(prod)* | Nombre maximal d'inscriptions par heure et par adresse IP (`0` = illimité). |
| `IMPORTS_PER_15_MIN` | `3` *(prod)* | Nombre maximal d'imports de projet (200 Mo chacun au maximum) par compte et par quart d'heure (`0` = illimité). |
| `SOCKET_CONNECTIONS_PER_MIN` | `12` *(prod)* | Nombre maximal de connexions au jeu par compte et par minute ; une même adresse IP (ou un même bloc IPv6 /64) a droit au triple (`0` = illimité). |
| `SANDBOX_WITHOUT_NETWORK_ISOLATION` | — | `1` : exécute les scripts d'événements même avec une version de Node.js incapable de couper l'accès réseau de leur bac à sable (pas d'option `--allow-net`). Sans cette variable, les scripts sont refusés sur une telle version. |
| `UV_THREADPOOL_SIZE` | `4` | Nombre de threads de Node.js (hachage des mots de passe, compression, fichiers) ; la moitié d'entre eux au plus peut hacher des mots de passe en même temps. `8` est conseillé sur un serveur public (à définir dans l'environnement du processus, avant le démarrage de Node.js). |
| `MAX_CHARACTERS` | `4` | Nombre maximal de personnages par compte. |
| `SMTP_URL` / `MAIL_FROM` | — | Serveur SMTP sortant et adresse d'expéditeur, utilisés pour les e-mails de réinitialisation de mot de passe, les avis de changement d'adresse et les liens de confirmation d'adresse (envoyés à l'inscription et à chaque changement ; une adresse non confirmée ne bloque rien). |
| `MAIL_LOG_CONTENT` | — | Sans `SMTP_URL` et hors production, le journal du serveur ne montre qu'un résumé des e-mails (adresse masquée, objet). `1` : y écrire les e-mails entiers, liens de réinitialisation de mot de passe compris, pour essayer cette fonction en local. |

---

## 🧪 Tests et assurance qualité

```bash
# Contrôles lexicaux, parité i18n (clés + {{placeholders}} + vues .ejs) et 410 tests
npm test

# Vérification TypeScript stricte (serveur, client, outils)
npm run typecheck

# Test de charge : 80 clients simultanés pendant 15 secondes
npm run load-test -- 80 15
```

> [!NOTE]
> Tous les tests s'exécutent dans un dossier temporaire isolé : vos dossiers `data/` et `uploads/` ne sont jamais modifiés.

---

<a id="fr-deploiement"></a>

## 🌐 Mettre votre jeu en ligne sur un VPS (guide pas à pas)

> [!NOTE]
> **Configuration VPS recommandée :** un **VPS Linux** (**Debian / Ubuntu** recommandé) avec **4 Go de RAM** et **au moins 2 vCore**, ainsi qu'un nom de domaine *(ex. `mondomaine.fr`)*.

Pas besoin d'être administrateur système pour héberger Brindiwanko. Voici l'idée générale en deux phrases :

- Votre jeu tourne **en privé à l'intérieur du VPS** (sur `127.0.0.1:3000`, inaccessible depuis Internet).
- **Nginx** sert de porte d'entrée publique : il accueille les joueurs sur `https://mondomaine.fr`, gère le **cadenas HTTPS** gratuit (via Certbot) et transmet tout au jeu en coulisses.

| Ce que tapent les joueurs | Porte d'entrée publique | Où tourne réellement le jeu |
| :--- | :--- | :--- |
| `https://mondomaine.fr` | **Nginx** (ports `80` / `443` + cadenas SSL) | **Node.js** en local (`127.0.0.1:3000`) |

---

<a id="fr-nvm"></a>

### 🐧 Installer Node.js et `npm` via `nvm`

Sur Ubuntu ou Debian, les dépôts `apt` par défaut proposent souvent une version de Node.js inférieure à `24`. **`nvm`** (Node Version Manager) permet d'installer **Node.js 26 LTS** et **`npm`** directement dans votre dossier utilisateur, sans privilèges `root` :

```bash
# Télécharger et installer nvm :
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash

# Charger nvm sans redémarrer le terminal :
\. "$HOME/.nvm/nvm.sh"

# Télécharger et installer Node.js :
nvm install 26

# Vérifier les versions de Node.js et npm :
node -v # Ex. "v26.x.x" (ou >= v24)
npm -v  # Ex. "11.x.x"
```

> [!NOTE]
> **Utilisateurs avancés :** si vous maîtrisez Linux et préférez une installation système de Node.js (`>= 24`) via `apt` *(par exemple avec les dépôts NodeSource)*, c'est tout à fait possible. Ce guide reste toutefois volontairement axé sur **`nvm`**, car c'est la méthode la plus simple pour obtenir immédiatement la bonne version sur un VPS sans modifier les paquets système.

---

### Étape 1 — Faire pointer votre nom de domaine vers l'IP du VPS

Avant d'installer quoi que ce soit, il faut indiquer à Internet que `mondomaine.fr` correspond à votre serveur (VPS) :

1. Connectez-vous chez le fournisseur où vous avez acheté votre nom de domaine (OVH, Namecheap, Gandi, Cloudflare…) et ouvrez la rubrique **Zone DNS**.
2. Créez un enregistrement de type **`A`** :
   - **Nom / Hôte :** `@` *(ou laissez vide, selon le site ; cela correspond au domaine principal `mondomaine.fr`)*
   - **Cible / IPv4 :** **l'adresse IP publique de votre VPS** *(là où le jeu va tourner)*
3. *(Facultatif, pour que `www.mondomaine.fr` fonctionne aussi)* Ajoutez un second enregistrement **`A`** avec **Nom :** `www` et la **même adresse IP du VPS**.
4. Attendez quelques minutes que la modification soit prise en compte, puis connectez-vous en SSH à votre VPS (Ubuntu ou Debian) pour vérifier le domaine et ouvrir les ports web du pare-feu :

```bash
# Doit afficher exactement l'adresse IP publique de votre VPS :
dig +short mondomaine.fr

# Si vous utilisez le pare-feu UFW sur votre VPS, autorisez le trafic web (ports 80 et 443) :
sudo ufw allow 'Nginx Full'
sudo ufw status
```

---

### Étape 2 — Télécharger, compiler et lancer Brindiwanko sur le VPS (`git clone` + `pm2`)

Si vous lancez le jeu avec un simple `npm start`, **il s'arrêtera dès que vous fermerez la fenêtre SSH**. On clone donc le projet sur le VPS, on le compile, puis on utilise **`pm2`** pour le garder allumé 24h/24 et le relancer automatiquement si le VPS redémarre.

**1. Télécharger le projet sur le VPS (`git clone`) :**

```bash
sudo apt update && sudo apt install -y git
git clone https://github.com/brindiwankorpg/Brindiwanko.git
cd Brindiwanko
```

**2. Installer `pm2` :**

```bash
npm install -g pm2
```

> [!NOTE]
> **Pourquoi sans `sudo` ?** Avec **`nvm`** *(la méthode suivie dans ce guide)*, Node.js et `npm` sont installés dans votre dossier utilisateur (`~/.nvm`) : **n'utilisez surtout pas `sudo`**, sinon Linux renverra `sudo: npm: command not found`.
>
> En revanche, si vous avez installé Node.js `>= 24` au niveau système via **`apt`**, lancez `sudo npm install -g pm2`.

**3. Compiler et démarrer le jeu en arrière-plan** *(remplacez `mondomaine.fr` par votre vrai domaine)* :

```bash
# Installer les paquets et compiler le jeu pour la production
npm ci && npm run build

# Démarrer le jeu en arrière-plan
NODE_ENV=production HOST=127.0.0.1 TRUST_PROXY=1 CONTENT_LANGUAGE=fr PUBLIC_URL=https://mondomaine.fr PORT=3000 pm2 start dist/server/index.js --name Brindiwanko

# Enregistrer le démarrage automatique au reboot du VPS
pm2 startup
# Après avoir saisi pm2 startup, copiez-collez et exécutez la commande indiquée dans le terminal, puis lancez :
pm2 save
```

> [!IMPORTANT]
> **À retenir :**
> - `HOST=127.0.0.1` garantit que personne ne peut contourner Nginx en tapant `http://IP_DU_VPS:3000`.
> - N'utilisez **jamais** l'option cluster (`-i`) de `pm2` : le monde du jeu doit vivre dans un seul processus.
> - Évitez si possible de lancer le jeu en `root` (créez un utilisateur Linux standard pour votre serveur).

---

### Étape 3 — Installer Nginx (la porte d'entrée)

1. Installez Nginx et ouvrez un nouveau fichier de configuration pour votre domaine *(remplacez `mondomaine.fr` partout par votre vrai domaine)* :

```bash
sudo apt update && sudo apt install nginx -y
sudo nano /etc/nginx/sites-available/mondomaine.fr
```

2. Collez exactement ce texte dans l'éditeur *(si vous n'avez pas créé le sous-domaine `www` à l'étape 1, retirez simplement `www.mondomaine.fr` de la ligne `server_name`)* :

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name mondomaine.fr www.mondomaine.fr;

    client_max_body_size 500m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> 💡 **Pour enregistrer et quitter `nano` :** appuyez sur <kbd>Ctrl</kbd>+<kbd>O</kbd>, puis <kbd>Entrée</kbd>, puis <kbd>Ctrl</kbd>+<kbd>X</kbd>.

3. Activez ce fichier, vérifiez qu'il ne contient pas d'erreur, puis rechargez Nginx :

```bash
sudo ln -s /etc/nginx/sites-available/mondomaine.fr /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

> ✅ **Contrôle :** `sudo nginx -t` doit afficher `syntax is ok` et `test is successful`.

---

### Étape 4 — Ajouter le cadenas HTTPS gratuitement (`Certbot`)

Certbot va demander un certificat SSL gratuit à Let's Encrypt et modifier lui-même le fichier Nginx pour activer `https://` *(retirez `-d www.mondomaine.fr` si vous n'avez pas configuré `www`)* :

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx --cert-name mondomaine.fr -d mondomaine.fr -d www.mondomaine.fr
```

Pendant l'installation, répondez aux questions affichées à l'écran :
1. Saisissez votre **adresse e-mail** *(pour recevoir les alertes d'expiration)*.
2. Acceptez les conditions (`Y`) et validez la redirection automatique vers HTTPS.
3. Vérifiez ensuite que le renouvellement automatique fonctionne bien :

```bash
sudo certbot renew --dry-run
```

---

### Étape 5 — Créer votre premier compte administrateur 🎉

1. Ouvrez **`https://mondomaine.fr`** dans votre navigateur : le cadenas de connexion sécurisée doit apparaître, et le jeu s'affiche !
2. Cliquez sur **Créer un compte** *(le tout premier compte créé obtient automatiquement les droits d'administrateur)*.
3. En production, un **code d'installation** est demandé la première fois : récupérez-le dans les journaux du serveur avec :

```bash
pm2 logs Brindiwanko --lines 30
```

*(Vous pouvez aussi définir votre propre code dès l'étape 2, en ajoutant `SETUP_CODE=mon-code-secret` devant la commande `pm2 start`.)*

<details>
<summary>🩺 En cas de problème (blocages courants et solutions)</summary>

| Ce que vous voyez | Ce qui se passe | Comment régler le problème |
| :--- | :--- | :--- |
| `sudo: npm: command not found` lors de l'installation de `pm2` | Node.js et `npm` ont été installés via `nvm` (dans `~/.nvm`, inaccessible à `sudo`). | Lancez `npm install -g pm2` **sans `sudo`** *(réservez `sudo` aux installations système via `apt`)*. |
| Page **`502 Bad Gateway`** | Nginx fonctionne, mais le jeu est arrêté ou plante au démarrage. | Lancez `pm2 status` et `pm2 logs Brindiwanko` pour voir l'erreur, puis `pm2 restart Brindiwanko`. |
| `dig +short mondomaine.fr` n'affiche pas l'IP du VPS | Le DNS n'est pas encore configuré ou pas encore propagé. | Vérifiez votre enregistrement `A` chez votre registrar et patientez 5 à 15 min avant de lancer Certbot. |
| `nginx -t` affiche `No such file` | Un lien symbolique dans `/etc/nginx/sites-enabled/` pointe vers un fichier supprimé. | Supprimez le lien cassé (`sudo rm /etc/nginx/sites-enabled/<nom>`) et refaites `sudo ln -s ...`. |
| `bind() to 0.0.0.0:80 failed` | Un autre serveur web (souvent **Apache2**) occupe déjà le port `80`. | Trouvez-le avec `sudo ss -tulpn \| grep :80`, puis arrêtez Apache : `sudo systemctl stop apache2 && sudo systemctl disable apache2`. |
| Certbot échoue sur `www` | Vous n'avez pas créé d'enregistrement DNS pour `www.mondomaine.fr`. | Relancez sans `www` : `sudo certbot --nginx --cert-name mondomaine.fr -d mondomaine.fr`. |
| **`WebSocket ... code: 400`** dans le navigateur | Soit les en-têtes `Upgrade`/`Connection` manquent dans le bloc Nginx actif (port `443`), soit `PUBLIC_URL` ne correspond pas exactement à l'adresse ouverte (avec ou sans `www`, `http` ou `https`). | Consultez `pm2 logs Brindiwanko` (qui affiche le détail du rejet) et `sudo nginx -T`, puis assurez-vous que `Upgrade` et `Connection "upgrade"` sont présents sur le port `443` et que `PUBLIC_URL` correspond exactement à l'adresse affichée dans le navigateur. |

</details>

<details>
<summary>☁️ Derrière Cloudflare ou un proxy amont (module realip nginx)</summary>

Avec un proxy devant nginx, `TRUST_PROXY=1` seul ferait voir à l'application l'IP du proxy (partage des quotas d'inscription et de connexion). Ajoutez dans le bloc `server { ... }` :

```nginx
# Plages officielles Cloudflare (https://www.cloudflare.com/ips/)
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;

real_ip_header CF-Connecting-IP;
```

Pour un autre proxy, remplacez les plages par ses IP et utilisez `real_ip_header X-Forwarded-For;` avec `real_ip_recursive on;`. Conservez `TRUST_PROXY=1`.

</details>

<details>
<summary>💾 Restauration et procédure de mise à jour</summary>

```bash
# Lister ou préparer la restauration d'une sauvegarde (puis redémarrer)
npm run restore
npm run restore -- latest
pm2 restart Brindiwanko
```

```bash
# Mise à jour sécurisée
npm run restore           # Vérifier la présence d'une sauvegarde récente
git pull
npm ci && npm run build
pm2 restart Brindiwanko
```

> Les migrations SQLite s'appliquent automatiquement au démarrage. La base remplacée reste conservée avec le suffixe `.before-restore`, et les sauvegardes appliquées sont purgées de toute session ou secret.

</details>

---

<a id="fr-changelog"></a>

## 📜 Nouveautés de la RC 1

La Release Candidate **`1.0.0-rc.1`** est disponible depuis le 06/12/2026 ([page de la version](https://github.com/brindiwankorpg/Brindiwanko/releases/tag/v1.0.0-rc.1)). L'historique détaillé (y compris la [bêta 2](CHANGELOG.md#fr-beta-2)) se trouve dans le [CHANGELOG.md](CHANGELOG.md#fr-rc-1). Voici les principaux changements depuis la `1.0.0-beta.2` :

- 📊 **Gain par point réparti configurable :** dans **Base de données › Système** (*Personnages*), chaque caractéristique dispose de son propre bonus par point distribué (`statPointGains`, `0`–`9 999`, défaut `PV +10`, `PM +4`, autres `+1`), et les nouvelles bases démarrent à `4` points par niveau (`statPointsPerLevel`). Mettre `0` désactive l'attribution sur cette caractéristique côté client comme côté serveur.
- 🔄 **Réinitialisation automatique des points :** modifier `statPointsPerLevel` ou `statPointGains` dans l'onglet Système (ou par import JSON) remet atomiquement à zéro les points répartis de tous les personnages (connectés et hors ligne), notifie les joueurs en ligne et rafraîchit immédiatement leur fiche et leurs PV/PM max.
- 🧩 **Événements (direction au changement de page) :** lorsqu'un dialogue d'action fait basculer un événement vers une autre page (interrupteur local, interrupteur ou variable), la direction de la nouvelle page est désormais conservée au lieu d'être écrasée par l'ancienne orientation à la fin du dialogue.
- 🗺️ **Éditeur d'événements :** consultation en lecture seule des événements existants sur une carte verrouillée par un autre administrateur ; curseur placé directement à l'intérieur des blocs composés insérés (`Condition`, `Boucle`, `Afficher des choix`) ; synchronisation automatique de `Jusqu’à (plage)` dans `Interrupteurs` et `Variables` ; champs de case masqués dans `Point de réapparition` en mode *Position actuelle du joueur* ; `Annulation` étendue aux 6 choix dans `Afficher des choix` ; indicateur `(K.O.)` dans le résumé de `Modifier les PV` ; et libellés distincts (`Interrupteur 1` / `Interrupteur 2`, `Case dans des variables`, `Position dans des variables`).
- 🛡️ **Audit de sécurité et de robustesse de la RC 1 :** correction de toutes les anomalies relevées (1 critique, 12 hautes, 17 moyennes, 11 mineures) : doublon d'or/quête si le joueur se déconnecte en plein dialogue, ReDoS des SVG envoyés, sauvegardes piégées, rafale d'e-mails de changement d'adresse, plantage de la sandbox de scripts, atomicité des quêtes, zones de combat à travers les murs, comptage des dégâts, verrouillage des donjons, fuites d'invisibilité du staff, fuites de listeners côté client et bien d'autres (détail dans le [CHANGELOG.md](CHANGELOG.md#fr-rc-1)).
- 🧪 **Tests & dépendances :** campagne complète sur les 9 catégories de commandes d'événements en navigateur, mise à jour de `nodemailer` (`^10.6.4`), **2 411 clés** i18n et suite portée à **407 tests automatisés**.

> [!IMPORTANT]
> **Mise à jour :**
> - **Depuis la `1.0.0-beta.2` :** la base de données est entièrement compatible (`statPointGains` est initialisé automatiquement au démarrage) et le protocole réseau passe en `v7` (les pages déjà ouvertes se rechargent d'elles-mêmes).
> - **Depuis la `1.0.0-beta.1` :** le schéma `001_init.sql` ayant changé en bêta 2, il faut repartir d'une base neuve.

---

<div align="center">

📄 Publié sous licence **[Apache 2.0](LICENSE)** &nbsp;·&nbsp; [⬆️ Retour en haut de page](#fr-top) &nbsp;·&nbsp; [🇬🇧 English README](#en-top)

</div>

---

<br />

<a id="en-top"></a>
<a id="english"></a>

<div align="center">

  <img src="assets/img/system/AppIcon-512.png" alt="Brindiwanko Logo" width="128" />

  # 🌿 Brindiwanko (English)

  **A browser-based 2D MMORPG engine with a built-in live world editor**

  [![Version](https://img.shields.io/badge/version-1.0.0--rc.1-2563eb?style=for-the-badge)](package.json)
  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24.0.0-16a34a?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
  [![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![Socket.io](https://img.shields.io/badge/Socket.io-4.x-0f172a?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
  [![SQLite](https://img.shields.io/badge/SQLite-WAL%20%2B%20better--sqlite3-0369a1?style=for-the-badge&logo=sqlite&logoColor=white)](https://github.com/WiseLibs/better-sqlite3)
  [![Tests](https://img.shields.io/badge/tests-410%20passed-15803d?style=for-the-badge&logo=node.js&logoColor=white)](tests/)
  [![License](https://img.shields.io/badge/License-Apache_2.0-475569?style=for-the-badge)](LICENSE)

  <br />

  [🇫🇷 Lire en français](#fr-top) &nbsp;·&nbsp; **🇬🇧 English**

  <br />

  [✨ Highlights](#en-highlights) •
  [🚀 Quick Start](#en-quick-start) •
  [🕹️ Playing](#en-playing) •
  [🗺️ Editor](#en-editor) •
  [🛡️ Administration](#en-administration) •
  [⚙️ Configuration](#en-configuration) •
  [🌐 Deployment](#en-deployment) •
  [📜 Changelog](#en-changelog)

</div>

---

> [!TIP]
> 🎉 **RC 1 is out!** &nbsp;`1.0.0-rc.1` · 2026-12-06
> What's inside: configurable per-point stat gains in the System tab with automatic point reset, event facing preserved across mid-dialogue page switches, read-only event inspection on locked maps, and event editor improvements (cursor inside inserted blocks, range sync, hidden cell fields in `Set respawn`, 6 cancel choices, K.O. summary and clearer labels). All of it is checked by **407 tests**.
> 💾 Coming from beta 2? The database stays compatible *(open pages reload on their own for protocol `v7`)*. From beta 1, you need to start from a fresh database.
> 👉 [Download RC 1](https://github.com/brindiwankorpg/Brindiwanko/releases/tag/v1.0.0-rc.1) · [What's new](#en-changelog) · [Full changelog](CHANGELOG.md#en-rc-1)

> 🎮 **A persistent world, right in your browser:** draw your maps, write your quests, place your monsters… and your players see every change **live**, without reloading the page.

**Brindiwanko** brings together, in **a single Node.js process** backed by **a single SQLite database**, everything you need to run and manage a complete online world: tile maps, cutscenes, multi-step quests, real-time combat, parties, guilds, instanced dungeons and raids. There is no external database server to install or configure.

> [!NOTE]
> **Written by AI, validated by a human**  
> All of the code (server, client, editor, SVG generators and tests) was written by an AI under human technical and creative direction. It is checked by **410 automated tests** (`npm test`), a load test that simulates many players connected at once, and test campaigns run in a real browser. As with any software, review the code and try it on a staging server before opening your game to the public. Bug reports and pull requests are always welcome.

---

<a id="en-highlights"></a>

## ✨ Highlights

| Area | Main features |
| :--- | :--- |
| 🗺️ **Live world editor** | Palettes A to E that remember the selection on each tab, automatic layers, autotiles, dynamic shadows, regions, per-tile passability, toroidal maps that wrap around, version history and a *"Test the map"* button. |
| 🧩 **Events & cutscenes** | Multi-page events with conditions, triggers (action, touch, autorun, parallel), a visual command editor, fades, tints, flashes, screen shakes, pictures, weather, camera scrolling and timers. |
| ⚔️ **Real-time combat** | Fights right on the map, skills, status effects, elemental affinities, critical hits, monster AI that stays within its region, and configurable drop tables. |
| 📜 **Quests & progression** | Sequential steps, varied objectives (talk, defeat, collect, reach a place, switch), `!` and `?` markers on the map, rewards, chapters and a quest journal. |
| 🎒 **Character & economy** | Stat points to allocate, grid inventory, equipment slots, shops, inns and bank storage, which close automatically on knock-out or map change to prevent any item duplication. |
| 💬 **Social & guilds** | Chat channels (World, Map, Party, Guild, System and private messages), friends and ignore lists, secure trades between players, emotes; guilds with ranks and permissions, a bank, a log and an automatically generated crest. |
| 🏰 **Dungeons & raids** | Private instances for each party, multi-phase scripted bosses, an entrance check that the whole party is there, weekly lockouts and dice-roll loot. |
| 👑 **Administration** | Live dashboard (CPU, event loop lag, instances), sanctions (`/kick`, `/mute`, `/ban`), game master tools, audit logs, automatic backups and verified restores. |
| 🎨 **100% generated art** | Tilesets, characters, portraits, monsters, bosses, icons and window skins are generated as vector pixel art from `assets/generators/` (`npm run assets:build`): they are free to use and rely on no third-party asset pack. |
| 📱 **Mobile & bilingual** | Virtual joystick, `A` and `B` buttons, skills laid out in an arc, automatic switch between mobile and desktop layouts, fullscreen web app (PWA); both the software and the content are available in **English and French**. |

### 🏗️ Architecture overview

```mermaid
flowchart LR
  Browser["🌐 Browser / PWA<br/>Canvas 2D + Live Editor"] <-- "HTTP + Socket.io 4" --> Server["⚙️ Node.js + Express 5 Server<br/>20 Hz Tick · Auth · Admin"]
  Server --> SQLite[("🗄️ SQLite WAL<br/>data/game.db")]
  Server -. "Isolated scripts (--permission)" .-> Sandbox["🧪 VM Sandbox"]
  Server -. "Async quick_check" .-> Worker["🧵 Worker Thread"]
```

<details>
<summary>📁 Repository layout</summary>

```text
Brindiwanko/
├── server/       # Node.js backend (Express 5, Socket.io, world loop, SQLite repositories, migrations)
├── client/       # Web client TypeScript (Canvas 2D engine, RPG windows, embedded world editor)
├── shared/       # Shared contracts (typed Socket.io protocol, schemas, formulas, i18n)
├── assets/       # Procedural SVG pixel-art generators and compiled asset targets
├── views/        # EJS templates for account, auth, character, and admin pages
├── locales/      # Bilingual dictionaries en.json and fr.json (2,411 keys)
├── scripts/      # Build pipeline, dev watcher, load tester, demo export, CI checks
└── tests/        # Automated suite of 410 tests (node --test)
```

</details>

---

<a id="en-screenshots"></a>

## 📸 Screenshots

> 💡 **Fully responsive:** the game, the map editor, the database and the event editor all adapt automatically to desktop, tablet and phone screens.

### Login & characters

**Login (desktop / mobile)**
![Login](docs/screenshots/pc/01-login.png)
<img src="docs/screenshots/mobile/01-login-mobile.png" alt="Login on mobile" width="260">

**Sign-up (desktop / mobile)**
![Sign-up](docs/screenshots/pc/02-register.png)
<img src="docs/screenshots/mobile/02-register-mobile.png" alt="Sign-up on mobile" width="260">

**Character creation (desktop / mobile)**
![Character creation](docs/screenshots/pc/03-character-creation.png)
<img src="docs/screenshots/mobile/03-character-creation-mobile.png" alt="Character creation on mobile" width="260">

**Character selection (desktop / mobile)**
![Character selection](docs/screenshots/pc/04-character-selection.png)
<img src="docs/screenshots/mobile/04-character-selection-mobile.png" alt="Character selection on mobile" width="260">

### In game

**The world and the game interface (desktop / mobile)**
![The world and the game interface](docs/screenshots/pc/05-ingame-world-hud.png)
<img src="docs/screenshots/mobile/05-ingame-world-hud-mobile.png" alt="The world and the game interface on mobile" width="260">

**Character stats (desktop / mobile)**
![Character stats](docs/screenshots/pc/06-ingame-character-stats.png)
<img src="docs/screenshots/mobile/06-ingame-character-stats-mobile.png" alt="Character stats on mobile" width="260">

**Talking to an NPC (desktop / mobile)**
![Talking to an NPC](docs/screenshots/pc/07-ingame-npc-dialogue.png)
<img src="docs/screenshots/mobile/07-ingame-npc-dialogue-mobile.png" alt="Talking to an NPC on mobile" width="260">

### World editor, database & events

**Map editor: tiles (desktop / mobile)**
![Map editor: tiles](docs/screenshots/pc/08-map-editor-tiles.png)
<img src="docs/screenshots/mobile/08-map-editor-tiles-mobile.png" alt="Map editor, tiles, on mobile" width="260">

**Map editor: events (desktop / mobile)**
![Map editor: events](docs/screenshots/pc/09-map-editor-events.png)
<img src="docs/screenshots/mobile/09-map-editor-events-mobile.png" alt="Map editor, events, on mobile" width="260">

**Database: items (desktop / mobile)**
![Database: items](docs/screenshots/pc/10-database-items.png)
<img src="docs/screenshots/mobile/10-database-items-mobile.png" alt="Database, items, on mobile" width="260">

**Database: enemies (desktop / mobile)**
![Database: enemies](docs/screenshots/pc/11-database-enemies.png)
<img src="docs/screenshots/mobile/11-database-enemies-mobile.png" alt="Database, enemies, on mobile" width="260">

**Quick event creation (desktop / mobile)**
![Quick event creation](docs/screenshots/pc/12-quick-event-editor.png)
<img src="docs/screenshots/mobile/12-quick-event-editor-mobile.png" alt="Quick event creation on mobile" width="260">

**Full event editor (desktop / mobile)**
![Full event editor](docs/screenshots/pc/13-full-event-editor.png)
<img src="docs/screenshots/mobile/13-full-event-editor-mobile.png" alt="Full event editor on mobile" width="260">

**Picking an event command (desktop / mobile)**
![Picking an event command](docs/screenshots/pc/14-event-command-picker.png)
<img src="docs/screenshots/mobile/14-event-command-picker-mobile.png" alt="Picking an event command on mobile" width="260">

---

<a id="en-quick-start"></a>

## 🚀 Local setup & quick start (Windows / macOS / Linux)

Want to try Brindiwanko or build your game right on your computer? Just follow these two steps.

### 1. Install Node.js (and Git)

Brindiwanko needs **Node.js 26 LTS** *(recommended)*, or at least **Node.js 24**.

| OS | Where to download and install Node.js |
| :--- | :--- |
| 🪟 **Windows** | Download the **`.msi` (LTS)** installer from **[nodejs.org/en/download](https://nodejs.org/en/download)** *(or, in PowerShell: `winget install OpenJS.NodeJS.LTS`)*, then open a new terminal. To clone the repository, also install Git from **[git-scm.com](https://git-scm.com/downloads/win)** *(or simply download the ZIP archive from GitHub)*. |
| 🍎 **macOS** | Download the **`.pkg` (LTS)** installer from **[nodejs.org/en/download](https://nodejs.org/en/download)** *(or, with Homebrew: `brew install node git`)*. |
| 🐧 **Linux (Ubuntu / Debian / etc.)** | Use the official selector at **[nodejs.org/en/download](https://nodejs.org/en/download)** or **`nvm`** *(see [the Linux VPS guide](#en-nvm))*. Avoid a plain `sudo apt install nodejs`, which often installs an outdated version. Also install `git` if it isn't there yet (`sudo apt install -y git`). |

Then check in your terminal that Node.js is recognized *(the command should print `v24...` or `v26...`)*:

```bash
node -v
npm -v
```

### 2. Clone, build, and run locally

Open a terminal (PowerShell on Windows, Terminal on macOS, or your Linux distribution's terminal) and run:

```bash
# 1. Clone the repository (or unzip the GitHub archive and enter the folder)
git clone https://github.com/brindiwankorpg/Brindiwanko.git
cd Brindiwanko

# 2. Install dependencies
npm install

# 3. Build visual assets, server, and client (required on first run)
npm run build

# 4. Start the local game server
npm start
```

> [!NOTE]
> The repository's `.npmrc` stops dependencies from running their install scripts: `better-sqlite3` and `bcrypt` install straight from their prebuilt binaries (Windows, Linux, macOS), so you don't need any C++ compiler.

🌐 Then open **<http://localhost:3000>** in your browser!  
On the very first start, the terminal asks which language to create the demo world in (`EN` or `FR`). The server then creates the `data/game.db` database and generates the starting village.

- **To develop or change the code:** run `npm run dev` instead of `npm start`. The game is then rebuilt and restarted automatically whenever you edit a file.
- **To stop the local server:** press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the terminal. *(To start it again later, `npm start` is enough: no need to run `npm install` again.)*

### 👑 First administrator account

The **very first account** to sign up automatically gets the **administrator** role. Later accounts are created as regular players. Promotions and demotions made from `/admin` take effect immediately, even for a player in the middle of a game.

> [!IMPORTANT]
> **Production safeguard (`NODE_ENV=production`):** as long as the database has no accounts, the first sign-up requires a **setup code** (`SETUP_CODE`). The code is read from the environment variable of the same name or, failing that, printed once in the server's startup log.

---

<a id="en-playing"></a>

## 🕹️ Playing the game

<details open>
<summary>🎮 Keyboard shortcuts, touch controls and interface windows</summary>

| Action | Keyboard / mouse | Mobile / touch |
| :--- | :--- | :--- |
| **Move** | <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, <kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> or left click | Virtual joystick |
| **Interact / attack straight ahead** | <kbd>Space</kbd> or <kbd>Enter</kbd> | <kbd>A</kbd> button |
| **Attack** | <kbd>F</kbd> | Attack button |
| **Hotbar (1 to 8)** | <kbd>1</kbd> to <kbd>8</kbd> | Skills laid out in an arc |
| **Main menu / cancel** | <kbd>Escape</kbd> | <kbd>B</kbd> button / menu |

| Window | Key | Window | Key |
| :--- | :---: | :--- | :---: |
| 🎒 **Bag (inventory)** | <kbd>I</kbd> | 📜 **Quest journal** | <kbd>J</kbd> |
| 👤 **Character sheet** | <kbd>C</kbd> | 👥 **Friends & ignored players** | <kbd>L</kbd> |
| 🔮 **Skills** | <kbd>K</kbd> | 🛡️ **Guild** | <kbd>G</kbd> |
| ⚔️ **Party** | <kbd>P</kbd> | 🗺️ **World map** | <kbd>M</kbd> |
| ⚙️ **Options** | <kbd>O</kbd> | 💬 **Write in chat** | <kbd>Enter</kbd> |

</details>

- **Getting started:** each account can play only one character at a time. The **My account** page lets you change your password or email address, and permanently delete your account. If you forget your password, the **Forgotten password?** link emails you a reset link valid for 1 hour *(requires `SMTP_URL`)*.
- **Hotbar & social:** drag a skill or an item onto the 1–8 bar. Click a player, or their name in the chat, to send them a private message, offer a trade, invite, inspect, ignore or report them *(anti-spam: at least 10 s between two invitations, 1 min after a refusal)*.
- **Experience, loot & raids:** experience and gold are shared in proportion to the damage dealt *(+10% per party member nearby)*, and item drops go to the player or party who dealt the most damage. A raid boss stays invulnerable until the whole party has gone through the entrance.
- **Economy protection:** shops, inns and bank storage close automatically if your character is knocked out or changes map.

---

<a id="en-editor"></a>

## 🗺️ World editor guide

Administrators open the editor straight from the game, via **Administration** 👑 ➔ **"Open the map editor"**. Every save is applied to the world **in real time**, right in front of connected players.

| Module | What it does |
| :--- | :--- |
| **Maps & passability** | Map tree, automatic layers and autotiles, shadows, regions, maps that wrap around, an edit lock when several administrators work at the same time, and per-tile passability. |
| **Properties & spawns** | Display name, size, tileset, PvP toggle, instanced map (dungeon), music (BGM) and ambient sound (BGS), monster spawn zones and how many monsters appear in each. |
| **Events & database** | Quick event creation (NPCs, chests, teleporters), pages and conditions; records for classes, skills, items, enemies, quests and raids; lossless JSON import and export. |

- ▶️ **"Test the map":** saves your changes, closes the editor and teleports your character to the last tile you clicked.
- 🖼️ **Resources & imports:** each file's type and dimensions are checked, an interrupted upload can't damage an existing file, and every imported script is automatically **quarantined** until an administrator approves it in *"Scripts to review"*.
- 🗑️ **No bad surprises when deleting:** before you delete anything, the editor lists everything that uses it. Deleted IDs (accounts, characters, maps, records) are never reused.
- 🪜 **Special tiles & switches:** on a **ladder** tile, the character always faces up; a **damage floor** takes 10 HP per step but never knocks anyone out; **instance switches** (System tab) keep a separate state for each dungeon run.

---

<a id="en-administration"></a>

## 🛡️ Administration & moderation

### 📊 The `/admin` panel
- **Live dashboard:** CPU load (sampled at regular intervals), Node.js event loop lag, players online, active maps and instances.
- **Accounts & game master tools:** role management, warnings, mutes, bans and password resets *(moderators see neither IP addresses nor full email addresses, and the server owner cannot be demoted)*; teleportation, staff invisibility, item and gold grants, switches and variables, and announcements.
- **Logs & backups:** history of connections, trades, sales, rare drops and moderation actions; database downloads stripped of sessions and secrets; restores that go through a double SQLite schema check and ask for the administrator password again, for server backups and uploaded archives alike.

### 💬 In-game moderation commands

| Command | Minimum role | Effect |
| :--- | :---: | :--- |
| `/kick <player> [reason]` | Moderator | Disconnects the player immediately. |
| `/mute <player> [duration] [reason]` | Moderator | Stops the player from writing in chat (`30m`, `2h`, `7d`). |
| `/unmute <player>` | Moderator | Lifts a mute. |
| `/ban <player> [duration\|perm] [reason]` | Moderator | Suspends the account: up to 7 days for a moderator; any duration, or a permanent ban, for an administrator. |
| `/unban <player>` | Moderator | Lifts an active ban (a moderator can only lift bans that a moderator could have given). |
| `/all <message>` | Moderator | Posts an announcement on the World channel, which every player reads and only staff can write to. |
| `/pkick <player>` | Player (party leader) | Removes a member from your party. |

> [!TIP]
> **Data retention & privacy:** an automatic backup runs every night at the configured hour (4:00 AM by default) and is kept on a 1 / 7 / 14 / 31-day rotation; logs older than 90 days are purged every day; and deleting an account permanently erases its IP addresses.

---

## 🌳 Demo world

Every new database starts with a complete playable world: the **Village of Brindiwanko**, the **Bruyère Forest**, the **House Interiors**, the **Bruyère Cavern** *(an instanced dungeon where the Goblin King awaits)* and the **Chapter 1** quests.

```bash
# Export the demo world into JSON files under demo/
npm run demo:export
```

> **To reset the world:** stop the server, delete the `data/game.db*` files (including `-wal` and `-shm`), then start it again. If the server runs without an interactive terminal (pm2, Docker…), set `CONTENT_LANGUAGE=en` or `fr` to choose the world's language.

---

<a id="en-configuration"></a>

## ⚙️ Configuration

All environment variables are optional:

| Variable | Default | Purpose |
| :--- | :---: | :--- |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Port and address the server listens on (`127.0.0.1` advised behind nginx). |
| `DB_PATH` | `data/game.db` | Path to the SQLite database, absolute or relative to the project folder (backups are stored next to it). |
| `DATA_DIR` / `UPLOADS_DIR` | `data/` / `uploads/` | Data folder and folder for imported resources. |
| `NODE_ENV` | — | `production` turns on `Secure` cookies, the HSTS header and caching of static files. |
| `SESSION_SECRET` | auto-generated | Secret key used to sign HTTP sessions. |
| `TRUST_PROXY` | `false` | Set to `1` or `true` behind a reverse proxy (`0` or `false` to disable; any other value prevents startup). |
| `PUBLIC_URL` | — | The game's public address (e.g. `https://mydomain.com`), required to block CSWSH (cross-site WebSocket hijacking) attacks. |
| `SETUP_CODE` | random | Code required in production to create the first administrator account (set it yourself if your logs are centralized). |
| `CONTENT_LANGUAGE` | terminal prompt | `en` or `fr`: language of the demo world, chosen without the terminal prompt. |
| `REGISTRATIONS_PER_HOUR` | `10` *(prod)* | Maximum number of sign-ups per hour and per IP address (`0` = unlimited). |
| `IMPORTS_PER_15_MIN` | `3` *(prod)* | Maximum number of project imports (up to 200 MB each) per account every 15 minutes (`0` = unlimited). |
| `SOCKET_CONNECTIONS_PER_MIN` | `12` *(prod)* | Maximum number of game connections per account per minute; a single IP address (or IPv6 /64 block) gets three times as many (`0` = unlimited). |
| `SANDBOX_WITHOUT_NETWORK_ISOLATION` | — | `1`: runs event scripts even on a Node.js version that can't cut their sandbox off from the network (no `--allow-net` option). Without it, scripts are refused on such a version. |
| `UV_THREADPOOL_SIZE` | `4` | Number of Node.js threads (password hashing, compression, files); at most half of them can hash passwords at the same time. `8` is advised on a public server (set it in the process environment, before Node.js starts). |
| `MAX_CHARACTERS` | `4` | Maximum number of characters per account. |
| `SMTP_URL` / `MAIL_FROM` | — | Outgoing SMTP server and sender address, used for password reset emails, address-change notices and address confirmation links (sent at sign-up and after each change; an unconfirmed address blocks nothing). |
| `MAIL_LOG_CONTENT` | — | Without `SMTP_URL` and outside production, the server log only shows a summary of each email (masked address, subject). `1`: write whole emails there, password reset links included, to try the feature locally. |

---

## 🧪 Testing & quality assurance

```bash
# Runs naming lint, i18n parity/placeholder/EJS checks, and all 410 tests
npm test

# Strict TypeScript checks across server, client, and build tools
npm run typecheck

# Network stress test: 80 concurrent simulated clients over 15 seconds
npm run load-test -- 80 15
```

> [!NOTE]
> All tests run in an isolated temporary folder: your `data/` and `uploads/` folders are never modified.

---

<a id="en-deployment"></a>

## 🌐 Putting Your Game Online on a VPS (Beginner Step-by-Step Guide)

> [!NOTE]
> **Recommended VPS specs:** a **Linux VPS** (**Debian / Ubuntu** recommended) with **4 GB RAM** and **at least 2 vCores**, plus a domain name *(e.g. `mydomain.com`)*.

You don't need to be a Linux sysadmin to host Brindiwanko. Here is how it works in two sentences:

- Your game runs **privately inside your VPS** (on `127.0.0.1:3000`, hidden from the public internet).
- **Nginx** acts as the public front door: it greets players on `https://mydomain.com`, handles the free **HTTPS padlock** (via Certbot), and passes traffic to the game behind the scenes.

| What players type | Public front door | Where the game actually runs |
| :--- | :--- | :--- |
| `https://mydomain.com` | **Nginx** (ports `80` / `443` + SSL padlock) | **Node.js** locally (`127.0.0.1:3000`) |

---

<a id="en-nvm"></a>

### 🐧 Install Node.js and `npm` via `nvm`

On Ubuntu or Debian, default `apt` packages often ship a Node.js version older than `24`. **`nvm`** (Node Version Manager) installs **Node.js 26 LTS** and **`npm`** directly inside your user home directory without `root` privileges:

```bash
# Download and install nvm:
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash

# Load nvm without restarting your shell:
\. "$HOME/.nvm/nvm.sh"

# Download and install Node.js:
nvm install 26

# Verify Node.js and npm versions:
node -v # e.g. "v26.x.x" (or >= v24)
npm -v  # e.g. "11.x.x"
```

> [!NOTE]
> **Advanced users:** if you are comfortable with Linux and prefer a system-wide Node.js (`>= 24`) installation via `apt` *(for example using NodeSource repositories)*, that works too. However, this guide intentionally focuses on **`nvm`** as the simplest way to get the right Node.js version running on a VPS without touching system packages.

---

### Step 1 — Point your domain to your VPS IP address

Before installing anything on the server, tell the internet that `mydomain.com` belongs to your VPS:

1. Log in to the website where you bought your domain (Namecheap, OVH, Cloudflare, GoDaddy…) and open **DNS Records / DNS Zone**.
2. Add an **`A` record**:
   - **Name / Host:** `@` *(or leave empty, depending on your provider — this stands for your main domain `mydomain.com`)*
   - **Value / Target:** **your VPS's public IPv4 address** *(where the game will run)*
3. *(Optional, so `www.mydomain.com` works too)* Add a second **`A` record** with **Name:** `www` pointing to the **same VPS IP address**.
4. Wait a few minutes for DNS to update, then connect to your VPS via SSH (Ubuntu or Debian) to verify it and open the web ports in your firewall:

```bash
# Should print your VPS public IP address:
dig +short mydomain.com

# If UFW firewall is active on your VPS, allow web traffic (ports 80 and 443):
sudo ufw allow 'Nginx Full'
sudo ufw status
```

---

### Step 2 — Clone, build, and keep Brindiwanko running on the VPS (`git clone` + `pm2`)

If you start the server with plain `npm start`, **the game will stop the moment you close your SSH window**. So we clone the repository onto the VPS, build it once, and use **`pm2`** to keep it running 24/7 (and auto-start on VPS reboot).

**1. Clone the repository onto your VPS:**

```bash
sudo apt update && sudo apt install -y git
git clone https://github.com/brindiwankorpg/Brindiwanko.git
cd Brindiwanko
```

**2. Install `pm2`:**

```bash
npm install -g pm2
```

> [!NOTE]
> **Why without `sudo`?** With **`nvm`** *(the method used in this guide)*, Node.js and `npm` live inside your user folder (`~/.nvm`): **never use `sudo`**, or Linux will return `sudo: npm: command not found`.
>
> On the other hand, if you installed Node.js `>= 24` system-wide via **`apt`**, run `sudo npm install -g pm2`.

**3. Build and start the game in the background** *(replace `mydomain.com` with your real domain)*:

```bash
# Install dependencies and build for production
npm ci && npm run build

# Start the game in the background
NODE_ENV=production HOST=127.0.0.1 TRUST_PROXY=1 CONTENT_LANGUAGE=en PUBLIC_URL=https://mydomain.com PORT=3000 pm2 start dist/server/index.js --name Brindiwanko

# Make sure pm2 restarts automatically when the VPS reboots
pm2 startup
# After running pm2 startup, copy and paste the command printed in the terminal, then run:
pm2 save
```

> [!IMPORTANT]
> **Good to know:**
> - `HOST=127.0.0.1` ensures nobody can bypass Nginx by visiting `http://YOUR_VPS_IP:3000`.
> - **Never** pass cluster mode (`-i`) to `pm2` — the game world and combat state must stay in a single process.
> - Avoid running the game as `root` when possible (use a standard Linux user account).

---

### Step 3 — Install and set up Nginx (the front door)

1. Install Nginx and create a config file for your domain *(replace `mydomain.com` everywhere with your real domain)*:

```bash
sudo apt update && sudo apt install nginx -y
sudo nano /etc/nginx/sites-available/mydomain.com
```

2. Paste this exact text inside the editor *(if you didn't set up `www` in Step 1, simply remove `www.mydomain.com` from the `server_name` line)*:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name mydomain.com www.mydomain.com;

    client_max_body_size 500m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> 💡 **To save and exit `nano`:** press <kbd>Ctrl</kbd>+<kbd>O</kbd>, then <kbd>Enter</kbd>, then <kbd>Ctrl</kbd>+<kbd>X</kbd>.

3. Enable this config, test for typos, and reload Nginx:

```bash
sudo ln -s /etc/nginx/sites-available/mydomain.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

> ✅ **Check:** `sudo nginx -t` should print `syntax is ok` and `test is successful`.

---

### Step 4 — Turn on the free HTTPS padlock (`Certbot`)

Certbot gets a free SSL certificate from Let's Encrypt and automatically updates your Nginx file so `https://` works *(omit `-d www.mydomain.com` if you didn't configure `www`)*:

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx --cert-name mydomain.com -d mydomain.com -d www.mydomain.com
```

Answer the prompts shown on screen:
1. Enter your **email address** *(for certificate renewal warnings)*.
2. Accept the terms (`Y`) and confirm redirecting HTTP traffic to HTTPS.
3. Verify automatic renewal works properly:

```bash
sudo certbot renew --dry-run
```

---

### Step 5 — Create your first Administrator account 🎉

1. Open **`https://mydomain.com`** in your browser — you should see the HTTPS padlock and your game!
2. Click **Register** *(the very first account created automatically becomes the server administrator)*.
3. In production, registration asks for a **Setup Code** on first boot — view it in your server logs with:

```bash
pm2 logs Brindiwanko --lines 30
```

*(Or set your own code in Step 2 by adding `SETUP_CODE=my-secret-code` right before `pm2 start`).*

---

<details>
<summary>🩺 Troubleshooting (common beginner issues & quick fixes)</summary>

| What you see | Why it happens | How to fix it |
| :--- | :--- | :--- |
| `sudo: npm: command not found` when installing `pm2` | Node.js and `npm` were installed via `nvm` (inside `~/.nvm`, hidden from `sudo`). | Run `npm install -g pm2` **without `sudo`** *(only use `sudo` for system-wide `apt` installs)*. |
| **`502 Bad Gateway`** page | Nginx is running, but Brindiwanko stopped or crashed on startup. | Run `pm2 status` and `pm2 logs Brindiwanko` to inspect the message, then `pm2 restart Brindiwanko`. |
| `dig +short mydomain.com` doesn't show your VPS IP | DNS record isn't set or hasn't propagated yet. | Double-check your `A` record at your domain registrar and wait 5–15 minutes before running Certbot. |
| `nginx -t` says `No such file` | A shortcut inside `/etc/nginx/sites-enabled/` points to a deleted file. | Remove the broken shortcut (`sudo rm /etc/nginx/sites-enabled/<name>`) and recreate `sudo ln -s ...`. |
| `bind() to 0.0.0.0:80 failed` | Another web server (usually **Apache2**) is already using port `80`. | Check with `sudo ss -tulpn \| grep :80` then stop Apache: `sudo systemctl stop apache2 && sudo systemctl disable apache2`. |
| Certbot fails on `www` | No DNS record exists for `www.mydomain.com`. | Re-run without `www`: `sudo certbot --nginx --cert-name mydomain.com -d mydomain.com`. |
| **`WebSocket ... code: 400`** in browser DevTools | Either Nginx's active HTTPS (`443`) block is missing `Upgrade`/`Connection "upgrade"`, or `PUBLIC_URL` does not match the exact origin opened (`www` vs root, `http` vs `https`). | Inspect `pm2 logs Brindiwanko` and `sudo nginx -T`, ensure `Upgrade` + `Connection "upgrade"` are inside the `443` `location /` block, and match `PUBLIC_URL` to the exact browser origin. |

</details>

<details>
<summary>☁️ Behind Cloudflare or an upstream proxy (nginx realip module)</summary>

When another proxy sits in front of nginx, `TRUST_PROXY=1` alone makes the app see the proxy's address instead of the player's (sharing registration and login rate limits). Add inside the `server { ... }` block:

```nginx
# Cloudflare IP ranges (https://www.cloudflare.com/ips/)
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;

real_ip_header CF-Connecting-IP;
```

For another upstream proxy, replace the ranges with its IPs and use `real_ip_header X-Forwarded-For;` with `real_ip_recursive on;`. Keep `TRUST_PROXY=1`.

</details>

<details>
<summary>💾 Restoring backups & updating</summary>

```bash
# List backups or prepare a restore (then restart)
npm run restore
npm run restore -- latest
pm2 restart Brindiwanko
```

```bash
# Safe update workflow
npm run restore           # Verify a recent backup exists
git pull
npm ci && npm run build
pm2 restart Brindiwanko
```

> Database migrations apply automatically on startup. Replaced databases are preserved as `.before-restore`, and applied snapshots have all sessions and secrets stripped.

</details>

---

<a id="en-changelog"></a>

## 📜 What's new in RC 1

Release Candidate **`1.0.0-rc.1`** has been available since 2026-12-06 ([release page](https://github.com/brindiwankorpg/Brindiwanko/releases/tag/v1.0.0-rc.1)). The full release notes (including [beta 2](CHANGELOG.md#en-beta-2)) are in [CHANGELOG.md](CHANGELOG.md#en-rc-1). Here are the main changes since `1.0.0-beta.2`:

- 📊 **Configurable stat point gains:** in **Database › System** (*Characters* panel), each stat now has its own bonus per distributed point (`statPointGains`, `0`–`9,999`, default `HP +10`, `MP +4`, others `+1`), and new databases default to `4` points per level (`statPointsPerLevel`). Setting `0` disables putting points into that stat on both client and server.
- 🔄 **Automatic stat point reset:** changing `statPointsPerLevel` or `statPointGains` in the System tab (or via JSON import) atomically resets every character's distributed points (online and offline), notifies online players and updates their character sheet and max HP/MP live.
- 🧩 **Events (facing across page switches):** when an action dialogue switches an event to another page (via a self-switch, switch or variable), the new page's direction is preserved instead of being overwritten by the previous facing when the dialogue ends.
- 🗺️ **Event editor polish:** existing events on maps locked by another administrator can now be inspected read-only; inserting compound blocks (`If`, `Loop`, `Show choices`) places the cursor directly on the first inner empty slot; `Through (range)` stays synced on `Switches` and `Variables`; `Set respawn` hides destination cell fields in *Current player position* mode; `Show choices` cancel offers all 6 choices; `Change HP` summaries show `(K.O.)` when knockout is enabled; and condition/variable labels are now distinct (`Switch 1` / `Switch 2`, `Cell from variables`, `Position from variables`).
- 🛡️ **RC 1 security and robustness audit:** every finding was fixed (1 critical, 12 high, 17 medium, 11 low): duplicated gold/quest when disconnecting mid-dialogue, SVG upload ReDoS, booby-trapped backups, e-mail change bursts, script sandbox crash, quest atomicity, area skills through walls, damage accounting, dungeon lockout, staff invisibility leaks, client listener leaks and more (details in [CHANGELOG.md](CHANGELOG.md#en-rc-1)).
- 🧪 **Testing & dependencies:** full browser campaign covering all 9 event command categories, `nodemailer` updated (`^10.6.4`), **2,411** i18n keys and **407 automated tests**.

> [!IMPORTANT]
> **Upgrading:**
> - **From `1.0.0-beta.2`:** the database is fully compatible (`statPointGains` is initialised automatically on startup) and the network protocol moves to `v7` (open pages reload on their own).
> - **From `1.0.0-beta.1`:** the `001_init.sql` schema changed in beta 2, so you need to start from a fresh database.

---

<div align="center">

📄 Released under the **[Apache 2.0 License](LICENSE)** &nbsp;·&nbsp; [⬆️ Back to top](#en-top) &nbsp;·&nbsp; [🇫🇷 Version française](#fr-top)

</div>
