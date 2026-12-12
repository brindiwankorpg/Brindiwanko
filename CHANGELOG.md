<a id="fr-top"></a>

<div align="center">

<img src="assets/img/system/AppIcon-512.png" alt="Logo Brindiwanko" width="110" />

# 📜 Journal des modifications

#### Ce qui change dans Brindiwanko, de la version la plus récente à la plus ancienne

[![Version](https://img.shields.io/badge/version-1.0.0--rc.1-2563eb?style=for-the-badge)](package.json)
[![Tests](https://img.shields.io/badge/tests-410%20passed-15803d?style=for-the-badge&logo=node.js&logoColor=white)](tests/)
[![License](https://img.shields.io/badge/License-Apache_2.0-475569?style=for-the-badge)](LICENSE)

**🇫🇷 Français** &nbsp;·&nbsp; [🇬🇧 English version](#en-top) &nbsp;·&nbsp; [📖 README](README.md)

</div>

> [!NOTE]
> **Comment lire ce journal**
> - Chaque version commence par **l'essentiel**, en quelques lignes, puis par ce qu'il faut savoir **avant de mettre à jour**.
> - Le **détail complet**, avec les fichiers modifiés, est replié en bas de chaque version : cliquez dessus pour l'ouvrir. Les repères `P1` (correction prioritaire) et `P2` (correction importante) viennent des audits du code.
> - Rien n'est passé sous silence : chaque modification, même d'une ligne, est notée.

<div align="center">

| | Version | Date | En une phrase |
| :---: | :--- | :---: | :--- |
| 🚧 | [**Non publié**](#fr-unreleased) | — | Nombres saisis au clavier, e-mails masqués dans le journal en développement, fichiers `.env` ignorés par Git et faille de `ws` corrigée. |
| ✅ | [**1.0.0-rc.1**](#fr-rc-1) | 06/12/2026 | Gains par point réparti réglables, réinitialisation auto des points et correctifs moteur/éditeur d'événements. |
| ✅ | [**1.0.0-beta.2**](#fr-beta-2) | 29/11/2026 | Plus sûre et plus solide ; évènements, guildes et affichage sur téléphone corrigés. |
| ✅ | [**1.0.0-beta.1**](#fr-beta-1) | 11/11/2026 | Première bêta du moteur et de son éditeur. |

<sub>✅ publiée · 🚧 en préparation</sub>

</div>

---

<a id="fr-unreleased"></a>

## 🚧 Non publié

- 🔢 **Saisie d'un nombre au clavier** ([#2](https://github.com/brindiwankorpg/Brindiwanko/issues/2)) — la commande `Saisie d’un nombre` accepte les chiffres du clavier et du pavé numérique (`Verr. num.` activé) : ils entrent par la droite, comme sur une calculatrice, et `Retour arrière` efface le dernier. Les flèches et les boutons ▲/▼ fonctionnent comme avant.
- 🔒 **E-mails dans le journal en développement** ([#5](https://github.com/brindiwankorpg/Brindiwanko/issues/5)) — sans `SMTP_URL` et hors production, le journal ne montre plus que l'adresse masquée, l'objet et la présence d'un lien. `MAIL_LOG_CONTENT=1` y écrit de nouveau les e-mails entiers, pour essayer « Mot de passe oublié ? » en local.
- 🙈 **Fichiers `.env` ignorés par Git** ([#1](https://github.com/brindiwankorpg/Brindiwanko/issues/1)) — `.env` et `.env.*` (sauf `.env.example`), qui peuvent contenir des secrets.
- 📦 **Faille corrigée dans une dépendance** — `npm audit fix` : `engine.io-client` `6.6.8` → `6.6.9`, qui n'embarque plus sa propre copie de `ws` `8.21.3` et partage la `8.23.0` du serveur ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), gravité haute : saturation de la mémoire). Le serveur de jeu n'était pas touché : seuls les tests et le test de charge utilisaient cette copie. `npm audit` ne signale plus rien.
- 🧪 **Tests et documentation** — `3` tests de régression, suite portée à **410** tests ; nombre de tests et nouveau réglage ajoutés au README.

### ⚠️ Avant de mettre à jour

- 🔑 Pour suivre en local un lien « Mot de passe oublié ? » sans serveur SMTP, lancez maintenant le serveur avec `MAIL_LOG_CONTENT=1`. Rien ne change en production ni avec `SMTP_URL`.

### 🆕 Nouveau réglage

| Réglage | Où | Par défaut | Rôle |
| :--- | :--- | :---: | :--- |
| `MAIL_LOG_CONTENT` | Variable d'environnement | — | `1` : écrit les e-mails entiers dans le journal, en développement sans `SMTP_URL`. |

<sub>📁 `.gitignore` · `client/engine/input.ts` · `client/ui/message.ts` · `client/game.ts` · `server/mail.ts` · `server/config.ts` · `server/index.ts` · `server/admin/admin-routes.ts` · `package-lock.json` · `README.md` · `tests/rc1-issues.test.ts`</sub>

---

<a id="fr-rc-1"></a>

## ✅ 1.0.0-rc.1 &nbsp;<sub>06/12/2026</sub>

> Première Release Candidate de **Brindiwanko 1.0** : gains par point réparti configurables dans Système, réinitialisation automatique des points, et correctifs issus de la campagne complète sur l'éditeur et le moteur d'événements.

### ⭐ L'essentiel

- 📊 **Gain par point réparti configurable** — dans **Base de données › Système** (panneau *Personnages*), chaque caractéristique dispose désormais de son propre bonus par point distribué (`statPointGains`, borné de `0` à `9 999`, défaut `PV +10`, `PM +4`, autres `+1`), et le défaut passe à `4` points par niveau (`statPointsPerLevel`). Mettre `0` désactive l'attribution de points sur cette caractéristique (boutons masqués côté client et allocation refusée côté serveur).
- 🔄 **Réinitialisation automatique des points** — modifier *Points à répartir par niveau* (`statPointsPerLevel`) ou *Gain par point réparti* (`statPointGains`) dans l'onglet Système (ou par import JSON) remet atomiquement à zéro les points répartis de tous les personnages (connectés et hors ligne), notifie les joueurs en ligne et met aussitôt à jour leur fiche et leurs PV/PM max afin qu'ils puissent tout redistribuer.
- 🧩 **Événements : direction conservée au changement de page** — lorsqu'un dialogue d'action fait basculer l'événement sur une autre page (interrupteur local, interrupteur ou variable), la direction de la nouvelle page n'est plus écrasée par l'ancienne orientation à la fin du dialogue.
- 🗺️ **Éditeur d'événements amélioré** — consultation en lecture seule des événements existants sur une carte verrouillée par un autre administrateur ; curseur placé directement à l'intérieur des blocs composés insérés (`Condition`, `Boucle`, `Afficher des choix`) ; synchronisation automatique de `Jusqu’à (plage)` sur `Interrupteurs` et `Variables` ; champs de case masqués dans `Point de réapparition` en mode *Position actuelle du joueur* ; 6 choix d'annulation sur `Afficher des choix` ; indicateur `(K.O.)` dans le résumé de `Modifier les PV` ; et libellés distincts (`Interrupteur 1` / `Interrupteur 2`, `Case dans des variables`, `Position dans des variables`).
- 🛡️ **Audit de sécurité et de robustesse :** correction de toutes les anomalies relevées sur la RC 1 (1 critique, 12 hautes, 17 moyennes, 11 mineures), détaillées dans *Tout le détail* ; 8 tests de régression ajoutés (suite portée à **407** tests, **2 411** clés i18n) et première CI GitHub Actions.

### ⚠️ Avant de mettre à jour

- 💾 **Base de données compatible** avec la bêta 2 : `statPointGains` est initialisé automatiquement aux valeurs par défaut au démarrage.
- 🔌 Les pages de jeu déjà ouvertes se rechargent toutes seules (le protocole réseau passe en `v7`).

### 🆕 Nouveaux réglages

| Réglage | Où | Par défaut | Rôle |
| :--- | :--- | :---: | :--- |
| `statPointGains` | Réglages système | `PV +10, PM +4, autres +1` | Bonus ajouté à chaque caractéristique pour 1 point réparti (`0` = désactivé). |
| `statPointsPerLevel` | Réglages système | `4` *(avant : `3`)* | Points de caractéristiques gagnés à chaque niveau (nouvelles bases). |

### 🔎 Tout le détail

- **Données, schéma et protocole** — ajout de `statPointGains` dans `SystemSettings` / `DEFAULT_SETTINGS` / `SYSTEM_SETTING_KEYS`, bornes `min`/`max` optionnelles sur les champs `params` du schéma, ajout de `statPointGains` dans `SystemPayload` (`PROTOCOL_VERSION = 7`) et mise à jour de l'export de démo (`demo/database.json`).
- **Serveur & persistance** — `playerStats()` lit `statPointGains` depuis les réglages ; `CharacterSheet.allocate()` refuse une caractéristique à `0` ; `ProgressionRepository.resetAllAllocated()` et `World.resetAllocatedPoints()` remettent à zéro les points répartis de tous les personnages dans la transaction de sauvegarde Système (uniquement si `statPointsPerLevel` ou `statPointGains` a changé) ; `World.systemChanged()` rafraîchit aussi les fiches et PV/PM max (`statsContentChanged()`).
- **Éditeur, client & traductions** — grille *Gain par point réparti* ajoutée dans **Base de données › Système** (panneau *Personnages*), fenêtre Statut branchée sur `system.statPointGains` en direct (aperçu, infobulles, boutons `+X` masqués si `0`, reconnexion synchronisée via `applySystem()`), clés FR/EN ajoutées (`db.field.statPointGains`, `db.help.statPointGains`, `notify.points_reset`, aide `statPointsPerLevel` précisée).
- **Événements (moteur serveur)** — `EventRunner.run()` mémorise `startPage = e.pageIndex` et ne restaure `prelock` dans `finally` que si `e.pageIndex === startPage`, évitant d'écraser la direction appliquée par une nouvelle page (06/12/2026).
- **Éditeur d'événements & traductions** — `MapEditorApp.openEvent()` ouvre les événements existants en lecture seule lorsque la carte est verrouillée (`CommandListEditor` & `openEventEditor` en mode `readOnly`, bouton `Fermer` seul, onglets consultables, `Copier` conservé) ; `insertedSelection()` place le curseur sur la première ligne vide `◆` interne après insertion de `Condition`, `Boucle` ou `Afficher des choix` ; `syncRangeEnd()` aligne `Jusqu’à (plage)` dans `Interrupteurs` et `Variables` sans inverser les plages ; `ShowChoices` étend `Annulation` aux 6 choix ; `SetRespawn` masque/affiche les champs `Carte`/`X`/`Y`/`Choisir` selon le mode ; `ChangeHp` ajoute `(K.O.)` au résumé quand `allowDeath` est coché ; 5 clés FR/EN ajoutées (`ev.field.switch_1`, `ev.field.switch_2`, `ev.field.cell_from_variables`, `ev.field.position_from_variables`, `ev.ko_short` — 2 407 clés au total).
- **Dépendances & version** — mise à jour de `nodemailer` (`^10.6.1` → `^10.6.4`) ; version portée à `1.0.0-rc.1`.
- **Audit RC 1 — événements, quêtes & sandbox** — les commandes de quête, d'expérience, de niveau, d'équipement et de point de réapparition s'exécutent même si le joueur se déconnecte en plein dialogue (fin du doublon d'or de la quête de Lina) ; la sandbox survit aux `Promise` rejetées et sépare prélude et code utilisateur ; l'état d'une quête et ses récompenses sont écrits atomiquement (`storeTogether`, `flush` sans perte de `dirty`) ; les compteurs d'objectifs suivent les éditions en direct ; un événement est interrompu par un transfert externe, une mort ou un rechargement de carte ; `SetEventLocation`, `setExp`, `RouteCmd.Wait` et les routes parallèles/bloquantes durcis.
- **Audit RC 1 — sécurité serveur** — `isSafeSvg()` sans ReDoS et refus de `<meta>`, `<base>`, `<?xml-stylesheet`, `xmlns` étrangers, `image-set()` et `<use>` chaînés ; `backupSchemaProblem()` vérifie la forme du schéma avant toute requête (`trusted_schema = OFF`, vues et tables virtuelles refusées), workers avec délai ; `POST /account/email` limité et n'avertit que les adresses confirmées ; promotion `admin` réservée au propriétaire avec mot de passe ; journaux d'audit conservés après suppression d'un compte (`LEFT JOIN`) ; annulation d'une restauration même si l'ouverture de la base échoue ; imports de projet dédupliqués et plafonnés ; `*.map` et `preload.json` refusés en production ; cookies `__Host-` ; confirmation d'e-mail par `POST` ; téléchargement de sauvegarde en `POST` + CSRF ; clés de prototype (`?notice=toString`) ne provoquent plus d'erreur 500.
- **Audit RC 1 — combat, économie & réseau** — zones d'effet limitées par les murs et les bords, esquive et critique plafonnés, dégâts réels uniquement dans les parts de butin, verrou des donjons pour une autre équipe, protection d'arrivée pour tous les sorts hostiles, poisons/régénérations sans soin posthume, invisibilité retirée à la rétrogradation et exclue des raids, prix de boutique lus en direct ; banques (sac, personnelle, de guilde) validées en entiers sûrs avec transactions `IMMEDIATE` et appartenance revérifiée en SQL ; répertoire des guildes mis en cache ; `partyRespond` / `guildRespond` liés à l'inviteur ; mute respecté pour le message du jour et les rangs ; limiteur de paquets qui expulse réellement les flots continus ; limite par adresse appliquée avant la base ; formules refusant les arités invalides ; cartes et monstres hors zone d'intérêt envoyés sans coordonnées exactes.
- **Audit RC 1 — client, éditeur & panel admin** — `checkReferences()` ignore les champs masqués ; filtre des listes d'outils admin rafraîchi ; `Game.destroy()` retire tous ses listeners Socket.io et arrête audio, fenêtres et minuteurs ; `Promise` d'éditeur jamais bloquées par `Échap` ; gardes de séquence sur le chargement de carte, les onglets de la base et les journaux ; réglages globaux modifiables sans joueur ciblé ; aperçu audio coupé à la fermeture ; préchargement i18n limité aux pages qui en ont besoin ; `user-scalable=no` retiré ; icône PWA `maskable`.
- **CI & documentation** — workflow `.github/workflows/ci.yml` (`typecheck`, `build`, `test`), où l'étape `test` définit `SANDBOX_WITHOUT_NETWORK_ISOLATION=1` (le runner jetable n'a pas Node `--allow-net`, sans quoi le bac à sable refuse les scripts d'événements et 8 tests échouent) ; `nodemailer` indiqué en `^10.6.4` ; 2 411 clés i18n (4 ajoutées : `account.confirm.title`, `account.confirm.submit`, `error.admin.mute_too_long`, `error.account.too_many_email_changes`).
- **Tests** — `8` tests de régression ajoutés dans `tests/rc1-audit-fixes.test.ts` et plusieurs tests existants ajustés aux nouveaux contrats de sécurité. Suite portée à **407** tests.

<sub>📁 `shared/character.ts` · `shared/settings.ts` · `shared/database-schema.ts` · `shared/protocol.ts` · `server/game/stats.ts` · `server/game/character-sheet.ts` · `server/game/world.ts` · `server/game/events.ts` · `server/db/progression.ts` · `server/admin/database-routes.ts` · `client/editor/database-editor.ts` · `client/editor/editor.ts` · `client/editor/event-editor.ts` · `client/editor/command-specs.ts` · `client/game.ts` · `client/ui/character.ts` · `locales/*.json` · `demo/database.json` · `package.json` · `package-lock.json` · `SECURITY.md` · `tests/database.test.ts` · `tests/debug-room-fixes.test.ts`</sub>

<p align="right"><a href="#fr-top">⬆️ Haut de page</a></p>

---

<a id="fr-beta-2"></a>

## ✅ 1.0.0-beta.2 &nbsp;<sub>29/11/2026</sub>

> Deuxième bêta de **Brindiwanko 1.0** : plus sûre, plus solide, avec des évènements et des guildes corrigés, un meilleur affichage sur téléphone et des guides d'installation complets.

### ⭐ L'essentiel

- 🧩 **Évènements** — un joueur qui se déconnecte en plein évènement ne peut plus dupliquer d'objets, et une question laissée sans réponse est annulée au lieu de prendre le premier choix.
- 🔄 **Tout en direct** — les fichiers ajoutés, l'onglet Système, les quêtes et les objets modifiés parviennent aux joueurs connectés sans recharger la page.
- 🚶 **Multijoueur et combat** — les autres joueurs et les monstres se déplacent de façon fluide ; plus de faux dégâts à l'arrivée sur une carte, et les coups ratés sont traduits.
- 📱 **Téléphone** — plus de chevauchements dans le jeu, l'éditeur et les pages du site ; l'éditeur passe en direct de l'affichage PC à l'affichage mobile.
- 🛡️ **Guildes** — rangs dans la langue du serveur, taille maximale réglable, et fenêtre de fondation de nouveau mise en forme.
- 🎮 **Jeu et éditeur** — monstres qui restent dans leur zone, commandes plus réactives, interface masquée pendant les dialogues, donjons qui ne se remettent plus à zéro quand on change de groupe, « Tester en jeu » réparé, changement de langue complet.
- 🔐 **Sécurité renforcée** — fichiers envoyés (ZIP, SVG) mieux contrôlés, scripts d'évènements mieux isolés, mot de passe redemandé pour les actions sensibles entre administrateurs, confirmation des adresses e-mail.
- ⚡ **Serveur plus solide et plus rapide** — une erreur de base de données à l'arrivée d'un joueur n'arrête plus le serveur, les reconnexions en boucle sont freinées, une restauration ne fige plus le jeu, et la base est moins sollicitée.
- 🩹 **Affichage** — boîtes de dialogue, fiche de personnage, tirage de butin, gestionnaire de ressources et panel d'administration corrigés.
- 📚 **Documentation** — guides d'installation pas à pas (PC, Mac, Linux et serveur en ligne) et 28 captures d'écran. Dépendances mises à jour.

### 🐞 Les 20 bugs corrigés le 29/11/2026

Trouvés pendant le parcours « créateur puis joueur », écrans de téléphone compris. Le détail de chacun est dans le [Lot 6](#fr-lot-6).

| N° | Domaine | Bug corrigé |
| :---: | :--- | :--- |
| 1 | Pages du site | Changer de langue après un formulaire refusé menait à une page introuvable (404). |
| 2 | Ressources | Après un envoi, le dossier du fichier était nommé par son identifiant technique (« se »). |
| 3 | Ressources | La liste des fichiers affichait « ?×? » devant chaque son. |
| 4 | Éditeur de cartes | Propriétés d'une carte : le nom de la musique et de l'ambiance choisies était coupé. |
| 5 | Base de données | L'onglet Système et les Termes n'étaient pas transmis aux joueurs déjà connectés. |
| 6 | Jeu | Les boîtes « Signaler », « Jeter » et les annonces s'affichaient sans mise en forme, dans un coin. |
| 7 | Administration | Le propriétaire d'une instance était affiché par une clé interne (« p2 »). |
| 8 | Raids | La fenêtre du tirage de butin restait ouverte après la fin du tirage. |
| 9 | Jeu | Fiche de personnage : les boutons « + » de la colonne de droite étaient cachés. |
| 10 | Base de données | Les quêtes et objets modifiés n'étaient pas transmis aux joueurs connectés. |
| 11 | Création de personnage | La vignette de coiffure entourée n'était pas celle du personnage. |
| 12 | Administration | Le panel affichait « 1 lignes » et « 1 minutes ». |
| 13 | Pages du site | Écran tactile ou étroit : le libellé des boutons-liens restait collé en haut. |
| 14 | Pages du site | Téléphone : la page des ressources graphiques débordait (620 px sur un écran de 390). |
| 15 | Jeu | Fenêtre Guilde : le formulaire de fondation et les rangs s'affichaient sans mise en forme. |
| 16 | Éditeur sur téléphone | Les noms des ressources étaient coupés (« !Objec… »). |
| 17 | Éditeur sur téléphone | Les dossiers de ressources n'avaient plus de flèche d'ouverture. |
| 18 | Éditeur sur téléphone | Un bouton « Fiches » restait affiché sur les onglets sans liste. |
| 19 | Éditeur sur téléphone | En paysage, la liste des fiches recouvrait le formulaire de la base de données. |
| 20 | Pages du site | En paysage, le choix de la langue recouvrait « Se déconnecter ». |

### ⚠️ Avant de mettre à jour

- 🗄️ **Base de données à recréer** : une base créée avec la bêta 1 ne fonctionne pas avec la bêta 2, et ses sauvegardes ne se restaurent plus. Jusqu'à la 1.0 finale, une nouvelle bêta peut encore demander une base neuve.
- 💾 **Bêta 2 du 27/11/2026 déjà installée** : la base de données reste compatible.
- 🔌 Les pages de jeu déjà ouvertes se rechargent toutes seules (le protocole réseau passe en `v6`).
- 🔑 Pour réinitialiser le mot de passe d'un compte depuis le panneau d'administration, l'administrateur doit saisir son propre mot de passe.

### 🆕 Nouveaux réglages

| Réglage | Où | Par défaut | Rôle |
| :--- | :--- | :---: | :--- |
| `SOCKET_CONNECTIONS_PER_MIN` | Variable d'environnement | `12` *(prod)* | Connexions au jeu par compte et par minute, trois fois plus par IP. |
| `SANDBOX_WITHOUT_NETWORK_ISOLATION` | Variable d'environnement | — | `1` : exécute les scripts même sur un Node.js sans `--allow-net`. |
| `UV_THREADPOOL_SIZE` | Variable d'environnement | `4` | Threads de Node.js ; `8` conseillé sur un serveur public. |
| `guildMaxMembers` | Réglages système | `100` | Taille maximale d'une guilde. |
| `instanceLockMinutes` | Réglages système | `5` | Délai avant de rouvrir une copie d'un même donjon. |

### 🔎 Tout le détail

La bêta 2 a été préparée en 6 lots de corrections, du plus récent au plus ancien. Les lots 5 et 6 viennent de deux campagnes de tests dans un vrai navigateur : la première (42 étapes, terminée le 28/11/2026), puis un parcours complet « créateur puis joueur » sur une base neuve (29/11/2026). Cliquez sur un lot pour l'ouvrir.

<a id="fr-lot-6"></a>

<details>
<summary><b>🛠️ Lot 6 — Parcours complet « créateur puis joueur »</b> &nbsp;<sub>29/11/2026 · 20 anomalies corrigées · 393 tests</sub></summary>

<br />

> Création d'un petit monde de jeu de bout en bout sur une base neuve, avec deux comptes dans le navigateur.

#### 🌐 Pages du site

- **Sélecteur de langue après un formulaire refusé** — après une suppression de personnage, un changement de mot de passe ou d'adresse e-mail refusés, changer de langue affichait « Cette page n'existe pas » (404) : la page était affichée à une adresse qui n'accepte que l'envoi du formulaire. Le sélecteur ramène maintenant à la liste des personnages ou à « Mon compte » ; après un formulaire expiré, à l'accueil. Pendant la réinitialisation d'un mot de passe, le lien reçu par e-mail n'est plus perdu.

<sub>📁 `server/game/character-routes.ts` · `server/auth/account-routes.ts` · `server/http/csrf.ts`</sub>

#### 📁 Ressources

- **Dossier d'un fichier envoyé** — la ligne qui suit un envoi nommait le dossier par son identifiant technique (« carillon → se ») au lieu de son nom (« carillon → Effets sonores »).
- **Taille des sons** — la liste des fichiers affichait « ?×? » devant chaque son, qui n'a pas de taille en pixels.

<sub>📁 `client/editor/resources-dialog.ts`</sub>

#### 🗺️ Éditeur de cartes

- **Listes de sons trop étroites** — dans les propriétés d'une carte, le bouton « Écouter » restait à côté de la liste « Musique » ou « Ambiance », réduite à quelques lettres. Il passe maintenant sous la liste quand la place manque.

<sub>📁 `client/styles/editor.css`</sub>

#### ⚙️ Réglages du jeu

- **Onglet Système transmis en direct** — après un enregistrement (ou un import) de l'onglet Système ou des Termes, les joueurs déjà connectés gardaient l'ancienne monnaie, les anciens noms (PV, PM, niveau, XP, paramètres), l'ancienne taille de sac, l'ancien taux de revente et l'ancien coût d'une guilde jusqu'au rechargement de leur page. Le serveur les leur envoie maintenant (nouvel évènement `systemUpdate`, protocole réseau `v6`), et leurs fenêtres ouvertes se mettent à jour sans perdre le choix en cours.

<sub>📁 `shared/protocol.ts` · `server/game/world.ts` · `client/game.ts` · `client/ui/windows.ts` · `client/ui/character.ts` · `client/ui/commerce.ts` · `client/ui/skills.ts`</sub>

#### 💬 Boîtes de dialogue

- **Dialogues du jeu sans mise en forme** — pour un joueur qui n'avait pas ouvert l'éditeur, les boîtes « Signaler », « Jeter » ou une annonce de l'équipe s'affichaient dans le coin haut gauche, sans fond assombri : on pouvait continuer à cliquer derrière. Leur mise en page se trouve maintenant dans la feuille de style du jeu.

<sub>📁 `client/styles/game.css`</sub>

#### 🛠️ Administration

- **Propriétaire d'une instance** — le tableau de bord affichait une clé interne (« p2 »). Il dit maintenant « Groupe mené par … », le nom du personnage seul, « Groupe dissous » ou « Personnage supprimé » (3 nouvelles clés, 2 397 clés).

<sub>📁 `server/admin/admin-routes.ts` · `server/game/party.ts` · `client/pages/admin.ts` · `locales/*.json`</sub>

#### 🎲 Raids

- **Fenêtre du tirage restée ouverte** — passé les 20 secondes, le chat annonçait le résultat mais la fenêtre « Butin du raid » restait à l'écran, et ses réponses ne faisaient plus rien. Elle se ferme à la fin du tirage, sans répondre à la place du joueur, et la question en attente s'affiche.

<sub>📁 `client/ui/social.ts`</sub>

#### 📊 Fiche de personnage

- **Boutons hors de la fenêtre** — dès qu'il restait des points à répartir, les deux colonnes de la fiche dépassaient sa largeur : sur ordinateur, les boutons « + » des PM max, de la défense, de la défense magique et de la chance étaient cachés derrière une barre de défilement horizontale. La fenêtre est plus large.

<sub>📁 `client/styles/game.css`</sub>

#### 📜 Base de données

- **Quêtes et objets transmis en direct** — après un enregistrement, un import ou une suppression dans la base de données, le journal de quêtes, le sac, la banque et la banque de guilde d'un joueur connecté gardaient les anciens noms, descriptions, prix et récompenses (même après un changement de carte). Le serveur les renvoie maintenant.

<sub>📁 `server/game/world.ts` · `server/admin/database-routes.ts`</sub>

#### 💇 Création de personnage

- **Vignette de coiffure en retard** — à l'ouverture de la page et à chaque changement de classe, la vignette entourée montrait la coiffure précédente (« Courte » entourée alors que la liste disait « En pointes »). Les vignettes sont maintenant dessinées après l'apparence de la classe.

<sub>📁 `client/pages/character-new.ts`</sub>

#### 📱 Téléphone et administration

- **Boutons-liens** — sur écran tactile ou étroit, le libellé d'un lien en forme de bouton (« Retour aux personnages », raccourcis des ressources graphiques) restait collé en haut. Il est centré.
- **Ressources graphiques** — les planches animées des boss élargissaient toute la page (620 px sur un écran de 390) ; elles défilent maintenant dans leur carte.
- **Singulier** — le panel affichait « 1 lignes : tout le journal est affiché » et « 1 minutes » (2 nouvelles clés, 2 399 clés).

<sub>📁 `client/styles/site.css` · `client/i18n.ts` · `client/pages/admin.ts` · `locales/*.json`</sub>

#### 🛡️ Guilde

- **Formulaire et rangs sans mise en forme** — pour un joueur qui n'avait pas ouvert l'éditeur, les noms du formulaire de fondation touchaient leur champ (« Forme[Écu] ») et, dans les rangs, le nom d'une permission n'était pas aligné avec sa case. Leur mise en page se trouve maintenant dans la feuille de style du jeu.

<sub>📁 `client/styles/game.css`</sub>

#### 🗂️ Éditeur sur téléphone

- **Noms de ressources coupés** — le gestionnaire de ressources réduisait les noms à quelques lettres (« !Objec… » pour trois planches différentes). La taille et le format passent sous le nom.
- **Dossiers sans flèche** — sur écran tactile, rien n'indiquait que les dossiers de ressources s'ouvrent. Ils ont de nouveau leur flèche.
- **Bouton « Fiches » en trop** — les onglets Système, Termes et Interrupteurs de la base de données gardaient le bouton de la liste, avec le nom d'une fiche de l'onglet précédent. Il n'y est plus.
- **Base de données en paysage** — sur un téléphone tenu à l'horizontale, la liste des fiches était dessinée par-dessus le formulaire. Les deux se suivent maintenant dans une colonne qui défile.

<sub>📁 `client/styles/editor.css` · `client/editor/database-editor.ts`</sub>

#### 🌐 Pages du site

- **« Se déconnecter » sous le choix de la langue** — entre 561 et environ 700 px de large (téléphone en paysage), la barre du compte passait sous le sélecteur de langue. Elle a maintenant sa propre ligne jusqu'à 760 px.

<sub>📁 `client/styles/site.css`</sub>

#### 🧪 Tests

- `22` tests de régression. Suite portée à **393** tests.

<sub>📁 `tests/creator-campaign-fixes.test.ts`</sub>

</details>

<a id="fr-lot-5"></a>

<details>
<summary><b>🧭 Lot 5 — Campagne de tests en navigateur</b> &nbsp;<sub>28/11/2026 · 12 anomalies corrigées · 371 tests</sub></summary>

<br />

> Parcours de la bêta 2 dans un vrai navigateur avec deux comptes, administrateur et joueur : comptes, cartes, évènements, quêtes, économie, combat, social, guildes, base de données, administration et écran de téléphone (390 × 844). Aucun bug bloquant ; 8 anomalies corrigées. Trois défauts vus par l'auteur (la marche en multijoueur, les réglages repliés d'une page d'évènement, la bascule PC / mobile en direct dans l'éditeur) et un texte resté en anglais sont corrigés dans le même lot.

#### 🗺️ Éditeur & ressources

- **Fichiers ajoutés en cours de partie** — une image, un son ou une musique ajoutés, remplacés ou supprimés dans l'éditeur sont maintenant connus des joueurs déjà connectés, sans recharger la page : un évènement peut s'en servir tout de suite.
- **« Tester en jeu »** — le monstre appelé par ce bouton de la base de données disparaissait aussitôt : l'éditeur, encore ouvert, protège le personnage, alors le monstre abandonnait et quittait la carte. Il attend maintenant à côté du personnage et attaque dès que l'éditeur est fermé ; le message affiché le précise.
- **Listes numérotées de l'onglet Système** — les cases des « Types de compétence » avaient pour nom, lu par les lecteurs d'écran, une clé de traduction brute (`db.field.skillTypes`). Chaque case porte maintenant le titre de sa liste, comme « Types de compétence 0 ».

<sub>📁 `shared/protocol.ts` · `server/db/resources.ts` · `server/game/world.ts` · `client/game.ts` · `server/game/combat.ts` · `client/editor/database-editor.ts` · `locales/*.json`</sub>

#### 🚶 Déplacements

- **Autres joueurs et monstres fluides** — le serveur envoie les positions 20 fois par seconde alors qu'un pas dure 266 ms : elles arrivaient à intervalles irréguliers, et chaque nouvelle position plaçait le personnage d'un coup au bout de son pas (saut) ou le laissait attendre (arrêt). Les pas reçus sont maintenant mis en file et enchaînés, avec un départ retardé d'environ 0,1 s qui absorbe ces écarts. Un retard qui s'accumule est rattrapé en marchant plus vite ; au-delà de 4 pas de retard, le personnage est replacé directement.

<sub>📁 `client/engine/character.ts` · `client/engine/scene.ts`</sub>

#### ⚔️ Combat & interface

- **Protection d'arrivée** — un joueur qui vient d'arriver ne peut pas être blessé pendant quelques secondes : les coups qu'il reçoit s'affichent maintenant « Raté », au lieu de faux chiffres de dégâts, et n'appliquent aucun état.
- **Cible** — la jauge de PV vide ne s'affiche plus sous le nom d'un autre joueur ciblé.
- **Coups ratés traduits** — le mot affiché au-dessus d'un personnage pour un coup raté était écrit en anglais dans toutes les langues ; il suit maintenant la langue du joueur (« Raté » en français, « Miss » en anglais). Nouvelle clé `combat.miss` (2 392 clés).

<sub>📁 `server/game/combat.ts` · `client/styles/game.css` · `client/engine/scene.ts` · `client/game.ts` · `locales/*.json` · `README.md`</sub>

#### 📱 Écran de téléphone

- **Jeu sans commandes tactiles** — sur un écran étroit (moins de 500 px) sans les commandes tactiles (une petite fenêtre, ou les commandes tactiles désactivées), le cadre du joueur recouvrait la mini-carte, et les derniers boutons du menu sortaient de l'écran. Le cadre du joueur et la mini-carte prennent maintenant la taille compacte de l'affichage tactile ; le cadre de la cible, qui commençait hors de l'écran, passe sous celui du joueur ; les notifications passent dessous ; les boutons du menu se partagent la largeur de la barre.
- **Éditeur** — les titres des menus (Fichier, Édition…) défilaient sur une seule ligne et l'un d'eux était coupé sous le nom de la carte ; ils passent maintenant sur deux lignes. Dans les conditions d'une page d'évènement, « Étape ≥ » et « ≥ » restent sur la même ligne que leur champ, qui rétrécit avec la fenêtre au lieu d'en sortir.
- **Sections repliées de l'éditeur** — sur un téléphone, les réglages d'une page d'évènement (conditions, apparence, options, déplacement) sont repliés sous un titre jaune qui ressemblait à un simple intitulé : on ne voyait pas qu'il fallait toucher dessus pour afficher les conditions. Ce titre, comme celui des feuilles d'images d'un tileset, a maintenant l'aspect des boutons de l'éditeur, avec une flèche qui tourne à l'ouverture et un repère « Afficher » / « Masquer ». Deux nouvelles clés (2 394 clés).
- **Bascule PC / mobile en direct dans l'éditeur** — en passant d'un affichage PC à mobile (ou inversement), la légende en bas de l'éditeur de carte (ex. « double-clic » / « appui long » en mode Évènements), l'outil main, le tiroir mobile et le repli des réglages de page dans l'éditeur d'évènements ne se mettaient pas à jour sans recharger la page (`F5`). L'éditeur écoute maintenant les changements de fenêtre et de pointeur en temps réel et nettoie ses écouteurs à la fermeture.
- **Après une expulsion** — le lien « Retour à la sélection des personnages » ne réagissait ni au clic ni à la touche Entrée. Le clavier du jeu, resté à l'écoute après la fin de la partie, bloquait Entrée ; et le lien, coupé sur deux lignes, laissait entre elles un vide où tombait un clic visant son milieu.

<sub>📁 `client/styles/game.css` · `client/styles/editor.css` · `client/editor/editor.ts` · `client/editor/event-editor.ts` · `client/editor/tileset-editor.ts` · `client/editor/dialogs.ts` · `client/engine/input.ts` · `client/game.ts` · `locales/*.json`</sub>

#### 🧪 Tests

- `12` tests de régression : un par anomalie trouvée dans le navigateur, deux pour la marche des autres joueurs (rythme réel du serveur, téléportation, demi-tour, retard), un pour les sections repliées de l'éditeur et un pour la bascule PC / mobile en direct dans l'éditeur. Suite portée à **371** tests.

<sub>📁 `tests/qa-campaign-fixes.test.ts` · `tests/fixes.test.ts`</sub>

</details>

<a id="fr-lot-4"></a>

<details>
<summary><b>🩹 Lot 4 — Corrections après la relecture complète du code</b> &nbsp;<sub>27/11/2026 · 🔴 1 <code>P1</code> + 🟠 3 <code>P2</code> · 359 tests</sub></summary>

<br />

> Lecture de chacun des 386 fichiers du dépôt, puis correction des points relevés. Aucune faille de sécurité urgente trouvée.

#### 🧩 Évènements

- **Plus de duplication d'objets à la déconnexion (`P1`)** — un joueur qui se déconnecte, ou ouvre un autre onglet, en plein évènement n'en garde plus la moitié. La suite est jouée sans lui : messages considérés comme lus, question annulée, effets d'écran et sons sautés. Elle s'arrête à la première commande qui demande sa présence (téléportation, boutique, combat, PV, expérience, quêtes…). Un coffre écrit « donner l'objet → message → interrupteur local » ne se rouvre donc plus, et le nouvel onglet reprend la progression en cours.
- **Question sans réponse (`P2`)** — après 30 minutes sans réponse, ou à la déconnexion, une question est annulée (ou l'évènement s'arrête si elle ne peut pas l'être) : elle n'est plus validée sur son premier choix. Une saisie de nombre sans réponse n'est plus enregistrée comme `0`.
- **Attente des réponses (`P2`)** — le minuteur de 30 minutes est effacé dès la réponse ou la déconnexion : il ne retient plus la connexion fermée en mémoire.

<sub>📁 `server/events/interpreter.ts` · `server/game/events.ts` · `server/game/world.ts`</sub>

#### 🛡️ Guildes

- **Rangs par défaut traduits (`P2`)** — une nouvelle guilde reçoit ses rangs dans la langue du contenu du serveur (*Leader, Officer, Member, Recruit* en anglais) au lieu de rangs toujours en français. Les guildes existantes gardent les leurs.

<sub>📁 `shared/guild.ts` · `server/db/guilds.ts` · `server/game/guild.ts`</sub>

#### 📚 Documentation, démo & version

- **Commandes staff** — le README indique que `/ban` et `/unban` sont ouverts aux modérateurs (7 jours au plus, jamais définitif) ; nombre de tests mis à jour (`359`).
- **Migrations** — règle écrite en tête de `001_init.sql` et de `migrate.ts` : un seul fichier de migration, modifié sur place, jusqu'à la 1.0 finale.
- **Démo** — `demo/data/Map001.json` régénéré (3 tuiles avaient changé de place depuis).
- **Tests** — le fichier de tests de la contre-expertise est renommé `tests/second-opinion-fixes.test.ts`.
- **Version** — `1.0.0-beta.2`.

<sub>📁 `README.md` · `server/db/migrate.ts` · `server/db/migrations/001_init.sql` · `demo/data/Map001.json` · `package.json` · `package-lock.json`</sub>

#### 🧪 Tests

- `5` tests de régression : rangs de guilde selon la langue, joueur qui part pendant un message (interpréteur et vrai serveur), question restée sans réponse (interpréteur et vrai serveur). Suite portée à **359** tests.

<sub>📁 `tests/events.test.ts` · `tests/guild.test.ts` · `tests/audit.test.ts` · `tests/ux-additions.test.ts`</sub>

</details>

<a id="fr-lot-3"></a>

<details>
<summary><b>🔍 Lot 3 — Test complet sur une installation neuve</b> &nbsp;<sub>26/11/2026 · 3 anomalies mineures · 6 dépendances à jour · 354 tests</sub></summary>

<br />

> Parcours complet sur une installation neuve, côté éditeur puis côté joueur : nouveau village, portails aller-retour, 2 monstres, 4 PNJ, quête en 3 étapes, redémarrage du serveur et bascule FR/EN. Aucun bug bloquant ; 3 anomalies mineures corrigées.

#### 🗺️ Éditeur d'évènements

- **Ordre d'insertion** — des commandes insérées l'une après l'autre gardent l'ordre choisi : la sélection reste sur la ligne suivante, comme après un collage. Une boutique ne passe plus avant le message d'accueil qui la précède.
- **Aide de la commande Boutique** — la note de développement « la fenêtre de boutique arrive avec l'étape Boutiques » laisse place à une vraie aide ; clé `ev.later_shop` renommée `ev.shop_help`.

<sub>📁 `client/editor/event-editor.ts` · `client/editor/command-specs.ts` · `locales/*.json`</sub>

#### 🌐 Traductions

- **Changement de langue en jeu** — une fenêtre fermée au moment du changement (sac, équipement…) reprend ses textes fixes dans la nouvelle langue à son ouverture : sa croix affiche « Close » et non plus « Fermer ».
- **README** — nombre de clés de traduction mis à jour (`2 391`).

<sub>📁 `client/ui/windows.ts` · `README.md`</sub>

#### 📦 Dépendances

- **Temps réel** — `engine.io` `6.6.11` → `6.6.13`, `socket.io-adapter` `2.5.8` → `2.5.9`, `ws` `8.21.3` → `8.23.0` *(`engine.io-client` garde sa propre copie de `ws` `8.21.3`)*.
- **Divers** — `object-inspect` `1.13.4` → `1.14.0`.
- **Typages (développement)** — `@types/node` `26.6.6` → `26.6.11`, `@types/body-parser` `1.19.6` → `2.2.0`.

<sub>📁 `package.json` · `package-lock.json`</sub>

</details>

<a id="fr-lot-2"></a>

<details>
<summary><b>🛠️ Lot 2 — Deuxième avis sur l'audit du code</b> &nbsp;<sub>25/11/2026 · 🔴 1 <code>P1</code> · 12 tests ajoutés</sub></summary>

<br />

> Correction de l'unique `P1` restant et des `P2` validés par la contre-expertise.

#### 🔌 Connexion & robustesse du serveur

- **Plus d'arrêt du serveur à la connexion (`P1`)** — une écriture SQLite refusée pendant l'entrée d'un joueur ne coupe plus que son socket.
- **Handshake** — une erreur dans `io.use` est renvoyée au client (`error.http.server`) au lieu de le laisser attendre.
- **Déconnexion** — le joueur quitte le monde avant l'écriture du journal de connexion.
- **Reconnexions en boucle** — plafond par compte et par IP (`SOCKET_CONNECTIONS_PER_MIN`).
- **Sauvegardes** — `leave()` nettoie la mémoire même si la sauvegarde échoue, `kickAccount()` déconnecte toujours, `savedAt` n'avance qu'après une écriture réussie et l'arrêt peut être demandé deux fois sans effet.

<sub>📁 `server/net/socket.ts` · `server/game/world.ts` · `server/context.ts` · `server/config.ts`</sub>

#### 🔐 Administration, comptes & e-mails

- **Entre administrateurs** — seul le propriétaire change le rôle ou le mot de passe d'un autre admin ; toute réinitialisation est confirmée par le mot de passe de l'appelant.
- **Changement d'e-mail** — l'ancienne adresse est prévenue et les autres sessions sont fermées.
- **Confirmation d'adresse** — lien envoyé à l'inscription et à chaque changement *(avec `SMTP_URL`)*, statut affiché sur le compte et dans le panneau ; purement indicative.
- **Anti-spam** — `5` e-mails de réinitialisation par jour et par compte.
- **bcrypt** — file d'attente bornée (`503` quand elle est pleine) pour garder des threads libres.
- **API** — journal `progress` limité aux champs appliqués, identifiants de `DELETE /db` bornés à `1..9999`, `baseVersion` obligatoire pour enregistrer une carte, réponses `404` en JSON sous `/api/`.
- **Configuration** — avertissement si `PUBLIC_URL` est défini sans `NODE_ENV=production`.

<sub>📁 `server/admin/*.ts` · `server/auth/*.ts` · `server/db/accounts.ts` · `server/app.ts` · `views/account.ejs` · `client/pages/admin.ts`</sub>

#### 🛡️ Sécurité web & bac à sable

- **CSP** — plus de `'unsafe-inline'` : les couleurs des nuanciers passent par `data-swatch`.
- **Scripts d'évènements** — refusés sur un Node.js sans `--allow-net`, sauf `SANDBOX_WITHOUT_NETWORK_ISOLATION=1` ; `1000` évaluations en attente au plus.
- **Restauration & import** — la sauvegarde est écrite sur disque au fil de l'eau, et un seul import ou une seule restauration tourne à la fois.

<sub>📁 `server/http/security.ts` · `views/character-new.ejs` · `server/events/sandbox.ts` · `server/admin/heavy-jobs.ts`</sub>

#### 🎮 Gameplay & éditeur

- **PvP** — la protection d'arrivée vaut aussi contre les autres joueurs.
- **Déplacements** — plus de rafale de pas offerte après une téléportation ; `turn()` bloqué par `cannot_move`.
- **Cartes supprimées** — `evacuateMap` se replie sur le départ de la classe, puis déconnecte proprement.
- **Donjons** — délai `instanceLockMinutes` : changer de groupe ne remet plus le donjon à zéro.
- **Guildes & échanges** — plafond `guildMaxMembers` ; une réponse d'échange désigne le demandeur.
- **Interrupteurs globaux** — les rafraîchissements de tous les joueurs sont regroupés par tick.
- **Éditeur** — alerte avant d'enregistrer une carte dont des instances sont occupées.

<sub>📁 `server/game/*.ts` · `client/editor/editor.ts` · `shared/settings.ts`</sub>

#### 💬 Textes & noms

- Message du jour et noms de rangs de guilde nettoyés comme le chat.
- Alphabets arménien et cherokee ajoutés aux lettres trompeuses des noms.
- Codes `\P` et `\G` insensibles aux motifs `$&`.

<sub>📁 `server/game/guild.ts` · `server/game/social.ts` · `shared/names.ts` · `server/events/interpreter.ts`</sub>

#### ⚡ Performance

- **Moins de requêtes** — présence en guilde et des amis sans N+1 (`friendPresence`), index des membres en ligne et des noms.
- **Caches** — tags de guilde, stats des monstres, équipement, commandes de quête par page ; journal de quêtes reconstruit seulement s'il change.
- **Moins de copies** — réglages gelés lus sans copie (`peek`), itérations directes (`zoneMembers`, `gameData.values`), seuls les évènements mobiles parcourus.
- **Uploads** — écriture asynchrone, seule la ressource ajoutée est réindexée.

<sub>📁 `server/game/*.ts` · `server/db/*.ts` · `server/resources/*.ts`</sub>

#### 🧪 Typage & tests

- `noUncheckedIndexedAccess` activé sur tout le projet.
- `12` tests de régression dédiés, suite portée à **354** tests.
- Dernier `Tomas` ➔ `Thomas` corrigé dans les tests et `demo/data`.

<sub>📁 `tsconfig.json` · `tests/second-opinion-fixes.test.ts` · `tests/*.test.ts` · `demo/data/*.json`</sub>

</details>

<a id="fr-lot-1"></a>

<details>
<summary><b>🧱 Lot 1 — Sécurité, performances et confort</b> &nbsp;<sub>20/11/2026 · 🔴 2 <code>P1</code> + 🟠 22 <code>P2</code></sub></summary>

<br />

#### 🔒 Sécurité & durcissement

- **Restauration admin (`P1`)** — mot de passe vérifié et verrou pris **avant** de lire le fichier (`500 Mo` max) : aucune allocation sur une session volée.
- **Archives ZIP** — taille exacte vérifiée après décompression, plages `localOffset` chevauchantes rejetées.
- **SVG téléversés** — dimensions numériques obligatoires, échappements CSS décodés avant le filtrage `url()` / `@import`, `32` balises `<use>` au plus.
- **Bac à sable & monde** — identifiants d'interrupteurs et de variables bornés à `1..9999`, `Number.isSafeInteger` sur les opérations scriptées.
- **Verrous d'édition** — libérés dès un changement ou une réinitialisation de mot de passe ; le verrou de `PATCH /maps/:id/info` ne bloque que `name` et `parentId`.
- **Handshakes & i18n** — requêtes `Sec-Fetch-Site` intersites refusées même sans `Origin` ; garde `Object.hasOwn` dans `lookup()`.
- **Contre-expertise V2** — garde anti-cycle de `parentId`, `readZip` en deux passes, sandbox isolée (`64 KiB` d'IPC), cookie CSRF `__Host-` signé, CSP `connect-src 'self'`, `POST /lang/:locale` protégé, `intFromEnv` strict.

<sub>📁 `server/admin/*.ts` · `server/importers/zip.ts` · `server/resources/uploads.ts` · `server/events/sandbox.ts` · `server/http/*.ts` · `shared/i18n.ts`</sub>

#### ⚡ Performance & architecture

- **Restauration asynchrone (`P1`)** — `prepareRestore` passe par le Worker `inspectBackup` et `fs.promises.cp` : la boucle `20 Hz` n'est plus bloquée.
- **SQLite** — `11` index secondaires dans `001_init.sql`, cache de réglages sûr en transaction, annuaire des guildes sans N+1, recherche brute dans les cartes sans `JSON.parse`.
- **Cycle de vie client** — écouteurs, `requestAnimationFrame`, minuteur de repli et rappel de langue libérés par `destroy()`.
- **Outils & CI** — `field(req, name)` partagé, `boolFromEnv` strict pour `TRUST_PROXY`, placeholders et clés `t('...')` des vues vérifiés.

<sub>📁 `server/db/*.ts` · `server/restore.ts` · `client/game.ts` · `client/main.ts` · `scripts/i18n-check.ts`</sub>

#### 🌐 Serveur & réseau

- **Évènements & reconnexions** — garde `p.busy` dans `runCommon()`, état revérifié après `inn()`, progression enregistrée en `finally`, `characterId` vérifié à la reconnexion.
- **WebSocket & proxy** — repli `polling` réel (`tryAllTransports`), `X-Forwarded-Host` vide ou `:80` / `:443` toléré, journaux de diagnostic.
- **Comptes & tableau de bord** — `safeJsonParse` sur les colonnes JSON, suppression de compte atomique, mesure du CPU, noms aléatoires des sauvegardes temporaires.

<sub>📁 `server/game/events.ts` · `server/net/socket.ts` · `server/auth/*.ts` · `server/game/world.ts` · `client/main.ts`</sub>

#### 🎮 Gameplay, client & éditeur

- **IA des régions** — monstres confinés à leur région, aggro à `1` case des bordures, retour au départ au-delà de `2` cases.
- **Réactivité** — un clic sur la carte rend la main au clavier ; mémoire de `150 ms` pour l'action pressée juste avant la fin d'un pas.
- **Dialogues & tactile** — barres, chat et commandes tactiles masqués pendant un dialogue ; mode tactile suivi sans recharger la page.
- **Éditeur** — sélection et défilement mémorisés par onglet de palette ; boutons `+ Ajouter` fixes avec focus sur la ligne créée.
- **Correctifs V2 & démo** — `useItem` sous recharge globale, AoE dédoublonnée, `MAX_BOSS_ADDS = 24`, `emote()` et `/r` respectueux des sourdines, `bootToken` client, `12` tests de régression *(342 tests à cette date)*.

<sub>📁 `server/game/combat.ts` · `client/game.ts` · `client/engine/player-controller.ts` · `client/editor/*.ts` · `tests/hardening-v2.test.ts`</sub>

#### 📦 Dépendances & documentation

- **`nodemailer`** `10.5.0` → `10.6.0`, lockfile resynchronisé pour `npm ci`.
- **Guides d'installation** — démarrage local PC / Mac / Linux (archive `.zip` ou `git clone`) et guide VPS pas à pas (`nvm`, `pm2`, Nginx, Certbot, dépannage `WebSocket 400`).
- **Captures d'écran** — `28` captures *(14 PC `1920×1080`, 14 mobile `412×915`)* : connexion, personnages, jeu, base de données, éditeurs.
- **Présentation** — ligne **Mobile & Bilingue** clarifiée dans les tableaux de fonctionnalités.

<sub>📁 `package.json` · `README.md` · `docs/screenshots/`</sub>

</details>

<p align="right"><a href="#fr-top">⬆️ Haut de page</a></p>

---

<a id="fr-beta-1"></a>

## ✅ 1.0.0-beta.1 &nbsp;<sub>11/11/2026</sub>

> Première bêta de **Brindiwanko 1.0** : un moteur de MMORPG 2D pour navigateur avec un éditeur de monde en temps réel. Il tourne dans un seul processus Node.js (`>= 24`, `26 LTS` conseillé) avec une base SQLite, et il est livré avec un monde de démonstration jouable.

### ⭐ L'essentiel

| | Domaine | Capacités |
| :---: | :--- | :--- |
| 🗺️ | **Éditeur de cartes** | Palettes A à E, couches automatiques, autotiles, ombres, régions, passabilité manuelle, cartes en boucle, historique des versions, bouton *« Tester la carte »*. |
| 🧩 | **Évènements** | Multi-pages, conditions, déclencheurs, éditeur visuel de commandes, cinématiques (fondus, teintes, flashs, tremblements, images, météo, caméra, minuteurs). |
| 🎵 | **Audio** | Musiques et ambiances par carte, jingles de victoire, commandes audio (lecture, fondu, mémorisation, reprise). |
| 📜 | **Quêtes** | Étapes, objectifs (parler, vaincre, collecter, atteindre), récompenses, chapitres, marqueurs `!` et `?`. |
| ⚔️ | **Combat** | Temps réel sur la carte, compétences, altérations, éléments, critiques, IA des monstres, butins. |
| 🎒 | **Personnage** | Caractéristiques, points à répartir, inventaire en grille, équipement, marchands, auberges, banque. |
| 💬 | **Vie sociale** | Canaux publics, messages privés, amis, ignorés, échanges sécurisés, émoticônes. |
| 🛡️ | **Groupes & guildes** | Partage d'XP et d'or, rangs et permissions, coffre de guilde, journal, blason. |
| 🏰 | **Donjons & raids** | Instances par groupe, boss à phases, verrous hebdomadaires, butin aux dés. |
| 👑 | **Administration** | Tableau de bord en direct, sanctions, outils d'animation, journaux d'audit, sauvegardes et restauration. |
| 📱 | **Mobile** | Joystick tactile, boutons Action et Annuler, compétences en arc, plein écran, installation PWA. |
| 🌍 | **Bilingue** | Jeu, systèmes et éditeur entièrement en **français** et en **anglais**. |

### ⚠️ Avant de mettre à jour

- 🗄️ **Nouvelle base de données** : le schéma repart d'une seule migration (`001_init.sql`), qui remplace les `22` précédentes. Les bases et sauvegardes des versions `0.x` ne sont **pas compatibles** : repartez d'une base neuve.

### 🔎 Tout le détail

- **Restauration par fichier confirmée** — restaurer une sauvegarde envoyée depuis `/admin` redemande le mot de passe administrateur.

<p align="right"><a href="#fr-top">⬆️ Haut de page</a></p>

---

<div align="center">

📄 Sous licence **[Apache 2.0](LICENSE)** &nbsp;·&nbsp; Format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) &nbsp;·&nbsp; Numéros de version [SemVer](https://semver.org/lang/fr/) &nbsp;·&nbsp; [🇬🇧 English changelog](#en-top)

</div>

<br />

---

<br />

<a id="en-top"></a>

<div align="center">

<img src="assets/img/system/AppIcon-512.png" alt="Brindiwanko logo" width="110" />

# 📜 Changelog

#### What changes in Brindiwanko, from the newest release to the oldest

[![Version](https://img.shields.io/badge/version-1.0.0--rc.1-2563eb?style=for-the-badge)](package.json)
[![Tests](https://img.shields.io/badge/tests-410%20passed-15803d?style=for-the-badge&logo=node.js&logoColor=white)](tests/)
[![License](https://img.shields.io/badge/License-Apache_2.0-475569?style=for-the-badge)](LICENSE)

[🇫🇷 Version française](#fr-top) &nbsp;·&nbsp; **🇬🇧 English** &nbsp;·&nbsp; [📖 README](README.md#en-top)

</div>

> [!NOTE]
> **How to read this changelog**
> - Each release starts with **the highlights** in a few lines, then what to know **before upgrading**.
> - The **full detail**, with the files changed, is folded at the bottom of each release: click it to open it. The `P1` (urgent fix) and `P2` (important fix) marks come from the code audits.
> - Nothing goes unrecorded: every change, even a one-line one, is listed.

<div align="center">

| | Release | Date | In one sentence |
| :---: | :--- | :---: | :--- |
| 🚧 | [**Unreleased**](#en-unreleased) | — | Numbers typed on the keyboard, e-mails masked in the development log, `.env` files ignored by Git and `ws` vulnerability fixed. |
| ✅ | [**1.0.0-rc.1**](#en-rc-1) | 2026-12-06 | Configurable per-point stat gains, automatic point reset, and event engine & editor fixes. |
| ✅ | [**1.0.0-beta.2**](#en-beta-2) | 2026-11-29 | Safer and sturdier; events, guilds and phone layout fixed. |
| ✅ | [**1.0.0-beta.1**](#en-beta-1) | 2026-11-11 | First beta of the engine and its editor. |

<sub>✅ released · 🚧 in preparation</sub>

</div>

---

<a id="en-unreleased"></a>

## 🚧 Unreleased

- 🔢 **Numbers typed on the keyboard** ([#2](https://github.com/brindiwankorpg/Brindiwanko/issues/2)) — the `Input number` command accepts the digits of the keyboard and of the numpad (`Num Lock` on): they enter from the right, as on a calculator, and `Backspace` erases the last one. The arrows and the ▲/▼ buttons work as before.
- 🔒 **E-mails in the development log** ([#5](https://github.com/brindiwankorpg/Brindiwanko/issues/5)) — without `SMTP_URL` and outside production, the log only shows the masked address, the subject and whether there is a link. `MAIL_LOG_CONTENT=1` writes whole e-mails there again, to try "Forgotten password?" locally.
- 🙈 **`.env` files ignored by Git** ([#1](https://github.com/brindiwankorpg/Brindiwanko/issues/1)) — `.env` and `.env.*` (except `.env.example`), which may hold secrets.
- 📦 **Vulnerability fixed in a dependency** — `npm audit fix`: `engine.io-client` `6.6.8` → `6.6.9`, which no longer ships its own copy of `ws` `8.21.3` and shares the server's `8.23.0` ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), high severity: memory exhaustion). The game server was not affected: only the tests and the load test used that copy. `npm audit` reports nothing any more.
- 🧪 **Tests and documentation** — `3` regression tests, suite raised to **410** tests; test count and new setting added to the README.

### ⚠️ Before upgrading

- 🔑 To follow a "Forgotten password?" link locally without an SMTP server, now start the server with `MAIL_LOG_CONTENT=1`. Nothing changes in production or with `SMTP_URL`.

### 🆕 New setting

| Setting | Where | Default | Purpose |
| :--- | :--- | :---: | :--- |
| `MAIL_LOG_CONTENT` | Environment variable | — | `1`: writes whole e-mails in the log, in development without `SMTP_URL`. |

<sub>📁 `.gitignore` · `client/engine/input.ts` · `client/ui/message.ts` · `client/game.ts` · `server/mail.ts` · `server/config.ts` · `server/index.ts` · `server/admin/admin-routes.ts` · `package-lock.json` · `README.md` · `tests/rc1-issues.test.ts`</sub>

---

<a id="en-rc-1"></a>

## ✅ 1.0.0-rc.1 &nbsp;<sub>2026-12-06</sub>

> First Release Candidate of **Brindiwanko 1.0**: configurable per-point stat gains in System settings, automatic point reset, and fixes from the full event engine & editor browser campaign.

### ⭐ Highlights

- 📊 **Configurable stat point gains** — in **Database › System** (*Characters* panel), each stat now has its own bonus per distributed point (`statPointGains`, `0`–`9,999`, default `HP +10`, `MP +4`, others `+1`), and new databases now default to `4` points per level (`statPointsPerLevel`). Setting a stat to `0` disables putting points into it (controls hidden in the Status window and allocation refused by the server).
- 🔄 **Automatic stat point reset** — changing *Points per level* (`statPointsPerLevel`) or *Gain per distributed point* (`statPointGains`) in the System tab (or via JSON import) atomically resets every character's distributed points (online and offline), notifies online players and updates their character sheet and max HP/MP live so everyone can redistribute their points right away.
- 🧩 **Events: facing kept across page switches** — when an action dialogue switches an event to another page (via a self-switch, switch or variable), the new page's direction is preserved instead of being overwritten by the previous page's facing when the dialogue ends.
- 🗺️ **Event editor polish** — existing events on maps locked by another administrator can now be inspected read-only; inserting compound blocks (`If`, `Loop`, `Show choices`) places the cursor directly on the first inner empty slot; `Through (range)` stays synced on `Switches` and `Variables`; `Set respawn` hides destination cell fields in *Current player position* mode; `Show choices` cancel offers all 6 choices; `Change HP` summaries display `(K.O.)` when knockout is enabled; and condition/variable labels are now distinct (`Switch 1` / `Switch 2`, `Cell from variables`, `Position from variables`).
- 🛡️ **Security and robustness audit** — every finding raised on RC 1 was fixed (1 critical, 12 high, 17 medium, 11 low), listed in *Full detail*; 8 regression tests added (suite raised to **407** tests, **2,411** i18n keys) and a first GitHub Actions CI.

### ⚠️ Before upgrading

- 💾 **Database compatible** with beta 2: `statPointGains` is initialised automatically with the default values at startup.
- 🔌 Open game pages reload by themselves (the network protocol moves to `v7`).

### 🆕 New settings

| Setting | Where | Default | Purpose |
| :--- | :--- | :---: | :--- |
| `statPointGains` | System settings | `HP +10, MP +4, others +1` | Bonus added to each stat for 1 distributed point (`0` = disabled). |
| `statPointsPerLevel` | System settings | `4` *(was `3`)* | Stat points gained at each level (new databases). |

### 🔎 Full detail

- **Data, schema & protocol** — added `statPointGains` to `SystemSettings` / `DEFAULT_SETTINGS` / `SYSTEM_SETTING_KEYS`, optional `min`/`max` bounds on `params` schema fields, `statPointGains` in `SystemPayload` (`PROTOCOL_VERSION = 7`) and refreshed `demo/database.json`.
- **Server & persistence** — `playerStats()` reads `statPointGains` from settings; `CharacterSheet.allocate()` refuses 0-gain parameters; `ProgressionRepository.resetAllAllocated()` and `World.resetAllocatedPoints()` clear every character's distributed points in the System save transaction (only when `statPointsPerLevel` or `statPointGains` changed); `World.systemChanged()` also refreshes online character sheets and max HP/MP (`statsContentChanged()`).
- **Editor, client & locales** — *Gain per distributed point* grid added to **Database › System** (*Characters* panel), Status window wired live to `system.statPointGains` (preview, tooltips, `+X` controls hidden when `0`, reconnect synced via `applySystem()`), EN/FR keys added (`db.field.statPointGains`, `db.help.statPointGains`, `notify.points_reset`, updated `statPointsPerLevel` help).
- **Events (server engine)** — `EventRunner.run()` records `startPage = e.pageIndex` and only restores `prelock` in `finally` when `e.pageIndex === startPage`, preventing a page switch during an action dialogue from having its new facing overwritten (2026-12-06).
- **Event editor & locales** — `MapEditorApp.openEvent()` opens existing events read-only when the map is locked (`CommandListEditor` & `openEventEditor` read-only mode with `Close` button, clickable page tabs and `Copy` preserved); `insertedSelection()` places the cursor on the first inner empty `◆` slot after inserting `If`, `Loop` or `Show choices`; `syncRangeEnd()` keeps `Through (range)` aligned on `Switches` and `Variables` without inverted ranges; `ShowChoices` cancel covers all 6 choices; `SetRespawn` toggles destination `Map`/`X`/`Y`/`Pick` fields with its mode; `ChangeHp` appends `(K.O.)` in summaries when `allowDeath` is checked; 5 EN/FR keys added (`ev.field.switch_1`, `ev.field.switch_2`, `ev.field.cell_from_variables`, `ev.field.position_from_variables`, `ev.ko_short` — 2,407 keys total).
- **Dependencies & version** — updated `nodemailer` (`^10.6.1` → `^10.6.4`); bumped version to `1.0.0-rc.1`.
- **RC 1 audit — events, quests & sandbox** — quest, experience, level, equipment and respawn commands run even if the player disconnects mid-dialogue (no more duplicated gold in Lina's quest); the sandbox survives rejected `Promise`s and separates its prelude from user code; quest status and rewards are written atomically (`storeTogether`, `flush` without losing `dirty`); objective counters follow live edits; an event is aborted by an external transfer, a death or a map reload; `SetEventLocation`, `setExp`, `RouteCmd.Wait` and parallel/blocking routes hardened.
- **RC 1 audit — server security** — `isSafeSvg()` without ReDoS, rejecting `<meta>`, `<base>`, `<?xml-stylesheet`, foreign `xmlns`, `image-set()` and chained `<use>`; `backupSchemaProblem()` checks the schema shape before any query (`trusted_schema = OFF`, views and virtual tables refused) with worker time-outs; `POST /account/email` rate-limited and only warning confirmed addresses; `admin` promotion reserved to the owner with a password; audit logs kept after an account is deleted (`LEFT JOIN`); restore rollback even if opening the database fails; project imports deduplicated and capped; `*.map` and `preload.json` refused in production; `__Host-` cookies; e-mail confirmation by `POST`; backup download by `POST` + CSRF; prototype keys (`?notice=toString`) no longer cause a 500.
- **RC 1 audit — combat, economy & network** — area skills stopped by walls and map edges, evasion and critical capped, loot shares based on real damage only, dungeon lockout against another party, arrival protection for every hostile skill, no post-mortem healing from regeneration, invisibility removed on demotion and excluded from raids, shop prices read live; bag, personal and guild banks validated with safe integers, `IMMEDIATE` transactions and membership rechecked in SQL; guild directory cached; `partyRespond` / `guildRespond` bound to the inviter; mute respected for guild message of the day and ranks; packet limiter that really kicks sustained floods; per-address limit applied before the database; formulas rejecting invalid arities; out-of-range players and monsters sent without exact coordinates.
- **RC 1 audit — client, editor & admin panel** — `checkReferences()` ignores hidden fields; admin tool list filters refresh; `Game.destroy()` removes all its Socket.io listeners and stops audio, windows and timers; editor `Promise`s never left hanging by `Escape`; sequence guards on map loading, database tabs and logs; global settings editable without a targeted player; audio preview stopped on close; i18n preload limited to pages needing it; `user-scalable=no` removed; `maskable` PWA icon.
- **CI & documentation** — `.github/workflows/ci.yml` workflow (`typecheck`, `build`, `test`), whose `test` step sets `SANDBOX_WITHOUT_NETWORK_ISOLATION=1` (the throwaway runner lacks Node `--allow-net`, which otherwise makes the sandbox refuse event scripts and fail 8 tests); `nodemailer` listed as `^10.6.4`; 2,411 i18n keys (4 added: `account.confirm.title`, `account.confirm.submit`, `error.admin.mute_too_long`, `error.account.too_many_email_changes`).
- **Tests** — `8` regression tests added in `tests/rc1-audit-fixes.test.ts` and several existing tests adjusted to the new security contracts. Suite raised to **407** tests.

<sub>📁 `shared/character.ts` · `shared/settings.ts` · `shared/database-schema.ts` · `shared/protocol.ts` · `server/game/stats.ts` · `server/game/character-sheet.ts` · `server/game/world.ts` · `server/game/events.ts` · `server/db/progression.ts` · `server/admin/database-routes.ts` · `client/editor/database-editor.ts` · `client/editor/editor.ts` · `client/editor/event-editor.ts` · `client/editor/command-specs.ts` · `client/game.ts` · `client/ui/character.ts` · `locales/*.json` · `demo/database.json` · `package.json` · `package-lock.json` · `SECURITY.md` · `tests/database.test.ts` · `tests/debug-room-fixes.test.ts`</sub>

<p align="right"><a href="#en-top">⬆️ Back to top</a></p>

---

<a id="en-beta-2"></a>

## ✅ 1.0.0-beta.2 &nbsp;<sub>2026-11-29</sub>

> Second beta of **Brindiwanko 1.0**: safer, sturdier, with fixed events and guilds, a better phone layout and complete install guides.

### ⭐ Highlights

- 🧩 **Events** — a player who disconnects in the middle of an event can no longer duplicate items, and a question left unanswered is cancelled instead of taking its first choice.
- 🔄 **Everything live** — added files, the System tab and edited quests and items reach connected players without reloading the page.
- 🚶 **Multiplayer and combat** — other players and monsters move smoothly; no more fake damage when arriving on a map, and missed hits are translated.
- 📱 **Phones** — nothing overlaps any more in the game, the editor and the website pages; the editor switches live between the desktop and mobile layouts.
- 🛡️ **Guilds** — ranks in the server's language, adjustable largest size, and the founding window laid out again.
- 🎮 **Game and editor** — monsters stay in their area, more responsive controls, interface hidden during dialogues, dungeons no longer reset when you change party, "Try in game" repaired, complete language switching.
- 🔐 **Stronger security** — uploaded files (ZIP, SVG) checked more closely, event scripts better isolated, password asked again for sensitive actions between administrators, e-mail address confirmation.
- ⚡ **A sturdier and faster server** — a database error while a player arrives no longer stops the server, reconnect loops are slowed down, a restore no longer freezes the game, and the database is queried less.
- 🩹 **Display** — dialog boxes, character sheet, loot roll, resource manager and administration panel fixed.
- 📚 **Documentation** — step-by-step install guides (PC, Mac, Linux and online server) and 28 screenshots. Dependencies updated.

### 🐞 The 20 bugs fixed on 2026-11-29

Found during the "creator then player" run, phone screens included. Each one is detailed in [Batch 6](#en-batch-6).

| No. | Area | Fixed bug |
| :---: | :--- | :--- |
| 1 | Website pages | Switching language after a refused form led to a missing page (404). |
| 2 | Resources | After an upload, the folder of the file was named by its technical identifier ("se"). |
| 3 | Resources | The file list showed "?×?" before every sound. |
| 4 | Map editor | Map properties: the name of the chosen music and ambience was cut off. |
| 5 | Database | The System tab and the Terms were not sent to players already connected. |
| 6 | Game | The "Report" and "Discard" boxes and announcements showed unstyled, in a corner. |
| 7 | Administration | The owner of an instance was shown as an internal key ("p2"). |
| 8 | Raids | The loot roll window stayed open after the roll was over. |
| 9 | Game | Character sheet: the "+" buttons of the right column were hidden. |
| 10 | Database | Edited quests and items were not sent to connected players. |
| 11 | Character creation | The highlighted hairstyle thumbnail was not the character's. |
| 12 | Administration | The panel said "1 lines" and "1 minutes". |
| 13 | Website pages | Touch or narrow screen: the label of link buttons stayed stuck to the top. |
| 14 | Website pages | Phone: the graphics page overflowed (620 px on a 390 px screen). |
| 15 | Game | Guild window: the founding form and the ranks showed unstyled. |
| 16 | Editor on phones | Resource names were cut off ("!Objec…"). |
| 17 | Editor on phones | Resource folders had lost their opening arrow. |
| 18 | Editor on phones | An "Entries" button stayed on tabs without a list. |
| 19 | Editor on phones | In landscape, the list of entries covered the database form. |
| 20 | Website pages | In landscape, the language selector covered "Log out". |

### ⚠️ Before upgrading

- 🗄️ **Recreate the database**: a database created with beta 1 does not work with beta 2, and its backups can no longer be restored. Until the final 1.0, a new beta may still require a fresh database.
- 💾 **Already running the beta 2 of 2026-11-27**: the database stays compatible.
- 🔌 Open game pages reload by themselves (the network protocol moves to `v6`).
- 🔑 To reset an account's password from the administration panel, the administrator must type their own password.

### 🆕 New settings

| Setting | Where | Default | Purpose |
| :--- | :--- | :---: | :--- |
| `SOCKET_CONNECTIONS_PER_MIN` | Environment variable | `12` *(prod)* | Game connections per account per minute, three times as many per IP. |
| `SANDBOX_WITHOUT_NETWORK_ISOLATION` | Environment variable | — | `1`: run scripts even on a Node.js without `--allow-net`. |
| `UV_THREADPOOL_SIZE` | Environment variable | `4` | Node.js threads; `8` advised on a public server. |
| `guildMaxMembers` | System settings | `100` | Largest guild size. |
| `instanceLockMinutes` | System settings | `5` | Wait before reopening a copy of the same dungeon. |

### 🔎 Full detail

Beta 2 was prepared in 6 batches of fixes, newest first. Batches 5 and 6 come from two test campaigns in a real browser: the first one (42 steps, finished on 2026-11-28), then a full "creator then player" run on a new database (2026-11-29). Click a batch to open it.

<a id="en-batch-6"></a>

<details>
<summary><b>🛠️ Batch 6 — Full "creator then player" run</b> &nbsp;<sub>2026-11-29 · 20 issues fixed · 393 tests</sub></summary>

<br />

> A small game world built from start to finish on a new database, with two accounts in the browser.

#### 🌐 Website pages

- **Language selector after a refused form** — after a refused character deletion, password change or e-mail change, switching language showed "This page does not exist" (404): the page was shown at an address that only accepts the form submission. The selector now comes back to the character list or to "My account"; after an expired form, to the home page. During a password reset, the link received by e-mail is no longer lost.

<sub>📁 `server/game/character-routes.ts` · `server/auth/account-routes.ts` · `server/http/csrf.ts`</sub>

#### 📁 Resources

- **Folder of an uploaded file** — the line shown after an upload named the folder by its technical identifier ("carillon → se") instead of its name ("carillon → Sound effects").
- **Size of sounds** — the file list showed "?×?" before every sound, which has no size in pixels.

<sub>📁 `client/editor/resources-dialog.ts`</sub>

#### 🗺️ Map editor

- **Sound lists too narrow** — in the map properties, the "Listen" button stayed beside the "Music" or "Ambience" list, squeezed to a few letters. It now goes under the list when room is short.

<sub>📁 `client/styles/editor.css`</sub>

#### ⚙️ Game settings

- **System tab sent live** — after the System tab or the Terms were saved (or imported), the players already connected kept the old currency, names (HP, MP, level, XP, parameters), bag size, selling rate and guild cost until they reloaded their page. The server now sends them (new `systemUpdate` event, network protocol `v6`), and their open windows update without losing the choice in progress.

<sub>📁 `shared/protocol.ts` · `server/game/world.ts` · `client/game.ts` · `client/ui/windows.ts` · `client/ui/character.ts` · `client/ui/commerce.ts` · `client/ui/skills.ts`</sub>

#### 💬 Dialogs

- **Unstyled game dialogs** — for a player who had never opened the editor, the "Report" and "Discard" boxes or a staff announcement showed in the top left corner, without a dimmed backdrop: one could keep clicking behind them. Their layout now lives in the game style sheet.

<sub>📁 `client/styles/game.css`</sub>

#### 🛠️ Administration

- **Owner of an instance** — the dashboard showed an internal key ("p2"). It now says "…’s party", the name of the character alone, "Disbanded party" or "Deleted character" (3 new keys, 2,397 keys).

<sub>📁 `server/admin/admin-routes.ts` · `server/game/party.ts` · `client/pages/admin.ts` · `locales/*.json`</sub>

#### 🎲 Raids

- **Roll window left open** — after the 20 seconds, the chat announced the result but the "Raid loot" window stayed on screen, and its answers did nothing. It now closes when the roll ends, without answering in the player's place, and the waiting question shows.

<sub>📁 `client/ui/social.ts`</sub>

#### 📊 Character sheet

- **Buttons out of the window** — as soon as points were left to spend, the two columns of the sheet were wider than the window: on a computer, the "+" buttons of max MP, defense, magic defense and luck were hidden behind a horizontal scroll bar. The window is wider.

<sub>📁 `client/styles/game.css`</sub>

#### 📜 Database

- **Quests and items sent live** — after a save, an import or a deletion in the database, the quest journal, bag, bank and guild bank of a connected player kept the old names, descriptions, prices and rewards (even after changing map). The server now sends them again.

<sub>📁 `server/game/world.ts` · `server/admin/database-routes.ts`</sub>

#### 💇 Character creation

- **Hairstyle thumbnail one step behind** — on opening the page and at each change of class, the highlighted thumbnail showed the previous hairstyle ("Short" highlighted while the list said "Spiky"). The thumbnails are now drawn after the class's look.

<sub>📁 `client/pages/character-new.ts`</sub>

#### 📱 Phones and administration

- **Link buttons** — on a touch or narrow screen, the label of a link drawn as a button ("Back to characters", shortcuts of the graphics page) stayed stuck to the top. It is centred.
- **Graphics page** — the animated sheets of the bosses widened the whole page (620 px on a 390 px screen); they now scroll inside their card.
- **Singular** — the panel said "1 lines" and "1 minutes" (2 new keys, 2,399 keys).

<sub>📁 `client/styles/site.css` · `client/i18n.ts` · `client/pages/admin.ts` · `locales/*.json`</sub>

#### 🛡️ Guild

- **Unstyled founding form and ranks** — for a player who had never opened the editor, the names of the founding form touched their field ("Shape[Shield]") and, in the ranks, the name of a permission was not aligned with its box. Their layout now lives in the game style sheet.

<sub>📁 `client/styles/game.css`</sub>

#### 🗂️ Editor on phones

- **Resource names cut** — the resource manager cut names down to a few letters ("!Objec…" for three different sheets). The size and format now go under the name.
- **Folders without an arrow** — on a touch screen, nothing said that resource folders open. They have their arrow again.
- **Stray "Entries" button** — the System, Terms and Switches tabs of the database kept the list button, with the name of an entry of the previous tab. It is gone there.
- **Database held sideways** — on a phone in landscape, the list of entries was drawn over the form. Both now follow each other in one scrolling column.

<sub>📁 `client/styles/editor.css` · `client/editor/database-editor.ts`</sub>

#### 🌐 Site pages

- **"Log out" under the language selector** — between 561 and about 700 px wide (a phone held sideways), the account bar ran under the language selector. It now has its own row up to 760 px.

<sub>📁 `client/styles/site.css`</sub>

#### 🧪 Tests

- `22` regression tests. Suite raised to **393** tests.

<sub>📁 `tests/creator-campaign-fixes.test.ts`</sub>

</details>

<a id="en-batch-5"></a>

<details>
<summary><b>🧭 Batch 5 — Browser test campaign</b> &nbsp;<sub>2026-11-28 · 12 issues fixed · 371 tests</sub></summary>

<br />

> Beta 2 played in a real browser with two accounts, an administrator and a player: accounts, maps, events, quests, economy, combat, social features, guilds, database, administration and a phone screen (390 × 844). No blocking bug; 8 issues fixed. Three faults seen by the author (the walk in multiplayer, the folded settings of an event page, live desktop/mobile switching in the editor) and a text left in English are fixed in the same batch.

#### 🗺️ Editor & resources

- **Files added during play** — an image, sound or music added, replaced or deleted in the editor now reaches the players already connected, without reloading the page: an event can use it right away.
- **"Try in game"** — the monster called by this button of the database left at once: the editor, still open, protects the character, so the monster gave up and left the map. It now waits next to the character and attacks as soon as the editor is closed; the message shown says so.
- **Numbered lists of the System tab** — the boxes of "Skill types" had a raw translation key (`db.field.skillTypes`) as the name read by screen readers. Each box now bears the title of its list, such as "Skill types 0".

<sub>📁 `shared/protocol.ts` · `server/db/resources.ts` · `server/game/world.ts` · `client/game.ts` · `server/game/combat.ts` · `client/editor/database-editor.ts` · `locales/*.json`</sub>

#### 🚶 Movement

- **Smooth other players and monsters** — the server sends positions 20 times a second while a step lasts 266 ms: they arrived at uneven times, and each new position put the character at the end of its step at once (a jump) or left it waiting (a stop). The steps received are now queued and chained, starting about 0.1 s late to absorb these gaps. A delay that builds up is caught up by walking faster; more than 4 steps behind, the character is moved straight to its position.

<sub>📁 `client/engine/character.ts` · `client/engine/scene.ts`</sub>

#### ⚔️ Combat & interface

- **Arrival protection** — a player who just arrived cannot be hurt for a few seconds: the blows they take now show "Miss" instead of fake damage numbers, and apply no state.
- **Target** — the empty HP gauge no longer shows under the name of another targeted player.
- **Missed hits translated** — the word shown above a character for a missed hit was written in English in every language; it now follows the player's language (« Raté » in French, "Miss" in English). New key `combat.miss` (2,392 keys).

<sub>📁 `server/game/combat.ts` · `client/styles/game.css` · `client/engine/scene.ts` · `client/game.ts` · `locales/*.json` · `README.md`</sub>

#### 📱 Phone screen

- **Game without touch controls** — on a narrow screen (under 500 px) without the touch controls (a small window, or touch controls turned off), the player frame covered the minimap, and the last menu buttons went off the screen. The player frame and the minimap now take the compact size of the touch layout; the target frame, which started off the screen, goes under the player frame; notifications go below; the menu buttons share the width of the bar.
- **Editor** — the menu titles (File, Edit…) scrolled on a single line and one of them was cut under the map name; they now wrap on two lines. In the conditions of an event page, "Step ≥" and "≥" stay on the same line as their field, which shrinks with the window instead of leaving it.
- **Folded sections of the editor** — on a phone, the settings of an event page (conditions, appearance, options, movement) are folded under a yellow title that looked like a mere heading: nothing told that a tap shows the conditions. That title, like the one of the image sheets of a tileset, now looks like the editor buttons, with an arrow that turns when it opens and a "Show" / "Hide" label. Two new keys (2,394 keys).
- **Live desktop / mobile switch in the editor** — switching between desktop and mobile layouts left the bottom mode legend (e.g. "double-click" / "long press" in Events mode), hand tool, mobile drawer and folded event-page settings stale until a page reload (`F5`). The editor now tracks viewport and pointer changes live and cleans up its listeners on close.
- **After a kick** — the "Back to character selection" link reacted neither to a click nor to the Enter key. The game's keyboard handling, still listening after the game was over, blocked Enter; and the link, wrapped on two lines, left a gap between them where a click aimed at its middle landed.

<sub>📁 `client/styles/game.css` · `client/styles/editor.css` · `client/editor/editor.ts` · `client/editor/event-editor.ts` · `client/editor/tileset-editor.ts` · `client/editor/dialogs.ts` · `client/engine/input.ts` · `client/game.ts` · `locales/*.json`</sub>

#### 🧪 Tests

- `12` regression tests: one per issue found in the browser, two for the walk of other players (real server pace, teleport, turning, falling behind), one for the folded sections of the editor and one for live desktop / mobile switching in the editor. Suite raised to **371** tests.

<sub>📁 `tests/qa-campaign-fixes.test.ts` · `tests/fixes.test.ts`</sub>

</details>

<a id="en-batch-4"></a>

<details>
<summary><b>🩹 Batch 4 — Fixes after a full read of the code</b> &nbsp;<sub>2026-11-27 · 🔴 1 <code>P1</code> + 🟠 3 <code>P2</code> · 359 tests</sub></summary>

<br />

> Every one of the 386 files of the repository was read, then the issues found were fixed. No urgent security flaw was found.

#### 🧩 Events

- **No more item duplication on disconnection (`P1`)** — a player who disconnects, or opens another tab, in the middle of an event no longer keeps half of it. The rest is played without them: messages count as read, a question is cancelled, screen effects and sounds are skipped. It stops at the first command that needs the player there (transfer, shop, battle, HP, experience, quests…). A chest written as "give the item → message → self switch" can therefore no longer be opened twice, and the new tab goes on from the current progress.
- **Unanswered questions (`P2`)** — after 30 minutes without an answer, or on disconnection, a question is cancelled (or the event stops if it cannot be): it is no longer answered with its first choice. An unanswered number input is no longer stored as `0`.
- **Waiting for answers (`P2`)** — the 30-minute timer is cleared as soon as the answer or the disconnection comes: it no longer keeps the closed connection in memory.

<sub>📁 `server/events/interpreter.ts` · `server/game/events.ts` · `server/game/world.ts`</sub>

#### 🛡️ Guilds

- **Translated default ranks (`P2`)** — a new guild gets its ranks in the language of the server content (*Chef, Officier, Membre, Recrue* in French) instead of always French ones. Existing guilds keep theirs.

<sub>📁 `shared/guild.ts` · `server/db/guilds.ts` · `server/game/guild.ts`</sub>

#### 📚 Documentation, demo & version

- **Staff commands** — the README now says `/ban` and `/unban` are open to moderators (7 days at most, never permanent); test count updated (`359`).
- **Migrations** — rule written at the top of `001_init.sql` and `migrate.ts`: a single migration file, edited in place, until the final 1.0.
- **Demo** — `demo/data/Map001.json` regenerated (3 tiles had moved since).
- **Tests** — the test file of the second opinion is renamed `tests/second-opinion-fixes.test.ts`.
- **Version** — `1.0.0-beta.2`.

<sub>📁 `README.md` · `server/db/migrate.ts` · `server/db/migrations/001_init.sql` · `demo/data/Map001.json` · `package.json` · `package-lock.json`</sub>

#### 🧪 Tests

- `5` regression tests: guild ranks by language, a player leaving during a message (interpreter and real server), an unanswered question (interpreter and real server). Suite raised to **359** tests.

<sub>📁 `tests/events.test.ts` · `tests/guild.test.ts` · `tests/audit.test.ts` · `tests/ux-additions.test.ts`</sub>

</details>

<a id="en-batch-3"></a>

<details>
<summary><b>🔍 Batch 3 — Full test on a fresh install</b> &nbsp;<sub>2026-11-26 · 3 minor issues · 6 dependencies updated · 354 tests</sub></summary>

<br />

> Full run on a fresh install, first in the editor then as a player: new village, two-way portals, 2 monsters, 4 NPCs, a 3-step quest, a server restart and FR/EN switching. No blocking bug; 3 minor issues fixed.

#### 🗺️ Event editor

- **Insertion order** — commands inserted one after the other keep the order they were chosen in: the selection stays on the next row, as after a paste. A shop no longer ends up before the greeting that should open it.
- **Shop command help** — the development note "the shop window comes with the Shops step" gives way to real help; key `ev.later_shop` renamed `ev.shop_help`.

<sub>📁 `client/editor/event-editor.ts` · `client/editor/command-specs.ts` · `locales/*.json`</sub>

#### 🌐 Translations

- **Changing language in game** — a window closed at the time of the change (bag, equipment…) gets its fixed texts in the new language when it opens: its close button reads "Close" instead of "Fermer".
- **README** — translation key count updated (`2,391`).

<sub>📁 `client/ui/windows.ts` · `README.md`</sub>

#### 📦 Dependencies

- **Real time** — `engine.io` `6.6.11` → `6.6.13`, `socket.io-adapter` `2.5.8` → `2.5.9`, `ws` `8.21.3` → `8.23.0` *(`engine.io-client` keeps its own copy of `ws` `8.21.3`)*.
- **Misc** — `object-inspect` `1.13.4` → `1.14.0`.
- **Typings (development)** — `@types/node` `26.6.6` → `26.6.11`, `@types/body-parser` `1.19.6` → `2.2.0`.

<sub>📁 `package.json` · `package-lock.json`</sub>

</details>

<a id="en-batch-2"></a>

<details>
<summary><b>🛠️ Batch 2 — Second opinion on the code audit</b> &nbsp;<sub>2026-11-25 · 🔴 1 <code>P1</code> · 12 tests added</sub></summary>

<br />

> Fixes the only remaining `P1` and the `P2` items confirmed by the second opinion.

#### 🔌 Connection & server resilience

- **No more server stop on connection (`P1`)** — a refused SQLite write while a player enters now closes only that player's socket.
- **Handshake** — an error in `io.use` reaches the client (`error.http.server`) instead of leaving it waiting.
- **Disconnection** — the player leaves the world before the connection log is written.
- **Reconnect loops** — per-account and per-IP cap (`SOCKET_CONNECTIONS_PER_MIN`).
- **Saves** — `leave()` cleans memory even when the save fails, `kickAccount()` always disconnects, `savedAt` only moves after a successful write, and shutdown can safely run twice.

<sub>📁 `server/net/socket.ts` · `server/game/world.ts` · `server/context.ts` · `server/config.ts`</sub>

#### 🔐 Administration, accounts & e-mails

- **Between administrators** — only the owner changes another admin's role or password; every reset is confirmed with the caller's password.
- **E-mail change** — the old address is notified and the other sessions are closed.
- **Address confirmation** — link sent at registration and after each change *(with `SMTP_URL`)*, status shown on the account page and in the panel; informational only.
- **Anti-spam** — `5` password reset e-mails per account per day.
- **bcrypt** — bounded queue (`503` when full) so threads stay free.
- **API** — `progress` log limited to applied fields, `DELETE /db` ids bounded to `1..9999`, `baseVersion` required to save a map, JSON `404` under `/api/`.
- **Configuration** — warning when `PUBLIC_URL` is set without `NODE_ENV=production`.

<sub>📁 `server/admin/*.ts` · `server/auth/*.ts` · `server/db/accounts.ts` · `server/app.ts` · `views/account.ejs` · `client/pages/admin.ts`</sub>

#### 🛡️ Web security & sandbox

- **CSP** — no more `'unsafe-inline'`: swatch colours go through `data-swatch`.
- **Event scripts** — refused on a Node.js without `--allow-net` unless `SANDBOX_WITHOUT_NETWORK_ISOLATION=1`; at most `1000` pending evaluations.
- **Restore & import** — backups are streamed to disk, and only one import or restore runs at a time.

<sub>📁 `server/http/security.ts` · `views/character-new.ejs` · `server/events/sandbox.ts` · `server/admin/heavy-jobs.ts`</sub>

#### 🎮 Gameplay & editor

- **PvP** — arrival protection also applies against other players.
- **Movement** — no step burst after a teleport; `turn()` blocked by `cannot_move`.
- **Deleted maps** — `evacuateMap` falls back to the class start, then disconnects cleanly.
- **Dungeons** — `instanceLockMinutes` delay: changing party no longer resets the dungeon.
- **Guilds & trades** — `guildMaxMembers` cap; a trade answer names the requester.
- **Global switches** — everyone's refresh is batched per tick.
- **Editor** — warning before saving a map with occupied instances.

<sub>📁 `server/game/*.ts` · `client/editor/editor.ts` · `shared/settings.ts`</sub>

#### 💬 Texts & names

- Guild message of the day and rank names cleaned like the chat.
- Armenian and Cherokee added to the look-alike letters of names.
- `\P` and `\G` codes immune to `$&` patterns.

<sub>📁 `server/game/guild.ts` · `server/game/social.ts` · `shared/names.ts` · `server/events/interpreter.ts`</sub>

#### ⚡ Performance

- **Fewer queries** — guild and friend presence without N+1 (`friendPresence`), online member and name indexes.
- **Caches** — guild tags, monster stats, equipment, per-page quest commands; quest journal rebuilt only when it changes.
- **Fewer copies** — frozen settings read without copies (`peek`), direct iteration (`zoneMembers`, `gameData.values`), only moving events walked.
- **Uploads** — written asynchronously, only the new resource is re-indexed.

<sub>📁 `server/game/*.ts` · `server/db/*.ts` · `server/resources/*.ts`</sub>

#### 🧪 Typing & tests

- `noUncheckedIndexedAccess` enabled across the project.
- `12` dedicated regression tests, suite now at **354** tests.
- Last `Tomas` ➔ `Thomas` fixed in tests and `demo/data`.

<sub>📁 `tsconfig.json` · `tests/second-opinion-fixes.test.ts` · `tests/*.test.ts` · `demo/data/*.json`</sub>

</details>

<a id="en-batch-1"></a>

<details>
<summary><b>🧱 Batch 1 — Security, performance and comfort</b> &nbsp;<sub>2026-11-20 · 🔴 2 <code>P1</code> + 🟠 22 <code>P2</code></sub></summary>

<br />

#### 🔒 Security & hardening

- **Admin restore (`P1`)** — password checked and lock taken **before** the file is read (`500 MB` max): no allocation on a stolen session.
- **ZIP archives** — exact size checked after decompression, overlapping `localOffset` ranges rejected.
- **Uploaded SVGs** — numeric dimensions required, CSS escapes decoded before `url()` / `@import` filtering, at most `32` `<use>` elements.
- **Sandbox & world** — switch and variable ids bounded to `1..9999`, `Number.isSafeInteger` on scripted operations.
- **Edit locks** — released on any password change or reset; the `PATCH /maps/:id/info` lock only guards `name` and `parentId`.
- **Handshakes & i18n** — cross-site `Sec-Fetch-Site` requests refused even without `Origin`; `Object.hasOwn` guard in `lookup()`.
- **V2 counter-audit** — `parentId` cycle guard, two-pass `readZip`, isolated sandbox (`64 KiB` IPC), signed `__Host-` CSRF cookie, CSP `connect-src 'self'`, protected `POST /lang/:locale`, strict `intFromEnv`.

<sub>📁 `server/admin/*.ts` · `server/importers/zip.ts` · `server/resources/uploads.ts` · `server/events/sandbox.ts` · `server/http/*.ts` · `shared/i18n.ts`</sub>

#### ⚡ Performance & architecture

- **Async restore (`P1`)** — `prepareRestore` uses the `inspectBackup` Worker and `fs.promises.cp`: the `20 Hz` loop is no longer blocked.
- **SQLite** — `11` secondary indexes in `001_init.sql`, transaction-safe settings cache, guild directory without N+1, raw map search without `JSON.parse`.
- **Client lifecycle** — listeners, `requestAnimationFrame`, fallback timer and locale callback released by `destroy()`.
- **Tooling & CI** — shared `field(req, name)`, strict `boolFromEnv` for `TRUST_PROXY`, view placeholders and `t('...')` keys checked.

<sub>📁 `server/db/*.ts` · `server/restore.ts` · `client/game.ts` · `client/main.ts` · `scripts/i18n-check.ts`</sub>

#### 🌐 Server & networking

- **Events & reconnects** — `p.busy` guard in `runCommon()`, state re-checked after `inn()`, progression saved in `finally`, `characterId` checked on reconnect.
- **WebSocket & proxy** — real `polling` fallback (`tryAllTransports`), empty or `:80` / `:443` `X-Forwarded-Host` tolerated, diagnostic logs.
- **Accounts & dashboard** — `safeJsonParse` on JSON columns, atomic account deletion, CPU sampling, random names for temporary backups.

<sub>📁 `server/game/events.ts` · `server/net/socket.ts` · `server/auth/*.ts` · `server/game/world.ts` · `client/main.ts`</sub>

#### 🎮 Gameplay, client & editor

- **Region AI** — monsters kept in their region, aggro `1` cell from borders, sent home beyond `2` cells.
- **Responsiveness** — clicking the map gives the keyboard back; a `150 ms` buffer keeps an action pressed just before a step ends.
- **Dialogues & touch** — bars, chat and touch controls hidden during dialogues; touch mode followed without reloading.
- **Editor** — selection and scroll remembered per palette tab; sticky `+ Add` buttons with focus on the new row.
- **V2 fixes & demo** — `useItem` under the global cooldown, deduplicated AoE, `MAX_BOSS_ADDS = 24`, `emote()` and `/r` honouring mutes, client `bootToken`, `12` regression tests *(342 tests at the time)*.

<sub>📁 `server/game/combat.ts` · `client/game.ts` · `client/engine/player-controller.ts` · `client/editor/*.ts` · `tests/hardening-v2.test.ts`</sub>

#### 📦 Dependencies & documentation

- **`nodemailer`** `10.5.0` → `10.6.0`, lockfile resynchronized for `npm ci`.
- **Setup guides** — local desktop start on PC / Mac / Linux (`.zip` archive or `git clone`) and a step-by-step VPS guide (`nvm`, `pm2`, Nginx, Certbot, `WebSocket 400` troubleshooting).
- **Screenshots** — `28` captures *(14 desktop `1920×1080`, 14 mobile `412×915`)*: sign-in, characters, game, database, editors.
- **Overview** — clearer **Mobile & Bilingual** row in the capability tables.

<sub>📁 `package.json` · `README.md` · `docs/screenshots/`</sub>

</details>

<p align="right"><a href="#en-top">⬆️ Back to top</a></p>

---

<a id="en-beta-1"></a>

## ✅ 1.0.0-beta.1 &nbsp;<sub>2026-11-11</sub>

> First beta of **Brindiwanko 1.0**: a browser-based 2D MMORPG engine with a live world editor. It runs in a single Node.js process (`>= 24`, `26 LTS` recommended) with an SQLite database, and ships with a playable demo world.

### ⭐ Highlights

| | Area | Capabilities |
| :---: | :--- | :--- |
| 🗺️ | **World editor** | Palettes A to E, auto-layering, autotiles, shadows, regions, manual passability, looping maps, version history, *"Test Map"* button. |
| 🧩 | **Events** | Multi-page, conditions, triggers, visual command builder, cutscenes (fades, tints, flashes, shakes, pictures, weather, camera, timers). |
| 🎵 | **Audio** | Per-map music and ambience, victory jingles, audio commands (play, fade, memorize, resume). |
| 📜 | **Quests** | Steps, objectives (talk, defeat, collect, reach), rewards, chapters, `!` and `?` markers. |
| ⚔️ | **Combat** | Real time on the map, skills, states, elements, critical hits, monster AI, loot tables. |
| 🎒 | **Character** | Attributes, stat points, grid inventory, equipment, shops, inns, bank. |
| 💬 | **Social** | Public channels, private messages, friends, ignore list, safe trades, emotes. |
| 🛡️ | **Parties & guilds** | Shared XP and gold, ranks and permissions, guild bank, log, crest. |
| 🏰 | **Dungeons & raids** | Per-party instances, multi-phase bosses, weekly lockouts, dice-roll loot. |
| 👑 | **Administration** | Live dashboard, sanctions, game master tools, audit logs, backups and restore. |
| 📱 | **Mobile** | Touch joystick, Action and Cancel buttons, skill arc, fullscreen, installable PWA. |
| 🌍 | **Bilingual** | Game, systems and editor fully in **English** and **French**. |

### ⚠️ Before upgrading

- 🗄️ **New database**: the schema starts again from a single migration (`001_init.sql`) that replaces the `22` earlier ones. Databases and backups from `0.x` releases are **not compatible**: start from a fresh database.

### 🔎 Full detail

- **Confirmed file restore** — restoring an uploaded backup from `/admin` asks for the administrator password again.

<p align="right"><a href="#en-top">⬆️ Back to top</a></p>

---

<div align="center">

📄 Released under the **[Apache 2.0 License](LICENSE)** &nbsp;·&nbsp; [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format &nbsp;·&nbsp; [SemVer](https://semver.org/) version numbers &nbsp;·&nbsp; [🇫🇷 Journal en français](#fr-top)

</div>
