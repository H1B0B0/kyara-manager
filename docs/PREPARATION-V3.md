# Préparation de distribution Kyara V3

> Pour la candidate finale, consulter [les versions et les contrôles de livraison](CANDIDATE-V3.md).

> Ce document décrit la revue initiale au commit `cb17485`. Pour la fusion avec le candidat Play, les versions Direct et Play et les contrôles de signature, voir la [revue SDK 36](REVUE-SDK36.md).

La branche `review/kyara-v3-local` sert uniquement à la revue. Les deux révisions de la [première vérification locale](REVUE-KYARA-V3.md), `b01eafe` et `c185b0b`, restent dans son historique. Les migrations sont testées à partir de `ef9c726`. Le nouveau workflow travaille dans une archive temporaire de son propre SHA et conserve les versions du dépôt.

## Versions proposées

| Canal | Référence publique GitHub | Version exercée dans la copie |
| --- | --- | --- |
| Extension | [2.8.29](https://github.com/H1B0B0/kyara-manager/releases/tag/v2.8.29) | 2.9.0, manifeste et paquet npm |
| Desktop | [1.3.11](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-v1.3.11) | 1.4.0, même numéro sur Windows et macOS |
| Android Direct | [1.3.4](https://github.com/H1B0B0/kyara-manager/releases/tag/mobile-v1.3.4), code 17 | 1.4.0, code 19 |
| Android Play | Candidat séparé 1.3.5, code 18, non publié | 1.4.0, code 19, sous réserve de disponibilité dans Play Console |

Les numéros de version mineure reflètent les fonctions ajoutées. Les deux distributions Android partagent l’identifiant d’application de production. On réserve un numéro supérieur à 17 et à 18 pour le même lot de sources. Si un code supérieur ou égal à 19 a déjà été utilisé dans une piste Play, choisir le prochain code libre au-dessus du maximum et relancer les contrôles. Les deux APK de revue ont le suffixe `-debug` et l’identifiant `com.kyaramanager.mobile.debug`. Cette simulation ne démontre aucune compatibilité entre certificats de signature.

Le candidat Play `755e37431c19ef5aec746ea898d14bc5ffd424a9` reste séparé. La revue utilise le SDK 35 de la branche de base. Avant une livraison Play, intégrer les changements spécifiques au SDK 36 dans une branche dédiée, y vérifier les versions effectives par variante et refaire les essais. Les anciens tags mobiles et desktop nommés `*-latest` restent attachés aux sources 1.0.0. Les titres et fichiers de leurs releases changent. Pour établir une référence, utiliser les tags numérotés et contrôler les actifs de la release.

## Contrôle sans diffusion

Seul un push de la branche exacte de revue lance `review-v3.yml`. Les autres workflows du dépôt ciblent `main`, des demandes de fusion vers `main`, des tags ou un lancement manuel. Un lancement manuel de `ci.yml` peut créer une release même si le dépôt Chrome est désactivé. Les lancements manuels desktop et mobile ouvrent aussi le chemin de distribution. Ne pas les utiliser pour cette revue.

Le workflow de revue demande uniquement la lecture du contenu. Il ne persiste pas les identifiants de checkout, ne charge aucun secret et ne produit aucun installateur desktop. Il conserve pendant sept jours les rapports de tests, le graphe Gradle, les empreintes des fichiers et les versions. Les fichiers ZIP, les applications desktop et les APK restent dans les espaces temporaires des exécutants.

- L’extension passe par `npm run package:cws`. Le ZIP contient le manifeste V3, la licence, le service worker et les ressources attendues. Aucune signature du Web Store n’est attestée.
- Windows et macOS exécutent les tests desktop et la préparation Electron en répertoire avec publication désactivée. Le contrôle vérifie la version dans `app.asar` et les ressources embarquées. Windows attend un exécutable sans signature Authenticode. Sur macOS, le script existant utilise une signature ad hoc locale. Sa vérification ne prouve ni Developer ID ni notarisation.
- Sur la copie Android, le script retire les configurations de signature et le repli sur la clé de débogage. Le graphe est contrôlé avant l’assemblage. Les APK Direct et Play sont inspectés pour les numéros de version, la permission d’installation, les ressources et l’absence de signature. Le Gradle de production possède encore un repli sur la signature de débogage. Il faut refuser toute distribution tant que le signataire attendu et la continuité avec la version installée ne sont pas prouvés.

## Reproduire les essais

Depuis la racine au SHA voulu, avec Node 24, Python 3.12, tar, Java 17 et Android SDK 35 pour le mobile, créer un dossier inexistant avec `node scripts/review-v3/prepare.mjs <dossier-neuf>`. Cette commande prend le contenu de HEAD et ignore les modifications locales. Depuis la copie, suivre les étapes du [workflow](../.github/workflows/review-v3.yml) pour la cible voulue. Les rapports dans `review-results` indiquent le SHA, les versions et les empreintes. La préparation desktop régénère `dist`. Utiliser une copie par cible pour conserver tous les produits.

Les données sont fictives. Les tests de migration passent par l’événement de mise à jour et les alarmes Chrome, le démarrage du shell et ses messages IPC, et le chargement à froid des fichiers Android. Ils couvrent les préférences et autorisations, l’isolation des profils, le passage A → B → A et les réponses tardives pendant une pause. Les services de jeu et les interfaces système nécessaires sont simulés.

Le [ticket 27](https://github.com/H1B0B0/kyara-manager/issues/27) reste ouvert au diagnostic. Il manque la plateforme, le canal d’installation, les versions avant et après redémarrage et la séquence exacte du signalement. Une mise à niveau sur installation signée antérieure reste à vérifier indépendamment, sur des appareils de test avec des données synthétiques.
