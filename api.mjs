import { getStore } from '@netlify/blobs';
import * as webpush from 'web-push';
import { createApi } from '../../lib/core.mjs';
import { blobsStore } from '../../lib/blobs-store.mjs';
// 저장소 접속 열쇠는 요청마다 새로 온다. 한 번 연 저장소를 붙들고 있으면 열쇠가 만료돼 끊기므로 쓸 때마다 새로 연다
const now = () => blobsStore(getStore({ name: 'brocally', consistency: 'strong' }));
const store = { get: k => now().get(k), set: (k, v, o) => now().set(k, v, o), del: k => now().del(k), list: p => now().list(p) };
let api;
export default async (req, context) => {
  api ||= createApi({ store, env: process.env, webpush });
  return api.handle(req, context.ip);
};
export const config = { path: '/api/*' };
