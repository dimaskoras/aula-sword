import {DevicePhoto} from './DevicePhoto';
import { BatteryCharging, BatteryMedium, Bluetooth, Cable, Radio, RefreshCw, Moon } from 'lucide-react';
import { modelById } from '@shared/models';
import { imageFor } from '../assets';
import { useStore, useT, useTn } from '../store';
import { Card } from './ui';
import { BatteryCard } from './BatteryCard';

import {KeyboardView} from './keyboard/KeyboardView';
export const Overview = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const tn = useTn();
  const model = modelById(modelId)!;
  const dev = useStore((s) => s.deviceFor(modelId));
  const variant = useStore((s) => s.settings[modelId]?.variant);
  const image = model.variants?.find((v) => v.id === variant)?.image ?? model.image;
  const online = !!dev;
  const bluetooth = useStore((s) => s.bluetooth[modelId]);
  const bt = !online && bluetooth?.connected ? bluetooth : undefined;
  const keyboard = useStore(s => s.settings[modelId]?.profiles.some(p=>p.id===s.settings[modelId].activeProfile && !!p.keyboard));
  const ru=useStore(s=>s.prefs.language==='ru');
  const statsOn = useStore((s) => s.prefs.batteryStats);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5">
      <section className={keyboard ? "panel keyboard-home xl:col-span-2" : "panel overflow-hidden"}>
        <div className="flex items-stretch">
          <div className="p-4 flex flex-wrap items-center gap-2.5 flex-1">
            <div className="text-xs font-semibold text-muted">{model.brand}</div>
            <h1 className="text-xl leading-tight font-semibold tracking-tight">{model.name}</h1>
            <div className="flex items-center gap-2 flex-wrap mt-2">
              <span className={`chip ${online || bt ? 'chip-ok' : ''}`}>
                {online ? (dev.link === 'usb' ? <Cable size={13} /> : <Radio size={13} />) : bt ? <Bluetooth size={13} /> : null}
                {online ? (dev.link === 'usb' ? t('usb') : t('wireless')) : bt ? t('bluetooth') : t('disconnected')}
              </span>
              {dev?.battery !== null && dev?.battery !== undefined ? (
                <span className="chip">{dev.charging ? <BatteryCharging size={13} /> : <BatteryMedium size={13} />}{dev.battery}% {dev.charging ? `· ${t('charging')}` : ''}</span>
              ) : bt?.pct != null && (
                <span className="chip"><BatteryMedium size={13} />{bt.pct}%</span>
              )}
              {dev?.live?.sensor && <span className="chip">{t('sensor')} {dev.live.sensor}</span>}
              {dev?.live?.receiver8k && <span className="chip">8K {t('receiver')}</span>}
              {dev?.note === 'asleep' && <span className="chip chip-warn"><Moon size={13} />{t('asleep')}</span>}
              {online && <button className="btn btn-ghost btn-sm" onClick={() => void window.sword.rescan()}><RefreshCw size={13} />{t('refresh')}</button>}
            </div>
            {modelId==='qk75'&&bt?.pct==null&&<p className="text-sm text-muted mt-2">{ru?'Заряд на клавиатуре — Fn + Enter. Процент в Swordry доступен, когда его передаёт Windows по Bluetooth.':'Press Fn + Enter on the keyboard. Swordry shows the battery level when Windows reports it via Bluetooth.'}</p>}
          </div>
          {!keyboard && <div className="w-[300px] shrink-0 relative flex items-center justify-center p-3">
            <DevicePhoto src={imageFor(image)} alt={model.name} className="w-full object-contain" draggable={false} />
          </div>}
        </div>
        {keyboard && model.layout && <div className="px-5 pb-5"><KeyboardView key={modelId} modelId={modelId} keys={model.layout}/></div>}
      </section>
      <Card title={t('specs')}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
          {model.specs.map((s) => (
            <div key={s.label} className="flex flex-col gap-0.5">
              <dt className="label">{tn(s.label)}</dt>
              <dd className="text-sm">{tn(s.value)}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {statsOn && (model.features.battery || dev?.battery != null || (model.protocol==='qk75'&&bt?.pct!=null)) && <div className="xl:col-span-2"><BatteryCard modelId={modelId} /></div>}
    </div>
  );
};
