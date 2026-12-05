// /api/sync: per-account storage for synced user data (Upstash Redis).
// The request rules live in src/sync/server.ts, the storage in ./_store.ts.
import { verifyToken } from '@clerk/backend'
import { handle } from '../src/sync/server.js'
import { backend } from './_store.js'

function deps() {
  const env = process.env
  return {
    env,
    verify: (token: string) => verifyToken(token, { secretKey: env.CLERK_SECRET_KEY }),
    ...backend(env),
  }
}

export const GET = (req: Request) => handle(req, deps())
export const POST = (req: Request) => handle(req, deps())
export const DELETE = (req: Request) => handle(req, deps())
