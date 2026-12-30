# Revue locale de Kyara V3

Les vérifications portent sur le code `b01eafee9493e2d7bde9e3ee518334942c858f7f` de la branche `review/kyara-v3-local`. Les essais de cette revue utilisent uniquement des profils et des réponses synthétiques. Aucun accès à un compte du jeu, achat, échange réel, téléchargement ou lecture de piste audio. Aucune publication.

## Périmètre et versions

| Repère | Révision | Observation |
| --- | --- | --- |
| Base `origin/main`, tag `mobile-v1.3.4` | `8587a076b7f2508572d707fb246a0a2f9a98823f` | Inclut le correctif de liquidité du marché de la PR 26 |
| Tags `v2.8.29` et `desktop-v1.3.11` | `e04ff75c2a86c0300017896d77be9888084024c0` | Quatre commits avant la base, dont le correctif de liquidité absent de ces tags |
| Candidat séparé `origin/dot/play-api36-candidate` | `755e37431c19ef5aec746ea898d14bc5ffd424a9` | Variante Play 1.3.5, code 18, cible 36. Aucun fichier commun modifié, simulation de fusion Git sans conflit. Cette branche reste indépendante et son build reste à valider séparément. |

Le diff des sources, des tests, du journal et des exclusions Git par rapport à la base comprend **157 fichiers**, dont 22 ajouts et 135 modifications, avec 5 620 lignes ajoutées et 3 633 retirées. Ce relevé exclut cette note. L’extension et ses tests comptent 66 fichiers, le desktop 56 et Android 33. Les deux autres fichiers sont `.gitignore` et `CHANGELOG.md`. Aucune modification des numéros publiés, scripts Gradle ou workflows. Kyara V3 désigne le jeu. Pour distinguer ce build local des éditions publiques, utiliser le SHA du code et les empreintes des fichiers.

## Contrats vérifiés sur données simulées

| Données | Comportement couvert |
| --- | --- |
| `GET /api/me/bootstrap`, `/api/config`, `/api/characters` | Le profil fournit notamment le solde et les limites. Un plafond nul reste nul. La taille publiée du catalogue déclenche un rafraîchissement si elle change. Les cartes non identifiées ne sont pas proposées comme doublons. |
| `GET /api/me/collection?lean=1`, `/api/me/market` | Lecture de `characterId` ou `id` et des quantités `qty`, `count` ou `quantity`. Une quantité omise vaut un. Les quantités nulles au sens JSON, contradictoires ou fractionnaires et les identifiants répétés bloquent la création d’un nouvel inventaire. Zéro exemplaire ne compte pas comme possession. Le changement de profil ne transforme pas une annonce disparue en vente. |
| `GET /api/packs`, `/api/packs/{id}/characters` | Les quotas restants, dates, crédits gratuits, bonus doré et compteur de garantie des vedettes conditionnent les recommandations. Une liste indisponible est retentée. Le cache des autres boosters garde son échéance. |
| `GET /api/me/sounds`, `/api/sounds` | Les identifiants possédés, notes et son de profil restent propres au compte. Le cache en mémoire des sons ne contient que les métadonnées publiques. Les paliers C, R et L correspondent à Or, Platine et Diamant. Les fins des tirages et du comptoir sont distinctes. Si le catalogue est incohérent, les soldes privés valides restent visibles sans inventer la répartition. |
| Réponse d’ouverture simple ou `results[]` de `open-many` | `sound.sound`, `sound.isNew` et `sound.notes` alimentent le journal indépendamment des cartes et du chakra. Le bouton Records ouvre `/sons`. Les essais n’emploient aucun média. |

## Régressions

