import { AulaBinding } from './AulaBinding';
import type { Gear, MouseProfile } from '@shared/gear';
import type { YjxMouseConfig } from '@shared/yjx';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BatteryCharging,
  BatteryMedium,
  RefreshCw,
  Usb,
  Mouse,
  Keyboard,
  Headphones,
} from 'lucide-react';
import { MODELS } from '@shared/models';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import { imageFor } from '../assets';
import { activeProfile, useStore, useT, useTn } from '../store';
import { Dropdown } from './ui';
import { Wordmark } from './Wordmark';
import { photos } from './GearControls';
import { StepperField } from './PeripheralUI';

const greetKey = (): 'greetNight' | 'greetMorning' | 'greetDay' | 'greetEvening' => {
  const h = new Date().getHours();
  return h < 6 ? 'greetNight' : h < 12 ? 'greetMorning' : h < 18 ? 'greetDay' : 'greetEvening';
};
const kindOf = (d: Gear) =>
  d.kind ??
  (d.driver === 'rk84'
    ? 'keyboard'
    : ['g403', 'aj', 'yjx'].includes(d.driver)
      ? 'mouse'
      : ['g435', 'hc', 'bt'].includes(d.driver)
        ? 'headset'
        : 'other');

function GearCard({ d }: { d: Gear }) {
  const ru = useStore((s) => s.prefs.language === 'ru');
  const [profile, setProfile] = useState<MouseProfile | YjxMouseConfig | null>(null);
  const [busy, lock] = useState(false);
  const [battery, charge] = useState(d.battery);
  const img = photos['../assets/gear/' + d.photo + '.png'] ?? photos['../assets/gear/' + d.photo + '.jpg'] ?? photos['../assets/gear/' + d.photo + '.webp'];
  const kind = kindOf(d),
    Icon = kind === 'mouse' ? Mouse : kind === 'keyboard' ? Keyboard : Headphones;
  const hero = profile && 'stages' in profile ? profile : null,
    yjx = profile && 'dpi' in profile ? profile : null;
  useEffect(() => {
    let active = true;
    if (d.driver === 'g403' || d.driver === 'yjx') {
      const timer = setTimeout(
        async () => {
          try {
            const r = await window.sword.controlGear(
              d.id,
              d.driver === 'g403' ? { type: 'profile' } : { type: 'yjx' },
            );
            if (active && r && typeof r === 'object' && ('stages' in r || 'dpi' in r)) setProfile(r);
          } catch {}
        },
        350 + (d.pid % 500),
      );
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
  }, [d.id, d.driver]);
  const change = async (value: number) => {
    if (busy) return;
    lock(true);
    try {
      if (hero) {
        const result = await window.sword.controlGear(d.id, { type: 'dpi', value });
        if (typeof result === 'number') setProfile({ ...hero, current: result });
      } else if (yjx) {
        const result = await window.sword.controlGear(d.id, {
          type: 'yjx',
          config: { ...yjx, dpi: yxArray(yjx, value) },
        });
        if (result && typeof result === 'object' && 'dpi' in result) setProfile(result);
      }
    } catch {
    } finally {
      lock(false);
    }
  };
  const batteryRead = async () => {
    if (busy) return;
    if (
      d.driver === 'g435' &&
      d.pid === 0x0acb &&
      !window.confirm(
        ru ? 'Проверка может на секунду прервать звук. Продолжить?' : 'Checking may interrupt audio. Continue?',
      )
    )
      return;
    lock(true);
    try {
      const result = await window.sword.controlGear(d.id, { type: 'battery' });
      if (typeof result === 'number') {
        charge(result);
        window.dispatchEvent(
          new CustomEvent('gear:level', {
            detail: { id: d.id, battery: result, measured: new Date().toLocaleTimeString() },
          }),
        );
      }
    } catch {
      charge(null);
    } finally {
      lock(false);
    }
  };
  const name = d.nickname || d.name;
  return (
    <article className="panel p-4 flex flex-col gap-3 min-h-[305px]">
      <div className="h-28 flex justify-center items-center">
        {img ? (
          <img src={img} className="h-full max-w-full object-contain" alt="" />
        ) : (
          <Icon size={56} className="text-muted" />
        )}
      </div>
      <div>
        <p className="text-xs text-muted">{d.brand || name.split(' ')[0]}</p>
        <h3 className="font-semibold text-lg leading-tight">{name}</h3>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="chip chip-ok">{d.link}</span>
        {(battery ?? d.battery) != null && (
          <span className="chip">
            <BatteryMedium size={12} />
            {d.driver === 'g435' ? '≈ ' : ''}
            {battery ?? d.battery}%
          </span>
        )}
      </div>
      <div className="text-sm text-muted">
        {hero
          ? hero.current + ' DPI · ' + 1000 / hero.interval + ' Hz'
          : yjx
            ? yjx.dpi[yjx.dpiIndex] + ' DPI · ' + yjx.pollingRate + ' Hz'
            : d.driver === 'generic'
              ? ru
                ? 'Базовые функции'
                : 'Basic features'
              : kind === 'headset'
                ? ru
                  ? 'Гарнитура'
                  : 'Headset'
                : ru
                  ? 'Параметры в разделе устройства'
                  : 'Settings on device page'}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-auto">
        {(hero || yjx) && (
          <fieldset disabled={busy}>
            <StepperField
              label="DPI"
              value={hero?.current ?? yjx!.dpi[yjx!.dpiIndex]}
              min={hero ? 100 : 50}
              max={hero ? 25600 : 30000}
              step={50}
              onChange={(v) => void change(v)}
            />
          </fieldset>
        )}
        {kind === 'headset' &&
          ['g435', 'hc'].includes(d.driver) &&
          (!d.capabilities || d.capabilities.includes('battery_status')) && (
            <button className="btn btn-sm" disabled={busy} onClick={() => void batteryRead()}>
              {ru ? 'Заряд' : 'Battery'}
            </button>
          )}
        <button
          className="btn btn-primary btn-sm ml-auto"
          onClick={() => useStore.setState({ page: 'gear', selectedGear: d.id })}
        >
          {ru ? 'Настроить' : 'Configure'}
          <ArrowRight size={14} />
        </button>
      </div>
    </article>
  );
}
function yxArray(c: YjxMouseConfig, v: number) {
  return c.dpi.map((n, i) => (i === c.dpiIndex ? v : n));
}

export const Home = ({ gear = [] }: { gear?: Gear[] }) => {
  const t = useT(),
    tn = useTn(),
    s = useStore(),
    ru = s.prefs.language === 'ru';
  const connected = MODELS.filter(
    (m) => s.devices.some((d) => d.modelId === m.id) || s.bluetooth[m.id]?.connected,
  );
  const count = connected.length + gear.length;
  const greeting = ru
    ? {
        greetNight: 'Доброй ночи',
        greetMorning: 'Доброе утро',
        greetDay: 'Добрый день',
        greetEvening: 'Добрый вечер',
      }[greetKey()]
    : t(greetKey());
  const grid = 'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]';
  const kinds = ['keyboard', 'mouse', 'headset', 'other'] as const;
  const [pendingLink, setPendingLink] = useState(false);
  const [showSupport, setSupport] = useState(false);
  function aulaCard(m: (typeof MODELS)[number]) {
    const dev = s.devices.find((d) => d.modelId === m.id),
      bt = dev ? undefined : s.bluetooth[m.id],
      file = s.settings[m.id],
      prof = activeProfile(s, m.id);
    const img = m.variants?.find((v) => v.id === file?.variant)?.image ?? m.image;
    const effect = prof?.keyboard
      ? prof.keyboard.lighting.mode === USER_LIGHT_MODE
        ? t('perKey')
        : tn(m.lightModes?.find((x) => x.mode === prof.keyboard!.lighting.mode)?.name ?? '')
      : null;
    const mouse = prof?.mouse;
    return (
      <article key={m.id} className="panel p-4 flex flex-col gap-3 min-h-[305px]">
        <div className="h-28 flex justify-center">
          <img src={imageFor(img)} alt="" className="h-full max-w-full object-contain" draggable={false} />
        </div>
        <div>
          <p className="text-xs text-muted">{m.brand}</p>
          <h3 className="font-semibold text-lg">{file?.nickname || m.name}</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip chip-ok">
            {dev ? (dev.link === 'usb' ? t('usb') : t('wireless')) : t('bluetooth')}
          </span>
          {dev?.battery != null && (
            <span className="chip">
              {dev.charging ? <BatteryCharging size={12} /> : <BatteryMedium size={12} />} {dev.battery}%
            </span>
          )}
          {bt?.pct != null && <span className="chip">{bt.pct}%</span>}
        </div>
        <div className="text-sm text-muted">
          {mouse
            ? mouse.dpiStages[mouse.dpiActive] + ' DPI · ' + mouse.polling + ' Hz'
            : effect
              ? [effect, prof?.name].filter(Boolean).join(' · ')
              : ''}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-auto">
          {file && dev && (
            <Dropdown
              value={file.activeProfile}
              options={file.profiles.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(id) => s.setActiveProfile(m.id, id)}
              minWidth={130}
            />
          )}
          <button className="btn btn-primary btn-sm ml-auto" onClick={() => s.select(m.id)}>
            {t('configure')}
            <ArrowRight size={14} />
          </button>
        </div>
      </article>
    );
  }
  return (
    <div className="peripheral-view p-6 flex flex-col gap-5 fade-in max-w-7xl">
      <header className="flex gap-3 items-center">
        <Wordmark size={21} logo />
        <div className="flex-1" />
        <span className="text-sm tabular-nums text-muted">
          {count}{' '}
          {ru
            ? count % 100 >= 11 && count % 100 <= 14
              ? 'устройств'
              : count % 10 === 1
                ? 'устройство'
                : [2, 3, 4].includes(count % 10)
                  ? 'устройства'
                  : 'устройств'
            : 'devices'}
        </span>
        <button
          className="btn btn-icon"
          title={ru ? 'Сканировать снова' : 'Rescan'}
          aria-label={ru ? 'Сканировать снова' : 'Rescan'}
          onClick={() => {
            void window.sword.rescan();
            window.dispatchEvent(new Event('gear:rescan'));
          }}
        >
          <RefreshCw size={17} />
        </button>
      </header>
      <AulaBinding pendingOnly onPending={setPendingLink} />
      <h1 className="text-2xl font-semibold">
        {greeting}
        {s.prefs.userName ? ', ' + s.prefs.userName : ''}
      </h1>
      {count === 0 && !pendingLink ? (
        <div className="panel text-center p-10">
          <Usb className="mx-auto mb-4 text-muted" size={40} />
          <h2 className="h2">{ru ? 'Подключите устройство' : 'Connect a device'}</h2>
          <button className="btn mt-4" onClick={() => setSupport(!showSupport)}>
            {ru ? 'Поддерживаемые устройства' : 'Supported devices'}
          </button>
          {showSupport && (
            <p className="mt-3 text-muted">AULA, Logitech, Royal Kludge, AJAZZ, HyperX, SteelSeries</p>
          )}
        </div>
      ) : count > 3 ? (
        kinds.map((kind) => {
          const a = connected.filter((m) => m.kind === kind),
            g = gear.filter((d) => kindOf(d) === kind);
          if (!a.length && !g.length) return null;
          const name = ru
            ? { keyboard: 'Клавиатуры', mouse: 'Мыши', headset: 'Наушники', other: 'Другие' }[kind]
            : { keyboard: 'Keyboards', mouse: 'Mice', headset: 'Headsets', other: 'Other' }[kind];
          return (
            <section key={kind}>
              <h2 className="h2 mb-3">{name}</h2>
              <div className={grid}>
                {a.map(aulaCard)}
                {g.map((d) => (
                  <GearCard key={d.id} d={d} />
                ))}
              </div>
            </section>
          );
        })
      ) : (
        <div className={grid}>
          {kinds.flatMap((k) => [
            ...connected.filter((m) => m.kind === k).map(aulaCard),
            ...gear.filter((d) => kindOf(d) === k).map((d) => <GearCard key={d.id} d={d} />),
          ])}
        </div>
      )}
      {connected.length > 0 && (
        <details className="panel p-4">
          <summary className="cursor-pointer font-semibold">{t('tips')}</summary>
          <p className="mt-2 text-sm text-muted">{t('tip1')}</p>
        </details>
      )}
    </div>
  );
};
