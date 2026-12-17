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
assert.deepEqual(readdirSync('site').filter(name=>name!=='artifacts').sort(),['catalog-index.full.v2.json','catalog-index.v2.json','index.html','keys.json','revocations.json','sample','snapshots','trust-roots.json'])

function canonical(payload) {
  return JSON.stringify(payload, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v)
}
function signed(x, payload, signature) {
  const key = createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x}})
  assert(verify(null, Buffer.from(canonical(payload)), key, Buffer.from(signature,'base64url')), 'invalid signature')
}
function checkRegistry(dir, registry_key_id, x, reviewerKey, file='catalog-index.v2.json') {
  const catalog = json(dir+'/'+file)
  const revocations = json(dir+'/revocations.json')
  for (const doc of [catalog, catalog.policy, revocations]) assert.equal(doc.registry_key_id,registry_key_id)
  signed(x,{index:catalog.index,registry_key_id},catalog.signature)
  signed(x,{policy:catalog.policy.policy,registry_key_id},catalog.policy.signature)
  signed(x,{list:revocations.list,registry_key_id},revocations.signature)
  const revoked = revocations.list.revoked_key_ids
  assert(Array.isArray(revoked) && !revoked.includes(registry_key_id),'revoked registry')
  for (const r of catalog.policy.policy.reviewers) assert(!revoked.includes(r.key_id),'revoked reviewer')
  if (catalog.index.entries.length) assert(!revoked.includes(x===sample?'pages-sample':authorID),'revoked author')
  assert.equal(catalog.index.schema_version,2)
  assert(catalog.index.sequence > 0 && revocations.list.version > 0)
  assert.equal(createHash('sha256').update(canonical(catalog.policy.policy)).digest('hex'),catalog.index.policy_sha256)
  assert.deepEqual(catalog.policy.policy.reviewers.map(r=>r.public_key),[reviewerKey])
  assert.deepEqual(json(dir+'/keys.json').keys,[{key_id:registry_key_id,algorithm:'Ed25519',public_key:x}])
  return catalog.index
}

function checkPackage(dir, entry, registryKey, registryKid, authorKey, authorKid) {
  assert.match(entry.plugin_id,/^[a-z0-9][a-z0-9-]*$/)
  assert.match(entry.version,/^\d+\.\d+\.\d+(?:-rc\.[1-9]\d*)?$/)
  assert.equal(entry.delivery_ref, entry.plugin_id+'-'+entry.version+'.bfp')
  const file = dir+'/artifacts/'+entry.delivery_ref
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),entry.artifact_sha256)
  const envelope = json(file+'.sig.json')
  assert.equal(envelope.checks_version,'1')
  assert.equal(envelope.registry_key_id,registryKid)
  const signedByAuthor = envelope.author_signed
  assert.equal(signedByAuthor.manifest.author_key_id,authorKid)
  for (const k of ['plugin_id','version','artifact_sha256']) assert.equal(signedByAuthor.manifest[k],entry[k])
  signed(authorKey,signedByAuthor.manifest,signedByAuthor.author_signature)
  signed(registryKey,signedByAuthor,envelope.registry_countersignature)
  console.log('Verified',entry.delivery_ref,entry.artifact_sha256)
}

const legacy = checkRegistry('site',registryID,registry,reviewer)
const full = checkRegistry('site',registryID,registry,reviewer,'catalog-index.full.v2.json')
const baseline = checkRegistry('site',registryID,registry,reviewer,'snapshots/initial-nine.v2.json')
assert(baseline.sequence < legacy.sequence && legacy.sequence < full.sequence)
const ids = index => index.entries.map(e => e.plugin_id).sort()
assert.deepEqual(ids(legacy), ['audiobook','filmtv','karaoke','livetv','music','photos','podcasts','requests'])
assert.deepEqual(ids(full), ['archive', ...ids(legacy)])
assert.deepEqual(ids(baseline), ids(full))
for (const entry of legacy.entries) {
  const current = full.entries.find(e => e.plugin_id === entry.plugin_id)
  assert.equal(current.version, entry.version)
  assert.equal(current.artifact_sha256, entry.artifact_sha256)
}
for (const entry of [...legacy.entries, ...full.entries, ...baseline.entries]) {
  assert.notEqual(entry.plugin_id,'sample-skin')
  const legal = entry.legal
  assert(!entry.artifact_sha256.startsWith(legal.source_commit))
  for (const digest of [legal.source_sha256,legal.provenance_sha256,...legal.notices.map(n=>n.sha256)]) {
    assert.match(digest,/^[a-f0-9]{64}$/)
    assert.notEqual(digest,entry.artifact_sha256)
  }
  checkPackage('site',entry,registry,registryID,author,authorID)
}
const {entries} = checkRegistry('site/sample','pages-sample',sample,sample)
assert.equal(entries.length,1)
const [entry] = entries
assert.equal(entry.plugin_id,'sample-skin')
assert.equal(entry.version,json('sample-skin/manifest.json').version)
assert.equal(entry.version,json('sample-skin/bundle.json').Version)
checkPackage('site/sample',entry,sample,'pages-sample',sample,'pages-sample')
