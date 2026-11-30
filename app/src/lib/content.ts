import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm'
import { db } from '../db/client'
import {
	gameProfiles,
	links,
	pageTranslations,
	postTranslations,
	posts,
	productTranslations,
	products,
	type PageKey,
} from '../db/schema'
import type { Lang } from '../i18n'
import type { GameProfile } from './profile'

// The visitor's language if that text exists, else the Ukrainian one (fallback = true shows a note on the page).
function pick<T extends { lang: Lang }>(rows: T[], lang: Lang): { row: T; fallback: boolean } | null {
	const own = rows.find((r) => r.lang === lang)
	if (own) return { row: own, fallback: false }
	const uk = rows.find((r) => r.lang === 'uk')
	return uk ? { row: uk, fallback: lang !== 'uk' } : null
}

export type PostView = {
	id: number
	kind: 'news' | 'changelog'
	slug: string
	coverUrl: string | null
	version: string | null
	publishedAt: Date | null
	title: string
	summary: string
	bodyMd: string
	fallback: boolean
}

async function withTranslations(list: (typeof posts.$inferSelect)[], lang: Lang): Promise<PostView[]> {
	if (list.length === 0) return []
	const tr = await db
		.select()
		.from(postTranslations)
		.where(
			and(
				inArray(
					postTranslations.postId,
					list.map((p) => p.id),
				),
				inArray(postTranslations.lang, lang === 'uk' ? ['uk'] : ['uk', lang]),
			),
		)
	const out: PostView[] = []
	for (const p of list) {
		const t = pick(
			tr.filter((x) => x.postId === p.id),
			lang,
		)
		if (!t) continue
		out.push({
			id: p.id,
			kind: p.kind,
			slug: p.slug,
			coverUrl: p.coverUrl,
			version: p.version,
			publishedAt: p.publishedAt,
			title: t.row.title,
			summary: t.row.summary,
			bodyMd: t.row.bodyMd,
			fallback: t.fallback,
		})
	}
	return out
}

const visible = (kind: 'news' | 'changelog') =>
	and(eq(posts.kind, kind), eq(posts.published, true), lte(posts.publishedAt, new Date()))

export async function listPosts(kind: 'news' | 'changelog', lang: Lang, limit = 20, offset = 0) {
	const list = await db
		.select()
		.from(posts)
		.where(visible(kind))
		.orderBy(desc(posts.publishedAt), desc(posts.id))
		.limit(limit)
		.offset(offset)
	return withTranslations(list, lang)
}

export async function getPost(kind: 'news' | 'changelog', slug: string, lang: Lang) {
	const list = await db
		.select()
		.from(posts)
		.where(and(visible(kind), eq(posts.slug, slug)))
		.limit(1)
	return (await withTranslations(list, lang))[0] ?? null
}

export async function getPage(key: PageKey, lang: Lang) {
	const rows = await db.select().from(pageTranslations).where(eq(pageTranslations.pageKey, key))
	const t = pick(
		rows.filter((r) => r.bodyMd.trim() !== '' || r.title.trim() !== ''),
		lang,
	)
	return t ? { title: t.row.title, bodyMd: t.row.bodyMd, fallback: t.fallback } : null
}

export async function listProducts(lang: Lang) {
	const list = await db
		.select()
		.from(products)
		.where(eq(products.active, true))
		.orderBy(asc(products.sort), asc(products.id))
	if (list.length === 0) return []
	const tr = await db
		.select()
		.from(productTranslations)
		.where(
			inArray(
				productTranslations.productId,
				list.map((p) => p.id),
			),
		)
	return list.flatMap((p) => {
		const t = pick(
			tr.filter((x) => x.productId === p.id),
			lang,
		)
		return t ? [{ ...p, name: t.row.name, descriptionMd: t.row.descriptionMd, fallback: t.fallback }] : []
	})
}

export async function listLinks(footerOnly = false) {
	const all = await db.select().from(links).orderBy(asc(links.sort), asc(links.id))
	return footerOnly ? all.filter((l) => l.inFooter) : all
}

export async function getGameProfile(discordId: string) {
	const rows = await db.select().from(gameProfiles).where(eq(gameProfiles.discordId, discordId)).limit(1)
	const row = rows[0]
	return row ? { profile: row.data as GameProfile, updatedAt: row.updatedAt } : null
}
