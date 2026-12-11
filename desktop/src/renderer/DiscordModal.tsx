import { useDesktopLocale, type DesktopTranslation } from './locale';
import React, { useMemo, useState } from 'react';
import { MessageSquareHeart, Send, RotateCcw, Sparkles, X, Check } from 'lucide-react';
import type { DiscordConfig } from '../shared/types';
import { useDialogA11y } from './useUiPolish';

const DEFAULT_TEMPLATE =
  '✨ Coucou ! **{pseudo}** vient de drop une **{rarity}** : **{card}** ({series}) dans *{pack}* !';

const VARS = ['{pseudo}', '{card}', '{rarity}', '{rarityCode}', '{series}', '{price}', '{pack}', '{pity}', '{account}', '{newBadge}', '{mention}'];

const DEFAULT_CFG: DiscordConfig = {
  enabled: false,
  mode: 'webhook',
  webhookUrl: '',
  relayUrl: '',
  relayMemberKey: '',
  displayName: '',
  mentionUserId: '',
  botUsername: 'Kyara Manager ✨',
  rarities: ['M', 'L'],
  onlyNewCards: false,
  largeImage: false,
  template: DEFAULT_TEMPLATE
};

const SAMPLE_CARD_IMAGE = 'https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png';

function renderPreviewText(draft: DiscordConfig, t: DesktopTranslation): string {
  const pseudo = draft.displayName.trim() || t('discord.exampleName');
  const tokens: Record<string, string> = {
    '{pseudo}': pseudo,
    '{account}': t('common.accountDefault'),
    '{card}': 'Satoru Gojo',
    '{rarity}': t('discord.mythic'),
    '{rarityCode}': 'M',
    '{series}': 'Jujutsu Kaisen',
    '{price}': '950 ◆',
    '{pack}': t('discord.sampleBooster'),
    '{pity}': '241/250',
    '{newBadge}': t('discord.newBadge'),
    '{mention}': draft.mentionUserId ? `@${pseudo}` : pseudo
  };
  let out = draft.template || t('discord.defaultTemplate');
  for (const [k, v] of Object.entries(tokens)) out = out.split(k).join(v);
  return out;
}

