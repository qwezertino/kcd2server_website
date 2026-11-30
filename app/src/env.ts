import { z } from 'zod'

// Everything the site reads from its environment (.env next to compose.yaml on the server). Fails at start, not at the
// first request, when something required is missing.
const ids = z
	.string()
	.default('')
	.transform((s) => s.split(',').map((x) => x.trim()).filter((x) => /^\d{5,25}$/.test(x)))

const schema = z.object({
	NODE_ENV: z.string().default('production'),
	PORT: z.coerce.number().int().default(3000),
	PUBLIC_URL: z.url().default('https://iron-crown-rp.com'),
	DATABASE_URL: z.string().min(1),
	DISCORD_CLIENT_ID: z.string().default(''),
	DISCORD_CLIENT_SECRET: z.string().default(''),
	// the game's bot: reads a member's roles on the project's Discord server (never shown, never logged)
	DISCORD_BOT_TOKEN: z.string().default(''),
	DISCORD_GUILD_ID: z.string().default('1557028856018247760'),
	// roles that open /admin (comma separated Discord role ids)
	ADMIN_ROLE_IDS: ids,
	// the game's read-only profile bridge (its docker/site_bridge, reached through the game-tunnel service) and its token
	GAME_BRIDGE_URL: z.union([z.url(), z.literal('')]).default(''),
	GAME_BRIDGE_TOKEN: z.string().default(''),
	// the game servers' key for POST /api/game/profiles
	GAME_SYNC_TOKEN: z.string().default(''),
})

export type Env = z.infer<typeof schema>

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
	const parsed = schema.safeParse(source)
	if (!parsed.success) {
		throw new Error('Bad environment: ' + parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
	}
	return parsed.data
}

export const env = loadEnv()
export const isDev = env.NODE_ENV === 'development'
