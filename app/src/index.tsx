import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { serveStatic } from 'hono/bun'
import { secureHeaders } from 'hono/secure-headers'
import { purgeExpiredSessions, sessionMiddleware } from './auth/session'
import { prepareDatabase, sql } from './db/client'
import { env } from './env'
import { pickLang } from './i18n'
import { adminRoutes } from './routes/admin'
import { authRoutes } from './routes/auth'
import { viewCtx } from './routes/ctx'
import { gameRoutes } from './routes/game'
import { publicRoutes } from './routes/public'
import { ErrorPage } from './views/pages'
import { getCookie } from 'hono/cookie'

export const app = new Hono({ strict: false })

app.use(
	'*',
	secureHeaders({
		contentSecurityPolicy: {
			defaultSrc: ["'self'"],
			imgSrc: ["'self'", 'https:', 'data:'],
			styleSrc: ["'self'"],
			scriptSrc: ["'self'"],
			fontSrc: ["'self'"],
			frameAncestors: ["'none'"],
			formAction: ["'self'", 'https://discord.com'],
			baseUri: ["'self'"],
		},
		crossOriginEmbedderPolicy: false,
	}),
)

app.use(
	'/static/*',
	serveStatic({
		root: './public',
		rewriteRequestPath: (p) => p.replace(/^\/static/, ''),
		onFound: (_path, c) => {
			c.header('Cache-Control', 'public, max-age=604800')
		},
	}),
)
app.get('/favicon.ico', (c) => c.redirect('/static/favicon.svg', 301))
app.get('/robots.txt', (c) => c.text(`User-agent: *\nDisallow: /admin\nDisallow: /auth\nDisallow: /api\n`))
app.get('/healthz', async (c) => {
	await sql`select 1`
	return c.text('ok')
})

app.route('/api/game', gameRoutes)

app.use('*', sessionMiddleware)
app.route('/auth', authRoutes)
app.route('/admin', adminRoutes)
app.get('/', (c) => c.redirect(`/${pickLang(getCookie(c, 'lang'), c.req.header('accept-language'))}`))
app.route('/:lang{uk|en}', publicRoutes)

app.notFound(async (c) => {
	if (!c.get('auth')) return c.text('Not found', 404)
	return c.html(<ErrorPage ctx={await viewCtx(c)} code={404} />, 404)
})
app.onError(async (err, c) => {
	if (err instanceof HTTPException) return err.getResponse()
	console.error(err)
	try {
		if (c.get('auth')) return c.html(<ErrorPage ctx={await viewCtx(c)} code={500} />, 500)
	} catch {}
	return c.text('Internal error', 500)
})

if (import.meta.main) {
	await prepareDatabase()
	setInterval(() => void purgeExpiredSessions().catch(() => {}), 6 * 3600_000)
	Bun.serve({ port: env.PORT, hostname: '0.0.0.0', fetch: app.fetch })
	console.log(`site listening on :${env.PORT}`)
}
