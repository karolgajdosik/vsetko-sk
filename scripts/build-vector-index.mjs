// Fills the optional Cloudflare Vectorize index used by the AI assistant for semantic search.
// Needs, only at run time (never commit them): CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN
// (permissions: Workers AI Read, Vectorize Edit) and optionally VECTORIZE_INDEX (default vsetko24-catalog).
// Create the index once: npx wrangler vectorize create vsetko24-catalog --dimensions=1024 --metric=cosine
// Usage: node scripts/build-vector-index.mjs            (upload)
//        node scripts/build-vector-index.mjs --dry-run  (only count the documents)
import {CATALOG, GUIDE_STEPS} from '../functions/api/assistant-catalog.mjs';

export const EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const BATCH = 50;

export function documentsFor(catalog = CATALOG, steps = GUIDE_STEPS) {
  return catalog.map(item => ({
    id: item.id,
    text: [item.title, item.description, item.keywords, ...(steps[item.url] || [])].filter(Boolean).join('\n').slice(0, 4000)
  }));
}

export const toNdjson = (ids, vectors) => ids.map((id, i) => JSON.stringify({id, values: vectors[i]})).join('\n') + '\n';

export async function buildIndex({accountId, token, index = 'vsetko24-catalog', fetchImpl = fetch, docs = documentsFor()}) {
  const api = `https://api.cloudflare.com/client/v4/accounts/${accountId}`;
  const headers = {Authorization: `Bearer ${token}`};
  let uploaded = 0;
  for (let i = 0; i < docs.length; i += BATCH) {
    const batch = docs.slice(i, i + BATCH);
    const embedRes = await fetchImpl(`${api}/ai/run/${EMBEDDING_MODEL}`, {method: 'POST', headers: {...headers, 'Content-Type': 'application/json'}, body: JSON.stringify({text: batch.map(d => d.text)})});
    const embedded = await embedRes.json();
    const vectors = embedded?.result?.data;
    if (!embedRes.ok || !Array.isArray(vectors) || vectors.length !== batch.length) throw new Error(`Embedding failed (${embedRes.status}): ${JSON.stringify(embedded?.errors || embedded).slice(0, 300)}`);
    const upsertRes = await fetchImpl(`${api}/vectorize/v2/indexes/${index}/upsert`, {method: 'POST', headers: {...headers, 'Content-Type': 'application/x-ndjson'}, body: toNdjson(batch.map(d => d.id), vectors)});
    if (!upsertRes.ok) throw new Error(`Vectorize upsert failed (${upsertRes.status}): ${(await upsertRes.text()).slice(0, 300)}`);
    uploaded += batch.length;
  }
  return uploaded;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const docs = documentsFor();
  if (process.argv.includes('--dry-run')) { console.log(`${docs.length} documents ready for ${EMBEDDING_MODEL}`); process.exit(0); }
  const {CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: token, VECTORIZE_INDEX: index} = process.env;
  if (!accountId || !token) { console.log('CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is not set; skipping the Vectorize upload.'); process.exit(0); }
  const count = await buildIndex({accountId, token, index: index || undefined, docs});
  console.log(`Uploaded ${count} vectors to Vectorize index ${index || 'vsetko24-catalog'}.`);
}
