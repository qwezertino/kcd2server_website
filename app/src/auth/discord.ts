import { Discord } from 'arctic'
import { env } from '../env'

const API = 'https://discord.com/api/v10'
const UA = 'DiscordBot (https://iron-crown-rp.com, 1.0)'

export const discordConfigured = () => env.DISCORD_CLIENT_ID !== '' && env.DISCORD_CLIENT_SECRET !== ''

export function discordClient() {
	return new Discord(env.DISCORD_CLIENT_ID, env.DISCORD_CLIENT_SECRET, `${env.PUBLIC_URL}/auth/discord/callback`)
}

export type DiscordUser = { id: string; username: string; global_name: string | null; avatar: string | null }

export async function fetchDiscordUser(accessToken: string): Promise<DiscordUser> {
	const res = await fetch(`${API}/users/@me`, {
		headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': UA },
		signal: AbortSignal.timeout(8000),
	})
	if (!res.ok) throw new Error(`discord /users/@me ${res.status}`)
	const u = (await res.json()) as DiscordUser
	if (!/^\d{5,25}$/.test(u.id)) throw new Error('discord user id')
	return u
}

// A member's roles on the project's Discord server, asked by the game's bot. null = Discord did not answer (keep what
// we had); inGuild false = not a member.
export async function fetchMemberRoles(discordId: string): Promise<{ roles: string[]; inGuild: boolean } | null> {
	if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_GUILD_ID) return null
	try {
		const res = await fetch(`${API}/guilds/${env.DISCORD_GUILD_ID}/members/${discordId}`, {
			headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'User-Agent': UA },
			signal: AbortSignal.timeout(5000),
		})
		if (res.status === 404) return { roles: [], inGuild: false }
		if (!res.ok) {
			console.warn(`discord member roles: ${res.status}`)
			return null
		}
		const m = (await res.json()) as { roles?: string[] }
		return { roles: Array.isArray(m.roles) ? m.roles.filter((r) => typeof r === 'string') : [], inGuild: true }
	} catch (err) {
		console.warn('discord member roles:', (err as Error).message)
		return null
	}
}

// Where to go after sign-in: only a path on this site.
export function safeNext(next: string | undefined | null): string {
	if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
	return next.slice(0, 300)
}
