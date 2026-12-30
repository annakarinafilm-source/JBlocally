// 하루에 한 번, 기한이 지난 약속을 지운다
import { getStore } from '@netlify/blobs';
import { createApi } from '../../lib/core.mjs';
import { blobsStore } from '../../lib/blobs-store.mjs';
export default async () => { await createApi({ store: blobsStore(getStore({ name: 'brocally', consistency: 'strong' })) }).purge(); };
export const config = { schedule: '@daily' };
