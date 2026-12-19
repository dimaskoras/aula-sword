import { useEffect, useState } from 'react';
import {useStore} from '../store';
import { Card } from './ui';
import { Wordmark } from './Wordmark';
export const About = () => {
const userName=useStore(s=>s.prefs.userName);
const [version, setVersion] = useState('…');
useEffect(() => { void window.sword.buildInfo().then((b) => setVersion(b.version)); }, []);
return <div className="flex flex-col gap-5"><Card title="О программе"><Wordmark size={24} />
<p className="text-sm mt-5">Версия {version}</p><p className="text-sm mt-2">{userName}</p>
<p className="text-sm mt-2">Swordry · Windows</p>
<p className="text-sm text-muted mt-4" title="https://github.com/dimaskoras/aula-sword">Swordry · GitHub</p></Card>
<Card title="Лицензия"><p className="text-sm text-muted">GPL-3.0-or-later</p></Card></div>;
};
