import { useState } from 'react';
import { Card, Select } from '../ui';

// Owner-observed order, not numeric device command identifiers.
const MODES = ['Радуга', 'Градиент 2', 'Плавная смена цветов', 'Красный', 'Жёлтый 1', 'Жёлтый 2', 'Зелёный', 'Голубой', 'Тёмно-синий', 'Розовый', 'Выключено'];
export const IndicatorGuide = () => {
  const [current, setCurrent] = useState(-1);
  const [target, setTarget] = useState(0);
  const count = current < 0 ? null : (target - current + MODES.length) % MODES.length;
  return <Card title="Индикатор Fn+Z · ручное переключение">
    <p className="text-sm text-muted mb-3">У индикатора 11 состояний. Программа не читает текущий режим и не эмулирует аппаратный Fn.</p>
    <Select label="Что сейчас видно на полоске" value={current} options={[{ value: -1, label: 'Укажи текущий режим' }, ...MODES.map((label, value) => ({ value, label }))]} onChange={setCurrent} />
    <Select label="Нужный режим" value={target} options={MODES.map((label, value) => ({ value, label }))} onChange={setTarget} />
    {count !== null && <p className="text-sm mt-3">{count ? `Нажми на клавиатуре Fn+Z ${count} раз.` : 'Этот режим уже выбран по указанному состоянию.'}</p>}
    {count !== null && count > 0 && <button className="btn mt-3" onClick={() => setCurrent(target)}>Я переключил</button>}
    <p className="text-xs text-muted mt-3">После ручных переключений или перезапуска клавиатуры укажи состояние заново. Произвольный RGB этим способом не задаётся.</p>
  </Card>;
};
