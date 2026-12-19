import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore, useT } from '../store';
import { Dropdown } from './ui';
import { LANGUAGES } from '../i18n';
import logo from '../assets/swordry-mark.svg';


/** First-run welcome: language and the name used in greetings. */
export const Onboarding = () => {
  const t = useT();
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const [name, setName] = useState('');
  const finish = (): void => {
    void setPrefs({ userName: name.trim(), onboarded: true }).then(() => {
      const st = useStore.getState();
      const fresh = st.devices.map((d) => d.modelId).find((id) => !(st.prefs.knownDevices ?? []).includes(id));
      if (fresh) useStore.setState({ setupModel: fresh });
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'var(--color-bg)' }}>
      <div className="welcome panel p-8 w-[460px] flex flex-col gap-5">
        <img src={logo} alt="" className="h-14 w-14" draggable={false} />
        <div>

          <h1 className="text-xl font-bold tracking-tight mt-1">{t('welcomeTitle')}</h1>
          <p className="text-muted mt-2">{t('welcomeText')}</p>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">{t('language')}</span>
          <Dropdown value={prefs.language} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} onChange={(v) => void setPrefs({ language: v })} />
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-sm">{t('yourName')}</span>
          <input autoFocus className="input text-base" placeholder={t('yourNamePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) finish(); }} maxLength={32} />
          <span className="text-xs text-muted">{t('yourNameHint')}</span>
        </label>
        <button className="btn btn-primary self-end" onClick={finish}>{t('getStarted')}<ArrowRight size={16} /></button>
      </div>
    </div>
  );
};
