import React, { useState, useEffect } from 'react';
import type { TabId } from './components/Navigation';
import { Header } from './components/Header';
import { KpiGrid } from './components/KpiGrid';
import { Navigation, TABS } from './components/Navigation';
import { Toast } from './components/Toast';
import { AutopilotTab } from './components/tabs/AutopilotTab';
import { DuplicatesTab } from './components/tabs/DuplicatesTab';
import { MarketTab } from './components/tabs/MarketTab';
import { WishlistTab } from './components/tabs/WishlistTab';
import { currentBoosterDashboard, nextBoosterBoundary, watchBoosterBoundary } from './components/common/BoosterPolicy';
import { BoostersTab } from './components/tabs/BoostersTab';
import { SettingsTab } from './components/tabs/SettingsTab';
import { useDashboard } from './hooks/useDashboard';
import { useSettings } from './hooks/useSettings';
import { useJournal, useCumulativeStats } from './hooks/useJournal';
import { useWishlist } from './hooks/useWishlist';
import { useBestPulls } from './hooks/useBestPulls';
import { UpdateNotice } from './components/UpdateNotice';
import { ReleaseNotesHistory } from './components/ReleaseNotesHistory';
import { t } from '../lib/i18n';
import { resolveListingLimit } from '../lib/analytics/limits';
import { useExtensionReleaseNotes } from './hooks/useExtensionReleaseNotes';
import { openDesktopReleaseUrl } from './components/DesktopPromoBanner';

const VALID_TABS: readonly TabId[] = TABS.map(tab => tab.id);

