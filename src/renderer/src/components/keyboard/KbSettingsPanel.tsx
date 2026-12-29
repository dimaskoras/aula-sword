import {TruckPanel} from './TruckPanel';
import { modelById } from '@shared/models';
import { activeProfile, useStore, useT, useTn } from '../../store';
import { Card, Select, Toggle } from '../ui';

export const KbSettingsPanel = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const tn = useTn();
  const model = modelById(modelId)!;
  const profile = useStore((s) => activeProfile(s, modelId));
  const update = useStore((s) => s.updateProfile);
  const call = useStore((s) => s.call);
  const ru = useStore((s) => s.prefs.language === 'ru');
  const dev = useStore((s) => s.deviceFor(modelId));
  const blackout = useStore((s) => s.settings[modelId]?.displayBlackout !== false);
  const setBlackout = useStore((s) => s.setDisplayBlackout);
  const kb = profile?.keyboard;
  if (!kb) return null;
  const set = (key: string, v: number): void => update(modelId, (p) => { if (p.keyboard) p.keyboard.settings[key] = v; }, 'settings');
  const label = (key: string, fallback: string): string => ({ winLock: t('winLock'), altF4: t('altF4'), altTab: t('altTab'), fnSwitch: t('fnSwitch'), sleep: t('sleep'), response: t('response') } as Record<string, string>)[key] ?? fallback;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {model.protocol==='qk75' && <Card title={model.brand+' '+model.name+' · VIA'}>
        <p className="text-sm">{ru?'Штатная подсветка RGB Matrix':'Stock RGB Matrix'}</p>
        <p className="mt-2 text-sm text-muted">{ru?'Чтобы изменить нажатие или повороты, откройте «Клавиши» и нажмите на колёсико.':'Open Keys to configure the wheel.'}</p>
      </Card>}
      {modelId==='s75pro' && <TruckPanel ru={ru} usb={dev?.link==='usb'}/>}
      {model.protocol!=='qk75'&&<Card title={t('kbConfig')}>
        {(model.settings ?? []).map((s) =>
          s.type === 'check' ? (
            <Toggle key={s.key} label={label(s.key, s.label)} on={!!kb.settings[s.key]} onChange={(v) => set(s.key, v ? 1 : 0)} />
          ) : (
            <Select key={s.key} label={label(s.key, s.label)} value={kb.settings[s.key] ?? s.default} options={(s.options ?? []).map(([v, l]) => ({ value: v, label: tn(l) }))} onChange={(v) => set(s.key, v)} />
          ),
        )}
        {model.features.displayBlackout && (
          <Toggle label={t('displayBlackout')} hint={t('displayBlackoutHint')} on={blackout} onChange={(v) => setBlackout(modelId, v)} />
        )}
      </Card>}
      {model.features.clock && (
        <Card title={t('syncClock')}>
          <p className="text-sm text-muted mb-3">{new Date().toLocaleString()}</p>
          {modelId === 'l99' && <p className="text-sm text-muted mb-3">{ru
            ? 'Синхронизация может очистить показания системы и погоды на экране.'
            : 'Syncing can clear system and weather readings on the keyboard screen.'}</p>}
          <button className="btn" disabled={!dev} onClick={() => {
            void call<'ack-only'>(modelId, 'syncTime', 1).then(result => {
              if (result === 'ack-only') useStore.getState().toast(
                ru ? 'Клавиатура приняла команду. Сверьте время на экране.' : 'Keyboard acknowledged the command. Check the time on its screen.', 'ok');
            }).catch(() => undefined);
          }}>{t('syncClock')}</button>
        </Card>
      )}
    </div>
  );
};
