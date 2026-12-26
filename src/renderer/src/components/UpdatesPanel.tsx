import { useEffect, useState } from 'react';
import { Check,RefreshCw } from 'lucide-react';
import type { UpdateState } from '@shared/ipc';
import { useStore } from '../store';
import { Card, Toggle } from './ui';

export function UpdatesPanel() {
  const [state, set] = useState<UpdateState>();
  const prefs = useStore((s) => s.prefs);
  const save = useStore((s) => s.setPrefs);
  useEffect(() => {
    const off = window.sword.onUpdate(set);
    void window.sword.updateState().then(set);
    return off;
  }, []);
  const status = state?.status ?? 'idle';
  const labels = {
    idle: 'Стабильные выпуски на GitHub',
    checking: 'Проверяем GitHub…',
    upToDate: 'Установлена последняя версия',
    available: 'Доступна версия ' + state?.latest,
    downloading: 'Загружено ' + (state?.progress??0) + '%',
    ready: 'Обновление загружено. Установка начнётся после завершения текущих операций.',
    installing: 'Устанавливаем обновление и перезапускаем Swordry…',
    error: state?.error,
  };
  return (
    <Card title={'Swordry ' + (state?.current ?? '')}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <span className="text-sm" role="status">
          {labels[status]}
        </span>
        <button
          className="btn update-progress"
          aria-busy={status==='checking'||status==='downloading'||status==='installing'}
          disabled={status === 'checking' || status === 'downloading' || status === 'installing'}
          onClick={() => {
            if (status === 'ready') window.sword.updateInstall();
            else void window.sword.updateCheck();
          }}
        >
          {status==='downloading'&&<span className="progress-fill" style={{transform:'scaleX('+Math.min(1,Math.max(0,(state?.progress??0)/100))+')'}}/>}
          {status==='upToDate'||status==='ready'?<Check size={15}/>:<RefreshCw size={15} />}
          {status==='downloading'?(state?.progress??0)+'%':status==='ready'?'Установить':'Обновить'}
        </button>
      </div>
      <Toggle
        label="Автообновление"
        hint="При запуске и раз в сутки. Приложение само скачает обновление и перезапустится."
        on={prefs.autoDownload && prefs.updateInterval !== 'never'}
        onChange={(on) =>
          void save({ autoDownload: on, updateInterval: on ? 'daily' : 'never', updateChannel: 'stable' })
        }
      />
    </Card>
  );
}
