import { z } from 'zod'

// One player's profile as the game's site-bridge sends it (the game repo's docker/site_bridge/profile.sql).
// Names that the game keeps in two languages come as { uk, en }.
const named = z.union([z.string(), z.object({ uk: z.string().nullish(), en: z.string().nullish() })])

export const holdingKinds = ['horse', 'cart', 'wagon', 'house', 'residence', 'business', 'workshop', 'site'] as const

export const gameProfileSchema = z.object({
	discord_id: z.string().regex(/^\d{5,25}$/),
	character: z
		.object({
			name: z.string().max(100),
			nickname: z.string().max(100).nullish(),
		})
		.nullable(),
	faction: z
		.object({
			name: z.string().max(100),
			kind: z.enum(['society', 'bandits', 'cumans']),
			role_key: z.string().max(50).nullish(),
			role: named.nullish(),
			role_title: z.string().max(100).nullish(),
			is_leader: z.boolean().default(false),
		})
		.nullable(),
	holdings: z
		.array(z.object({ kind: z.enum(holdingKinds), name: named, n: z.number().int().min(1).default(1) }))
		.max(200)
		.default([]),
	money: z.object({ purse: z.number().default(0), stash: z.number().default(0) }).nullish(),
})
export type GameProfile = z.infer<typeof gameProfileSchema>

export function pickName(v: z.infer<typeof named> | null | undefined, lang: 'uk' | 'en'): string {
	if (!v) return ''
	if (typeof v === 'string') return v
	return (lang === 'en' ? v.en || v.uk : v.uk || v.en) ?? ''
}