export const DiscordModal: React.FC<{
  initial?: DiscordConfig;
  onSave: (cfg: DiscordConfig) => void;
  onTest: (cfg: DiscordConfig) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}> = ({ initial, onSave, onTest, onClose }) => {
  const { t } = useDesktopLocale();
  const dialogRef = useDialogA11y(onClose);
  const [draft, setDraft] = useState<DiscordConfig>({ ...DEFAULT_CFG, ...initial, template: initial?.template || t('discord.defaultTemplate') });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const previewText = useMemo(() => renderPreviewText(draft, t), [draft, t]);

  const toggleRarity = (r: string) => {
    setDraft((prev) => {
      const has = prev.rarities.includes(r);
      if (has && prev.rarities.length <= 1) return prev;
      return { ...prev, rarities: has ? prev.rarities.filter((x) => x !== r) : [...prev.rarities, r] };
    });
  };

  const appendVar = (v: string) => {
    setDraft((prev) => ({
      ...prev,
      template: prev.template.endsWith(' ') || !prev.template ? `${prev.template}${v}` : `${prev.template} ${v}`
    }));
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await onTest(draft);
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || t('discord.testError') });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={dialogRef} className="modal-card discord-modal" role="dialog" aria-modal="true" aria-labelledby="desktop-discord-title" onClick={(e) => e.stopPropagation()}>
        <div className="panel__head">
          <h3 id="desktop-discord-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquareHeart size={18} color="#818cf8" /> {t('discord.title')}
          </h3>
          <button className="btn btn--sm" onClick={onClose} title={t('common.close')}>
            <X size={13} />
          </button>
        </div>

        <label className="discord-switch-row">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
          />
          <span><b>{t('discord.enable')}</b>{' '}{t('discord.matchingDrop')}</span>
        </label>

        <div className="discord-grid">
          <div className="discord-col">
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn--sm ${draft.mode === 'webhook' ? 'btn--primary' : ''}`}
                onClick={() => setDraft({ ...draft, mode: 'webhook' })}
              >
                {t('discord.webhook')}
              </button>
              <button
                type="button"
                className={`btn btn--sm ${draft.mode === 'relay' ? 'btn--primary' : ''}`}
                onClick={() => setDraft({ ...draft, mode: 'relay' })}
              >
                {t('discord.relay')}
              </button>
            </div>

            {draft.mode === 'webhook' ? (
              <div className="field-block">
                <label className="field-lbl">{t('discord.webhookUrl')}</label>
                <input
                  className="input"
                  placeholder="https://discord.com/api/webhooks/..."
                  aria-label={t('discord.webhookUrl')}
                  value={draft.webhookUrl}
                  onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
                />
              </div>
            ) : (
              <>
                <div className="field-block">
                  <label className="field-lbl">{t('discord.relayUrl')}</label>
                  <input
                    className="input"
                    placeholder="https://kyara-drops-relay.workers.dev/drop"
                    aria-label={t('discord.relayUrl')}
                  value={draft.relayUrl}
                    onChange={(e) => setDraft({ ...draft, relayUrl: e.target.value })}
                  />
                </div>
                <div className="field-block">
                  <label className="field-lbl">{t('discord.communityKey')}</label>
                  <input
                    className="input"
                    placeholder={t('discord.openAccess')}
                    aria-label={t('discord.communityKey')}
                  value={draft.relayMemberKey}
                    onChange={(e) => setDraft({ ...draft, relayMemberKey: e.target.value })}
                  />
                </div>
              </>
            )}

            <div className="discord-row-2">
              <div className="field-block">
                <label className="field-lbl">{t('discord.displayName')}</label>
                <input
                  className="input"
                  placeholder={t('discord.displayExample')}
                  aria-label={t('discord.displayName')}
                  value={draft.displayName}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                />
              </div>
              <div className="field-block">
                <label className="field-lbl">{t('discord.mention')}</label>
                <input
                  className="input"
                  placeholder={t('discord.mentionExample')}
                  aria-label={t('discord.mention')}
                  value={draft.mentionUserId}
                  onChange={(e) => setDraft({ ...draft, mentionUserId: e.target.value.replace(/\D/g, '') })}
                />
              </div>
            </div>

            <div className="field-block">
              <label className="field-lbl">{t('discord.rarities')}</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { id: 'M', label: t('discord.mythicOption') },
                  { id: 'L', label: t('discord.legendaryOption') },
                  { id: 'E', label: t('discord.epicOption') },
                  { id: 'R', label: t('discord.rareOption') }
                ].map((r) => {
                  const on = draft.rarities.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={`btn btn--sm ${on ? 'btn--primary' : ''}`}
                      onClick={() => toggleRarity(r.id)}
                    >
                      {on && <Check size={11} />} {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draft.onlyNewCards}
                  onChange={(e) => setDraft({ ...draft, onlyNewCards: e.target.checked })}
                />
                <span>{t('discord.newOnly')}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draft.largeImage}
                  onChange={(e) => setDraft({ ...draft, largeImage: e.target.checked })}
                />
                <span>{t('discord.largeImage')}</span>
              </label>
            </div>
          </div>

          <div className="discord-col">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="field-lbl">{t('discord.template')}</label>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setDraft({ ...draft, template: t('discord.defaultTemplate') })}
                title={t('discord.reset')}
              >
                <RotateCcw size={11} /> {t('discord.default')}
              </button>
            </div>
            <textarea
              className="input discord-textarea"
              rows={3}
              aria-label={t('discord.template')}
              value={draft.template}
              onChange={(e) => setDraft({ ...draft, template: e.target.value })}
            />
            <div className="var-chips">
              {VARS.map((v) => (
                <button key={v} type="button" className="var-chip" onClick={() => appendVar(v)} title={t('discord.insert', { variable: v })}>
                  {v}
                </button>
              ))}
            </div>

            <label className="field-lbl" style={{ marginTop: 4 }}>{t('discord.preview')}</label>
            <div className="discord-preview">
              <div className="discord-msg-head">
                <span className="discord-avatar"><Sparkles size={12} /></span>
                <b>{draft.botUsername || 'Kyara Manager ✨'}</b>
                <span className="discord-bot-tag">APP</span>
                <span className="discord-ts">{t('discord.sampleTime')}</span>
              </div>
              <div className="discord-msg-body">{previewText}</div>
              <div className="discord-embed">
                <div className="discord-embed__top">
                  <div className="discord-embed__main">
                    <div className="discord-embed__author">{draft.displayName.trim() || t('discord.exampleName')} · Kyara.games</div>
                    <div className="discord-embed__title">{t('discord.sampleMythic')}</div>
                    <div className="discord-embed__desc">{t('discord.sampleDescription')}</div>
                    <div className="discord-fields">
                      <div><span>{t('discord.rarity')}</span><b>{t('discord.mythicTag')}</b></div>
                      <div><span>{t('discord.value')}</span><b>950 ◆</b></div>
                      <div><span>{t('discord.pity')}</span><b>241 / 250</b></div>
                      <div><span>{t('discord.series')}</span><b>Jujutsu Kaisen</b></div>
                      <div><span>{t('discord.booster')}</span><b>{t('discord.sampleBooster')}</b></div>
                      <div><span>{t('discord.account')}</span><b>{t('common.accountDefault')}</b></div>
                    </div>
                  </div>
                  {!draft.largeImage && (
                    <img className="discord-embed__thumb" src={SAMPLE_CARD_IMAGE} alt="Satoru Gojou" />
                  )}
                </div>
                {draft.largeImage && (
                  <img className="discord-embed__img-lg" src={SAMPLE_CARD_IMAGE} alt="Satoru Gojou" />
                )}
                <div className="discord-embed__foot">{t('discord.sampleFooter')}</div>
              </div>
            </div>
          </div>
        </div>

        {testResult && (
          <div className={`discord-feedback ${testResult.ok ? 'is-ok' : 'is-err'}`}>
            {testResult.message}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" disabled={testing} onClick={() => void handleTest()}>
            <Send size={13} /> {testing ? t('discord.sending') : t('discord.test')}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
