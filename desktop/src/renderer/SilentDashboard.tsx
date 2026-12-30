import React, { useLayoutEffect, useMemo, useRef } from 'react';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus, CatalogPayload, CockpitDrawerBounds, SharedHubStats } from '../shared/types';
import { nextBoosterBoundary, watchBoosterBoundary } from '../../../src/sidepanel/components/common/BoosterPolicy';
import { accountBoosterState } from './account-boosters';
import { AccountCard } from './AccountCard';
import { ConnectionGuide } from './ConnectionGuide';
import { MultiAccountSummary, TradeSummary } from './MultiAccountSummary';
import { CockpitDrawer } from './CockpitDrawer';
import { CollectionsPanel } from './CollectionsPanel';
import { ActivityPanel } from './ActivityPanel';
import { EconomyPanel } from './EconomyPanel';
import { TrophyShowcase } from './TrophyShowcase';
import { NextRewardRadar } from './NextRewardRadar';
import type { InspectableCard } from './CardFoilModal';
import './styles/dashboard.css';

export type SilentTab = 'accounts' | 'collections' | 'activity' | 'economy';
const TAB_ORDER: SilentTab[] = ['accounts', 'collections', 'activity', 'economy'];

interface Props {
  accounts: AccountSnapshot[];
  activeTab: SilentTab;
  selectedAccountId: string | null;
  accountScope: 'all' | 'single';
  settingsDrawerAccountId: string | null;
  modalOpen: boolean;
  sharedHub?: SharedHubStats;
  autoTradeConfig?: AutoTradeConfig;
  autoTradeStatus?: AutoTradeStatus;
  onTabChange: (tab: SilentTab) => void;
  onInspectCard: (card: InspectableCard) => void;
  onSelectAccount: (id: string) => void;
  onOpenCockpit: (id: string) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onSendCommand: (id: string, command: Record<string, any>) => void;
  onOpenSettings: (accountId: string) => void;
  onCloseSettings: () => void;
  onConnectAccount: (accountId: string) => void;
  onDrawerBounds: (drawer: CockpitDrawerBounds | null) => void;
  onLoadCatalog: () => Promise<CatalogPayload>;
  onUpdateAutoTrade: (patch: Partial<AutoTradeConfig>) => void;
  onRunAutoTrades: () => void;
  onOpenReadyBoosters: () => Promise<void>;
  onSyncScope: () => Promise<void>;
}

