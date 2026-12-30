import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as webpush from 'web-push';
import { createECDH, randomBytes } from 'node:crypto';
import { createApi } from '../lib/core.mjs';
import { fileStore } from '../lib/file-store.mjs';
const K = c => c.repeat(32);
export function make(store = fileStore(), env = {}, x = {}) {
  const api = createApi({ store, env, webpush, ...x });
  let ip = 0;
  return async (name, body, o = {}) => { const r = await api.handle(new Request('https://b.test/api/' + name, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: o.headers }), o.ip || 'ip' + ip++); return { ...await r.json(), s: r.status }; };
}
const shop = (o = {}) => ({ id: 'mabc', name: '새 가게', menu: '국수', zone: '한옥마을', cat: '식당', price: 9000, open: 10, close: 20, acc: '1?????', ...o });
const visit = (o = {}) => ({ id: 'v1', shop: 'mabc', name: '거짓 이름', day: '오늘', hour: 12, n: 2, who: ['whl', 'zzz'], asks: ['door'], qs: [['toilet', '1']], memo: 'hi', memoKo: '몰래', st: 'done', lang: 'en', ...o });
export async function flow(call) {
  assert.equal((await call('shop', { s: shop(), k: K('a') })).s, 200);
  let r = await call('visit', { act: 'new', v: visit(), k: K('g') });
  assert.equal(r.s, 200); assert.equal(r.v.st, 'wait'); assert.equal(r.v.name, '새 가게'); assert.deepEqual(r.v.who, ['whl']); assert.deepEqual(r.v.qs, [['toilet', '']]); assert.equal(r.v.memoKo, '');
  assert.equal((await call('visit', { act: 'new', v: visit(), k: K('x') })).s, 409);
  const v = { id: 'v1', shop: 'mabc' };
  // 남은 볼 수도, 바꿀 수도 없다
  assert.equal((await call('sync', { visits: [{ ...v, k: K('x') }], owner: [{ shop: 'mabc', k: K('x') }], demo: true, full: true })).visits.length, 0);
  assert.equal((await call('visit', { act: 'reply', v, k: K('g'), to: 'ok' })).s, 403);
  assert.equal((await call('visit', { act: 'reply', v, ok: K('x'), to: 'ok' })).s, 403);
  assert.equal((await call('visit', { act: 'done', v, k: K('g') })).s, 403);
  // 사장님이 답하고 손님이 받는다
  assert.equal((await call('sync', { owner: [{ shop: 'mabc', k: K('a') }] })).visits.length, 1);
  assert.equal((await call('visit', { act: 'answer', v, ok: K('a'), i: 0, to: '1' })).v.qs[0][1], '1');
  assert.equal((await call('visit', { act: 'reply', v, ok: K('a'), to: 'move' })).v.st, 'move');
  assert.equal((await call('visit', { act: 'yes', v, ok: K('a') })).s, 403);
  r = await call('visit', { act: 'yes', v, k: K('g') }); assert.equal(r.v.hour, 13); assert.equal(r.v.st, 'ok');
  assert.equal((await call('visit', { act: 'done', v, k: K('g') })).v.st, 'done');
  assert.deepEqual((await call('visit', { act: 'tv', v, k: K('g'), to: ['quiet', 'best'] })).v.tv, ['quiet']);
  r = await call('sync', { visits: [{ ...v, k: K('g') }], full: true });
  assert.equal(r.visits[0].st, 'done'); assert.equal(r.fix.mabc, '1??1????????'); assert.deepEqual(r.votes, { mabc: ['quiet'] });
  assert.ok(!JSON.stringify(r).includes(K('g')));
  assert.equal((await call('shop', { del: true, id: 'mabc', k: K('x') })).s, 403);
  assert.equal((await call('shop', { del: true, id: 'mabc', k: K('a') })).s, 200);
  r = await call('sync', { visits: [{ ...v, k: K('g') }], full: true }); assert.deepEqual([r.visits, r.shops, r.fix, r.votes], [[], [], {}, {}]);
}
test('약속이 두 사람 사이에서만 오간다', () => flow(make()));
test('잘못된 등록을 막는다', async () => {
  const call = make();
  for (const o of [{ menu: '최고 국수' }, { more: [{ m: '할인 만두', p: 1 }] }, { zone: '서울' }, { id: 's1' }, { open: 20, close: 10 }, { acc: 'x' }, { name: '' }]) assert.equal((await call('shop', { s: shop(o), k: K('a') })).s, 400, JSON.stringify(o));
  assert.equal((await call('shop', { s: shop(), k: 'short' })).s, 400);
  assert.equal((await call('visit', { act: 'new', v: visit({ shop: 'mnone' }), k: K('g') })).s, 404);
  assert.equal((await call('visit', { act: 'new', v: visit({ shop: 'k0' }), k: K('g') })).s, 404);
  assert.equal((await call('constructor', {})).s, 404);
  assert.equal((await call('sync', {}, { headers: { origin: 'https://evil.test' } })).s, 403);
  assert.equal((await call('sync', { visits: [{ id: '../x', shop: 'a', k: K('a') }], owner: [null] })).s, 200);
});
test('시연용 가게는 누구나 답할 수 있다', async () => {
  const call = make(), v = { id: 'v9', shop: 's0' };
  assert.equal((await call('visit', { act: 'new', v: visit(v), k: K('g') })).s, 200);
  assert.equal((await call('sync', { demo: true })).visits.length, 1);
  assert.equal((await call('sync', {})).visits.length, 0);
  assert.equal((await call('visit', { act: 'reply', v, to: 'ok' })).v.st, 'ok');
});
test('가게 주인 확인 전에는 기존 가게를 대신하지 못한다', async () => {
  const call = make(fileStore(), { ADMIN_KEY: 'admin-key-123' });
  await call('shop', { s: shop({ ref: 'f1' }), k: K('a') });
  let s = (await call('sync', { full: true })).shops[0]; assert.equal(s.ref, ''); assert.equal(s.ok, false);
  assert.equal((await call('admin', { key: 'no', act: 'approve', id: 'mabc' })).s, 403);
  assert.equal((await call('admin', { key: 'admin-key-123', act: 'approve', id: 'mabc' })).s, 200);
  s = (await call('sync', { full: true })).shops[0]; assert.equal(s.ref, 'f1'); assert.equal(s.ok, true);
  await call('admin', { key: 'admin-key-123', act: 'hide', id: 'mabc' }); assert.equal((await call('sync', { full: true })).shops.length, 0);
  assert.equal((await make()('admin', { key: '', act: 'list' })).s, 503);
});
test('AI는 정해진 일만 하고 하루 한도를 지킨다', async () => {
  let sent, url, text = '```json\n{"taste":["market"]}\n```';
  const call = make(fileStore(), { ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'https://gw.test/', AI_DAILY_LIMIT: '2' }, { fetchAI: async (u, o) => { url = u; sent = JSON.parse(o.body); return Response.json({ content: [{ type: 'text', text }] }); } });
  assert.deepEqual((await call('ai', { task: 'parse', t: 'markets in Gunsan' })).json, { taste: ['market'] }); assert.equal(url, 'https://gw.test/v1/messages'); assert.match(sent.messages[0].content, /markets in Gunsan/);
  assert.equal((await call('ai', { task: 'free', prompt: 'x' })).s, 400);
  assert.equal(sent.thinking.type, 'disabled');
  text = 'no'; assert.equal((await call('ai', { task: 'parse', t: 'a' })).s, 502);
  assert.equal((await call('ai', { task: 'parse', t: 'a' })).s, 429);
  assert.equal((await make()('ai', { task: 'parse', t: 'a' })).s, 503);
  assert.equal((await make()('config')).ai, false);
});
test('너무 잦은 요청을 막는다', async () => {
  const call = make(); let last; for (let i = 0; i < 22; i++) last = await call('visit', { act: 'new', v: visit({ id: 'v' + i, shop: 's1' }), k: K('g') }, { ip: 'one' });
  assert.equal(last.s, 429);
});
test('앱을 닫아도 알림이 간다', async () => {
  const e = createECDH('prime256v1'); e.generateKeys(); const sent = [];
  const wp = { generateVAPIDKeys: webpush.generateVAPIDKeys, sendNotification: async (s, b, o) => { webpush.generateRequestDetails(s, b, o); sent.push([s.endpoint, JSON.parse(b)]); } };
  const call = make(fileStore(), {}, { webpush: wp }), sub = h => ({ endpoint: `https://${h}/x`, keys: { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } });
  await call('shop', { s: shop(), k: K('a') });
  assert.equal((await call('push', { shop: 'mabc', k: K('a'), sub: sub('169.254.169.254') })).s, 400);
  assert.equal((await call('push', { shop: 'mabc', k: K('x'), sub: sub('fcm.googleapis.com') })).s, 403);
  assert.equal((await call('push', { shop: 'mabc', k: K('a'), sub: sub('fcm.googleapis.com') })).s, 200);
  await call('visit', { act: 'new', v: visit(), k: K('g') });
  assert.equal(sent.length, 1); assert.equal(sent[0][1].title, '새 가게에 손님이 옵니다'); assert.equal((await call('config')).push.length > 80, true);
  await call('push', { shop: 'mabc', k: K('a'), sub: sub('fcm.googleapis.com'), off: true }); await call('visit', { act: 'new', v: visit({ id: 'v2' }), k: K('g') }); assert.equal(sent.length, 1);
});
test('AI 코스는 뺄 곳을 전하고, 설정을 거절당하면 한 번 더 부른다', async () => {
  const bodies = [], call = make(fileStore(), { ANTHROPIC_API_KEY: 'k' }, { fetchAI: async (u, o) => { bodies.push(JSON.parse(o.body)); return bodies.length === 1 ? new Response('no', { status: 400 }) : Response.json({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"title":"t","tip":"","stops":[]}' }] }); } });
  const L = [1, 2, 3].map(i => ({ id: 'k' + i })), r = await call('ai', { task: 'course', q: '한옥마을 말고', prev: '전주 하루', avoid: ['한옥마을'], lang: 'ko', date: '12-30', L });
  assert.equal(r.json.title, 't'); assert.equal(bodies.length, 2); assert.equal(bodies[0].output_config.format.type, 'json_schema'); assert.ok(!bodies[1].output_config);
  assert.match(bodies[0].messages[0].content, /빼 달라고 한 것: \["한옥마을"\]/); assert.match(bodies[0].messages[0].content, /앞서 한 요청: "전주 하루"/);
});
