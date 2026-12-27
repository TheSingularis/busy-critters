/** The stores are played by a pretend `fetch`: nothing is sent anywhere. */
import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { describe, test } from 'node:test'
import { chrome, edge } from '../../scripts/publish.mjs'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
const ENV = { CHROME_PUBLISHER_ID: 'pub', CHROME_EXTENSION_ID: 'ext', CHROME_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'a@b.c', private_key: privateKey }), EDGE_PRODUCT_ID: 'prod', EDGE_CLIENT_ID: 'me', EDGE_API_KEY: 'key' }
const ZIP = Buffer.from('zip')
const FAST = { every: 1, tries: 5 }
const store = (t, ...answers) => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    asked.push({ url: String(url), ...init })
    const [status, body, headers] = answers.shift() ?? [500, 'too many requests']
    return new Response(body === undefined ? null : JSON.stringify(body), { status, headers })
  })
  return asked
}
describe('Chrome Web Store', () => {
  const token = [200, { access_token: 'T' }]
  test('signs in, uploads, waits and publishes', async t => {
    const asked = store(t, token, [200, { uploadState: 'IN_PROGRESS' }], [200, { lastAsyncUploadState: 'IN_PROGRESS' }], [200, { lastAsyncUploadState: 'SUCCEEDED' }], [200, { state: 'PENDING_REVIEW' }])
    assert.match(await chrome(ZIP, ENV, FAST), /PENDING_REVIEW/)
    const [, upload, status, , publish] = asked
    assert.equal(upload.url, 'https://chromewebstore.googleapis.com/upload/v2/publishers/pub/items/ext:upload')
    assert.deepEqual([upload.body, upload.headers.Authorization], [ZIP, 'Bearer T'])
    assert.match(status.url, /\/v2\/publishers\/pub\/items\/ext:fetchStatus$/)
    assert.match(publish.url, /\/v2\/publishers\/pub\/items\/ext:publish$/)
    const [head, claim, signature] = asked[0].body.get('assertion').split('.')
    assert.ok(createVerify('RSA-SHA256').update(`${head}.${claim}`).verify(publicKey, signature, 'base64url'))
  })
  test('does not publish what did not upload', async t => {
    const asked = store(t, token, [200, { uploadState: 'FAILED' }])
    await assert.rejects(chrome(ZIP, ENV, FAST), /did not succeed: FAILED/)
    assert.equal(asked.length, 2)
  })
  test('gives up after a while', async t => {
    store(t, token, [200, { uploadState: 'IN_PROGRESS' }], ...Array(9).fill([200, { lastAsyncUploadState: 'IN_PROGRESS' }]))
    await assert.rejects(chrome(ZIP, ENV, FAST), /took too long/)
  })
  test('says which key is missing', async () => {
    await assert.rejects(chrome(ZIP, {}, FAST), /CHROME_PUBLISHER_ID is not set/)
  })
})
describe('Edge Add-ons', () => {
  test('uploads, waits and publishes', async t => {
    const asked = store(t, [202, undefined, { location: 'op1' }], [200, { status: 'InProgress' }], [200, { status: 'Succeeded' }], [202, undefined, { location: 'op2' }], [200, { status: 'Succeeded' }])
    await edge(ZIP, ENV, FAST)
    const base = 'https://api.addons.microsoftedge.microsoft.com/v1/products/prod/submissions'
    assert.deepEqual(asked.map(({ url }) => url.slice(base.length)), ['/draft/package', '/draft/package/operations/op1', '/draft/package/operations/op1', '', '/operations/op2'])
    for (const { headers } of asked) assert.deepEqual([headers.Authorization, headers['X-ClientID']], ['ApiKey key', 'me'])
  })
  test('passes on why it was refused', async t => {
    store(t, [202, undefined, { location: 'op1' }], [200, { status: 'Succeeded' }], [202, undefined, { location: 'op2' }], [200, { status: 'Failed', errorCode: 'InProgressSubmission' }])
    await assert.rejects(edge(ZIP, ENV, FAST), /InProgressSubmission/)
  })
  test('a wrong key is an error', async t => {
    store(t, [401, { message: 'no' }])
    await assert.rejects(edge(ZIP, ENV, FAST), /HTTP 401/)
  })
})