- [Ticket 23](https://github.com/H1B0B0/kyara-manager/issues/23) — le cockpit possède sa propre vue. La navigation entre profils conserve les modes, l’état de pause et les données de chacun. Les profils non connectés, le jeu libre, la simulation et les filtres vides restent exclus des transferts automatiques. Le minuteur ignore les pilotes arrêtés. Une demande manuelle d’échange reste une action distincte. Un arrêt pendant la création d’une offre peut laisser cette offre en attente. Il faut vérifier son état avant toute nouvelle tentative.
- [Ticket 24](https://github.com/H1B0B0/kyara-manager/issues/24) — les autorisations de la liste d’envies et de la Renaissance sont indépendantes. Les groupes de vingt envies tournent. Le scanner seul reste en lecture. Les tests couvrent les annonces périmées, la réserve, le prix, les plafonds, la revente, le changement de profil, l’attente dans la file et la pause suivie d’une reprise rapide. Une transaction déjà transmise peut aboutir. La réponse confirmée est journalisée et la série s’arrête.
- [Ticket 27](https://github.com/H1B0B0/kyara-manager/issues/27) — la plateforme et le scénario précis restent à identifier. Le cockpit affiche la version du manifeste embarqué et le shell celle du produit. Une réponse tardive de Chrome ne doit plus masquer une mise à jour prête. Le rechargement attend le paquet et la fin des actions. Les contrôles desktop écartent les retours à une version antérieure. Android Direct vérifie le paquet et sa version, ainsi que sa taille lorsqu’elle est fournie. Un échec de vérification est signalé. La variante Play conserve l’interdiction d’auto-installation. Ces tests ne suffisent pas à déclarer le ticket résolu.

## Résultats locaux

| Cible | Version | Résultat |
| --- | --- | --- |
| Extension Chromium MV3 | 2.8.29 | TypeScript et build réussis, 449 tests dans 51 fichiers |
| Desktop Windows x64 | 1.3.11, Electron 35.7.5 | TypeScript, build et préparation du répertoire Windows réussis, 101 tests dans 23 fichiers |
| Android Direct Debug | 1.3.4-debug, code 17 | 59 tests dans 11 suites, aucun échec ni test ignoré, APK vérifié par apksigner |
| Android Play Debug | 1.3.4-debug, code 17 | Même suite de 59 tests, aucun échec ni test ignoré, APK vérifié par apksigner |

Les 108 tests de régression de sept fichiers de l’extension ont également réussi dans un ordre aléatoire avec la graine 53. Ils sont déjà compris dans les 449 tests. Les deux APK ciblent Android 35, avec un minimum de 26 et le même identifiant de débogage. Seul Direct déclare `REQUEST_INSTALL_PACKAGES`. Les signatures sont celles de débogage.

- Chromium a chargé l’extension compilée dans un profil temporaire. Deux boosters, dont un épuisé, un son sur deux, quinze notes et le lien Records ont été contrôlés. Les six boutons de navigation restent présents à 320, 365, 420 et 780 px. Les boutons d’ouverture sont dans leur fiche et la page ne déborde pas horizontalement.
- Electron a chargé le code compilé avec deux profils isolés. Le parcours Alpha → Beta → Alpha a gardé un seul cockpit, les bons identifiants, des soldes de notes distincts, les modes silencieux et jeu libre et les deux pilotes en pause. Le shell a indiqué 1.3.11 et chaque cockpit 2.8.29. Le dernier essai a traité 30 lectures simulées et aucune écriture.
- Les douze ressources communes du ZIP Chromium, du répertoire Windows et des deux APK ont été comparées par SHA-256. Toutes concordent. Les archives de test ne font pas partie du dépôt.

## Artefacts locaux

Les empreintes correspondent à ce build précis. Une reconstruction peut changer les dates et les signatures des archives. Le fichier `desktop/release/review-v3/SHA256SUMS.txt` et les deux journaux `qa-chromium.log` et `qa-electron.log` se trouvent dans le dossier local de revue.

| Fichier | SHA-256 |
| --- | --- |
| `dist/kyara-manager-cws.zip` | `47c1c24d2aa9bb8157675ac47a279ec6569c599b2d8ec5c4d8b5d03bafbb6545` |
| `desktop/release/review-v3/win-unpacked/resources/app.asar` | `4cd913f8e5a9f0d0c4ed6cb965304e94a029b2d3c84d686810b918e54861a09a` |
| `desktop/release/review-v3/win-unpacked/Kyara Manager Desktop.exe` | `34873bb7530f4e4fb2215c8c2a145f9d4c4f9879e2f02a516248092b723397d2` |
| `mobile/app/build/outputs/apk/direct/debug/app-direct-debug.apk` | `5b3904d866476eb4bbddb414308b4b675c742c959480696bcf7c6e0b53821116` |
| `mobile/app/build/outputs/apk/play/debug/app-play-debug.apk` | `037e883634eb9ec5790c8ba37f7cfc64b9eaa585cde138272feee0037043c2e7` |

## Vérifications restantes avant diffusion

- Sur appareil Android, vérifier les profils WebView, la mise en sourdine au passage en arrière-plan avec et sans prise en charge de `MUTE_AUDIO`, la reprise du service et les transitions du cockpit. La barre flottante et la grille native ont été conservées. La carte Records reste sous les trophées.
- Valider les mises à niveau signées depuis une version antérieure sur Windows et Android, ainsi que la remise du paquet par Chrome. Identifier pour le ticket 27 la plateforme, le canal, la version de départ et l’état indiqué après redémarrage. Le répertoire Windows local est non signé. Aucun installateur de diffusion n’a été produit dans cette revue.
- Valider macOS sur les architectures concernées. Le build local a été effectué sous Windows. Les avertissements de taille de Vite concernent les scripts du panneau et du rendu desktop, au-dessus de 500 ko après minification.
- Les contrats V3 sont testés sur des fixtures. La compatibilité avec des réponses serveur inédites et la lecture audio sur appareils physiques restent hors de cette vérification.
