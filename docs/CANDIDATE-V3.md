# Kyara V3 · Candidate finale

La branche `review/v3-final-candidate` part de la [revue SDK 36](REVUE-SDK36.md) au commit `473f162`. Les [notes FR, EN et ES](RELEASE-V3.md) sont découpées par canal lors de la préparation des publications. Les changements Android précèdent les liens pour que les quatre premières lignes restent lisibles dans l’application.

| Canal | Version présente dans les sources | Paquets contrôlés |
| --- | --- | --- |
| Extension | 2.9.0, après 2.8.29 | ZIP Manifest V3 construit deux fois sur Linux |
| Desktop | 1.4.0, après 1.3.11 | Installateur Windows x64, ZIP et DMG Mac Intel et Apple Silicon, métadonnées et blocs de mise à jour |
| Direct | 1.4.0, code 19 après 17 | APK de cible 35 avec mise à jour directe |
| Play | 1.4.0, code 19 après le code 18 réservé | APK de contrôle et AAB de cible 36. La disponibilité du code 19 reste à confirmer dans Play Console |

Le [CI de la candidate](../.github/workflows/sdk36-review.yml) vérifie une archive du commit sans réécrire les versions. Les seuls artefacts téléversés sont des rapports JSON, XML et le graphe Gradle. Les builds ne reçoivent aucun secret de distribution. Sur Mac, la signature ad hoc locale ne nécessite pas de clé privée et doit échouer au contrôle de distribution.

## Distribution de l’extension

La [version 2.8.29](https://github.com/H1B0B0/kyara-manager/blob/v2.8.29/.github/workflows/ci.yml) emploie le même ZIP pour les deux canaux. Le gestionnaire de mises à jour ne requiert aucune signature indépendante du ZIP. La candidate conserve ce fonctionnement.

- **Chrome Web Store** — Le programme soumet le ZIP par le [canal existant](../scripts/publish-cws.mjs). Le Web Store [produit et signe le CRX](https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux) distribué par Chrome. Les installations gérées par le Store utilisent les API de mise à jour de Chrome. L’option distincte [Verified CRX Uploads](https://developer.chrome.com/docs/webstore/update) n’a été ni consultée dans le compte ni activée par la revue.
- **GitHub** — La release de version fournit le même fichier `kyara-manager-cws.zip` pour une installation manuelle. Pour une installation hors Store, [le gestionnaire](../src/background/updates.ts) consulte la version et [l’interface](../src/sidepanel/components/UpdateNotice.tsx) ouvre la page de la release. L’extension n’installe pas elle-même le ZIP.
- **Intégrité** — Après les tests, le [workflow](../.github/workflows/ci.yml) exige deux ZIP Linux identiques, un nouveau tag de version croissante, des versions cohérentes et un commit commun au tag, à l’événement et à la tête de `main`. Les deux jobs suivants téléchargent l’artefact de la même exécution et revérifient sa provenance et son SHA-256. Le dernier contrôle porte sur les octets transmis au Store. Une discordance bloque l’envoi. La valeur interne `CWS_VERIFIED_SHA256` provient du job de build, sans configuration par le propriétaire. Cette empreinte ne constitue pas une signature de l’éditeur.
- **Accès** — Seul le job de publication GitHub reçoit le droit d’écriture sur le dépôt. Les quatre secrets Chrome historiques restent réservés à l’étape de soumission. En leur absence, le ZIP GitHub reste disponible et la soumission est ignorée. Aucune nouvelle clé ni variable de signature n’est nécessaire.

## Décision de livraison

- **Extension** — Décider de la publication sur les canaux habituels. Les contrôles hors ligne n’attestent pas une acceptation par le Store.
- **Desktop et Android** — Confirmer les identités et les empreintes des signataires prévues dans [la revue SDK 36](REVUE-SDK36.md). Tester en environnement autorisé la mise à niveau depuis les versions publiques, la notarisation et les mises à jour Windows et macOS, ainsi que l’installation Android sur appareil 16 Ko. Les fichiers de contrôle non signés doivent être rejetés avant tout envoi.
- **Play** — Confirmer le code disponible et l’approbation de publication propre à ce canal. Le workflow Android ne soumet rien à Play.

Les commandes de livraison restent réservées à une future décision de publication. Les contrôles négatifs de cette candidate n'établissent ni une signature réelle, ni une mise à niveau physique, ni la résolution du signalement #27.
