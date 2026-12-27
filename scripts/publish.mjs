/**
 * Sends a new version to a store: `node scripts/publish.mjs chrome <zip>` or `node scripts/publish.mjs edge <zip>`.
 * The first version of an extension has to be uploaded by hand. See PUBLISHING.md for the keys.
 */
import { createSign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const need = (env, name) => {
  if (!env[name]) throw new Error(`${name} is not set. See PUBLISHING.md.`)
  return env[name]
}
const ask = async (what, url, init) => {
  const answer = await fetch(url, init)
  const text = await answer.text()
  if (!answer.ok) throw new Error(`${what}: HTTP ${answer.status} ${text.slice(0, 1000)}`)
  return { answer, body: text === '' ? {} : JSON.parse(text) }
}
/** Asks again until it isn't busy any more. */
const settle = async (look, isBusy, { every = 5000, tries = 60 } = {}) => {
  for (let i = 0; i < tries; i++) {
    const found = await look()
    if (!isBusy(found)) return found
    await new Promise(done => setTimeout(done, every))
  }
  throw new Error('The store took too long. Look at its dashboard before you try again.')
}

const googleToken = async ({ client_email: iss, private_key: key }) => {
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const aud = 'https://oauth2.googleapis.com/token'
  const claim = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss, scope: 'https://www.googleapis.com/auth/chromewebstore', aud, iat: now, exp: now + 3600 })}`
  const assertion = `${claim}.${createSign('RSA-SHA256').update(claim).sign(key, 'base64url')}`
  const { body } = await ask('Google sign-in', aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  return body.access_token
}
export const chrome = async (zip, env, wait) => {
  const item = `v2/publishers/${need(env, 'CHROME_PUBLISHER_ID')}/items/${need(env, 'CHROME_EXTENSION_ID')}`
  const headers = { Authorization: `Bearer ${await googleToken(JSON.parse(need(env, 'CHROME_SERVICE_ACCOUNT')))}` }
  const site = 'https://chromewebstore.googleapis.com'
  const { body } = await ask('Upload', `${site}/upload/${item}:upload`, { method: 'POST', headers, body: zip })
  let state = body.uploadState
  if (state === 'IN_PROGRESS') state = await settle(async () => (await ask('Status', `${site}/${item}:fetchStatus`, { headers })).body.lastAsyncUploadState, now => now === 'IN_PROGRESS', wait)
  if (state !== 'SUCCEEDED') throw new Error(`The upload did not succeed: ${state} ${JSON.stringify(body)}`)
  const { body: sent } = await ask('Publish', `${site}/${item}:publish`, { method: 'POST', headers })
  return `Sent to the Chrome Web Store: ${sent.state}`
}
export const edge = async (zip, env, wait) => {
  const base = `https://api.addons.microsoftedge.microsoft.com/v1/products/${need(env, 'EDGE_PRODUCT_ID')}/submissions`
  const headers = { Authorization: `ApiKey ${need(env, 'EDGE_API_KEY')}`, 'X-ClientID': need(env, 'EDGE_CLIENT_ID') }
  const follow = async (what, url, init, status) => {
    const { answer } = await ask(what, url, { method: 'POST', ...init })
    // It is an id, but take the last part in case it ever is a whole address.
    const id = answer.headers.get('location')?.split('/').at(-1)
    if (!id) throw new Error(`${what}: the store gave no operation to follow.`)
    const { status: how, message, errorCode, errors } = await settle(async () => (await ask(`${what} status`, `${status}/${id}`, { headers })).body, now => now.status === 'InProgress', wait)
    if (how !== 'Succeeded') throw new Error(`${what}: ${how} ${errorCode ?? ''} ${message ?? ''} ${JSON.stringify(errors ?? [])}`)
  }
  await follow('Upload', `${base}/draft/package`, { headers: { ...headers, 'Content-Type': 'application/zip' }, body: zip }, `${base}/draft/package/operations`)
  await follow('Publish', base, { headers, body: 'Automatic release. The source is in the public repository.' }, `${base}/operations`)
  return 'Sent to Microsoft Edge Add-ons.'
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [store, path] = process.argv.slice(2)
  const send = { chrome, edge }[store]
  if (send === undefined || path === undefined) throw new Error('Use: node scripts/publish.mjs <chrome|edge> <zip>')
  console.log(await send(readFileSync(path), process.env))
}
