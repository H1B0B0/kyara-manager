import { useDesktopLocale } from './locale';
import React from 'react';
import { ArrowRight, Info } from 'lucide-react';
import brandIcon from '../../../icons/icon-128.png';
import './styles/onboarding.css';

interface OnboardingHeroProps {
  onConnectFirstAccount: () => void;
}

export const OnboardingHero: React.FC<OnboardingHeroProps> = ({ onConnectFirstAccount }) => {
  const { t } = useDesktopLocale();
  return (
    <div className="setup-view">
      <section className="setup-card km-panel-enter" aria-labelledby="setup-title">
        <div className="setup-card__deck" aria-hidden="true">
          <img width="58" height="58" src={brandIcon} alt="" />
        </div>
        <h1 id="setup-title">{t('onboard.title')}</h1>
        <p>{t('onboard.intro')}</p>
        <button type="button" className="setup-card__connect" onClick={onConnectFirstAccount}>
          {t('onboard.connect')} <ArrowRight size={17} aria-hidden="true" />
        </button>
        <p className="setup-card__note">
          <Info size={17} aria-hidden="true" />
          {t('onboard.defaults')}
        </p>
      </section>
    </div>
  );
};
