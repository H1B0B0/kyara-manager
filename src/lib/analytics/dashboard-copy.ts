import { resolveLanguage } from '../i18n/language';

const messages = {
  net: ["Net {0} ◆ (+{1} ◆ vs recyclage {2} ◆)", "{0} ◆ net (+{1} ◆ vs. recycling for {2} ◆)", "{0} ◆ netos (+{1} ◆ frente a reciclar por {2} ◆)"],
  pinned: ["Carte favorite protégée (exclue de l'auto-vente et de l'auto-recyclage)", "Favorite card protected from automatic sale and recycling", "Carta favorita protegida de la venta y el reciclaje automáticos"],
  threshold: ["Seuil Auto-Recycle ({0}) : marché {1} ◆ → {2} ◆ net ≤ {3} ◆ · Recyclage immédiat (+{4} ◆)", "Auto-recycle threshold ({0}): market {1} ◆ → {2} ◆ net ≤ {3} ◆ · Recycle now (+{4} ◆)", "Umbral de reciclaje automático ({0}): mercado {1} ◆ → {2} ◆ netos ≤ {3} ◆ · Reciclar ahora (+{4} ◆)"],
  lessThanRecycle: ["Vente ({0} ◆ → {1} ◆ net après commission) ≤ recyclage sans frais (+{2} ◆) · Recyclage direct", "Sale ({0} ◆ → {1} ◆ after fees) ≤ recycling without fees (+{2} ◆) · Recycle now", "Venta ({0} ◆ → {1} ◆ tras comisiones) ≤ reciclaje sin comisiones (+{2} ◆) · Reciclar ahora"],
  surge: ["📈 En forte hausse (+{0}% sur 7j vs 30j) · Conservation conseillée", "📈 Strong rise (+{0}% over 7d vs. 30d) · Keep this card", "📈 Fuerte subida (+{0}% en 7 días frente a 30) · Se recomienda conservarla"],
  noDemand: ["Aucune demande marché (0 vente 30j) · Recyclage immédiat (+{0} ◆)", "No market demand (0 sales in 30d) · Recycle now (+{0} ◆)", "Sin demanda (0 ventas en 30 días) · Reciclar ahora (+{0} ◆)"],
  unknownPrice: ["Prix de marché inconnu", "Unknown market price", "Precio de mercado desconocido"],
  legendary: ["Légendaire en surplus : mise en vente conseillée à {0} ◆ (net {1} ◆)", "Spare legendary · List for {0} ◆ ({1} ◆ net)", "Legendaria sobrante · Anunciar por {0} ◆ ({1} ◆ netos)"],
  aboveThreshold: ["Vente estimée à {0} ◆ ({1} ◆ nets), au-dessus du seuil de recyclage de {2} ◆ nets", "Estimated sale of {0} ◆ ({1} ◆ net), above the {2} ◆ net recycling threshold", "Venta estimada en {0} ◆ ({1} ◆ netos), por encima del umbral de reciclaje de {2} ◆ netos"],
  turbo: ["⚡ Turbo Liquidité : vente estimée à {0} ◆ ({1} ◆ nets) · Seuil de recyclage {2} ◆ nets", "⚡ Turbo Liquidity: estimated sale for {0} ◆ ({1} ◆ net) · {2} ◆ net recycling threshold", "⚡ Liquidez Turbo: venta estimada en {0} ◆ ({1} ◆ netos) · Umbral de reciclaje de {2} ◆ netos"],
  flash: ["⚡ Vente Flash Krach (-{0}% vs 7j) : placé à {1} ◆ · Net {2} ◆ (+{3} ◆ vs recyclage)", "⚡ Flash sale during a market drop (-{0}% vs. 7d) · List for {1} ◆ · {2} ◆ net (+{3} ◆ vs. recycling)", "⚡ Venta relámpago durante una caída (-{0}% frente a 7 días) · Anunciar por {1} ◆ · {2} ◆ netos (+{3} ◆ frente al reciclaje)"],
  crash: ["Krach boursier ({0} ◆) : vente nette ({1} ◆) trop proche du recyclage ({2} ◆)", "Market drop ({0} ◆) · Net sale ({1} ◆) is too close to recycling ({2} ◆)", "Caída de mercado ({0} ◆) · Venta neta ({1} ◆) demasiado cercana al reciclaje ({2} ◆)"],
  stalled: ["Vente stagnante pour une {0} (~{1} vte/48h) · Recyclage {2} ◆ conseillé", "Slow-moving card of this rarity (~{1} sales in 48h) · Recycle for {2} ◆", "Venta estancada de esta rareza (~{1} ventas en 48 h) · Reciclar por {2} ◆"],
  slow: ["Vente lente sur 12h-48h ({0}% probabilité 12h) · Évite de saturer l'un des 10 créneaux", "Slow sale over 12–48h ({0}% chance in 12h) · Keep a listing slot free", "Venta lenta en 12–48 h ({0}% de probabilidad en 12 h) · Mantener un hueco libre"],
  lowMargin: ["Rentabilité faible : net {0} ◆ vs recyclage immédiat {1} ◆", "Low margin: {0} ◆ net vs. {1} ◆ for immediate recycling", "Margen bajo: {0} ◆ netos frente a {1} ◆ de reciclaje inmediato"],
  lowLiquidity: ["Trop peu liquide ({0} vente(s)/7j) pour un gain net de {1} ◆", "Thin market ({0} sales in 7d) for {1} ◆ net", "Poca demanda ({0} ventas en 7 días) para {1} ◆ netos"],
  atFloor: ["Marché saturé au prix plancher ({0} ◆) · recyclage {1} ◆ conseillé", "Market saturated at the price floor ({0} ◆) · Recycle for {1} ◆", "Mercado saturado en el precio mínimo ({0} ◆) · Reciclar por {1} ◆"],
  recycleDisabledSell: ["Recyclage désactivé pour {0} : mise en vente à {1} ◆ (net {2} ◆)", "Recycling disabled for this rarity · List for {1} ◆ ({2} ◆ net)", "Reciclaje desactivado para esta rareza · Anunciar por {1} ◆ ({2} ◆ netos)"],
  recycleDisabledHold: ["Recyclage désactivé pour {0} · Conservation conseillée", "Recycling disabled for this rarity · Keep this card", "Reciclaje desactivado para esta rareza · Se recomienda conservarla"],
  fastSuffix: [" · ⚡ vente rapide", " · ⚡ fast sale", " · ⚡ venta rápida"],
  patientSuffix: [" · 🕰 vente patiente", " · 🕰 patient sale", " · 🕰 venta paciente"],
  sellTitle: ["Mise en vente conseillée", "Listing recommended", "Se recomienda anunciar"],
  recycleTitle: ["Recyclage conseillé", "Recycling recommended", "Se recomienda reciclar"],
  holdTitle: ["Conservation (HODL)", "Hold this card", "Conservar la carta"],
  protectedTitle: ["Carte Protégée", "Protected card", "Carta protegida"],
  card: ["Carte #{0}", "Card #{0}", "Carta n.º {0}"],
  soon: ["Rapide (< 12h)", "Fast (< 12h)", "Rápida (< 12 h)"],
  medium: ["Moyen (~24h)", "Average (~24h)", "Media (~24 h)"],
  later: ["Lent (> 48h)", "Slow (> 48h)", "Lenta (> 48 h)"],
  gain: ["{0} ◆ net (+{1} ◆ net vs {2} ◆ recyclage)", "{0} ◆ net (+{1} ◆ vs. {2} ◆ recycling)", "{0} ◆ netos (+{1} ◆ frente a {2} ◆ de reciclaje)"],
  breakEven: ["{0} ◆ net (vs {1} ◆ recyclage)", "{0} ◆ net (vs. {1} ◆ recycling)", "{0} ◆ netos (frente a {1} ◆ de reciclaje)"],
  offer: ["{0} ◆ (Offre min sur {1} annonce(s))", "{0} ◆ (Lowest of {1} listings)", "{0} ◆ (la más baja de {1} ofertas)"],
  noCompetition: ["Aucune concurrence directe", "No direct competition", "Sin competencia directa"],
  expired: ["Session expirée ou non connectée sur kyara.games.", "Session expired or signed out of kyara.games.", "La sesión ha caducado o no has iniciado sesión en kyara.games."],
  connecting: ["Connexion à kyara.games en cours ({0})…", "Connecting to kyara.games ({0})…", "Conectando con kyara.games ({0})…"],
  checkTab: ["vérifie l'onglet", "check the tab", "comprueba la pestaña"],
  signIn: ["Connecte-toi à ton compte sur kyara.games pour activer Kyara Manager.", "Sign in to your kyara.games account to enable Kyara Manager.", "Inicia sesión en tu cuenta de kyara.games para activar Kyara Manager."],
  guest: ["Session invité détectée sur kyara.games — connecte-toi à ton vrai compte Discord avant d’activer le pilote.", "Guest session detected on kyara.games. Sign in with your Discord account before enabling Autopilot.", "Se detectó una sesión de invitado en kyara.games. Inicia sesión con Discord antes de activar el piloto."],
} as const;

export function dashboardCopy(preference: unknown) {
  const language = resolveLanguage(preference ?? 'fr');
  const column = language === 'en' ? 1 : language === 'es' ? 2 : 0;
  return (key: keyof typeof messages, ...values: unknown[]) =>
    messages[key][column].replace(/\{(\d+)\}/g, (placeholder, index: string) => String(values[Number(index)] ?? placeholder));
}
