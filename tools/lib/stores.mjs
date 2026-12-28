// Shared by new-store.mjs and update-stores.mjs: the store list, and calls to Supabase's Management API.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DIR = process.env.STORES_DIR || path.join(ROOT, 'app/stores');
export const CODE = /^[a-z0-9][a-z0-9-]{2,23}$/;
export const REF = /^[a-z0-9]{20}$/;
// The home store (app/config.js) is The Blessed Fig Tree's live database. These tools never touch it.
export const HOME_REF = (fs.readFileSync(path.join(ROOT, 'app/config.js'), 'utf8').match(/https:\/\/([a-z0-9]{20})\.supabase\.co/) || [])[1];
export const sql = f => fs.readFileSync(path.join(ROOT, 'supabase', f + '.sql'), 'utf8');
export const quote = s => "'" + String(s).replace(/'/g, "''") + "'";

export function stores(){
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort().map(f => {
    const s = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), ref = (String(s.url).match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/) || [])[1];
    if (!CODE.test(s.code) || s.code + '.json' !== f || !ref) throw new Error('app/stores/' + f + ' is not a valid store file');
    if (ref === HOME_REF) throw new Error('app/stores/' + f + ' points at the home store\'s database');
    return {...s, ref}; });
}

export function api(token){
  const base = process.env.SUPABASE_API || 'https://api.supabase.com';
  const call = async (method, p, body) => {
    const r = await fetch(base + p, {method, headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'}, body:body === undefined ? undefined : JSON.stringify(body)});
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : null; } catch(e){ j = t; }
    if (!r.ok) {
      const words = String((j && j.message) || t);
      // status and state (Postgres's 5-letter error code) are safe to print anywhere. The words are not: Postgres puts
      // the value it choked on in them, like a customer's phone number.
      throw Object.assign(new Error(method + ' ' + p + ' answered ' + r.status + ': ' + words.slice(0, 400)), {status:r.status, state:(words.match(/ERROR:\s+([0-9A-Z]{5}):/) || [])[1] || ''}); }
    return j; };
  const guard = ref => { if (!REF.test(ref)) throw new Error('not a project id: ' + ref); if (ref === HOME_REF) throw new Error('That is the home store\'s live database. This tool never changes it.'); };
  return {
    get:p => call('GET', p), create:body => call('POST', '/v1/projects', body),
    post:(ref, p, body) => { guard(ref); return call('POST', `/v1/projects/${ref}${p}`, body); },
    patch:(ref, p, body) => { guard(ref); return call('PATCH', `/v1/projects/${ref}${p}`, body); },
    query:(ref, query) => { guard(ref); return call('POST', `/v1/projects/${ref}/database/query`, {query}); },
  };
}
