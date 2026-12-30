// Netlify에 올리면 저절로 생기는 저장소를 쓴다. 따로 만들 것이 없다.
export const blobsStore = s => ({
  async get(k) { const r = await s.getWithMetadata(k, { type: 'json', consistency: 'strong' }); return r ? { data: r.data, etag: r.etag } : null; },
  async set(k, v, o = {}) { const r = await s.setJSON(k, v, o.fresh ? { onlyIfNew: true } : o.etag ? { onlyIfMatch: o.etag } : {}); return r?.modified !== false; },
  del: k => s.delete(k),
  async list(prefix) { return (await s.list({ prefix })).blobs.map(b => b.key); }
});
