# Kyara V3 et Android SDK 36

> Historique de la répétition au commit `473f162`. La [candidate finale](CANDIDATE-V3.md) contient les versions dans les sources et ne lance aucun essai avec des clés.

La branche `review/v3-sdk36-safety` intègre la revue V3 `cb17485` et le candidat SDK 36 `755e374` dans le commit de fusion `cc96c94`. Elle conserve les écrans Android, la barre flottante et les réglages V3. Les sources du candidat et de la revue initiale restent sur leurs branches respectives.

| Canal | Référence | Version testée | Portée |
| --- | --- | --- | --- |
| Extension | 2.8.29 | 2.9.0 | Version appliquée dans une archive temporaire |
| Desktop | 1.3.11 | 1.4.0 | Version appliquée dans la même archive |
| Android Direct | 1.3.4, code 17 | 1.4.0, code 19 | Cible 35, mise à jour directe conservée |
| Android Play | 1.3.5, code 18 réservé et non publié | 1.4.0, code 19 | Cible 36, installation externe et exemption de batterie exclues |

Les deux variantes Android compilent avec le SDK 36. La version 19 est définie une seule fois dans Gradle. Les versions de l'extension et du desktop doivent encore être inscrites dans les manifestes et fichiers de verrouillage pour une livraison. Recontrôler le dernier numéro de chaque canal à cette date.

## Reproduire la revue

Le workflow [sdk36-review.yml](../.github/workflows/sdk36-review.yml) exécute les tests dans une archive Git du SHA poussé sur la seule branche de revue. Les jobs ont un accès en lecture, sans secrets de publication. Les artefacts de contrôle sont des rapports JSON, des résultats XML et le graphe Gradle, avec une conservation de sept jours. Aucun installateur, trousseau ou paquet signé n'est téléversé par cette revue.

Pour reproduire les contrôles, créer une copie avec `node scripts/review-v3/prepare.mjs review-workspace` dans un répertoire neuf et suivre [les étapes Android](../.github/workflows/mobile-play-candidate.yml) dans cette copie. Utiliser Node 24, Java 17, le SDK 36, les outils de compilation 36.0.0 et bundletool 1.18.3 vérifié par SHA-256. Le test `--gradle` remplace les sorties de cette copie par des fichiers signés avec deux certificats jetables.

La revue vérifie les permissions dans les APK et l'AAB, les cibles, le code, l'identifiant, l'alignement ZIP des APK, les segments ELF 64 bits, la configuration 16 Ko du bundle et sa validation par bundletool. Les tests de migration utilisent des profils fictifs. L'essai de continuité Direct signe un paquet minimal de code 17 et la V3 avec la même clé jetable. Il ne prouve ni la continuité avec la clé publique historique, ni une installation par-dessus cette version, ni la résolution du signalement #27.

## Conditions de livraison

Les trois workflows exigent la création d'un tag de version exact sur la tête de `main`. Les exécutions manuelles servent à la vérification. La revue ne crée aucun tag.

- **Direct et Play** — Définir les empreintes publiques SHA-256 `ANDROID_DISTRIBUTION_CERT_SHA256` et `ANDROID_PLAY_UPLOAD_CERT_SHA256`. La seconde correspond à la clé d'envoi du bundle. La signature distribuée par Play se vérifie séparément. Les deux valeurs sont obligatoires. Si elles diffèrent, les secrets `ANDROID_PLAY_UPLOAD_KEYSTORE_BASE64`, `ANDROID_PLAY_UPLOAD_KEYSTORE_PASSWORD`, `ANDROID_PLAY_UPLOAD_KEY_ALIAS` et `ANDROID_PLAY_UPLOAD_KEY_PASSWORD` sont nécessaires en plus des quatre secrets Direct préfixés par `ANDROID_`. Le même trousseau ne peut servir aux deux commandes que si les empreintes attendues sont identiques. Les fichiers finaux passent le contrôle des signatures APK et de chaque entrée utile du bundle. Une signature de débogage est rejetée même si elle est renseignée comme attendue. Seul l'APK Direct alimente les versions GitHub et `mobile-latest`. L'AAB est conservé sans soumission à Play.
- **Windows** — Un certificat Authenticode valide doit correspondre à `DESKTOP_WIN_CERT_SHA256` pour l'exécutable et l'installateur. Les secrets de signature sont `WIN_CSC_LINK` et `WIN_CSC_KEY_PASSWORD`.
- **macOS** — Renseigner `DESKTOP_MAC_CERT_SHA256`, `DESKTOP_MAC_DEVELOPER_ID` et `APPLE_TEAM_ID`. La signature et la notarisation nécessitent `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID` et `APPLE_APP_SPECIFIC_PASSWORD`. Vérifier les deux architectures, la signature Developer ID, la notarisation et Gatekeeper sur les images et les apps dans les ZIP. Les ZIP et les fichiers de mise à jour restent disponibles via `desktop-latest`. Pour les deux plateformes desktop, saisir les empreintes avec 64 caractères hexadécimaux sans séparateurs.
- **Extension** — Contrôler le tag, les versions source et empaquetée et le SHA-256 du ZIP testé. La revue ne dispose pas de la signature du Chrome Web Store. Le téléchargement de mise à jour GitHub est conservé.

La validation de distribution demande encore les identités réelles dans un contexte autorisé, une mise à niveau sur appareil avec les bons signataires, un essai sur appareil 16 Ko, puis une vérification des mises à jour natives sur Windows et les deux architectures Mac. Les décisions de publication Play restent hors de cette revue.
