import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { UpdateState } from '@shared/ipc';
import { useStore } from '../store';
import { Card, Toggle } from './ui';

export function UpdatesPanel() {
  const [state, set] = useState<UpdateState>();
  const prefs = useStore((s) => s.prefs);
  const save = useStore((s) => s.setPrefs);
  useEffect(() => {
    const off = window.aula.onUpdate(set);
    void window.aula.updateState().then(set);
    return off;
  }, []);
  const status = state?.status ?? 'idle';
  const labels = {
    idle: 'Стабильные выпуски на GitHub',
    checking: 'Проверяем GitHub…',
    upToDate: 'Установлена последняя версия',
    available: 'Доступна версия ' + state?.latest,
    downloading: 'Загружено ' + state?.progress + '%',
    ready: 'Обновление загружено. Установка начнётся после завершения текущих операций.',
    installing: 'Устанавливаем обновление и перезапускаем Aula Sword…',
    error: state?.error,
  };
  return (
    <Card title={'Aula Sword ' + (state?.current ?? '')}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <span className="text-sm" role="status">
          {labels[status]}
        </span>
        <button
          className="btn"
          disabled={status === 'checking' || status === 'downloading' || status === 'installing'}
          onClick={() => {
            if (status === 'ready') window.aula.updateInstall();
            else void window.aula.updateCheck();
          }}
        >
          <RefreshCw size={15} />
          Обновить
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
