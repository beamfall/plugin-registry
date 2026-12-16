import { readFileSync } from 'node:fs'
import { createHash, createPublicKey, verify } from 'node:crypto'
import assert from 'node:assert/strict'

const json = path => JSON.parse(readFileSync(path))
const x = readFileSync('registry.pub','utf8').trim()
const key = createPublicKey({format:'jwk', key:{kty:'OKP', crv:'Ed25519', x}})
const registry_key_id = 'pages-sample'

function signed(payload, signature) {
  // The sample uses ASCII metadata and sorted JSON object keys.
  const bytes = JSON.stringify(payload, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v)
  assert(verify(null, Buffer.from(bytes), key, Buffer.from(signature,'base64url')), 'invalid signature')
}

const catalog = json('site/catalog-index.v2.json')
const revocations = json('site/revocations.json')
for (const doc of [catalog, catalog.policy, revocations]) assert.equal(doc.registry_key_id, registry_key_id)
signed({index:catalog.index, registry_key_id}, catalog.signature)
signed({policy:catalog.policy.policy, registry_key_id}, catalog.policy.signature)
signed({list:revocations.list, registry_key_id}, revocations.signature)
assert(!revocations.list.revoked_key_ids.includes(registry_key_id))
assert.equal(json('site/keys.json').keys[0].public_key,x)
assert.equal(catalog.index.entries.length,1)
const [entry] = catalog.index.entries
assert.equal(entry.plugin_id,'sample-skin')
assert.equal(entry.version,json('sample-skin/manifest.json').version)
assert.equal(entry.version,json('sample-skin/bundle.json').Version)
assert.match(entry.version,/^\d+\.\d+\.\d+$/)
assert.equal(entry.delivery_ref, 'sample-skin-' + entry.version + '.bfp')
const file = 'site/artifacts/' + entry.delivery_ref
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),entry.artifact_sha256)
const envelope = json(file + '.sig.json')
assert.equal(envelope.checks_version,'1')
assert.equal(envelope.registry_key_id,registry_key_id)
const author = envelope.author_signed
assert.equal(author.manifest.author_key_id,registry_key_id)
for (const k of ['plugin_id','version','artifact_sha256']) assert.equal(author.manifest[k],entry[k])
signed(author.manifest,author.author_signature)
signed(author,envelope.registry_countersignature)
console.log('Verified',entry.delivery_ref,entry.artifact_sha256)
