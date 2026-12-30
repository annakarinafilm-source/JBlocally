import { getStore } from '@netlify/blobs';
import * as webpush from 'web-push';
import { createApi } from '../../lib/core.mjs';
import { blobsStore } from '../../lib/blobs-store.mjs';
let api;
export default async (req, context) => {
  api ||= createApi({ store: blobsStore(getStore({ name: 'brocally', consistency: 'strong' })), env: process.env, webpush });
  return api.handle(req, context.ip);
};
export const config = { path: '/api/*' };
