export type ReleaseNotesPlatform = 'desktop' | 'extension';

export interface ReleaseNote {
  readonly version: string;
  readonly changes: readonly string[];
}

const marketChanges = [
  'Le recyclage automatique respecte le seuil défini pour chaque rareté.',
  'Les annonces manuelles sont préservées et le rythme Patient utilise la durée configurée.',
  'Les estimations de vente s’appuient davantage sur les transactions quand le marché comporte peu d’annonces.',
  'Les ordres d’achat impossibles sous le prix minimum de leur rareté sont écartés.'
] as const;

const releaseNotes: Record<ReleaseNotesPlatform, readonly ReleaseNote[]> = {
  desktop: [
    {
      version: '1.3.8',
      changes: [
        'Les fonds, dégradés, couleurs et effets des thèmes Kyara retrouvent leur apparence initiale.',
        'Les boutons et les jauges gardent des animations discrètes qui respectent la réduction des animations.',
        'L’historique des versions reste accessible depuis le numéro de version.'
      ]
    },
    {
      version: '1.3.7',
      changes: [
        'Le cockpit et les préférences adoptent les surfaces et commandes Material 3.',
        'Les mises à jour sont téléchargées en arrière-plan. L’installation et le redémarrage se font sur demande.',
        'L’historique des mises à jour est accessible à tout moment depuis le numéro de version.',
        ...marketChanges
      ]
    },
    {
      version: '1.3.6',
      changes: [
        'Le cockpit et les vues des comptes ont été redessinés.',
        'Le nouveau K corail s’affiche dans l’application et sur son icône.',
        'Les cartes de collection affichent de nouveaux visuels et effets de rareté.'
      ]
    }
  ],
  extension: [
    {
      version: '2.8.26',
      changes: [
        'Le panneau Chrome retrouve ses fonds, ses couleurs et ses effets Kyara.',
        'Les boutons et les jauges gardent des animations discrètes qui respectent la réduction des animations.',
        'Les notes restent accessibles dans Système & Mises à jour.'
      ]
    },
    {
      version: '2.8.25',
      changes: [
        'Le panneau Chrome adopte une interface Material 3 pensée pour rester lisible dans le tiroir.',
        'Les notes de mise à jour restent consultables dans Système & Mises à jour.',
        ...marketChanges
      ]
    },
    {
      version: '2.8.24',
      changes: [
        'Le cockpit Chrome a été redessiné avec le nouveau logo corail.',
        'Le panneau intégré présente plus clairement l’état du pilote et ses commandes.',
        'Les derniers tirages rares reprennent les visuels des cartes Kyara.'
      ]
    }
  ]
};

function versionParts(version: string): readonly number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(-[\w.-]+)?(?:\+[\w.-]+)?$/.exec(version.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ? 0 : 1] : null;
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function getReleaseNotes(platform: ReleaseNotesPlatform, installedVersion: string): readonly ReleaseNote[] {
  const installed = versionParts(installedVersion);
  if (!installed) return [];

  return releaseNotes[platform].filter(({ version }) => {
    const entry = versionParts(version);
    return entry !== null && compareVersions(entry, installed) <= 0;
  });
}

export function hasUnreadReleaseNotes(notes: readonly ReleaseNote[], seenVersion: string | null | undefined): boolean {
  const latest = notes[0] && versionParts(notes[0].version);
  if (!latest) return false;

  const seen = seenVersion && versionParts(seenVersion);
  return !seen || compareVersions(latest, seen) > 0;
}
