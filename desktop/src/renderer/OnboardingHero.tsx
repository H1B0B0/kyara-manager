import { useDesktopLocale } from './locale';
import React from 'react';
import { Lock, LogIn } from 'lucide-react';

interface OnboardingHeroProps {
  onConnectFirstAccount: () => void;
}

/** Calm, left-aligned native first-launch welcome screen displayed before any Kyara account is connected. */
export const OnboardingHero: React.FC<OnboardingHeroProps> = ({ onConnectFirstAccount }) => {
  const { t } = useDesktopLocale();
  return (
    <div className="onboarding-wrap">
      <section className="onboarding-hero" aria-labelledby="onboarding-title">
        <div>
          <h1 id="onboarding-title" className="onboarding-hero__title">{t('onboard.title')}</h1>
          <p className="onboarding-hero__sub">
            {t('onboard.intro')}
          </p>
        </div>

        <div className="onboarding-checklist">
          <div className="onboarding-check-row is-active">
            <span className="onboarding-check-num">1</span>
            <span>{t('onboard.connectStep')}</span>
          </div>
          <div className="onboarding-check-row">
            <span className="onboarding-check-num">2</span>
            <span>{t('onboard.collectionStep')}</span>
          </div>
          <div className="onboarding-check-row">
            <span className="onboarding-check-num">3</span>
            <span>{t('onboard.pilotStep')}</span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn--primary"
          style={{ padding: '9px 18px', fontSize: 13 }}
          onClick={onConnectFirstAccount}
        >
          <LogIn size={14} aria-hidden="true" /> {t('onboard.connect')}
        </button>

        <p className="onboarding-hero__privacy">
          <Lock size={12} aria-hidden="true" /> {t('onboard.privacy')}
        </p>
      </section>
    </div>
  );
};
