🌐 [English](README.md) · [Français](README.fr.md) · **Español**

# Kyara Manager

**El compañero open-source completo para [kyara.games](https://kyara.games)**: gestión inteligente de repetidas, venta y reciclaje automáticos, radar de flips y Renacimiento, apertura de sobres con protección **0 ◆**, sala de juegos automática, control multicuenta silencioso y avisos de drops en Discord.

[![Chrome Web Store](https://img.shields.io/badge/Extensi%C3%B3n_Chrome-Chrome_Web_Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/search/Kyara%20Manager)
[![Extension ZIP Release](https://img.shields.io/badge/Extensi%C3%B3n_ZIP-Descargar_v2.8%2B-FF4D2E?style=for-the-badge&logo=github&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Desktop App macOS & Windows](https://img.shields.io/badge/App_Desktop-macOS_%26_Windows-7C3AED?style=for-the-badge&logo=electron&logoColor=white)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

[![MIT License](https://img.shields.io/badge/Licencia-MIT-22C55E?style=flat-square)](LICENSE)
[![Extension Release](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?label=Extension&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/latest)
[![Desktop Release](https://img.shields.io/github/v/release/H1B0B0/kyara-manager?filter=desktop-v*&label=Desktop%20App&style=flat-square)](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest)

---

## Dos ediciones, un mismo motor

Originalmente, **Kyara Manager es una extensión de Chrome (Manifest V3)** pensada para integrarse en tu navegador con panel lateral, modo pantalla completa y HUD flotante sobre `kyara.games`.

Para quienes gestionan **varias cuentas**, quieren **farmear toda la noche sin que Chrome suspenda pestañas**, o buscan **sinergia entre cuentas y avisos automáticos en Discord**, el proyecto también ofrece **Kyara Manager Desktop** (aplicación independiente para macOS Apple Silicon / Intel y Windows), construida sobre el mismo motor de automatización.

> **¿Cuál elegir?**
> - **1 cuenta, instalación en 1 clic dentro de tu navegador habitual** → **Extensión Chrome**
> - **2+ cuentas, farmeo nocturno anti-suspensión, intercambios entre cuentas y Discord `#drop`** → **Aplicación Desktop**

---

## Comparativa: Extensión Chrome vs Aplicación Desktop

| Característica | Extensión Chrome (MV3) | Aplicación Desktop (macOS & Windows) |
| :--- | :--- | :--- |
| **Instalación** | 1 clic desde Chrome Web Store | Instalador `.dmg` (Mac) o `.exe` (Windows) |
| **Tamaño** | Ultraligera (~500 KB) | App Electron independiente (~100 MB) |
| **Cuentas simultáneas** | 1 cuenta por perfil de Chrome | **Multicuenta ilimitada** en una sola ventana (sesiones aisladas) |
| **Farmeo nocturno** | Chrome puede suspender pestañas inactivas | **Modo Anti-Suspensión nocturno** (`powerSaveBlocker`) sin throttling |
| **Modos de uso** | Panel lateral + vista completa + HUD | **Silencioso** (sin web), **Híbrido** (web + copiloto) o **Manual** por cuenta |
| **Sinergia multicuenta** | No (perfiles de navegador aislados) | **Caché de mercado compartida**, **Anti auto-undercut** y **Buscador de intercambios 1 a 1** |
| **Drops en Discord (`#drop`)** | Enfoque Desktop | **Webhook directo o Relay comunitario `#drop`** con plantilla y vista previa en vivo |
| **Actualizaciones** | Automáticas vía Chrome Web Store | **Auto-updater integrado** animado con verificación SHA-512 |
| **Barra de menú / Tray** | No | Icono de bandeja (*Activar todo*, *Pausar todo*, minimizar al tray) |

### Ventajas y desventajas reales

<details open>
<summary><b>Extensión Chrome — Ventajas y desventajas</b></summary>

**Ventajas**
- **Lista en 5 segundos**: instalación en 1 clic desde Chrome Web Store sin instalar software adicional.
- **Muy ligera**: funciona directamente en Chrome, Brave, Edge o Arc.
- **Integración nativa**: panel lateral, pantalla completa y mini-HUD sobre `kyara.games`.
- **Ideal para 1 cuenta** mientras navegas con el navegador abierto.

**Desventajas**
- **1 sola cuenta por perfil**: usar 3 cuentas requiere 3 perfiles/ventanas distintas de Chrome.
- **Suspensión de pestañas**: durante la noche, Chrome puede congelar pestañas en segundo plano para ahorrar RAM.
- **Sin coordinación entre cuentas**: cada perfil escanea el mercado por separado y no detecta intercambios entre tus cuentas.

</details>

<details open>
<summary><b>Kyara Manager Desktop — Ventajas y desventajas</b></summary>

**Ventajas**
- **Multicuenta real en una sola app**: añade todas las cuentas que quieras, con cookies, almacenamiento y ajustes totalmente aislados (`persist:kyara-acc-*`).
- **Diseñada para farmear 24/7**: evita la suspensión del sistema, cero throttling en segundo plano y minimizado en la barra de menú.
- **3 modos por cuenta**:
  - **Silencioso**: farmea en segundo plano desde un panel unificado sin renderizar la web del juego.
  - **Híbrido**: muestra `kyara.games` con el piloto automático activo (puedes abrir sobres manualmente mientras todo lo demás corre).
  - **Manual**: pausa la automatización en esa cuenta para jugar libremente.
- **Sinergia multicuenta exclusiva**:
  - **Caché de mercado compartida**: un solo escaneo sirve a todas tus cuentas (reduce peticiones API y evita errores `429`).
  - **Protección Anti-Auto-Competencia**: tus cuentas nunca compiten entre sí ni compran sus propios anuncios.
  - **Buscador de intercambios entre cuentas**: detecta intercambios **1 a 1** de la misma rareza y cartas que le faltan a otra cuenta tuya, con acceso directo a `/echanges`.
- **Discord Drops automático (`#drop`)**: publica embeds con la carta, Piedad Mítica, valor ◆ y plantilla personalizable mediante Webhook directo o mediante el relay gratuito incluido ([`discord-relay/`](discord-relay/README.md)) para comunidades sin permisos de administrador.
- **Panel global unificado**: barra de **Piedad Mítica** (`X / 250`) por cuenta, sobres gratuitos y dorados listos, mejores drops y diario unificado.

**Desventajas**
- **Descarga más pesada** (~95–115 MB al incluir su propio motor Chromium aislado).
- **Primer inicio en macOS (Gatekeeper)**: al ser software open-source sin certificado comercial de Apple, macOS puede pedir aprobar la apertura una vez en *Ajustes del Sistema → Privacidad y seguridad → "Abrir de todos modos"*.
- **Inicio de sesión inicial**: debes iniciar sesión una vez por cada cuenta añadida.

</details>

---

## Funciones compartidas (Motor común)

- **Venta automática de repetidas**: selección individual por rareza (**`C · U · R · E · L · M`**), 4 ritmos (*Adaptativo*, *Rápido*, *Normal*, *Paciente*), protección anticrash y reajuste automático de precios.
- **Reciclaje inteligente & Turbo Liquidez**: conserva tus copias mínimas (`keepCopies`), respeta favoritas fijadas y recicla excedentes sin margen neto.
- **Radar de mercado, Flips realistas y Renacimiento**: cálculo conservador en mercados bajistas, compra automática de **Flips**, **Cartas Faltantes**, **Lista de Deseos** y **Enfoque Renacimiento**, respetando tu reserva mínima de Chakra.
- **Sobres y Pity Sniper (0 ◆ de gasto)**: nunca gasta Chakra en sobres de pago; solo abre gratuitos y el Sobre del Día (protege sobres bonus y tickets de Despertar por defecto).
- **Sala de juegos y Misiones automáticas**: reclama misiones y juega los minijuegos diarios respetando los topes.
- **Diario persistente y exportación CSV**: hasta **500 eventos** + historial separado persistente para las **últimas 500 compras automáticas** con exportación a **CSV**.
- **Simulación y protección Anti Rate-Limit**: modo prueba (`dryRun`) y modo seguro multicuenta contra `HTTP 429`.

---

## Instalación rápida

- **Extensión Chrome**: [Chrome Web Store](https://chromewebstore.google.com/search/Kyara%20Manager) o descarga `kyara-manager-cws.zip` desde [Releases](https://github.com/H1B0B0/kyara-manager/releases/latest) y cárgalo en `chrome://extensions`.
- **Aplicación Desktop**: descarga `.dmg` (Apple Silicon `arm64` / Intel `x64`) o `.exe` (Windows) en [**Kyara Manager Desktop (Latest)**](https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest). En macOS, arrástrala a `/Applications`.

## Desarrollo y Arquitectura

Node 24 recomendado: `npm ci && npm run check && npm test && npm run build` (raíz para la extensión y dentro de `desktop/` para la app).
[Changelog](CHANGELOG.md) · [Contribuir](CONTRIBUTING.md) · [Privacidad](PRIVACY.md) · [Licencia MIT](LICENSE)
