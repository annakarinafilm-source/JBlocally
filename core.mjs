// 브로컬리 서버의 규칙. 저장소(store)만 바꾸면 Netlify에서도 노트북에서도 똑같이 돈다.
import { createHash, timingSafeEqual } from 'node:crypto';
import * as D from './data.mjs';
import { prompts } from './prompts.mjs';

const DAY = 864e5, AD = new RegExp(D.AD, 'iu');
const hash = k => createHash('sha256').update(String(k)).digest('hex');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const okId = x => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);
const okKey = x => typeof x === 'string' && /^[\w-]{16,64}$/.test(x);
const str = (x, n) => typeof x === 'string' ? x.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';
const num = (x, a, b, d) => Number.isInteger(x) && x >= a && x <= b ? x : d;
const pick = (x, list) => [...new Set((Array.isArray(x) ? x : []).filter(k => list.includes(k)))];
const pad = a => typeof a === 'string' && /^[01?]{6,12}$/.test(a) ? (a + '????????????').slice(0, 12) : '';
const isDemo = id => D.DEMO.includes(id);
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;

class Bad extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

function cleanVisit(v) {
  if (!v || !okId(v.id) || !okId(v.shop)) throw new Bad(400, 'bad_visit');
  return {
    id: v.id, shop: v.shop, name: str(v.name, 30), day: v.day === '내일' ? '내일' : '오늘', hour: num(v.hour, 0, 24, 12), n: num(v.n, 1, 50, 1),
    who: pick(v.who, D.WHO), asks: pick(v.asks, D.ASK),
    qs: (Array.isArray(v.qs) ? v.qs : []).filter(q => Array.isArray(q) && D.ACC.includes(q[0])).slice(0, 12).map(q => [q[0], '']),
    memo: str(v.memo, 80), memoKo: '', en: v.en === true, lang: D.LANGS.includes(v.lang) ? v.lang : 'ko', tv: [], st: 'wait'
  };
}
function cleanShop(s) {
  const name = str(s?.name, 30), menu = str(s?.menu, 50);
  if (!s || !okId(s.id) || !/^m/.test(s.id) || !name || !menu || !D.ZONES.includes(s.zone) || !D.CATS.includes(s.cat) || !pad(s.acc)) throw new Bad(400, 'bad_shop');
  const more = (Array.isArray(s.more) ? s.more : []).slice(0, 2).map(m => ({ m: str(m?.m, 20), p: num(m?.p, 0, 1e7, 0) })).filter(m => m.m);
  if ([menu, ...more.map(m => m.m)].some(m => AD.test(m))) throw new Bad(400, 'ad_words');
  const open = num(s.open, 0, 23, 10), close = num(s.close, 1, 24, 20);
  if (close <= open) throw new Bad(400, 'bad_hours');
  return { id: s.id, name, menu, zone: s.zone, cat: s.cat, price: num(s.price, 0, 1e7, 0), pay: s.pay ? 1 : 0, en: s.en === true, open, close, acc: pad(s.acc), year: num(s.year, 1900, 2100, 0), facts: pick(s.facts, D.FACT), more, ref: okId(s.ref) ? s.ref : '' };
}

