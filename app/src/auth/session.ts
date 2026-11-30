import { and, eq, lt } from 'drizzle-orm'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { db } from '../db/client'
import { sessions, users } from '../db/schema'
import { env, isDev } from '../env'
import { fetchMemberRoles } from './discord'

export const SESSION_COOKIE = 'sid'
const SESSION_DAYS = 30
const ROLES_TTL_MS = 10 * 60 * 1000

export type SessionUser = {
	id: number
	discordId: string
	username: string
	globalName: string | null
	avatar: string | null
}
export type AuthState = {
	user: SessionUser | null
	sessionId: string | null
	roles: string[]
	isAdmin: boolean
}

declare module 'hono' {
	interface ContextVariableMap {
		auth: AuthState
	}
}

function randomToken(): string {
	return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')
}
function hashToken(token: string): string {
	return new Bun.CryptoHasher('sha256').update(token).digest('hex')
}

export function isAdminRoles(roles: readonly string[], adminRoles: readonly string[] = env.ADMIN_ROLE_IDS): boolean {
	return adminRoles.length > 0 && roles.some((r) => adminRoles.includes(r))
}

export async function createSession(c: Context, userId: number, roles: string[], inGuild: boolean) {
	const token = randomToken()
	const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000)
	await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt, roles, inGuild, rolesCheckedAt: new Date() })
	setCookie(c, SESSION_COOKIE, token, {
		httpOnly: true,
		secure: !isDev,
		sameSite: 'Lax',
		path: '/',
		expires: expiresAt,
	})
}

export async function destroySession(c: Context) {
	const token = getCookie(c, SESSION_COOKIE)
	if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)))
	deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

const anonymous: AuthState = { user: null, sessionId: null, roles: [], isAdmin: false }

// Puts c.var.auth on every request. Discord roles older than ROLES_TTL are asked again (a removed role closes /admin
// within minutes); if Discord does not answer, the cached roles stay.
export const sessionMiddleware: MiddlewareHandler = async (c, next) => {
	const token = getCookie(c, SESSION_COOKIE)
	if (!token) {
		c.set('auth', anonymous)
		return next()
	}
	const id = hashToken(token)
	const rows = await db
		.select({ s: sessions, u: users })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(eq(sessions.id, id))
		.limit(1)
	const row = rows[0]
	if (!row || row.s.expiresAt.getTime() < Date.now()) {
		if (row) await db.delete(sessions).where(eq(sessions.id, id))
		deleteCookie(c, SESSION_COOKIE, { path: '/' })
		c.set('auth', anonymous)
		return next()
	}
	let roles = row.s.roles
	if (Date.now() - row.s.rolesCheckedAt.getTime() > ROLES_TTL_MS) {
		const fresh = await fetchMemberRoles(row.u.discordId)
		if (fresh) {
			roles = fresh.roles
			await db
				.update(sessions)
				.set({ roles: fresh.roles, inGuild: fresh.inGuild, rolesCheckedAt: new Date() })
				.where(eq(sessions.id, id))
		}
	}
	c.set('auth', {
		user: {
			id: row.u.id,
			discordId: row.u.discordId,
			username: row.u.username,
			globalName: row.u.globalName,
			avatar: row.u.avatar,
		},
		sessionId: id,
		roles,
		isAdmin: isAdminRoles(roles),
	})
	return next()
}

export async function purgeExpiredSessions() {
	await db.delete(sessions).where(and(lt(sessions.expiresAt, new Date())))
}

export function avatarUrl(u: SessionUser, size = 64): string {
	if (u.avatar) return `https://cdn.discordapp.com/avatars/${u.discordId}/${u.avatar}.webp?size=${size}`
	const index = Number((BigInt(u.discordId) >> 22n) % 6n)
	return `https://cdn.discordapp.com/embed/avatars/${index}.png`
}
