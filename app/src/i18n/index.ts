import { en } from './en'
import { uk } from './uk'

export const langs = ['uk', 'en'] as const
export type Lang = (typeof langs)[number]
export const defaultLang: Lang = 'uk'
export type Dict = typeof uk

const dicts: Record<Lang, Dict> = { uk, en }

export function isLang(x: unknown): x is Lang {
	return typeof x === 'string' && (langs as readonly string[]).includes(x)
}

// t('nav.news') - a missing key in a language falls back to Ukrainian, then to the key itself.
export function translator(lang: Lang) {
	const dict = dicts[lang]
	return function t(key: keyof Dict, vars?: Record<string, string | number>): string {
		let s: string = dict[key] ?? uk[key] ?? String(key)
		if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
		return s
	}
}
export type T = ReturnType<typeof translator>

// The language a visitor without /uk or /en in the address gets: their cookie, then the browser's list, then Ukrainian.
export function pickLang(cookie: string | undefined, acceptLanguage: string | undefined): Lang {
	if (isLang(cookie)) return cookie
	for (const part of (acceptLanguage ?? '').split(',')) {
		const code = part.trim().slice(0, 2).toLowerCase()
		if (code === 'uk' || code === 'ru') return 'uk'
		if (code === 'en') return 'en'
	}
	return defaultLang
}

// The same page in another language: /uk/news/x -> /en/news/x
export function switchLangPath(path: string, to: Lang): string {
	const m = path.match(/^\/(uk|en)(\/.*)?$/)
	if (m) return `/${to}${m[2] ?? ''}`
	return `/${to}`
}

export function formatDate(d: Date | string | null | undefined, lang: Lang): string {
	if (!d) return ''
	const date = typeof d === 'string' ? new Date(d) : d
	return new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Kyiv' }).format(date)
}

export function formatDateTime(d: Date, lang: Lang): string {
	return new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', {
		day: 'numeric',
		month: 'long',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Kyiv',
	}).format(d)
}

export function formatPrice(minor: number, currency: string, lang: Lang): string {
	return new Intl.NumberFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100)
}
