import React, { useMemo, useRef } from 'react';
import type { AccountMode, AccountSnapshot, AutoTradeConfig, AutoTradeStatus, CatalogPayload, CockpitDrawerBounds, SharedHubStats } from '../shared/types';
import { AccountCard } from './AccountCard';
import { ConnectionGuide } from './ConnectionGuide';
import { MultiAccountSummary } from './MultiAccountSummary';
import { CockpitDrawer } from './CockpitDrawer';
import { CollectionsPanel } from './CollectionsPanel';
import { ActivityPanel } from './ActivityPanel';
import { EconomyPanel } from './EconomyPanel';
import { TrophyShowcase } from './TrophyShowcase';
import { NextRewardRadar } from './NextRewardRadar';
import type { InspectableCard } from './CardFoilModal';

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
  onChangeMode: (id: string, mode: AccountMode) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onSendCommand: (id: string, command: Record<string, any>) => void;
  onOpenSettings: (accountId: string) => void;
  onCloseSettings: () => void;
  onConnectAccount: (accountId: string) => void;
  onOpenAccountGame: (accountId: string) => void;
  onDrawerBounds: (drawer: CockpitDrawerBounds | null) => void;
  onLoadCatalog: () => Promise<CatalogPayload>;
  onUpdateAutoTrade: (patch: Partial<AutoTradeConfig>) => void;
  onRunAutoTrades: () => void;
  onOpenReadyBoosters: () => void;
  onSyncScope: () => void;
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
  onChangeMode,
  onPatchSettings,
  onSendCommand,
  onOpenSettings,
  onCloseSettings,
  onConnectAccount,
  onOpenAccountGame,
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

  const isMulti = accounts.length >= 2;
  const isFullHeightTab = activeTab === 'collections' || activeTab === 'activity' || activeTab === 'economy';

  const prevTabRef = useRef<SilentTab>(activeTab);
  const tabDir = (() => {
    const prevIdx = TAB_ORDER.indexOf(prevTabRef.current);
    const nextIdx = TAB_ORDER.indexOf(activeTab);
    if (prevIdx === nextIdx || prevIdx < 0 || nextIdx < 0) return 'none';
    return nextIdx > prevIdx ? 'forward' : 'backward';
  })();
  if (prevTabRef.current !== activeTab) {
    prevTabRef.current = activeTab;
  }

  return (
    <div className="silent-layout">
      <div className={`silent-scroll ${isFullHeightTab ? 'silent-scroll--fullheight' : ''}`}>
        <div
          key={activeTab}
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          data-tab-dir={tabDir}
          className="km-panel-enter"
          style={
            isFullHeightTab
              ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }
              : { display: 'flex', flexDirection: 'column', gap: 20 }
          }
        >
          {activeTab === 'accounts' && (
            <>
              <ConnectionGuide accounts={accounts} onConnect={onConnectAccount} />
              <MultiAccountSummary
                accounts={accounts}
                scopeAccountId={accountScope === 'single' ? selectedAccountId : null}
                sharedHub={sharedHub}
                autoTradeStatus={autoTradeStatus}
                onOpenReadyBoosters={onOpenReadyBoosters}
                onSyncScope={onSyncScope}
                onRunAutoTrades={onRunAutoTrades}
                onOpenSynergyDetails={() => onTabChange('collections')}
              />
              <TrophyShowcase
                accounts={accountScope === 'single' ? accounts.filter((snap) => snap.account.id === selectedAccountId) : accounts}
                onInspectCard={onInspectCard}
                onOpenActivity={() => onTabChange('activity')}
              />
              <NextRewardRadar
                accounts={accounts}
                onConnectAccount={onConnectAccount}
                onOpenCollections={() => onTabChange('collections')}
              />

              <div className={`accounts-grid ${!isMulti ? 'accounts-grid--single' : ''}`}>
                {accounts.map((snap, idx) => (
                  <AccountCard
                    key={snap.account.id}
                    snap={snap}
                    staggerIndex={idx}
                    isSelected={snap.account.id === selectedAccountId}
                    isSettingsOpen={snap.account.id === settingsDrawerAccountId}
                    onSelect={onSelectAccount}
                    onPatchSettings={onPatchSettings}
                    onSendCommand={onSendCommand}
                    onOpenSettings={onOpenSettings}
                    onConnect={snap.needsLogin ? onConnectAccount : onOpenAccountGame}
                  />
                ))}
              </div>
            </>
          )}

          {activeTab === 'collections' && (
            <CollectionsPanel
              accounts={accounts}
              selectedAccountId={selectedAccountId}
              autoTradeConfig={autoTradeConfig}
              autoTradeStatus={autoTradeStatus}
              onLoadCatalog={onLoadCatalog}
              onUpdateAutoTrade={onUpdateAutoTrade}
              onRunAutoTrades={onRunAutoTrades}
              onInspectCard={onInspectCard}
            />
          )}

          {activeTab === 'activity' && <ActivityPanel accounts={accounts} onInspectCard={onInspectCard} />}

          {activeTab === 'economy' && <EconomyPanel accounts={accounts} onInspectCard={onInspectCard} />}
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
          onOpenHybrid={(id) => {
            onCloseSettings();
            onSelectAccount(id);
            onChangeMode(id, 'hybrid');
          }}
          onClose={onCloseSettings}
          onDrawerBounds={onDrawerBounds}
        />
      )}
    </div>
  );
};