function resolveInitialTab(): TabId {
  const raw = new URLSearchParams(window.location.search).get('tab');
  return raw && (VALID_TABS as readonly string[]).includes(raw) ? (raw as TabId) : 'autopilot';
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>(resolveInitialTab);
  const [tabDir, setTabDir] = useState<'forward' | 'backward' | 'none'>('none');
  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(() => new Set([resolveInitialTab()]));
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const drawer = new URLSearchParams(window.location.search).get('mode') === 'overlay';
  const { settings, language, updateSettings } = useSettings();
  const releaseNotes = useExtensionReleaseNotes(language);
  const releaseNotesDialog = React.useRef<HTMLDialogElement>(null);
  const releaseNotesTrigger = React.useRef<Element | null>(null);
  const openReleaseNotes = releaseNotes.installedVersion ? () => {
    if (!releaseNotesDialog.current || releaseNotesDialog.current.open) return;
    releaseNotesTrigger.current = document.activeElement;
    releaseNotesDialog.current.showModal();
    void releaseNotes.markRead();
  } : undefined;

  const { dashboard, pinnedCards, loading, error, refresh, scanDeals, togglePin } = useDashboard();
  const [, refreshBoosterStatus] = React.useReducer(n => n + 1, 0);
  const nextBoundary = nextBoosterBoundary(dashboard, settings);
  useEffect(() => watchBoosterBoundary(nextBoundary, refreshBoosterStatus), [nextBoundary]);
  const { journal, buyHistory, clearJournal, clearBuyHistory } = useJournal();
  const { stats, resetRoi } = useCumulativeStats();
  const { wishlist, addWish, removeWish } = useWishlist();
  const { bestPulls, clearBestPulls } = useBestPulls();

  useEffect(() => {
    const search = window.location.search;
    const isOverlay = search.includes('mode=overlay');
    if (isOverlay) {
      document.documentElement.classList.add('km-mode-overlay', 'km-mode-full');
    } else if (search.includes('mode=full')) {
      document.documentElement.classList.add('km-mode-full');
    }
    if (!isOverlay) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          (event.target as HTMLElement).blur();
          return;
        }
        window.parent.postMessage({ type: 'km:close-overlay' }, '*');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const mainRef = React.useRef<HTMLElement>(null);
  const tabScroll = React.useRef<Partial<Record<TabId, number>>>({});
  React.useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = tabScroll.current[activeTab] ?? 0;
  }, [activeTab]);

  const handleTabChange = (tab: TabId) => {
    if (mainRef.current) {
      if (tab === activeTab) {
        mainRef.current.scrollTop = 0;
        return;
      }
      tabScroll.current[activeTab] = mainRef.current.scrollTop;
    }
    const prevIdx = VALID_TABS.indexOf(activeTab);
    const nextIdx = VALID_TABS.indexOf(tab);
    setTabDir(nextIdx > prevIdx ? 'forward' : nextIdx < prevIdx ? 'backward' : 'none');
    setVisitedTabs((visited) => new Set([...visited, tab]));
    setActiveTab(tab);
  };

  const toastTimerRef = React.useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3200);
  };

  const duplicates = dashboard?.duplicates || [];
  const deals = dashboard?.deals || [];
  const trades = dashboard?.trades || [];
  const suggestions = dashboard?.wishlistSuggestions || [];

  return (
    <div className="app-shell">
      <header className="app-header">
        <Header
          dashboard={dashboard}
          loading={loading}
          autopilotEnabled={settings.masterEnabled}
          drawer={drawer}
          activeTab={activeTab}
          onRefresh={() => refresh(true)}
        />

        <KpiGrid
          dashboard={dashboard}
          maxListings={resolveListingLimit(settings, dashboard?.me)}
          drawer={drawer}
          isHomeTab={activeTab === 'autopilot'}
        />
      </header>

      <main ref={mainRef} className="app-main">
        <UpdateNotice
          onOpenReleaseNotes={openReleaseNotes}
          unreadReleaseNotesVersion={releaseNotes.unreadVersion}
          releaseNotesLanguage={language}
        />
        {(error || dashboard?.error) && <div className="connection-notice" role="alert">
          <p>{error || dashboard?.error}</p>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button className="btn btn--ghost btn--xs" onClick={() => void chrome.runtime.sendMessage({ type: 'km:open-kyara-tab' })}>{t('openKyara')}</button>
            {chrome.runtime?.id !== 'kyara-manager-desktop' && (
              <button className="btn btn--ghost btn--xs" onClick={openDesktopReleaseUrl}>
                {t('shellOpenDesktop')}
              </button>
            )}
          </div>
        </div>}
        {settings.dryRun && <p className="connection-notice" role="status">{t('shellSimulation')}</p>}
        {visitedTabs.has('autopilot') && (
          <div
            key="autopilot"
            role="tabpanel"
            id="km-panel-autopilot"
            aria-labelledby="km-tab-autopilot"
            data-tab-dir={activeTab === 'autopilot' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'autopilot' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'autopilot'}
            inert={activeTab !== 'autopilot' ? true : undefined}
          >
            <AutopilotTab
              dashboard={dashboard}
              settings={settings}
              stats={stats}
              journal={journal}
              buyHistory={buyHistory}
              bestPulls={bestPulls}
              drawer={drawer}
              pinnedCount={pinnedCards.size}
              onUpdateSettings={(partial) => { void updateSettings(partial).catch((err) => showToast(err.message)); }}
              onResetRoi={resetRoi}
              onClearJournal={clearJournal}
              onClearBuyHistory={clearBuyHistory}
              onClearBestPulls={clearBestPulls}
              onNavigateTab={handleTabChange}
              onToast={showToast}
            />
          </div>
        )}

        {visitedTabs.has('duplicates') && (
          <div
            key="duplicates"
            role="tabpanel"
            id="km-panel-duplicates"
            aria-labelledby="km-tab-duplicates"
            data-tab-dir={activeTab === 'duplicates' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'duplicates' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'duplicates'}
            inert={activeTab !== 'duplicates' ? true : undefined}
          >
            <DuplicatesTab
              duplicates={duplicates}
              stats={dashboard?.collectionStats}
              activeListings={dashboard?.activeListings || []}
              maxSlots={resolveListingLimit(settings, dashboard?.me)}
              pinnedCards={pinnedCards}
              settings={settings}
              onTogglePin={togglePin}
              onToast={showToast}
              onRefresh={() => refresh(false)}
            />
          </div>
        )}

        {visitedTabs.has('market') && (
          <div
            key="market"
            role="tabpanel"
            id="km-panel-market"
            aria-labelledby="km-tab-market"
            data-tab-dir={activeTab === 'market' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'market' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'market'}
            inert={activeTab !== 'market' ? true : undefined}
          >
            <MarketTab
              deals={deals}
              trades={trades}
              dashboard={dashboard}
              settings={settings}
              onUpdateSettings={(partial) => { void updateSettings(partial).catch((err) => showToast(err.message)); }}
              onToast={showToast}
              onRefresh={() => refresh(true)}
              onScanDeals={scanDeals}
            />
          </div>
        )}

        {visitedTabs.has('wishlist') && (
          <div
            key="wishlist"
            role="tabpanel"
            id="km-panel-wishlist"
            aria-labelledby="km-tab-wishlist"
            data-tab-dir={activeTab === 'wishlist' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'wishlist' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'wishlist'}
            inert={activeTab !== 'wishlist' ? true : undefined}
          >
            <WishlistTab
              wishlist={wishlist.map((wish) => {
                const matching = deals.filter((deal) => deal.characterId === wish.characterId).sort((a, b) => a.buyPrice - b.buyPrice);
                return { ...wish, lowestMarketPrice: matching[0]?.buyPrice ?? null, bestListingId: matching[0]?.listingId ?? null };
              })}
              suggestions={suggestions}
              duplicates={duplicates}
              deals={deals}
              onAddWish={addWish}
              onRemoveWish={removeWish}
              onToast={showToast}
              onRefresh={() => refresh(false, true)}
            />
          </div>
        )}

        {visitedTabs.has('boosters') && (
          <div
            key="boosters"
            role="tabpanel"
            id="km-panel-boosters"
            aria-labelledby="km-tab-boosters"
            data-tab-dir={activeTab === 'boosters' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'boosters' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'boosters'}
            inert={activeTab !== 'boosters' ? true : undefined}
          >
            <BoostersTab
              key={dashboard?.me?.id}
              dashboard={currentBoosterDashboard(dashboard)}
              settings={settings}
              onUpdateSettings={(partial) => { void updateSettings(partial).catch((err) => showToast(err.message)); }}
              onToast={showToast}
              onRefresh={() => refresh(false)}
            />
          </div>
        )}

        {visitedTabs.has('settings') && (
          <div
            key="settings"
            role="tabpanel"
            id="km-panel-settings"
            aria-labelledby="km-tab-settings"
            data-tab-dir={activeTab === 'settings' ? tabDir : undefined}
            className={`tab-panel ${activeTab === 'settings' ? 'is-active' : 'is-inactive'}`}
            aria-hidden={activeTab !== 'settings'}
            inert={activeTab !== 'settings' ? true : undefined}
          >
            <SettingsTab
              settings={settings}
              marketLimits={dashboard?.me?.marketLimits}
              onUpdateSettings={updateSettings}
              onToast={showToast}
              onOpenReleaseNotes={openReleaseNotes}
            />
          </div>
        )}
      </main>

      <Navigation
        activeTab={activeTab}
        onTabChange={handleTabChange}
        duplicatesCount={duplicates.length}
        dealsCount={deals.length}
        wishlistCount={wishlist.length}
      />

      {releaseNotes.installedVersion && (
        <ReleaseNotesHistory
          dialogRef={releaseNotesDialog}
          installedVersion={releaseNotes.installedVersion}
          notes={releaseNotes.notes}
          language={language}
          onClose={() => {
            if (releaseNotesTrigger.current && !releaseNotesTrigger.current.isConnected) {
              document.getElementById('km-tab-settings')?.focus();
            }
          }}
        />
      )}
      <Toast message={toastMessage} />
    </div>
  );
};
