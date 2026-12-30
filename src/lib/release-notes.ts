import { resolveLanguage, type SupportedLanguage } from './i18n/language';

export type ReleaseNotesPlatform = 'desktop' | 'extension';

export interface ReleaseNote {
  readonly version: string;
  readonly changes: readonly string[];
}

interface LocalizedReleaseNote {
  readonly version: string;
  readonly changes: Record<SupportedLanguage, readonly string[]>;
}

const marketChanges = {
  fr: [
    'Le recyclage automatique respecte le seuil défini pour chaque rareté.',
    'Les annonces manuelles sont préservées et le rythme Patient utilise la durée configurée.',
    'Les estimations de vente s’appuient davantage sur les transactions quand le marché comporte peu d’annonces.',
    'Les ordres d’achat impossibles sous le prix minimum de leur rareté sont écartés.'
  ],
  en: [
    'Automatic recycling respects the threshold set for each rarity.',
    'Manual listings are preserved, and Patient selling uses the configured duration.',
    'Sale estimates rely more on transaction history when there are few listings.',
    'Buy orders below the minimum price for their rarity are skipped.'
  ],
  es: [
    'El reciclaje automático respeta el umbral configurado para cada rareza.',
    'Se conservan los anuncios manuales y el ritmo de venta Paciente usa la duración configurada.',
    'Las estimaciones de venta dan más peso al historial de transacciones cuando hay pocos anuncios.',
    'Se descartan las órdenes de compra por debajo del precio mínimo de su rareza.'
  ]
} as const;

