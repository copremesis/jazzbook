// Vite dev-server plugin: serves the Vercel functions in api/ locally, so
// `bun run dev` has a working /api (server env vars come from .env.local).
// The dev server is never production: synced data goes under the dev prefix
// (see src/sync/server.ts namespace), and JB_MEMORY_STORE=1 keeps it in memory.
import type { IncomingMessage } from 'node:http'
import { loadEnv, type Plugin } from 'vite'

type Handler = (req: Request) => Promise<Response>

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  const method = req.method ?? 'GET'
  return new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks),
  })
}

export function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '')
      for (const [k, v] of Object.entries(env)) if (!k.startsWith('VITE_') && process.env[k] === undefined) process.env[k] = v
      if (process.env.VERCEL_ENV === 'production' || !process.env.VERCEL_ENV) process.env.VERCEL_ENV = 'development'
      server.middlewares.use(async (req, res, next) => {
        const m = /^\/api\/([a-z-]+)(?:\?|$)/.exec(req.url ?? '')
        if (!m) return next()
        try {
          const mod = (await server.ssrLoadModule(`/api/${m[1]}.ts`)) as Record<string, Handler | undefined>
          const fn = mod[req.method ?? 'GET']
          if (!fn) {
            res.statusCode = 405
            return res.end()
          }
          const out = await fn(await toRequest(req))
          res.statusCode = out.status
          out.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await out.arrayBuffer()))
        } catch (e) {
          server.config.logger.error(`api/${m[1]}: ${(e as Error).stack ?? e}`)
          res.statusCode = 500
          res.end('{"error":"server error"}')
        }
      })
    },
  }
}