/** Main Arrière-plan workspace with adaptive 1-account/multi-account views and docked CockpitDrawer. */
export const SilentDashboard: React.FC<Props> = ({
  accounts,
  activeTab,
  selectedAccountId,
  accountScope,
  settingsDrawerAccountId,
  modalOpen,
  sharedHub,
  autoTradeConfig,
  autoTradeStatus,
  onTabChange,
  onInspectCard,
  onSelectAccount,
  onOpenCockpit,
  onPatchSettings,
  onSendCommand,
  onOpenSettings,
  onCloseSettings,
  onConnectAccount,
  onDrawerBounds,
  onLoadCatalog,
  onUpdateAutoTrade,
  onRunAutoTrades,
  onOpenReadyBoosters,
  onSyncScope
}) => {
  const drawerAccount = useMemo(
    () => (settingsDrawerAccountId ? accounts.find((a) => a.account.id === settingsDrawerAccountId) || null : null),
    [accounts, settingsDrawerAccountId]
  );

  const scopedAccounts = useMemo(() => {
    if (accountScope === 'all') return accounts;
    const selected = accounts.find(({ account }) => account.id === selectedAccountId);
    return selected ? [selected] : accounts.slice(0, 1);
  }, [accounts, accountScope, selectedAccountId]);
  const [, refreshBoosterStatus] = React.useReducer(n => n + 1, 0);
  const nextBoundary = Math.min(...scopedAccounts.map(snap => {
    const { dashboard, settings } = accountBoosterState(snap);
    return nextBoosterBoundary(dashboard, settings);
  }));
  React.useEffect(() => watchBoosterBoundary(nextBoundary, refreshBoosterStatus), [nextBoundary]);
  const isMulti = scopedAccounts.length > 1;
  const scopeKey = accountScope === 'all' ? 'all' : scopedAccounts[0]?.account.id;
  const isFullHeightTab = activeTab === 'collections' || activeTab === 'activity' || activeTab === 'economy';

  const prevTabRef = useRef<SilentTab>(activeTab);
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Keep the direction on this keyed panel through polling and StrictMode renders.
    const panel = panelRef.current;
    if (!panel || prevTabRef.current === activeTab) return;
    panel.dataset.tabDir = TAB_ORDER.indexOf(activeTab) > TAB_ORDER.indexOf(prevTabRef.current)
      ? 'forward' : 'backward';
    prevTabRef.current = activeTab;
  }, [activeTab]);

  return (
    <div className="silent-layout">
      <div className={`silent-scroll ${isFullHeightTab ? 'silent-scroll--fullheight' : ''}`}>
        <div
          key={activeTab}
          ref={panelRef}
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          className={`km-panel-enter${isFullHeightTab ? '' : ' dashboard'}`}
          style={
            isFullHeightTab
              ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }
              : undefined
          }
        >
          {activeTab === 'accounts' && (
            <>
              <MultiAccountSummary
                key={scopeKey}
                accounts={scopedAccounts}
                onOpenReadyBoosters={onOpenReadyBoosters}
                onSyncScope={onSyncScope}
              />
              <ConnectionGuide accounts={scopedAccounts} onConnect={onConnectAccount} />
              <div className={`accounts-grid${!isMulti ? ' accounts-grid--single' : ''}`}>
                {scopedAccounts.map((snap, idx) => (
                  <AccountCard
                    key={snap.account.id}
                    snap={snap}
                    staggerIndex={idx}
                    isSelected={accountScope === 'single' && snap.account.id === selectedAccountId}
                    isSettingsOpen={snap.account.id === settingsDrawerAccountId}
                    onSelect={onSelectAccount}
                    onPatchSettings={onPatchSettings}
                    onSendCommand={onSendCommand}
                    onOpenSettings={onOpenSettings}
                    onOpenCockpit={onOpenCockpit}
                    onConnect={onConnectAccount}
                  />
                ))}
                {!isMulti && scopedAccounts[0] && (
                  <NextRewardRadar
                    account={scopedAccounts[0]}
                    onOpenCollections={() => onTabChange('collections')}
                  />
                )}
              </div>
              {isMulti && (
                <TradeSummary
                  accounts={scopedAccounts}
                  sharedHub={sharedHub}
                  autoTradeStatus={autoTradeStatus}
                  onRunAutoTrades={onRunAutoTrades}
                  onOpenDetails={() => onTabChange('collections')}
                />
              )}
              <TrophyShowcase
                accounts={scopedAccounts}
                onInspectCard={onInspectCard}
                onOpenActivity={() => onTabChange('activity')}
              />
            </>
          )}

          {activeTab === 'collections' && (
            <CollectionsPanel
              key={scopeKey}
              accounts={scopedAccounts}
              selectedAccountId={selectedAccountId}
              autoTradeConfig={autoTradeConfig}
              autoTradeStatus={autoTradeStatus}
              onLoadCatalog={onLoadCatalog}
              onUpdateAutoTrade={onUpdateAutoTrade}
              onRunAutoTrades={onRunAutoTrades}
              onInspectCard={onInspectCard}
            />
          )}

          {activeTab === 'activity' && <ActivityPanel key={scopeKey} accounts={scopedAccounts} onInspectCard={onInspectCard} />}

          {activeTab === 'economy' && <EconomyPanel accounts={scopedAccounts} onInspectCard={onInspectCard} />}
        </div>
      </div>

      {drawerAccount && (
        <CockpitDrawer
          account={drawerAccount}
          accounts={accounts}
          modalOpen={modalOpen}
          onSelectAccount={(id) => {
            onSelectAccount(id);
            onOpenSettings(id);
          }}
          onOpenHybrid={onConnectAccount}
          onClose={onCloseSettings}
          onDrawerBounds={onDrawerBounds}
        />
      )}
    </div>
  );
};
