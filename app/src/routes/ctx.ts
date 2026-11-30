import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { isDev } from '../env'
import { isLang, pickLang, translator, type Lang } from '../i18n'
import { listLinks } from '../lib/content'
import type { ViewCtx } from '../views/layout'

export const LANG_COOKIE = 'lang'
export const assetVersion = String(Date.now().toString(36))

// Footer links change rarely: read once a minute, not on every page.
let linksCache: { at: number; rows: ViewCtx['footerLinks'] } = { at: 0, rows: [] }
export function dropLinksCache() {
	linksCache = { at: 0, rows: [] }
}
async function footerLinks() {
	if (Date.now() - linksCache.at > 60_000) {
		const rows = await listLinks(true)
		linksCache = { at: Date.now(), rows: rows.map((r) => ({ kind: r.kind, label: r.label, url: r.url })) }
	}
	return linksCache.rows
}

export function langOf(c: Context): Lang {
	const fromPath = c.req.param('lang')
	if (isLang(fromPath)) return fromPath
	return pickLang(getCookie(c, LANG_COOKIE), c.req.header('accept-language'))
}

export function rememberLang(c: Context, lang: Lang) {
	if (getCookie(c, LANG_COOKIE) !== lang) {
		setCookie(c, LANG_COOKIE, lang, { path: '/', maxAge: 365 * 86400, sameSite: 'Lax', secure: !isDev })
	}
}

export async function viewCtx(c: Context, lang = langOf(c)): Promise<ViewCtx> {
	return {
		lang,
		t: translator(lang),
		path: new URL(c.req.url).pathname,
		auth: c.get('auth'),
		footerLinks: await footerLinks(),
		assetVersion,
	}
}
