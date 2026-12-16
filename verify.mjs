import { readFileSync, readdirSync } from 'node:fs'
import { createHash, createPublicKey, verify } from 'node:crypto'
import assert from 'node:assert/strict'

const json = path => JSON.parse(readFileSync(path))
const roots = json('site/trust-roots.json')
const registryID = 'beamfall-registry-1'
const authorID = 'beamfall-author-1'
const registry = 'X1lME1aHoomWxn-JvBypnR3H7y2qcr5OJVKw7wtMbN4'
const author = 'rvJx0l8HZWB1WAZKgesWZ2LhSpExadySPgM3MK1kTMI'
const reviewer = '08eC8yFr7Cpy4Ah4McFO3Svi44U05jYcR33wclyc-Dk'
const sample = readFileSync('sample.pub','utf8').trim()
assert.equal(new Set([registry,author,reviewer,sample]).size,4)
assert.deepEqual(roots,{
  authors:{[authorID]:author},
  registries:{[registryID]:{publicKey:registry,checksVersions:['1']}},
  firstPartyAuthorKeyIDs:[authorID]
})
assert.deepEqual(readdirSync('site').sort(),['catalog-index.v2.json','index.html','keys.json','revocations.json','sample','trust-roots.json'])

function canonical(payload) {
  return JSON.stringify(payload, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v)
}
function signed(x, payload, signature) {
  const key = createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x}})
  assert(verify(null, Buffer.from(canonical(payload)), key, Buffer.from(signature,'base64url')), 'invalid signature')
}
function checkRegistry(dir, registry_key_id, x, reviewerKey) {
  const catalog = json(dir+'/catalog-index.v2.json')
  const revocations = json(dir+'/revocations.json')
  for (const doc of [catalog, catalog.policy, revocations]) assert.equal(doc.registry_key_id,registry_key_id)
  signed(x,{index:catalog.index,registry_key_id},catalog.signature)
  signed(x,{policy:catalog.policy.policy,registry_key_id},catalog.policy.signature)
  signed(x,{list:revocations.list,registry_key_id},revocations.signature)
  assert.equal(catalog.index.schema_version,2)
  assert(catalog.index.sequence > 0 && revocations.list.version > 0)
  assert.equal(createHash('sha256').update(canonical(catalog.policy.policy)).digest('hex'),catalog.index.policy_sha256)
  assert.deepEqual(catalog.policy.policy.reviewers.map(r=>r.public_key),[reviewerKey])
  assert.deepEqual(json(dir+'/keys.json').keys,[{key_id:registry_key_id,algorithm:'Ed25519',public_key:x}])
  return catalog.index.entries
}

// The first official plugin requires a reviewed publication change.
assert.deepEqual(checkRegistry('site',registryID,registry,reviewer),[])
const entries = checkRegistry('site/sample','pages-sample',sample,sample)
assert.equal(entries.length,1)
const [entry] = entries
assert.equal(entry.plugin_id,'sample-skin')
assert.equal(entry.version,json('sample-skin/manifest.json').version)
assert.equal(entry.version,json('sample-skin/bundle.json').Version)
assert.match(entry.version,/^\d+\.\d+\.\d+$/)
assert.equal(entry.delivery_ref, 'sample-skin-' + entry.version + '.bfp')
const file = 'site/sample/artifacts/' + entry.delivery_ref
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),entry.artifact_sha256)
const envelope = json(file + '.sig.json')
assert.equal(envelope.checks_version,'1')
assert.equal(envelope.registry_key_id,'pages-sample')
const sampleAuthor = envelope.author_signed
assert.equal(sampleAuthor.manifest.author_key_id,'pages-sample')
for (const k of ['plugin_id','version','artifact_sha256']) assert.equal(sampleAuthor.manifest[k],entry[k])
signed(sample,sampleAuthor.manifest,sampleAuthor.author_signature)
signed(sample,sampleAuthor,envelope.registry_countersignature)
console.log('Verified',entry.delivery_ref,entry.artifact_sha256)
