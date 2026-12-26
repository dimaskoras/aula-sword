import { useId,useRef,useState } from 'react';
import { Ellipsis,Copy, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { modelById } from '@shared/models';
import type { DeviceSettingsFile, Profile } from '@shared/types';
import { useStore, useT } from '../store';
import { Dropdown, Segmented } from './ui';

export const ProfileBar = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const s = useStore();
  const file = s.settings[modelId];
  const model = modelById(modelId)!;
  const popup=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const menuId=useId();
  const ru=s.prefs.language==='ru';
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  if (!file) return null;
  const active = file.profiles.find((p) => p.id === file.activeProfile)!;

  const startRename = (): void => { setName(active.name); setRenaming(true); };
  const commitRename = (): void => { if (name.trim()) s.renameProfile(modelId, active.id, name.trim()); setRenaming(false); };

  const closeMenu=()=>{popup.current?.hidePopover();trigger.current?.focus()};
  const showMenu=()=>{
    const el=popup.current,button=trigger.current;
    if(!el||!button)return;
    if(el.matches(':popover-open')){el.hidePopover();return}
    const r=button.getBoundingClientRect();
    el.showPopover();
    el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.left))+'px';
    el.style.top=(r.bottom+el.offsetHeight+12<innerHeight?r.bottom+6:r.top-el.offsetHeight-6)+'px';
    el.querySelector('button')?.focus();
  };
  const doImport = async (): Promise<void> => {
    const r = await window.sword.importJson();
    if (!r) return;
    const d = r.data as Profile | DeviceSettingsFile;
    if ('profiles' in d) s.replaceSettings(modelId, d);
    else if ('id' in d) {
      const p: Profile = { ...d, id: `${Date.now().toString(36)}` };
      s.replaceSettings(modelId, { ...file, profiles: [...file.profiles, p], activeProfile: p.id });
    }
    s.toast(t('saved'), 'ok');
  };

  return (
    <div className="flex items-center gap-2 flex-wrap" onContextMenu={e=>{
      if(renaming)return;
      e.preventDefault();showMenu();
    }}>
      <span className="label">{t('profile')}</span>
      {renaming ? (
        <input autoFocus className="input w-48" value={name} onChange={(e) => setName(e.target.value)} onBlur={commitRename} onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(false); }} />
      ) : file.profiles.length>1 && file.profiles.length<=3 && file.profiles.every(p=>p.name.length<=12) ? (
        <Segmented value={file.activeProfile} options={file.profiles.map(p=>({value:p.id,label:p.name}))} onChange={id=>s.setActiveProfile(modelId,id)}/>
      ) : (
        <Dropdown value={file.activeProfile} options={file.profiles.map((p) => ({ value: p.id, label: p.name }))} onChange={(id) => s.setActiveProfile(modelId, id)} minWidth={200} />
      )}
      <button className="btn btn-ghost btn-icon" title={t('rename')} onClick={startRename}><Pencil size={15} /></button>
      <button className="btn btn-ghost btn-icon" title={t('newProfile')} onClick={() => s.addProfile(modelId, `${t('profile')} ${file.profiles.length + 1}`)}><Plus size={15} /></button>
      <button className="btn btn-ghost btn-icon" title={t('duplicate')} onClick={() => s.duplicateProfile(modelId, active.id)}><Copy size={15} /></button>
      <button className="btn btn-ghost btn-icon" title={t('delete')} disabled={file.profiles.length <= 1} onClick={() => { if (confirm(t('confirmDelete'))) s.removeProfile(modelId, active.id); }}><Trash2 size={15} /></button>
      <span className="w-px h-5 mx-1" style={{ background: 'var(--color-line)' }} />
      <button ref={trigger} className="btn btn-ghost btn-icon profile-hint" aria-label={ru?'Действия с профилем':'Profile actions'} aria-controls={menuId} onClick={showMenu}><Ellipsis size={16}/></button>
      <div id={menuId} ref={popup} popover="auto" className="profile-actions" onKeyDown={e=>{
        if(e.key==='Escape'){popup.current?.hidePopover();trigger.current?.focus();e.stopPropagation()}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          const items=Array.from(e.currentTarget.querySelectorAll('button'));
          e.preventDefault();items[(items.indexOf(e.target as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
        }
      }}>
        <button className="btn btn-ghost btn-sm" onClick={async()=>{
          closeMenu();
          try{await navigator.clipboard.writeText(active.name);s.toast(ru?'Название скопировано':'Name copied','ok')}
          catch{s.toast(ru?'Не удалось скопировать':'Copy failed','error')}
        }}><Copy size={14}/>{ru?'Скопировать название':'Copy name'}</button>
        <button className="btn btn-ghost btn-sm" onClick={async()=>{
          closeMenu();
          if(await window.sword.exportJson(`${model.name}-${active.name}`, active))s.toast(t('saved'),'ok')
        }}><Download size={14} />{t('export')}</button>
        <button className="btn btn-ghost btn-sm" onClick={() => {closeMenu();void doImport()}}><Upload size={14} />{t('import')}</button>
      </div>
      <div className="flex-1" />
    </div>
  );
};
