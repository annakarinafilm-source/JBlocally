// 노트북에서 혼자 돌릴 때 쓰는 저장소. data/db.json 파일 하나에 담는다.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
export function fileStore(path) {
  let M = new Map(), n = 0; if (path) try { M = new Map(JSON.parse(readFileSync(path, 'utf8'))); n = Date.now(); } catch {}
  let t; const save = () => { if (!path) return; clearTimeout(t); t = setTimeout(() => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path + '.tmp', JSON.stringify([...M])); renameSync(path + '.tmp', path); }, 200); };
  return {
    async get(k) { const r = M.get(k); return r ? { data: JSON.parse(r.j), etag: r.e } : null; },
    async set(k, v, o = {}) { const r = M.get(k); if (o.fresh && r || o.etag && r?.e !== o.etag) return false; M.set(k, { j: JSON.stringify(v), e: 'e' + ++n }); save(); return true; },
    async del(k) { M.delete(k); save(); },
    async list(p) { return [...M.keys()].filter(k => k.startsWith(p)); }
  };
}
