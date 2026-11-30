import { Hono } from 'hono'
import { notInArray, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { gameProfiles } from '../db/schema'
import { env } from '../env'
import { gameProfileBatchSchema } from '../lib/profile'

// The game servers' side door: Authorization: Bearer GAME_SYNC_TOKEN. Nothing here is reachable without the token.
export const gameRoutes = new Hono()

function tokenOk(header: string | undefined): boolean {
	if (!env.GAME_SYNC_TOKEN || !header?.startsWith('Bearer ')) return false
	const a = Buffer.from(header.slice(7))
	const b = Buffer.from(env.GAME_SYNC_TOKEN)
	return a.length === b.length && crypto.timingSafeEqual(a, b)
}

gameRoutes.use('*', async (c, next) => {
	if (!tokenOk(c.req.header('authorization'))) return c.json({ error: 'unauthorized' }, 401)
	await next()
})

// The whole set of linked players each time: rows not in the batch are left alone (a player who unlinked keeps the
// last known profile until `prune: true` is sent).
gameRoutes.post('/profiles', async (c) => {
	const body = await c.req.json().catch(() => null)
	const parsed = gameProfileBatchSchema.safeParse(body)
	if (!parsed.success) return c.json({ error: 'bad payload', issues: parsed.error.issues.slice(0, 5) }, 400)
	const profiles = parsed.data.profiles
	await db.transaction(async (tx) => {
		for (let i = 0; i < profiles.length; i += 500) {
			const chunk = profiles.slice(i, i + 500)
			await tx
				.insert(gameProfiles)
				.values(chunk.map((p) => ({ discordId: p.discord_id, data: p, updatedAt: new Date() })))
				.onConflictDoUpdate({ target: gameProfiles.discordId, set: { data: sql`excluded.data`, updatedAt: sql`now()` } })
		}
		if ((body as { prune?: boolean }).prune === true && profiles.length > 0) {
			await tx.delete(gameProfiles).where(
				notInArray(
					gameProfiles.discordId,
					profiles.map((p) => p.discord_id),
				),
			)
		}
	})
	return c.json({ ok: true, profiles: profiles.length })
})
