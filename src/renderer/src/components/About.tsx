import { useEffect, useState } from 'react';
import {useStore} from '../store';
import { Card } from './ui';
import { Wordmark } from './Wordmark';
export const About = () => {
const userName=useStore(s=>s.prefs.userName);
const [version, setVersion] = useState('…');
useEffect(() => { void window.aula.buildInfo().then((b) => setVersion(b.version)); }, []);
return <div className="flex flex-col gap-5"><Card title="О программе"><Wordmark size={24} />
<p className="text-sm mt-5">Версия {version}</p><p className="text-sm mt-2">{userName}</p>
<p className="text-sm mt-2">Aula Sword · Windows</p>
<p className="text-sm text-muted mt-4">github.com/dimaskoras/aula-sword</p></Card>
<Card title="Компоненты и происхождение"><p className="text-sm text-muted">Основа: AULA Toolkit 0.3.0, автор Livvaa. Лицензия GPL-3.0-or-later сохранена. Изображения устройств принадлежат AULA.</p>
<p className="text-sm text-muted mt-3">Electron, React, node-hid, Tailwind CSS, Zustand, Lucide. Исследование протоколов: open-aula, OpenMouse, IncottHIDApp, AulaSofwareLinux.</p></Card></div>;
};
