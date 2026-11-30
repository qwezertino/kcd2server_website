import { generateState } from 'arctic'
import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { sql as dsql } from 'drizzle-orm'
import { db } from '../db/client'
import { users } from '../db/schema'
import { isDev } from '../env'
import { discordClient, discordConfigured, fetchDiscordUser, fetchMemberRoles, safeNext } from '../auth/discord'
import { createSession, destroySession } from '../auth/session'
import { langOf } from './ctx'

const STATE_COOKIE = 'oauth_state'

export const authRoutes = new Hono()

authRoutes.get('/discord', (c) => {
	if (!discordConfigured()) return c.text('Discord sign-in is not configured', 503)
	const state = generateState()
	const next = safeNext(c.req.query('next'))
	setCookie(c, STATE_COOKIE, JSON.stringify({ state, next }), {
		httpOnly: true,
		secure: !isDev,
		sameSite: 'Lax',
		path: '/auth',
		maxAge: 600,
	})
	return c.redirect(discordClient().createAuthorizationURL(state, null, ['identify']).toString())
})

authRoutes.get('/discord/callback', async (c) => {
	const raw = getCookie(c, STATE_COOKIE)
	deleteCookie(c, STATE_COOKIE, { path: '/auth' })
	let saved: { state?: string; next?: string } = {}
	try {
		saved = JSON.parse(raw ?? '{}')
	} catch {}
	const failed = `/${langOf(c)}?login=failed`
	const code = c.req.query('code')
	if (!code || !saved.state || c.req.query('state') !== saved.state) return c.redirect(failed)
	try {
		const tokens = await discordClient().validateAuthorizationCode(code, null)
		const du = await fetchDiscordUser(tokens.accessToken())
		const [user] = await db
			.insert(users)
			.values({ discordId: du.id, username: du.username, globalName: du.global_name, avatar: du.avatar })
			.onConflictDoUpdate({
				target: users.discordId,
				set: { username: du.username, globalName: du.global_name, avatar: du.avatar, lastLoginAt: dsql`now()` },
			})
			.returning({ id: users.id })
		const member = await fetchMemberRoles(du.id)
		await createSession(c, user!.id, member?.roles ?? [], member?.inGuild ?? false)
		return c.redirect(safeNext(saved.next))
	} catch (err) {
		console.warn('discord sign-in failed:', (err as Error).message)
		return c.redirect(failed)
	}
})

authRoutes.post('/logout', async (c) => {
	await destroySession(c)
	return c.redirect(`/${langOf(c)}`)
})
