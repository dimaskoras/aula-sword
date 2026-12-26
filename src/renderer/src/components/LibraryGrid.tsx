import { useEffect, useRef, useState } from 'react';
import {ChevronLeft, ChevronRight, Film, ImagePlus, X } from 'lucide-react';
import type { LibraryItem } from '@shared/ipc';
import { addFromFile, type DecodedFrame } from '../media';
import { useStore, useT } from '../store';
import { Card } from './ui';

export interface Picked { item: LibraryItem; dataUrl: string; frames?: DecodedFrame[] }

// cache for hover playback
const playing = new Map<string, string>();

export const LibraryGrid = ({ selectedId, onPick, disabled, bare }: { selectedId?: string; onPick: (p: Picked) => void; disabled?: boolean; bare?: boolean }) => {
  const t = useT();
  const toast = useStore((s) => s.toast);
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [hover, setHover] = useState<{ id: string; src: string } | null>(null);
  const rail=useRef<HTMLDivElement>(null);
  const ru=useStore(s=>s.prefs.language==='ru');
  const scroll=(dir:number)=>{
    const el=rail.current;
    el?.scrollBy({left:dir*el.clientWidth*.8,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  const under = useRef<string | null>(null);
  const enter = async (it: LibraryItem): Promise<void> => {
    under.current = it.id;
    if (it.frames < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const src = playing.get(it.id) ?? await window.sword.libraryGet(it.id);
    if (!src) return;
    playing.set(it.id, src);
    if (under.current === it.id) setHover({ id: it.id, src }); // mouse may have left already
  };
  const leave = (it: LibraryItem): void => {
    if (under.current === it.id) under.current = null;
    setHover((h) => (h?.id === it.id ? null : h));
  };
  const load = (): Promise<void> => window.sword.libraryList().then(setItems);
  useEffect(() => { void load(); }, []);

  const add = async (): Promise<void> => {
    try {
      const r = await addFromFile();
      if (!r) return;
      await load();
      onPick(r);
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  const pick = async (item: LibraryItem): Promise<void> => {
    const dataUrl = await window.sword.libraryGet(item.id);
    if (dataUrl) onPick({ item, dataUrl });
  };
  const remove = async (item: LibraryItem): Promise<void> => {
    await window.sword.libraryDelete(item.id);
    await load();
  };

  const addButton = <button className="btn btn-sm" disabled={disabled} onClick={() => void add()}><ImagePlus size={14} />{t('libraryAdd')}</button>;
  const body = (
    <>
      {items && !items.length && (
        <button className="glass-option w-full rounded-xl py-8 text-sm text-muted flex flex-col items-center gap-2" style={{ border: '1px dashed var(--color-line)' }} disabled={disabled} onClick={() => void add()}>
          <ImagePlus size={22} />{t('libraryEmpty')}
        </button>
      )}
      {!!items?.length && (
        <div className="library-shell">
          {items.length>2 && <button className="btn btn-icon" title={ru?'Назад':'Previous'} onClick={()=>scroll(-1)}><ChevronLeft size={16}/></button>}
          <div ref={rail} className="library-rail" onKeyDown={e=>{
            if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
            const list=Array.from(rail.current!.querySelectorAll<HTMLButtonElement>('[data-thumb]'));
            const index=list.indexOf(e.target as HTMLButtonElement);
            if(index<0)return;
            e.preventDefault();list[index+(e.key==='ArrowRight'?1:-1)]?.focus();
          }}>
          {items.map((it) => (
            <div key={it.id} className="group relative" onMouseEnter={() => void enter(it)} onMouseLeave={() => leave(it)}>
              <button
                data-thumb aria-pressed={it.id===selectedId} className="w-full aspect-square rounded-xl overflow-hidden flex items-center justify-center transition-colors"
                style={{ background: '#000', border: `2px solid ${it.id === selectedId ? 'var(--color-accent)' : 'var(--color-line)'}` }}
                disabled={disabled}
                title={it.name}
                onClick={() => void pick(it)}
              >
                {hover?.id === it.id
                  ? <img src={hover.src} alt="" className="max-w-full max-h-full object-contain" />
                  : it.thumb ? <img src={it.thumb} alt="" className="max-w-full max-h-full object-contain" /> : <Film size={20} className="text-muted" />}
              </button>
              {it.frames > 1 && <span className="absolute left-1.5 bottom-1.5 chip text-[10px] px-1.5 py-0" style={{ background: 'color-mix(in srgb, #000 70%, transparent)' }}>GIF · {it.frames}</span>}
              <button
                className="glass-option absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full items-center justify-center hidden group-hover:flex group-focus-within:flex"
                style={{ background: 'var(--color-panel-2)', border: '1px solid var(--color-line)' }}
                title={t('libraryRemove')}
                disabled={disabled}
                onClick={() => void remove(it)}
              >
                <X size={12} />
              </button>
              <div className="text-[11px] text-muted truncate mt-1" title={it.name}>{it.name}</div>
            </div>
          ))}
          </div>
          {items.length>2 && <button className="btn btn-icon" title={ru?'Вперёд':'Next'} onClick={()=>scroll(1)}><ChevronRight size={16}/></button>}
        </div>
      )}
    </>
  );
  if (bare) return <div className="flex flex-col gap-3"><div className="flex items-center justify-between"><span className="text-sm">{t('library')}</span>{addButton}</div>{body}</div>;
  return (
    <Card title={t('library')} right={addButton}>
      <p className="text-sm text-muted mb-4">{t('libraryHint')}</p>
      {body}
    </Card>
  );
};
