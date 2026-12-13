import { useEffect, useState } from 'react';
import { RefreshCw, Download } from 'lucide-react';
import type { UpdateState } from '@shared/ipc';
import { useStore } from '../store';
import { Card, Toggle } from './ui';

export function UpdatesPanel() {
  const [state, set] = useState<UpdateState>();
  const prefs = useStore((s) => s.prefs);
  const save = useStore((s) => s.setPrefs);
  const busy = useStore((s) => Object.values(s.busy).some(Boolean));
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
    ready: 'Версия ' + state?.latest + ' готова к установке',
    error: state?.error,
  };
  return (
    <Card title={'Aula Sword ' + (state?.current ?? '')}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <span className="text-sm" role="status">
          {labels[status]}
        </span>
        {status === 'ready' ? (
          <button className="btn btn-primary" disabled={busy} onClick={() => window.aula.updateInstall()}>
            Установить и перезапустить
          </button>
        ) : status === 'available' ? (
          <button className="btn btn-primary" onClick={() => void window.aula.updateDownload()}>
            <Download size={15} />
            Скачать
          </button>
        ) : (
          <button
            className="btn"
            disabled={status === 'checking' || status === 'downloading'}
            onClick={() => void window.aula.updateCheck()}
          >
            <RefreshCw size={15} />
            Проверить обновления
          </button>
        )}
      </div>
      <Toggle
        label="Автообновление"
        hint="При запуске и раз в сутки. Установка при выходе из приложения."
        on={prefs.autoDownload && prefs.updateInterval !== 'never'}
        onChange={(on) =>
          void save({ autoDownload: on, updateInterval: on ? 'daily' : 'never', updateChannel: 'stable' })
        }
      />
    </Card>
  );
}
