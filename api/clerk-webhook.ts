// /api/clerk-webhook: when an account is deleted in Clerk ("user.deleted"),
// delete everything synced for it. Signed by Clerk (Svix / Standard Webhooks);
// the signing secret is CLERK_WEBHOOK_SECRET. Without it the route is off (501).
import { verifyWebhook } from '@clerk/backend/webhooks'
import { json } from '../src/sync/server.js'
import { backend } from './_store.js'

export async function POST(req: Request) {
  const secret = process.env.CLERK_WEBHOOK_SECRET
  if (!secret) return json({ error: 'webhook not configured' }, 501)
  let evt: Awaited<ReturnType<typeof verifyWebhook>>
  try {
    evt = await verifyWebhook(req, { signingSecret: secret })
  } catch {
    return json({ error: 'bad signature' }, 400)
  }
  if (evt.type !== 'user.deleted') return json({ ok: true, ignored: evt.type })
  const id = evt.data.id
  if (typeof id !== 'string' || !/^[A-Za-z0-9_]{1,100}$/.test(id)) return json({ error: 'bad user id' }, 400)
  try {
    await backend(process.env).store.remove(id)
  } catch {
    return json({ error: 'storage unavailable' }, 503) // Clerk retries
  }
  return json({ ok: true })
}
