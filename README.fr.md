🌐 [English](README.md) · **Français** · [Español](README.es.md)

# Kyara Manager

**Le compagnon open-source complet pour [kyara.games](https://kyara.games)** : gestion intelligente des doublons, vente & recyclage automatisés, radar à flips & Renaissance, ouverture de boosters avec garde-fou **0 ◆**, salle de jeux automatique, suivi multi-comptes et partage Discord des drops.

[![Chrome Web Store](https://img.shields.io/badge/Extension_Chrome-Chrome_Web_Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/search/Kyara%20Manager)
[![Extension GitHub Release](https://img.shields.io/badge/Extension_ZIP-T%C3%A9l%C3%A9charger_v2.8%2B-FF4D2E?style=for-the-badge&logo=github&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Application Desktop macOS & Windows](https://img.shields.io/badge/App_Desktop-macOS_%26_Windows-7C3AED?style=for-the-badge&logo=electron&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

[![Licence MIT](https://img.shields.io/badge/Licence-MIT-22C55E?style=flat-square)](LICENSE)
[![Extension CI](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?label=Extension&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Desktop Release](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?filter=desktop-v*&label=Desktop%20App&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

---

## Deux éditions, un même moteur

À l'origine, **Kyara Manager est une extension Chrome (Manifest V3)** conçue pour enrichir directement votre navigateur avec un panneau latéral, un cockpit plein écran et un HUD discret sur `kyara.games`.

Pour celles et ceux qui gèrent **plusieurs comptes**, veulent **farmer la nuit sans que Chrome n'endorme les onglets**, veulent **croiser leurs comptes entre eux** ou partager leurs gros drops sur Discord, le projet propose également **Kyara Manager Desktop** (application autonome macOS Apple Silicon / Intel & Windows), qui embarque exactement le même moteur d'automatisation avec toute la puissance d'une application native.

> **Lequel choisir ?**
> - **1 seul compte, installation instantanée dans votre navigateur habituel** → choisissez l'**Extension Chrome**.
> - **2+ comptes, farm de nuit anti-veille, échanges inter-comptes & notifications Discord `#drop`** → choisissez l'**Application Desktop**.

---

## Comparatif : Extension Chrome vs Application Desktop

| Critère | Extension Chrome (MV3) | Application Desktop (macOS & Windows) |
| :--- | :--- | :--- |
| **Installation** | 1 clic depuis le Chrome Web Store | Installateur `.dmg` (Mac) ou `.exe` (Windows) |
| **Empreinte** | Ultra légère (~500 Ko) | App Electron complète (~100 Mo) |
| **Nombre de comptes** | 1 compte par profil Chrome | **Multi-comptes illimité** dans une seule fenêtre (sessions isolées) |
| **Farm de nuit** | Chrome peut suspendre/mettre en veille les onglets inactifs | **Anti-Veille Nuit intégré** (`powerSaveBlocker`) + `backgroundThrottling: false` |
| **Modes de pilotage** | Panneau latéral + cockpit + HUD en page | **Silencieux** (sans front), **Hybride** (site + copilote) ou **Manuel** par compte |
| **Synergie multi-comptes** | Non (chaque profil Chrome est isolé) | **Cache Marché Partagé**, **Anti Auto-Concurrence** et **Échanges 1-pour-1 Inter-Comptes** |
| **Partage Discord (`#drop`)** | Focus Desktop | **Webhook Discord direct ou Relais communautaire `#drop`** avec template & aperçu live |
| **Mises à jour** | Automatiques via Chrome Web Store | **Auto-updater intégré** avec barre de progression animée + vérif. SHA-512 |
| **Barre de menu / Tray** | Non | Icône barre de menu / Tray (*Tout activer*, *Tout pauser*, minimiser en fond) |

### Avantages & Inconvénients de chaque version

<details open>
<summary><b>Extension Chrome — Avantages &amp; Inconvénients</b></summary>

**Avantages**
- **Prête en 5 secondes** : s'installe en un clic depuis le Chrome Web Store sans installer d'application externe.
- **Très légère** : tourne directement dans votre navigateur quotidien (Chrome, Brave, Edge, Arc…).
- **Expérience intégrée** : panneau latéral natif Chrome, vue plein écran et mini-HUD directement superposé sur `kyara.games`.
- **Idéale pour 1 compte actif** lorsque votre navigateur reste ouvert.

**Inconvénients**
- **Un seul compte par profil Chrome** : gérer 3 comptes oblige à ouvrir 3 fenêtres/profils Chrome séparés.
- **Mise en veille navigateur** : sur des sessions longues ou la nuit, Chrome peut geler ou décharger les onglets inactifs pour libérer de la RAM.
- **Pas de synergie multi-comptes** : chaque profil scanne le marché séparément sans partager son cache ni voir les doublons des autres comptes.

</details>

<details open>
<summary><b>Kyara Manager Desktop — Avantages &amp; Inconvénients</b></summary>

**Avantages**
- **Multi-comptes natif dans une seule app** : ajoutez autant de comptes que voulu, chacun avec ses cookies, son stockage et ses réglages totalement isolés (`persist:kyara-acc-*`).
- **Pensée pour le farm H24 / nocturne** : Anti-Veille système activable, zéro throttling en arrière-plan, minimisation dans la barre de menu / zone de notification.
- **3 modes par compte** :
  - **Silencieux** : pilote en arrière-plan depuis un dashboard centralisé multi-comptes (sans afficher la page du jeu).
  - **Hybride** : affiche `kyara.games` avec l'automatisation active (vous pouvez ouvrir vos boosters à la main tout en laissant ventes/jeux/achats tourner).
  - **Manuel** : coupe l'autopilot sur ce compte pour jouer librement.
- **Synergie multi-comptes exclusive** :
  - **Cache Marché Partagé** : un seul scan alimente tous vos comptes (divise les requêtes API et évite les `429`).
  - **Protection Anti-Auto-Concurrence** : vos comptes ne s'undercuttent plus entre eux et n'achètent pas leurs propres annonces.
  - **Détecteur d'Échanges Inter-Comptes** : repère automatiquement les échanges **1-pour-1** de même rareté et les besoins directs entre vos comptes, avec accès en 1 clic à `/echanges`.
- **Partage automatique Discord (`#drop`)** : envoie automatiquement un bel embed personnalisé (*« Coucou ! Pseudo vient de drop une Mythique… »*, image de la carte, Pitié, valeur ◆) via Webhook direct ou relais Cloudflare communautaire ([`discord-relay/`](discord-relay/README.md)) pour que tout votre Discord puisse publier dans `#drop` sans droits admin.
- **Dashboard global complet** : suivi en direct de la **Pitié Mythique** (`X / 250`) de chaque compte, boosters gratuits & packs dorés prêts, meilleurs drops, journal unifié et mises à jour automatiques animées.

**Inconvénients**
- **Téléchargement plus volumineux** (~95–115 Mo car Electron embarque son propre moteur Chromium isolé).
- **Premier lancement macOS (Gatekeeper)** : l'app étant open-source sans certificat payant Apple Developer, macOS peut demander d'autoriser une fois le lancement via *Réglages Système → Confidentialité et sécurité → « Ouvrir quand même »*.
- **Premier chargement de session** : il faut se connecter une fois sur chaque compte ajouté dans l'app.

</details>

---

## Ce que permettent les deux éditions (Moteur commun)

- **Vente automatique des doublons** :
  - Choix individuel des raretés auto-vendues (**`C · U · R · E · L · M`** — idéal pour garder ses Épiques pour les échanges ; `L` et `M` exclus par défaut).
  - 4 rythmes d'écoulement (*Adaptatif*, *Rapide*, *Normal*, *Patient*) + protection anti-krach (médiane des 20 offres live) + repricing automatique des annonces stagnantes.
- **Recyclage intelligent & Turbo Liquidité** :
  - Conserve toujours le nombre d'exemplaires protégés (`keepCopies`), protège vos cartes favorites épinglées et recycle immédiatement les cartes sans valeur nette ou en surstock.
- **Radar Marché, Flips réalistes & Renaissance** :
  - Estimation conservatrice du profit de Flip (ancrée sur le minimum entre médiane 7j/24h, dernier prix et concurrence live, avec décote baissière 48h).
  - Auto-achat configurable sur les **Flips**, les **Cartes Manquantes**, votre **Liste d'Envies (budget max)** et le **Focus Renaissance**, avec réserve de chakras minimale garantie.
- **Boosters & Pity Sniper (Sécurité 0 ◆)** :
  - N'ouvre **jamais** de boosters payants avec vos chakras : uniquement les tirages gratuits et le Pack du Jour (packs bonus & tickets d'Éveil protégés par défaut sauf activation explicite).
  - Détecte automatiquement les packs dorés et la **Pitié Mythique imminente (≥ 240/250)** pour cibler le meilleur booster.
- **Salle de Jeux & Missions automatiques** :
  - Réclame vos missions complétées et farm automatiquement les mini-jeux quotidiens selon les limites du jour.
- **Journal persistant & Export CSV** :
  - Jusqu'à **500 événements** conservés + un stockage dédié séparé pour les **500 derniers achats auto** (jamais effacés par le bruit des ventes/boosters) avec export **CSV** en un clic.
- **Sécurité multi-comptes & Simulation** :
  - **Mode Simulation (`dryRun`)** bloquant toute écriture API pour tester vos réglages sans risque.
  - **Mode Multi-comptes / Anti Rate-Limit** et backoff automatique en cas de `HTTP 429`.

> *Avertissement : les calculs économiques sont des estimations basées sur l'historique et l'état du marché ; aucune performance financière n'est garantie. Utilisez d'abord le mode Simulation pour valider vos réglages.*

---

## Installation rapide

### Option A — Extension Chrome
- **Recommandé** : installer directement depuis le [Chrome Web Store](https://chromewebstore.google.com/search/Kyara%20Manager).
- **Ou depuis GitHub Releases** : télécharger `kyara-manager-cws.zip` sur [la dernière release Extension](https://github.com/H1B0B0/kyara-manager/releases/latest), décompresser, puis charger le dossier via `chrome://extensions` (*Mode développeur → Charger l'extension non empaquetée*).

### Option B — Application Desktop (macOS & Windows)
1. Téléchargez l'installateur correspondant à votre machine sur [**Kyara Manager Desktop (Latest)**](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest) :
   - **Mac Apple Silicon (M1/M2/M3/M4)** : `Kyara-Manager-Desktop-*-mac-arm64.dmg`
   - **Mac Intel** : `Kyara-Manager-Desktop-*-mac-x64.dmg`
   - **Windows (64-bit)** : `Kyara-Manager-Desktop-*-win-x64.exe`
2. Sur **macOS**, glissez **Kyara Manager Desktop.app** dans `/Applications`. Au tout premier lancement, si macOS bloque l'ouverture, autorisez-la une fois dans **Réglages Système → Confidentialité et sécurité → « Ouvrir quand même »**.
3. Créez un ou plusieurs comptes dans la colonne de gauche, passez en mode **Hybride** une première fois pour vous connecter à Kyara, puis basculez en mode **Silencieux** quand vous voulez laisser tourner l'app en fond !

---

## Développement

Node 24 recommandé (voir `engines.node` dans `package.json`).

```bash
# Extension Chrome
npm ci
npm run check
npm test
npm run build

# Application Desktop (depuis la racine)
cd desktop
npm ci
npm run check
npm test
npm run build
```

Dans Chrome 116+ pour tester l'extension locale :

1. Ouvrir `chrome://extensions` et activer le **Mode développeur**.
2. Choisir **Charger l'extension non empaquetée**, puis sélectionner le dossier `dist/`.
3. Ouvrir `kyara.games` et le panneau latéral Kyara Manager. Utiliser le mode **Simulation** pour la première vérification.

Pour un aperçu UI avec données fictives sans session Kyara : `node scripts/build-preview.mjs` après `npm run build` génère `dist/sidepanel/preview.html` et `preview-standalone.html`.

## Publication & Mises à jour

- **Extension (`npm run release` / `npm run release:minor`)** : crée un tag `v*`, lance les tests en CI, empaquette `dist/kyara-manager-cws.zip`, publie la release GitHub et soumet au Chrome Web Store si les secrets CWS sont configurés.
- **Application Desktop (tag `desktop-v*`)** : compile les installateurs macOS (`arm64` + `x64` avec signature ad-hoc vérifiée par `codesign`) et Windows (`x64`), publie la release versionnée et met à jour le canal rolling `desktop-latest` utilisé par l'auto-updater intégré.
- Détails techniques et fiabilité : [docs/RELIABILITY.md](docs/RELIABILITY.md).

## Architecture

- `src/background/` : service worker, routage, alarmes et cycle de mise à jour CWS.
- `src/content/` : API Kyara (avec pont hub partagé Desktop), gestion de session, inventaire, synchronisation et automatismes.
- `src/lib/analytics/` : calculs économiques (duplicats, flips conservateurs, boosts, solveur de jeux).
- `src/sidepanel/` : interface React (panneau latéral, cockpit plein écran, journal, paramètres).
- `desktop/src/main/` : processus principal Electron (sessions isolées, `ChromeBridge`, `SharedMarketHub`, `DiscordDropNotifier`, `DesktopUpdater` macOS/Windows, anti-veille & tray).
- `desktop/src/preload/` : shim Chrome isolé + pont hub partagé.
- `desktop/src/renderer/` : shell Desktop React (Dashboard Silencieux, `SynergyPanel`, `DiscordModal`, viewport Hybride, modale de mise à jour animée).
- `discord-relay/` : relais Cloudflare Worker gratuit optionnel pour salon communautaire `#drop`.
- `tests/` & `desktop/tests/` : suites de tests unitaires Vitest.

## Projet

[Changelog](CHANGELOG.md) · [Contribution](CONTRIBUTING.md) · [Confidentialité](PRIVACY.md) · [Licence MIT](LICENSE)
