import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { DesktopLocaleProvider } from './locale';
import { DesktopMotionProvider } from './motion';
import './styles/tokens.css';
import './styles/shell.css';
import './styles/account-card.css';
import './styles/collections.css';
import './styles/activity.css';
import './styles/overlays.css';
import './styles/shiny.css';
import './styles/foil-modal.css';
import './styles/mini-companion.css';
import './styles/economy.css';
import './styles/spells.css';
import './styles/desktop-polish.css';

async function bootstrap(): Promise<void> {
  if (import.meta.env.DEV) {
    const { installDevPreviewIfNeeded } = await import('./dev-preview');
    installDevPreviewIfNeeded();
  }
  const rootEl = document.getElementById('root');
  if (rootEl) {
    ReactDOM.createRoot(rootEl).render(
      <React.StrictMode>
        <DesktopLocaleProvider>
          <DesktopMotionProvider><App /></DesktopMotionProvider>
        </DesktopLocaleProvider>
      </React.StrictMode>
    );
  }
}

void bootstrap();