const releaseNotes: Record<ReleaseNotesPlatform, readonly LocalizedReleaseNote[]> = {
  desktop: [
    {
      version: '1.4.0',
      changes: {
        fr: [
          'Sur chaque fiche de compte, consulte tes sons et ton solde de notes. Clique sur Kyara Records pour écouter tes sons en jeu.',
          'Tu peux couper ou réactiver le son du jeu affiché. Les comptes en arrière-plan restent muets.',
          'Choisis Auto ou « Booster précis » pour chaque compte. Si le pilote attend, sa fiche indique pourquoi. Tu peux toujours ouvrir un autre booster à la main.',
          'Le mode Mini et la galerie respectent le réglage de réduction des animations. Les reflets des cartes s’arrêtent quand tu masques la fenêtre.'
        ],
        en: [
          'Each account card shows your sounds and Notes balance. Click Kyara Records to listen in the game.',
          'Mute or unmute the game you’re viewing. Background accounts stay muted.',
          'Choose Auto or “Specific pack” for each account. If the autopilot is waiting, the account card tells you why. You can still open a different pack manually.',
          'Mini mode and the gallery follow your reduced motion preference. Card shimmer pauses when you hide the window.'
        ],
        es: [
          'En la ficha de cada cuenta puedes ver tus sonidos y tu saldo de notas. Haz clic en Kyara Records para escucharlos en el juego.',
          'Puedes activar o silenciar el sonido del juego en pantalla. Las cuentas en segundo plano siguen silenciadas.',
          'Elige Auto o «Sobre específico» en cada cuenta. Si el piloto está esperando, la ficha te explica el motivo. Puedes seguir abriendo otros sobres a mano.',
          'El modo Mini y la galería respetan tu preferencia de reducir el movimiento. Los reflejos de las cartas se detienen al ocultar la ventana.'
        ]
      }
    },
    {
      version: '1.3.11',
      changes: {
        fr: [
          'Le cockpit du mode hybride peut occuper toute la zone de travail, puis revenir à côté du jeu.',
          'Le panneau de réglages peut être agrandi pour lire confortablement les tableaux et le journal.',
          'Le Pack du jour reste en réserve lorsque l’utilisation automatique des boosters bonus et tickets est désactivée.'
        ],
        en: [
          'The hybrid cockpit can fill the workspace and then return alongside the game.',
          'The settings panel can be expanded to make tables and the activity log easier to read.',
          'The daily pack stays in reserve when automatic use of bonus boosters and tickets is disabled.'
        ],
        es: [
          'El panel del modo híbrido puede ocupar toda el área de trabajo y volver a mostrarse junto al juego.',
          'El panel de ajustes se puede ampliar para leer cómodamente las tablas y el registro de actividad.',
          'El sobre del día se conserva cuando está desactivado el uso automático de sobres de bonificación y tickets.'
        ]
      }
    },
    {
      version: '1.3.10',
      changes: {
        fr: [
          'Les modales restent toujours au premier plan, le clic sur le Dock macOS restaure la fenêtre et le thème clair devient 100 % lisible.',
          'Démarrage silencieux sans vol de focus, préférence de réduction dans la barre des menus et mémorisation de la taille de fenêtre.',
          'Messages système, alertes Discord et historique d’activité entièrement traduits en français, anglais et espagnol.'
        ],
        en: [
          'Dialogs stay above the Kyara view, the macOS Dock click restores the window, and the light theme is clear across all views.',
          'Hidden startup no longer steals focus, with a tray-minimize toggle and remembered window bounds.',
          'System messages, Discord alerts, and activity logs are fully localized in French, English, and Spanish.'
        ],
        es: [
          'Las ventanas emergentes quedan por encima de Kyara, el Dock de macOS restaura la app y el tema claro es legible en todas las vistas.',
          'Inicio oculto sin robar el foco, ajuste para minimizar a la bandeja y memoria de tamaño de ventana.',
          'Mensajes del sistema, avisos de Discord e historial de actividad traducidos al francés, inglés y español.'
        ]
      }
    },
    {
      version: '1.3.9',
      changes: {
        fr: [
          'Interface complète traduite en français, anglais et espagnol.',
          'Les jauges et boutons adoptent les courbes Material 3 Expressive tout en préservant les thèmes Kyara.',
          'Amélioration de l’historique des versions localisé.'
        ],
        en: [
          'Full interface localized in French, English, and Spanish.',
          'Progress indicators and buttons adopt Material 3 Expressive motion while preserving Kyara themes.',
          'Localized release history improvements.'
        ],
        es: [
          'Interfaz completa traducida al francés, inglés y español.',
          'Los indicadores y botones adoptan el movimiento Material 3 Expressive conservando los temas de Kyara.',
          'Mejoras en el historial de versiones traducido.'
        ]
      }
    },
    {
      version: '1.3.8',
      changes: {
        fr: [
          'Les fonds, dégradés, couleurs et effets des thèmes Kyara retrouvent leur apparence initiale.',
          'Les boutons et les jauges gardent des animations discrètes qui respectent la réduction des animations.',
          'L’historique des versions reste accessible depuis le numéro de version.'
        ],
        en: [
          'The Kyara themes are back to their original backgrounds, gradients, colors, and effects.',
          'Buttons and gauges retain subtle animations that respect reduced-motion preferences.',
          'Release history remains accessible from the version number.'
        ],
        es: [
          'Los temas de Kyara recuperan sus fondos, degradados, colores y efectos originales.',
          'Los botones e indicadores mantienen animaciones discretas que respetan la preferencia de movimiento reducido.',
          'Puedes seguir consultando el historial desde el número de versión.'
        ]
      }
    },
    {
      version: '1.3.7',
      changes: {
        fr: [
          'Le cockpit et les préférences adoptent les surfaces et commandes Material 3.',
          'Les mises à jour sont téléchargées en arrière-plan. L’installation et le redémarrage se font sur demande.',
          'L’historique des mises à jour est accessible à tout moment depuis le numéro de version.',
          ...marketChanges.fr
        ],
        en: [
          'The cockpit and preferences use Material 3 surfaces and controls.',
          'Updates download in the background. Installation and restart happen on request.',
          'Release history is always available from the version number.',
          ...marketChanges.en
        ],
        es: [
          'El panel y las preferencias adoptan las superficies y los controles de Material 3.',
          'Las actualizaciones se descargan en segundo plano. La instalación y el reinicio se realizan cuando los solicitas.',
          'Puedes consultar el historial de actualizaciones desde el número de versión en cualquier momento.',
          ...marketChanges.es
        ]
      }
    },
    {
      version: '1.3.6',
      changes: {
        fr: [
          'Le cockpit et les vues des comptes ont été redessinés.',
          'Le nouveau K corail s’affiche dans l’application et sur son icône.',
          'Les cartes de collection affichent de nouveaux visuels et effets de rareté.'
        ],
        en: [
          'The cockpit and account views have been redesigned.',
          'The new coral K appears in the app and on its icon.',
          'Collection cards feature new artwork and rarity effects.'
        ],
        es: [
          'Se han rediseñado el panel y las vistas de las cuentas.',
          'La nueva K de color coral aparece en la aplicación y en su icono.',
          'Las cartas de la colección muestran nuevos diseños y efectos de rareza.'
        ]
      }
    }
  ],
  extension: [
    {
      version: '2.9.0',
      changes: {
        fr: [
          'Dans Boosters, suis ta collection de sons et ton solde de notes. Ouvre Kyara Records pour écouter tes sons en jeu.',
          'Laisse le pilote choisir en mode Auto ou sélectionne « Booster précis ». Si ce booster est indisponible ou que ton tirage mythique est réservé à un autre, le pilote attend et t’explique pourquoi.',
          'Dans Envies, autorise l’achat automatique carte par carte et fixe tes budgets. Renaissance peut acheter hors liste si tu l’actives.',
          'Le bouton Scanner analyse le marché sans acheter. La pause bloque les achats suivants, mais une demande déjà envoyée peut aboutir.'
        ],
        en: [
          'In Boosters, track your sound collection and your Notes balance. Open Kyara Records to listen in the game.',
          'Let Auto choose a pack or pick “Specific pack”. If your pack is unavailable or your guaranteed Mythic is reserved for another pack, the autopilot waits and tells you why.',
          'In Wishlist, choose which cards to buy automatically and set a budget for each. Rebirth can buy cards outside your list when enabled.',
          'Scan checks the market without buying. Pausing stops further purchases, but a purchase already in progress may still go through.'
        ],
        es: [
          'En Sobres, consulta tu colección de sonidos y tu saldo de notas. Abre Kyara Records para escucharlos en el juego.',
          'Deja que el piloto elija en modo Auto o selecciona «Sobre específico». Si no está disponible o has reservado la mítica garantizada para otro sobre, el piloto espera y te explica por qué.',
          'En Deseos, elige qué cartas comprar automáticamente y fija un presupuesto por carta. Si activas Renacimiento, el piloto puede comprar fuera de la lista.',
          'Escanear el mercado no genera compras. Al pausar el piloto, una compra ya enviada puede completarse, pero no se iniciarán otras.'
        ]
      }
    },
    {
      version: '2.8.29',
      changes: {
        fr: [
          'Le bouton plein écran est de nouveau accessible depuis le cockpit affiché dans Kyara.games.',
          'Le Pack du jour reste en réserve lorsque l’utilisation automatique des boosters bonus et tickets est désactivée.',
          'L’autorisation d’ouverture automatique du Pack du jour est revérifiée avant la requête ou le clic d’ouverture.'
        ],
        en: [
          'The fullscreen button is available again in the cockpit displayed inside Kyara.games.',
          'The daily pack stays in reserve when automatic use of bonus boosters and tickets is disabled.',
          'Permission to automatically open the daily pack is checked again before the opening request or click.'
        ],
        es: [
          'El botón de pantalla completa vuelve a estar disponible en el panel de Kyara.games.',
          'El sobre del día se conserva cuando está desactivado el uso automático de sobres de bonificación y tickets.',
          'El permiso para abrir automáticamente el sobre del día se comprueba de nuevo antes de la solicitud o del clic de apertura.'
        ]
      }
    },
    {
      version: '2.8.28',
      changes: {
        fr: [
          'Les mises à jour passent uniquement par le Chrome Web Store, sans spam de notifications ni double fenêtre.',
          'Le bouton Annuler des Réglages annule vos modifications en cours et tous les tableaux étroits s’affichent traduits.',
          'Finition complète de la vue plein écran, des textes en page sur Kyara.games et du HUD flottant.'
        ],
        en: [
          'Updates are managed solely through the Chrome Web Store with no notification spam or duplicate popups.',
          'Settings Discard now reverts unsaved edits cleanly and narrow responsive tables are fully localized.',
          'Polish pass on fullscreen layout, in-page Kyara.games labels, and floating HUD sizing.'
        ],
        es: [
          'Las actualizaciones se gestionan solo desde Chrome Web Store, sin avisos repetidos ni ventanas duplicadas.',
          'El botón Descartar de Ajustes revierte los cambios sin guardar y las tablas estrechas se muestran traducidas.',
          'Acabado completo de la vista a pantalla completa, textos en Kyara.games y tamaño del HUD flotante.'
        ]
      }
    },
    {
      version: '2.8.27',
      changes: {
        fr: [
          'Refonte Open-Canvas avec dock flottant en bas, bouton Envies explicite et zéro défilement horizontal.',
          'Les 6 modules du pilote, la checklist du jour et le ROI sont directement visibles dès l’accueil.',
          'Réglages réorganisés par sections avec interrupteurs Material 3 et barre d’enregistrement flottante.'
        ],
        en: [
          'Open-Canvas redesign with a floating bottom dock, explicit Wishlist tab, and zero horizontal scrolling.',
          'All 6 autopilot modules, the daily checklist, and ROI telemetry are visible right from Home.',
          'Section-filtered settings with Material 3 switches and a floating save bar.'
        ],
        es: [
          'Rediseño Open-Canvas con barra inferior flotante, botón Deseos explícito y cero desplazamiento horizontal.',
          'Los 6 módulos del piloto, la lista diaria y el ROI son visibles directamente desde el inicio.',
          'Ajustes filtrados por secciones con interruptores Material 3 y barra flotante para guardar.'
        ]
      }
    },
    {
      version: '2.8.26',
      changes: {
        fr: [
          'Le panneau Chrome retrouve ses fonds, ses couleurs et ses effets Kyara.',
          'Les boutons et les jauges gardent des animations discrètes qui respectent la réduction des animations.',
          'Les notes restent accessibles dans Système & Mises à jour.'
        ],
        en: [
          'The Chrome panel returns to its Kyara backgrounds, colors, and effects.',
          'Buttons and gauges retain subtle animations that respect reduced-motion preferences.',
          'Release notes remain available under System & Updates.'
        ],
        es: [
          'El panel de Chrome recupera sus fondos, colores y efectos de Kyara.',
          'Los botones e indicadores mantienen animaciones discretas que respetan la preferencia de movimiento reducido.',
          'Las notas siguen disponibles en Sistema y actualizaciones.'
        ]
      }
    },
    {
      version: '2.8.25',
      changes: {
        fr: [
          'Le panneau Chrome adopte une interface Material 3 pensée pour rester lisible dans le tiroir.',
          'Les notes de mise à jour restent consultables dans Système & Mises à jour.',
          ...marketChanges.fr
        ],
        en: [
          'The Chrome panel uses a Material 3 interface designed for the drawer.',
          'Release notes are available under System & Updates.',
          ...marketChanges.en
        ],
        es: [
          'El panel lateral de Chrome adopta una interfaz Material 3 diseñada para facilitar la lectura.',
          'Puedes consultar las notas de actualización en Sistema y actualizaciones.',
          ...marketChanges.es
        ]
      }
    },
    {
      version: '2.8.24',
      changes: {
        fr: [
          'Le cockpit Chrome a été redessiné avec le nouveau logo corail.',
          'Le panneau intégré présente plus clairement l’état du pilote et ses commandes.',
          'Les derniers tirages rares reprennent les visuels des cartes Kyara.'
        ],
        en: [
          'The Chrome cockpit has been redesigned with the new coral logo.',
          'The embedded panel makes autopilot status and controls clearer.',
          'Recent rare pulls use the artwork from Kyara cards.'
        ],
        es: [
          'El panel de Chrome se ha rediseñado con el nuevo logotipo coral.',
          'El panel integrado muestra con más claridad el estado y los controles del piloto automático.',
          'Las últimas cartas raras obtenidas muestran el arte de las cartas de Kyara.'
        ]
      }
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

export function getReleaseNotes(
  platform: ReleaseNotesPlatform,
  installedVersion: string,
  language = 'fr'
): readonly ReleaseNote[] {
  const installed = versionParts(installedVersion);
  if (!installed) return [];

  const locale = resolveLanguage(language);
  return releaseNotes[platform]
    .filter(({ version }) => {
      const entry = versionParts(version);
      return entry !== null && compareVersions(entry, installed) <= 0;
    })
    .map(({ version, changes }) => ({ version, changes: changes[locale] }));
}

export function hasUnreadReleaseNotes(notes: readonly ReleaseNote[], seenVersion: string | null | undefined): boolean {
  const latest = notes[0] && versionParts(notes[0].version);
  if (!latest) return false;

  const seen = seenVersion && versionParts(seenVersion);
  return !seen || compareVersions(latest, seen) > 0;
}

interface ReleaseNotesLabels {
  readonly language: SupportedLanguage;
  readonly title: string;
  readonly unreadTitle: string;
  readonly empty: string;
  readonly close: string;
  readonly closeNotes: string;
  readonly history: string;
  readonly closeUpdateConfirmation: string;
  readonly settingsGroup: string;
  readonly version: (version: string) => string;
  readonly installedVersion: (version: string) => string;
  readonly installedStatus: (version?: string) => string;
  readonly whatsNew: (version: string) => string;
}

const releaseNotesLabels: Record<SupportedLanguage, ReleaseNotesLabels> = {
  fr: {
    language: 'fr',
    title: 'Notes de mise à jour',
    unreadTitle: 'Notes de mise à jour non lues',
    empty: 'Aucune note disponible pour cette version.',
    close: 'Fermer',
    closeNotes: 'Fermer les notes de mise à jour',
    history: 'Historique des versions',
    closeUpdateConfirmation: 'Fermer la confirmation de mise à jour',
    settingsGroup: 'Système & Mises à jour',
    version: (version) => `Version ${version}`,
    installedVersion: (version) => `Version installée · v${version}`,
    installedStatus: (version) => version ? `Version v${version} installée` : 'Mise à jour installée',
    whatsNew: (version) => `Nouveautés de la v${version}`
  },
  en: {
    language: 'en',
    title: 'Release notes',
    unreadTitle: 'Unread release notes',
    empty: 'No release notes are available for this version.',
    close: 'Close',
    closeNotes: 'Close release notes',
    history: 'Release history',
    closeUpdateConfirmation: 'Dismiss update confirmation',
    settingsGroup: 'System & Updates',
    version: (version) => `Version ${version}`,
    installedVersion: (version) => `Installed version · v${version}`,
    installedStatus: (version) => version ? `Version v${version} installed` : 'Update installed',
    whatsNew: (version) => `What’s new in v${version}`
  },
  es: {
    language: 'es',
    title: 'Notas de actualización',
    unreadTitle: 'Notas de actualización sin leer',
    empty: 'No hay notas de actualización disponibles para esta versión.',
    close: 'Cerrar',
    closeNotes: 'Cerrar las notas de actualización',
    history: 'Historial de versiones',
    closeUpdateConfirmation: 'Cerrar la confirmación de actualización',
    settingsGroup: 'Sistema y actualizaciones',
    version: (version) => `Versión ${version}`,
    installedVersion: (version) => `Versión instalada · v${version}`,
    installedStatus: (version) => version ? `Versión v${version} instalada` : 'Actualización instalada',
    whatsNew: (version) => `Novedades de la v${version}`
  }
};

export function getReleaseNotesLabels(language = 'fr'): ReleaseNotesLabels {
  return releaseNotesLabels[resolveLanguage(language)];
}
