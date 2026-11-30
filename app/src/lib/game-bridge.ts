import { eq, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { gameProfiles } from '../db/schema'
import { env } from '../env'
import { gameProfileSchema, type GameProfile } from './profile'

// The profile page asks the game when it opens (GAME_BRIDGE_URL: the game's docker/site_bridge through the SSH tunnel,
// see AGENTS.md). Answers are kept for CACHE_MS; the last good answer is also stored in game_profiles and shown, marked
// as old, while the game cannot be reached.

export type BridgeAnswer = { kind: 'ok'; profile: GameProfile } | { kind: 'unlinked' } | { kind: 'down' } | { kind: 'off' }
export type GameView = { profile: GameProfile; updatedAt: Date; live: boolean } | null
type Stored = { profile: GameProfile; updatedAt: Date } | null

export type BridgeDeps = {
	ask: (discordId: string) => Promise<BridgeAnswer>
	stored: (discordId: string) => Promise<Stored>
	save: (profile: GameProfile) => Promise<void>
	drop: (discordId: string) => Promise<void>
	now: () => Date
}

const CACHE_MS = 60_000
const DOWN_CACHE_MS = 15_000 // while the game is unreachable, ask it again at most this often per player
const CACHE_MAX = 2000
const TIMEOUT_MS = 2500
const cache = new Map<string, { until: number; view: GameView }>()

export function dropBridgeCache() {
	cache.clear()
}

export async function askBridge(discordId: string): Promise<BridgeAnswer> {
	if (!env.GAME_BRIDGE_URL || !env.GAME_BRIDGE_TOKEN) return { kind: 'off' }
	if (!/^\d{5,25}$/.test(discordId)) return { kind: 'unlinked' }
	try {
		const res = await fetch(`${env.GAME_BRIDGE_URL}/profile/${discordId}`, {
			headers: { authorization: `Bearer ${env.GAME_BRIDGE_TOKEN}` },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
		const body = (await res.json().catch(() => null)) as { error?: string } | null
		if (res.status === 404 && body?.error === 'not linked') return { kind: 'unlinked' }
		if (!res.ok) {
			console.warn(`game bridge: HTTP ${res.status}`)
			return { kind: 'down' }
		}
		const parsed = gameProfileSchema.safeParse(body)
		if (!parsed.success || parsed.data.discord_id !== discordId) {
			console.warn('game bridge: unexpected profile shape', parsed.success ? 'other discord_id' : parsed.error.issues[0])
			return { kind: 'down' }
		}
		return { kind: 'ok', profile: parsed.data }
	} catch (e) {
		console.warn(`game bridge: ${(e as Error).name}`)
		return { kind: 'down' }
	}
}

// The decision, apart from I/O (tested in tests/logic.test.ts).
export async function resolveGameProfile(discordId: string, deps: BridgeDeps): Promise<GameView> {
	const answer = await deps.ask(discordId)
	switch (answer.kind) {
		case 'ok':
			await deps.save(answer.profile)
			return { profile: answer.profile, updatedAt: deps.now(), live: true }
		case 'unlinked':
			await deps.drop(discordId)
			return null
		case 'off': {
			// no bridge configured: whatever the last sync stored
			const s = await deps.stored(discordId)
			return s && { ...s, live: true }
		}
		case 'down': {
			const s = await deps.stored(discordId)
			return s && { ...s, live: false }
		}
	}
}

const dbDeps: BridgeDeps = {
	ask: askBridge,
	async stored(discordId) {
		const rows = await db.select().from(gameProfiles).where(eq(gameProfiles.discordId, discordId)).limit(1)
		const row = rows[0]
		return row ? { profile: row.data as GameProfile, updatedAt: row.updatedAt } : null
	},
	async save(profile) {
		await db
			.insert(gameProfiles)
			.values({ discordId: profile.discord_id, data: profile, updatedAt: new Date() })
			.onConflictDoUpdate({ target: gameProfiles.discordId, set: { data: sql`excluded.data`, updatedAt: sql`now()` } })
	},
	async drop(discordId) {
		await db.delete(gameProfiles).where(eq(gameProfiles.discordId, discordId))
	},
	now: () => new Date(),
}

export async function gameProfileFor(discordId: string, deps: BridgeDeps = dbDeps): Promise<GameView> {
	const hit = cache.get(discordId)
	if (hit && Date.now() < hit.until) return hit.view
	const view = await resolveGameProfile(discordId, deps)
	cache.delete(discordId)
	if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
	cache.set(discordId, { until: Date.now() + (view && !view.live ? DOWN_CACHE_MS : CACHE_MS), view })
	return view
}