export function createApi({ store, env = {}, webpush, fetchAI = fetch }) {
  // 짧은 시간에 몰리는 요청을 막는다(서버 한 대 기준)
  const hits = new Map();
  const limit = (ip, kind, max, ms = 6e5) => {
    const k = kind + ip, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < ms);
    if (a.length >= max) throw new Bad(429, 'rate_limited');
    a.push(now); hits.set(k, a); if (hits.size > 5000) hits.clear();
  };
  const all = async prefix => (await Promise.all((await store.list(prefix)).slice(0, 300).map(k => store.get(k)))).filter(Boolean).map(r => r.data);
  const owns = async (id, k) => { if (!okId(id) || !okKey(k)) return false; const r = await store.get('shops/' + id); return !!r && same(r.data.k, hash(k)); };
  const fresh = r => Date.now() - r.at < (isDemo(r.v.shop) ? DAY : 7 * DAY);
  async function vapid() {
    if (!webpush) return null;
    let r = await store.get('sys/vapid');
    if (!r) { await store.set('sys/vapid', webpush.generateVAPIDKeys(), { fresh: true }); r = await store.get('sys/vapid'); }
    return r?.data || null;
  }
  async function notify(shop, v, host, off) {
    const keys = await store.list(`subs/${shop}/`); if (!keys.length) return;
    const vk = await vapid(); if (!vk) return;
    const body = JSON.stringify({ title: off ? `${v.name} 약속이 취소됐습니다` : `${v.name}에 손님이 옵니다`, body: `${v.day} ${v.hour}시, ${v.n}명${!off && v.memo ? ' · 요청: ' + v.memo : ''}`, tag: v.id });
    await Promise.all(keys.slice(0, 10).map(async k => {
      const s = await store.get(k); if (!s) return;
      try { await webpush.sendNotification(s.data, body, { vapidDetails: { subject: 'https://' + host, publicKey: vk.publicKey, privateKey: vk.privateKey }, TTL: 3600, timeout: 4000 }); }
      catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await store.del(k); }
    }));
  }
  async function shops() {
    const now = await all('shops/');
    return now.filter(r => !r.hidden).sort((a, b) => b.at - a.at).slice(0, 200).map(r => ({ ...r.s, acc: pad(r.s.acc), ref: r.ok ? r.s.ref : '', ok: !!r.ok }));
  }
  const routes = {
    async config() { const v = await vapid().catch(() => null); return { ai: !!env.ANTHROPIC_API_KEY, push: v?.publicKey || '' }; },

    async sync(b) {
      const out = new Map(), add = r => { if (r && fresh(r)) out.set(r.v.id, { ...r.v, at: r.at }); };
      const mine = (Array.isArray(b.visits) ? b.visits : []).slice(0, 40).filter(x => okId(x?.id) && okId(x?.shop) && okKey(x?.k));
      await Promise.all(mine.map(async x => { const r = await store.get(`visits/${x.shop}/${x.id}`); if (r && same(r.data.g, hash(x.k))) add(r.data); }));
      for (const o of (Array.isArray(b.owner) ? b.owner : []).slice(0, 10)) if (await owns(o?.shop, o?.k)) (await all(`visits/${o.shop}/`)).forEach(add);
      if (b.demo === true) (await all('visits/s')).filter(r => isDemo(r.v.shop)).forEach(add);
      const res = { visits: [...out.values()].sort((a, c) => c.at - a.at).slice(0, 200) };
      if (b.full === true) {
        const [s, f, v] = await Promise.all([shops(), all('fix/'), store.list('votes/')]);
        res.shops = s; res.fix = Object.fromEntries(f.filter(x => !isDemo(x.id) || Date.now() - x.at < DAY).map(x => [x.id, x.acc]));
        res.votes = {}; for (const k of v) { const [, id, tag] = k.split('/'); if (D.VOTE.includes(tag)) (res.votes[id] ||= []).includes(tag) || res.votes[id].push(tag); }
      }
      return res;
    },

    async visit(b, { ip, host }) {
      const v = b.v; if (!v || !okId(v.id) || !okId(v.shop)) throw new Bad(400, 'bad_visit');
      const key = `visits/${v.shop}/${v.id}`;
      if (b.act === 'new') {
        limit(ip, 'visit', 20); if (!okKey(b.k)) throw new Bad(400, 'bad_key');
        const shop = isDemo(v.shop) || (r => r && !r.data.hidden)(await store.get('shops/' + v.shop));
        if (!shop) throw new Bad(404, 'no_shop');
        const c = cleanVisit(v); if (!isDemo(v.shop)) c.name = (await store.get('shops/' + v.shop)).data.s.name;
        if (!await store.set(key, { v: c, g: hash(b.k), at: Date.now() }, { fresh: true })) throw new Bad(409, 'exists');
        if (!isDemo(v.shop)) await notify(v.shop, c, host).catch(() => {});
        return { v: c };
      }
      limit(ip, 'change', 120);
      for (let i = 0; i < 4; i++) {
        const r = await store.get(key); if (!r || !fresh(r.data)) throw new Bad(404, 'no_visit');
        const c = r.data.v, guest = okKey(b.k) && same(r.data.g, hash(b.k)), owner = isDemo(c.shop) || await owns(c.shop, b.ok);
        if (b.act === 'reply' && owner && c.st === 'wait' && ['ok', 'move', 'no'].includes(b.to) && (b.to !== 'move' || c.hour < 23)) c.st = b.to;
        else if (b.act === 'msg' && owner && ['wait', 'move', 'ok'].includes(c.st) && str(b.to?.ko, 200)) c.say = { ko: str(b.to.ko, 200), tr: str(b.to.tr, 400) };
        else if (b.act === 'yes' && guest && c.st === 'move') { c.hour++; c.st = 'ok'; }
        else if (b.act === 'done' && guest && c.st === 'ok') c.st = 'done';
        else if (b.act === 'cancel' && guest && ['wait', 'move', 'ok'].includes(c.st)) c.st = 'cancel';
        else if (b.act === 'noshow' && owner && c.st === 'ok') c.st = 'noshow';
        else if (b.act === 'ko' && guest && c.memo && !c.memoKo) c.memoKo = str(b.to, 200);
        else if (b.act === 'tv' && guest && c.st === 'done') c.tv = pick(b.to, D.VOTE);
        else if (b.act === 'answer' && owner && c.qs[b.i] && (b.to === '0' || b.to === '1')) c.qs[b.i][1] = b.to;
        else throw new Bad(403, 'not_allowed');
        if (!await store.set(key, r.data, { etag: r.etag })) continue;
        if (b.act === 'cancel' && !isDemo(c.shop)) await notify(c.shop, c, host, true).catch(() => {});
        if (b.act === 'tv') for (const t of D.VOTE) { const k = `votes/${c.shop}/${t}/${c.id}`; c.tv.includes(t) ? await store.set(k, 1) : await store.del(k); }
        if (b.act === 'answer') {
          const f = await store.get('fix/' + c.shop), base = pad(f?.data.acc || (isDemo(c.shop) ? D.DEMOACC[c.shop] : (await store.get('shops/' + c.shop)).data.s.acc)), j = D.ACC.indexOf(c.qs[b.i][0]);
          await store.set('fix/' + c.shop, { id: c.shop, acc: base.slice(0, j) + b.to + base.slice(j + 1), at: Date.now() });
        }
        return { v: c };
      }
      throw new Bad(409, 'busy');
    },

    async shop(b, { ip }) {
      if (b.del === true) {
        if (!await owns(b.id, b.k)) throw new Bad(403, 'not_allowed');
        await wipe(b.id); return {};
      }
      limit(ip, 'shop', 10); if (!okKey(b.k)) throw new Bad(400, 'bad_key');
      const s = cleanShop(b.s);
      if ((await store.list('shops/')).length >= 200) throw new Bad(429, 'full');
      if (!await store.set('shops/' + s.id, { s, k: hash(b.k), ok: false, at: Date.now() }, { fresh: true })) throw new Bad(409, 'exists');
      return { s: { ...s, ref: '', ok: false } };
    },

    async push(b, { ip }) {
      limit(ip, 'push', 20); if (!await owns(b.shop, b.k)) throw new Bad(403, 'not_allowed');
      let u; try { u = new URL(b.sub?.endpoint); } catch { throw new Bad(400, 'bad_sub'); }
      if (u.protocol !== 'https:' || u.port || !(env.PUSH_TEST_HOST === u.host || PUSH_HOST.test(u.hostname)) || u.href.length > 1000 || !/^[\w-]{20,200}={0,2}$/.test(b.sub.keys?.p256dh) || !/^[\w-]{10,60}={0,2}$/.test(b.sub.keys?.auth)) throw new Bad(400, 'bad_sub');
      const k = `subs/${b.shop}/${hash(u.href).slice(0, 24)}`;
      if (b.off === true) await store.del(k); else await store.set(k, { endpoint: u.href, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } });
      return {};
    },

    async ai(b, { ip }) {
      if (!env.ANTHROPIC_API_KEY) throw new Bad(503, 'no_ai');
      limit(ip, 'ai', 30);
      const p = prompts[b.task]?.(b); if (!p) throw new Bad(400, 'bad_task');
      const day = 'ai/' + new Date().toISOString().slice(0, 10), used = (await store.get(day))?.data || 0;
      if (used >= (Number(env.AI_DAILY_LIMIT) || 300)) throw new Bad(429, 'rate_limited');
      await store.set(day, used + 1);
      // 생각하는 분량도 max_tokens에 들어가므로 넉넉히 준다. 짧은 일은 생각을 끈다
      const base = { model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: p.max, system: p.system, messages: [{ role: 'user', content: p.img ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.img } }, { type: 'text', text: p.user }] : p.user }] };
      const call = body => fetchAI((env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '') + '/v1/messages', {
        method: 'POST', signal: AbortSignal.timeout(40000),
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body)
      }).catch(() => null);
      let r = await call({ ...base, ...(p.schema ? { output_config: { effort: 'low', format: { type: 'json_schema', schema: p.schema } } } : { thinking: { type: 'disabled' } }) });
      if (r?.status === 400) { console.error('AI 설정 거절', (await r.text().catch(() => '')).slice(0, 300)); r = await call(base); }
      if (!r?.ok) { console.error('AI 호출 실패', r?.status ?? '연결 안 됨', r ? (await r.text().catch(() => '')).slice(0, 300) : ''); throw new Bad(r?.status === 429 ? 429 : 502, r?.status === 429 ? 'rate_limited' : 'ai_failed'); }
      const j = await r.json(), text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
      if (b.task === 'say') return { text: text.slice(0, 200) };
      try { return { json: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) }; } catch { console.error('AI 답을 읽지 못함', j.stop_reason, text.length); throw new Bad(502, 'ai_failed'); }
    },

    async admin(b, { ip }) {
      if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 12) throw new Bad(503, 'no_admin');
      limit(ip, 'admin', 60); if (!same(hash(b.key || ''), hash(env.ADMIN_KEY))) { limit(ip, 'adminbad', 8); throw new Bad(403, 'not_allowed'); }
      if (b.act !== 'list') {
        if (!okId(b.id)) throw new Bad(400, 'bad_id');
        const r = await store.get('shops/' + b.id); if (!r) throw new Bad(404, 'no_shop');
        if (b.act === 'delete') await wipe(b.id);
        else if (b.act === 'approve' || b.act === 'hide') await store.set('shops/' + b.id, { ...r.data, ok: b.act === 'approve', hidden: b.act === 'hide' });
        else throw new Bad(400, 'bad_act');
      }
      return { shops: (await all('shops/')).sort((a, c) => c.at - a.at).map(r => ({ ...r.s, ok: !!r.ok, hidden: !!r.hidden, at: r.at })) };
    }
  };
  async function wipe(id) {
    for (const p of [`visits/${id}/`, `votes/${id}/`, `subs/${id}/`]) await Promise.all((await store.list(p)).map(k => store.del(k)));
    await store.del('fix/' + id); await store.del('shops/' + id);
  }
  async function purge() {
    let n = 0; for (const k of await store.list('visits/')) { const r = await store.get(k); if (r && !fresh(r.data)) { await store.del(k); n++; } }
    const today = new Date().toISOString().slice(0, 10); for (const k of await store.list('ai/')) if (k !== 'ai/' + today) await store.del(k);
    return n;
  }
  async function handle(req, ip = '') {
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    try {
      const u = new URL(req.url), name = u.pathname.replace(/^\/api\//, ''), f = Object.hasOwn(routes, name) && routes[name];
      if (!f) throw new Bad(404, 'not_found');
      if (name === 'config' ? req.method !== 'GET' : req.method !== 'POST') throw new Bad(405, 'method');
      let b = {};
      if (req.method === 'POST') {
        const o = req.headers.get('origin'); if (o && new URL(o).host !== u.host) throw new Bad(403, 'origin');
        if (Number(req.headers.get('content-length')) > 16e5) throw new Bad(413, 'too_big');
        const t = await req.text(); if (t.length > (name === 'ai' && t.startsWith('{"task":"photo"') ? 16e5 : 40000)) throw new Bad(413, 'too_big');
        try { b = JSON.parse(t); } catch { throw new Bad(400, 'bad_json'); }
        if (!b || typeof b !== 'object') throw new Bad(400, 'bad_json');
      }
      return json(await f(b, { ip, host: u.host }));
    } catch (e) {
      if (e instanceof Bad) return json({ code: e.code }, e.status);
      console.error(e); return json({ code: 'server' }, 500);
    }
  }
  return { handle, purge };
}
