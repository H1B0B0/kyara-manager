# Kyara V3 · Candidate finale

La branche `review/v3-final-candidate` part de la [revue SDK 36](REVUE-SDK36.md) au commit `473f162`. Les [notes FR, EN et ES](RELEASE-V3.md) sont découpées par canal lors de la préparation des publications. Les changements Android précèdent les liens pour que les quatre premières lignes restent lisibles dans l’application.

| Canal | Version présente dans les sources | Paquets contrôlés |
| --- | --- | --- |
| Extension | 2.9.0, après 2.8.29 | ZIP Manifest V3 construit deux fois sur Linux |
| Desktop | 1.4.0, après 1.3.11 | Installateur Windows x64, ZIP et DMG Mac Intel et Apple Silicon, métadonnées et blocs de mise à jour |
| Direct | 1.4.0, code 19 après 17 | APK de cible 35 avec mise à jour directe |
| Play | 1.4.0, code 19 après le code 18 réservé | APK de contrôle et AAB de cible 36. La disponibilité du code 19 reste à confirmer dans Play Console |

Le [CI de la candidate](../.github/workflows/sdk36-review.yml) vérifie une archive du commit sans réécrire les versions. Les seuls artefacts téléversés sont des rapports JSON, XML et le graphe Gradle. Les builds ne reçoivent aucun secret de distribution. Sur Mac, la signature ad hoc locale ne nécessite pas de clé privée et doit échouer au contrôle de distribution.

## Décision de livraison

- **Extension** — Le ZIP testé doit porter une signature détachée Ed25519 de l’éditeur sur ses octets exacts. La vérification utilise les variables publiques `CWS_ZIP_SIGNATURE_BASE64` (signature), `CWS_SIGNER_SPKI_BASE64` (clé publique DER au format SPKI) et `CWS_SIGNER_SHA256` (empreinte SHA-256 de ce DER, hexadécimale). Utiliser le ZIP Linux produit depuis le commit approuvé et vérifier son empreinte avant signature hors ligne. Le contrôle a lieu avant la conservation du ZIP, après son téléchargement et sur le tampon destiné à Chrome. L’approbation locale ne vaut pas signature du Chrome Web Store. Vérifier séparément le format accepté par la fiche, notamment si [Verified CRX Uploads](https://developer.chrome.com/docs/webstore/update) est activé. Ce flux prépare un ZIP.
- **Desktop et Android** — Confirmer les identités et les empreintes des signataires prévues dans [la revue SDK 36](REVUE-SDK36.md). Tester en environnement autorisé la mise à niveau depuis les versions publiques, la notarisation et les mises à jour Windows et macOS, ainsi que l’installation Android sur appareil 16 Ko. Les fichiers de contrôle non signés doivent être rejetés avant tout envoi.
- **Play** — Confirmer le code disponible et l’approbation de publication propre à ce canal. Le workflow Android ne soumet rien à Play.

Les commandes de livraison restent réservées à une future décision de publication. Les contrôles négatifs de cette candidate n'établissent ni une signature réelle, ni une mise à niveau physique, ni la résolution du signalement #27.
