import { describe, expect, test } from 'bun:test'
import { safeNext } from '../src/auth/discord'
import { isAdminRoles } from '../src/auth/session'
import { formatPrice, pickLang, switchLangPath, translator } from '../src/i18n'
import { en } from '../src/i18n/en'
import { uk } from '../src/i18n/uk'
import { renderMarkdown } from '../src/lib/markdown'
import { resolveGameProfile, type BridgeAnswer } from '../src/lib/game-bridge'
import { gameProfileBatchSchema, pickName } from '../src/lib/profile'
import { slugify, validSlug } from '../src/lib/slug'
import { fromKyivInput, toKyivInput } from '../src/lib/time'

describe('slug', () => {
	test('Ukrainian titles transliterate', () => {
		expect(slugify('Нові правила війни')).toBe('novi-pravyla-viiny')
		expect(slugify('Щедрий Ґанок: їжа та житло!')).toBe('shchedryi-ganok-izha-ta-zhytlo')
		expect(slugify('Оновлення 0.52.1')).toBe('onovlennia-0-52-1')
	})
	test('validation', () => {
		expect(validSlug('ok-slug-2')).toBe(true)
		expect(validSlug('Bad_slug')).toBe(false)
		expect(validSlug('-x')).toBe(false)
		expect(validSlug('')).toBe(false)
	})
})

describe('Kyiv time', () => {
	test('winter and summer offsets round-trip', () => {
		expect(fromKyivInput('2026-12-01T18:00')!.toISOString()).toBe('2026-12-01T16:00:00.000Z')
		expect(fromKyivInput('2026-07-01T18:00')!.toISOString()).toBe('2026-07-01T15:00:00.000Z')
		expect(toKyivInput(new Date('2026-07-01T15:00:00Z'))).toBe('2026-07-01T18:00')
		expect(fromKyivInput('nonsense')).toBeNull()
	})
})

describe('i18n', () => {
	test('both dictionaries have the same keys', () => {
		expect(Object.keys(en).sort()).toEqual(Object.keys(uk).sort())
	})
	test('language choice: cookie, then browser, then Ukrainian', () => {
		expect(pickLang('en', 'uk')).toBe('en')
		expect(pickLang(undefined, 'en-US,en;q=0.9')).toBe('en')
		expect(pickLang(undefined, 'ru-RU')).toBe('uk')
		expect(pickLang(undefined, 'de-DE')).toBe('uk')
		expect(pickLang('xx', undefined)).toBe('uk')
	})
	test('switching keeps the page', () => {
		expect(switchLangPath('/uk/news/abc', 'en')).toBe('/en/news/abc')
		expect(switchLangPath('/uk', 'en')).toBe('/en')
		expect(switchLangPath('/admin', 'en')).toBe('/en')
	})
	test('translator fills variables', () => {
		expect(translator('en')('profile.groschen', { n: 5 })).toBe('5 groschen')
	})
	test('prices in minor units', () => {
		expect(formatPrice(9950, 'UAH', 'en')).toContain('99.50')
		expect(formatPrice(10000, 'EUR', 'en')).toBe('€100')
	})
})

describe('markdown is sanitized', () => {
	test('no scripts or handlers', () => {
		const html = renderMarkdown('<script>alert(1)</script><img src="https://x/y.png" onerror="alert(1)"> [a](javascript:alert(1))')
		expect(html).not.toContain('<script')
		expect(html).not.toContain('onerror')
		expect(html).not.toContain('href="javascript:')
		expect(renderMarkdown('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:')
	})
	test('external links open safely, own links do not', () => {
		expect(renderMarkdown('[x](https://example.com)')).toContain('rel="noopener noreferrer"')
		expect(renderMarkdown('[x](https://iron-crown-rp.com/uk)')).not.toContain('target=')
	})
})

describe('auth helpers', () => {
	test('admin roles', () => {
		expect(isAdminRoles(['5', '222222'])).toBe(true)
		expect(isAdminRoles(['5'])).toBe(false)
		expect(isAdminRoles(['111111'], [])).toBe(false)
	})
	test('redirect after sign-in stays on the site', () => {
		expect(safeNext('/uk/profile')).toBe('/uk/profile')
		expect(safeNext('//evil.example')).toBe('/')
		expect(safeNext('https://evil.example')).toBe('/')
		expect(safeNext('/\\evil.example')).toBe('/')
		expect(safeNext(undefined)).toBe('/')
	})
})

describe('game profile payload', () => {
	test('accepts the export shape, rejects bad ids', () => {
		const ok = gameProfileBatchSchema.safeParse({
			profiles: [
				{
					discord_id: '100000000000000002',
					character: { name: 'Ян', nickname: null },
					faction: { name: 'Дім', kind: 'society', role_key: 'elder', role: { uk: 'Староста', en: 'Village elder' }, role_title: null, is_leader: false },
					holdings: [{ kind: 'cart', name: '', n: 1 }, { kind: 'site', name: { uk: 'Білани', en: 'Bylany' }, n: 1 }],
					money: { purse: 12.5, stash: 0 },
				},
			],
		})
		expect(ok.success).toBe(true)
		expect(gameProfileBatchSchema.safeParse({ profiles: [{ discord_id: 'abc', character: null, faction: null }] }).success).toBe(false)
		expect(pickName({ uk: 'Білани', en: 'Bylany' }, 'en')).toBe('Bylany')
		expect(pickName({ uk: 'Білани', en: null }, 'en')).toBe('Білани')
	})
})

describe('game bridge', () => {
	const profile = gameProfileBatchSchema.parse({
		profiles: [{ discord_id: '123456789', character: { name: 'Ян' }, faction: null, holdings: [], money: { purse: 5, stash: 0 } }],
	}).profiles[0]!
	const stored = { profile, updatedAt: new Date('2026-11-30T10:00:00Z') }
	const now = new Date('2026-11-30T12:00:00Z')
	function deps(answer: BridgeAnswer, have: typeof stored | null = stored) {
		const calls: string[] = []
		return {
			calls,
			d: {
				ask: async () => answer,
				stored: async () => have,
				save: async () => void calls.push('save'),
				drop: async () => void calls.push('drop'),
				now: () => now,
			},
		}
	}
	test('a live answer is saved and shown as fresh', async () => {
		const { d, calls } = deps({ kind: 'ok', profile })
		expect(await resolveGameProfile('123456789', d)).toEqual({ profile, updatedAt: now, live: true })
		expect(calls).toEqual(['save'])
	})
	test('game down: the stored copy, marked as old', async () => {
		const { d, calls } = deps({ kind: 'down' })
		expect(await resolveGameProfile('123456789', d)).toEqual({ ...stored, live: false })
		expect(calls).toEqual([])
		expect(await resolveGameProfile('123456789', deps({ kind: 'down' }, null).d)).toBeNull()
	})
	test('unlinked in the game: the stored copy is dropped', async () => {
		const { d, calls } = deps({ kind: 'unlinked' })
		expect(await resolveGameProfile('123456789', d)).toBeNull()
		expect(calls).toEqual(['drop'])
	})
	test('no bridge configured: the stored copy as it is', async () => {
		expect(await resolveGameProfile('123456789', deps({ kind: 'off' }).d)).toEqual({ ...stored, live: true })
	})
})
