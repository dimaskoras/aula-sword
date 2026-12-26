export type Rule = {device:string; exe:string; profile:string};
export function validExe(value:unknown):value is string {
  return typeof value==='string' && value.length<=1024 && /^[a-z]:\\[^<>:"|?*\x00-\x1f]+\.exe$/i.test(value);
}
export function winner(rules:Rule[], running:string[], device:string, ids:string[]) {
  const active=new Set(running.map(s=>s.toLowerCase()));
  return rules.find(r=>r.device===device && ids.includes(r.profile) && active.has(r.exe.toLowerCase()))?.profile;
}
export function switchProfile(base:string, current:string, previous:string|undefined, next:string|undefined) {
  // A manual selection while a rule is active becomes the new fallback.
  const fallback=previous===current ? base : current;
  return {current:next??fallback,base:fallback,previous:next};
}