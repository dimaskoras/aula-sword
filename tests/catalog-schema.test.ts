import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import via from '../src/shared/via.json';
import rules from '../src/shared/transports.json';
import models from '../src/shared/peripheralModels.json';
import aula from '../src/shared/aulaKeyboards.json';
import {supportPage} from '../src/main/peripheralCatalog';
import {aulaKeyboard} from '../src/shared/aulaCatalog';
const id=/^[0-9a-f]{4}:[0-9a-f]{4}$/;

it('rejects overlapping HID rules, invalid ranges and missing model references',()=>{
  const fields=['vid','pid','usagePage','usage','interface'] as const;
  for(const [index,r] of rules.entries()){
    expect(['hero68','via','hidpp','g5','aula04']).toContain(r.family);
    expect(r.usagePage).toBeGreaterThan(0);
    for(const field of fields){
      const n=r[field];
      if(n!=null)expect(Number.isInteger(n)&&n>=0&&n<=(field==='interface'?255:65535)).toBe(true);
    }
    for(const model of r.models??[])expect(Object.hasOwn(aula,model),model).toBe(true);
    for(const prev of rules.slice(0,index)){
      const fixed=r.family==='via'?prev:prev.family==='via'?r:undefined;
      if(fixed?.vid && fixed.pid){
        const key=[fixed.vid,fixed.pid].map(x=>x.toString(16).padStart(4,'0')).join(':');
        if(!Object.hasOwn(via,key))continue;
      }
      expect(fields.some(k=>prev[k]!=null && r[k]!=null && prev[k]!==r[k])).toBe(true);
    }
  }
});
it('validates USB identifiers, unique model names, vendor links and cross-kind conflicts',()=>{
  const used=new Map<string,string>();
  expect(new Set(models.map(m=>m.name.toLowerCase())).size).toBe(models.length);
  for(const m of models){
    expect(m.brand && m.name).toBeTruthy();
    expect(['mouse','keyboard','headset']).toContain(m.kind);
    expect(supportPage(m.name)).toMatch(/^https:\/\//);
    for(const key of m.usb??[]){
      expect(key).toMatch(id);
      expect(used.get(key)??m.kind,key).toBe(m.kind);
      used.set(key,m.kind);
    }
  }
});
it('checks raw duplicate keys, VIA matrix bounds and AULA catalog coverage',()=>{
  for(const [name,rows] of [['via',via],['aulaKeyboards',aula]] as const){
    const raw=readFileSync('src/shared/'+name+'.json','utf8');
    expect(raw.match(/^\s*"[^"]+":\s*\{/gm)?.length).toBe(Object.keys(rows).length);
  }
  for(const [key,v] of Object.entries(via)){
    expect(key).toMatch(id);
    expect(v.name && v.source.trim()).toBeTruthy();
    expect([v.rows,v.cols].every(n=>Number.isInteger(n)&&n>0&&n<=255)&&v.rows*v.cols<=512).toBe(true);
  }
  for(const [key,row] of Object.entries(aula)){
    expect(aulaKeyboard('AULA '+key)?.url,key).toBe(row.url);
  }
});
