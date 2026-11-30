import { and, count, desc, eq } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { csrf } from 'hono/csrf'
import { db } from '../db/client'
import {
	adminAudit,
	gameProfiles,
	linkKinds,
	links,
	pageKeys,
	pageTranslations,
	pages,
	postTranslations,
	posts,
	productTranslations,
	products,
	users,
	type PageKey,
} from '../db/schema'
import { env, isDev } from '../env'
import { isLang, langs, type Lang } from '../i18n'
import { renderMarkdown } from '../lib/markdown'
import { slugify, validSlug } from '../lib/slug'
import { fromKyivInput } from '../lib/time'
import {
	AuditTable,
	AdminPage,
	Dashboard,
	LinksEditor,
	PageEditor,
	PostEditor,
	PostList,
	ProductEditor,
	ProductList,
	type PostForm,
	type ProductForm,
} from '../views/admin'
import { ErrorPage } from '../views/pages'
import { dropLinksCache, rememberLang, viewCtx } from './ctx'

export const adminRoutes = new Hono()

// Forms post only from our own pages (Origin check); the session cookie is SameSite=Lax as a second line.
adminRoutes.use(
	'*',
	csrf({ origin: (origin) => origin === env.PUBLIC_URL || (isDev && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) }),
)

adminRoutes.use('*', async (c, next) => {
	const auth = c.get('auth')
	if (!auth.user) return c.redirect(`/auth/discord?next=${encodeURIComponent(new URL(c.req.url).pathname)}`)
	if (!auth.isAdmin) return c.html(<ErrorPage ctx={await viewCtx(c)} code={403} />, 403)
	c.header('Cache-Control', 'private, no-store')
	await next()
})

type Body = Record<string, string>
async function form(c: Context): Promise<Body> {
	const raw = await c.req.parseBody()
	const out: Body = {}
	for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') out[k] = v.replace(/\r\n/g, '\n')
	return out
}
const str = (b: Body, k: string, max = 20000) => (b[k] ?? '').trim().slice(0, max)
const url = (b: Body, k: string) => {
	const v = str(b, k, 500)
	return /^https?:\/\/\S+$/i.test(v) ? v : null
}
const flashOf = (c: Context) => (c.req.query('saved') ? 'saved' : c.req.query('deleted') ? 'deleted' : null)

async function audit(c: Context, action: string, entity: string, entityId?: string | number | null) {
	await db.insert(adminAudit).values({
		userId: c.get('auth').user?.id ?? null,
		action,
		entity,
		entityId: entityId == null ? null : String(entityId),
	})
}

async function ctxWithFlash(c: Context) {
	const ctx = await viewCtx(c)
	const f = flashOf(c)
	const flash = f ? { kind: 'ok' as const, text: ctx.t(f === 'saved' ? 'admin.saved' : 'admin.deleted') } : null
	return { ctx, flash }
}

adminRoutes.get('/lang/:lang', (c) => {
	const l = c.req.param('lang')
	if (isLang(l)) rememberLang(c, l)
	const next = c.req.query('next') ?? '/admin'
	return c.redirect(next.startsWith('/admin') ? next : '/admin')
})

adminRoutes.get('/', async (c) => {
	const ctx = await viewCtx(c)
	const [[u], [p], [g], rows] = await Promise.all([
		db.select({ n: count() }).from(users),
		db.select({ n: count() }).from(posts),
		db.select({ n: count() }).from(gameProfiles),
		auditRows(15),
	])
	return c.html(<Dashboard ctx={ctx} stats={{ users: u!.n, posts: p!.n, profiles: g!.n }} audit={rows} />)
})

async function auditRows(limit: number) {
	return db
		.select({
			at: adminAudit.at,
			who: users.globalName,
			username: users.username,
			action: adminAudit.action,
			entity: adminAudit.entity,
			entityId: adminAudit.entityId,
		})
		.from(adminAudit)
		.leftJoin(users, eq(users.id, adminAudit.userId))
		.orderBy(desc(adminAudit.at))
		.limit(limit)
		.then((rows) => rows.map((r) => ({ ...r, who: r.who ?? r.username })))
}

adminRoutes.get('/audit', async (c) => {
	const ctx = await viewCtx(c)
	return c.html(
		<AdminPage ctx={ctx} title={ctx.t('admin.audit')}>
			<AuditTable ctx={ctx} rows={await auditRows(300)} />
		</AdminPage>,
	)
})

// Markdown preview for the editors (admin.js)
adminRoutes.post('/preview', async (c) => {
	const b = await form(c)
	return c.json({ html: renderMarkdown(b.md ?? '') })
})

// ---------------- posts ----------------

const kinds = ['news', 'changelog'] as const
type Kind = (typeof kinds)[number]
const kindOf = (c: Context): Kind | null => {
	const k = c.req.param('kind')
	return k === 'news' || k === 'changelog' ? k : null
}

adminRoutes.get('/posts/:kind', async (c) => {
	const kind = kindOf(c)
	if (!kind) return c.notFound()
	const { ctx, flash } = await ctxWithFlash(c)
	const list = await db.select().from(posts).where(eq(posts.kind, kind)).orderBy(desc(posts.publishedAt), desc(posts.id))
	const tr = await db.select({ postId: postTranslations.postId, lang: postTranslations.lang, title: postTranslations.title }).from(postTranslations)
	const rows = list.map((p) => ({
		id: p.id,
		slug: p.slug,
		version: p.version,
		published: p.published,
		publishedAt: p.publishedAt,
		titleUk: tr.find((x) => x.postId === p.id && x.lang === 'uk')?.title ?? null,
		hasEn: tr.some((x) => x.postId === p.id && x.lang === 'en'),
	}))
	return c.html(<PostList ctx={ctx} kind={kind} rows={rows} flash={flash} />)
})

function emptyPost(): PostForm {
	return { id: null, slug: '', coverUrl: '', version: '', published: false, publishedAt: new Date(), tr: {} }
}

async function loadPost(kind: Kind, id: number): Promise<PostForm | null> {
	const [p] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.kind, kind)))
	if (!p) return null
	const tr = await db.select().from(postTranslations).where(eq(postTranslations.postId, id))
	return {
		id: p.id,
		slug: p.slug,
		coverUrl: p.coverUrl ?? '',
		version: p.version ?? '',
		published: p.published,
		publishedAt: p.publishedAt,
		tr: Object.fromEntries(tr.map((x) => [x.lang, { title: x.title, summary: x.summary, bodyMd: x.bodyMd }])),
	}
}

function postFromBody(b: Body, id: number | null): PostForm {
	const tr: PostForm['tr'] = {}
	for (const l of langs) {
		tr[l] = { title: str(b, `title_${l}`, 200), summary: str(b, `summary_${l}`, 400), bodyMd: str(b, `body_${l}`, 100000) }
	}
	return {
		id,
		slug: str(b, 'slug', 80) || slugify(tr.uk?.title ?? ''),
		coverUrl: str(b, 'cover_url', 500),
		version: str(b, 'version', 40),
		published: b.published === '1',
		publishedAt: fromKyivInput(b.published_at) ?? new Date(),
		tr,
	}
}

adminRoutes.get('/posts/:kind/new', async (c) => {
	const kind = kindOf(c)
	if (!kind) return c.notFound()
	return c.html(<PostEditor ctx={await viewCtx(c)} kind={kind} form={emptyPost()} />)
})

adminRoutes.get('/posts/:kind/:id{[0-9]+}', async (c) => {
	const kind = kindOf(c)
	if (!kind) return c.notFound()
	const f = await loadPost(kind, Number(c.req.param('id')))
	if (!f) return c.notFound()
	const { ctx, flash } = await ctxWithFlash(c)
	return c.html(<PostEditor ctx={ctx} kind={kind} form={f} flash={flash} />)
})

async function savePost(c: Context, kind: Kind, id: number | null) {
	const f = postFromBody(await form(c), id)
	const ctx = await viewCtx(c)
	const fail = (text: string) => c.html(<PostEditor ctx={ctx} kind={kind} form={f} flash={{ kind: 'error', text }} />, 400)
	if (!f.tr.uk?.title) return fail(ctx.t('admin.errorTitle'))
	if (!validSlug(f.slug)) return fail(ctx.t('admin.errorSlug'))
	const clash = await db
		.select({ id: posts.id })
		.from(posts)
		.where(and(eq(posts.kind, kind), eq(posts.slug, f.slug)))
	if (clash.some((x) => x.id !== id)) return fail(ctx.t('admin.errorSlug'))
	const values = {
		kind,
		slug: f.slug,
		coverUrl: /^https?:\/\//i.test(f.coverUrl) ? f.coverUrl : null,
		version: f.version || null,
		published: f.published,
		publishedAt: f.publishedAt,
		updatedAt: new Date(),
	}
	const savedId = await db.transaction(async (tx) => {
		let pid = id
		if (pid) await tx.update(posts).set(values).where(eq(posts.id, pid))
		else [{ id: pid }] = (await tx.insert(posts).values({ ...values, authorId: c.get('auth').user!.id }).returning({ id: posts.id })) as [{ id: number }]
		for (const l of langs) {
			const t = f.tr[l]
			if (!t || (l !== 'uk' && !t.title && !t.bodyMd)) {
				await tx.delete(postTranslations).where(and(eq(postTranslations.postId, pid!), eq(postTranslations.lang, l)))
				continue
			}
			await tx
				.insert(postTranslations)
				.values({ postId: pid!, lang: l, title: t.title || f.tr.uk!.title, summary: t.summary, bodyMd: t.bodyMd })
				.onConflictDoUpdate({
					target: [postTranslations.postId, postTranslations.lang],
					set: { title: t.title || f.tr.uk!.title, summary: t.summary, bodyMd: t.bodyMd },
				})
		}
		return pid!
	})
	await audit(c, id ? 'update' : 'create', kind, savedId)
	return c.redirect(`/admin/posts/${kind}/${savedId}?saved=1`)
}

adminRoutes.post('/posts/:kind/new', (c) => {
	const kind = kindOf(c)
	return kind ? savePost(c, kind, null) : c.notFound()
})
adminRoutes.post('/posts/:kind/:id{[0-9]+}', (c) => {
	const kind = kindOf(c)
	return kind ? savePost(c, kind, Number(c.req.param('id'))) : c.notFound()
})
adminRoutes.post('/posts/:kind/:id{[0-9]+}/delete', async (c) => {
	const kind = kindOf(c)
	if (!kind) return c.notFound()
	const id = Number(c.req.param('id'))
	await db.delete(posts).where(and(eq(posts.id, id), eq(posts.kind, kind)))
	await audit(c, 'delete', kind, id)
	return c.redirect(`/admin/posts/${kind}?deleted=1`)
})

// ---------------- pages ----------------

const pageKeyOf = (c: Context): PageKey | null => {
	const k = c.req.param('key')
	return (pageKeys as readonly string[]).includes(k ?? '') ? (k as PageKey) : null
}

adminRoutes.get('/pages/:key', async (c) => {
	const key = pageKeyOf(c)
	if (!key) return c.notFound()
	const { ctx, flash } = await ctxWithFlash(c)
	const rows = await db.select().from(pageTranslations).where(eq(pageTranslations.pageKey, key))
	const tr = Object.fromEntries(rows.map((r) => [r.lang, { title: r.title, bodyMd: r.bodyMd }]))
	return c.html(<PageEditor ctx={ctx} pageKey={key} keys={pageKeys} tr={tr} flash={flash} />)
})

adminRoutes.post('/pages/:key', async (c) => {
	const key = pageKeyOf(c)
	if (!key) return c.notFound()
	const b = await form(c)
	await db.transaction(async (tx) => {
		await tx.insert(pages).values({ key }).onConflictDoUpdate({ target: pages.key, set: { updatedAt: new Date() } })
		for (const l of langs) {
			const title = str(b, `title_${l}`, 200)
			const bodyMd = str(b, `body_${l}`, 200000)
			await tx
				.insert(pageTranslations)
				.values({ pageKey: key, lang: l, title, bodyMd })
				.onConflictDoUpdate({ target: [pageTranslations.pageKey, pageTranslations.lang], set: { title, bodyMd } })
		}
	})
	await audit(c, 'update', 'page', key)
	return c.redirect(`/admin/pages/${key}?saved=1`)
})

// ---------------- products ----------------

adminRoutes.get('/products', async (c) => {
	const { ctx, flash } = await ctxWithFlash(c)
	const list = await db.select().from(products).orderBy(products.sort, products.id)
	const tr = await db.select().from(productTranslations).where(eq(productTranslations.lang, 'uk'))
	const rows = list.map((p) => ({ ...p, name: tr.find((x) => x.productId === p.id)?.name ?? null }))
	return c.html(<ProductList ctx={ctx} rows={rows} flash={flash} />)
})

function productFromBody(b: Body, id: number | null): ProductForm {
	const tr: ProductForm['tr'] = {}
	for (const l of langs) tr[l] = { name: str(b, `name_${l}`, 120), descriptionMd: str(b, `description_${l}`, 20000) }
	const price = Math.round(Number(str(b, 'price', 20).replace(',', '.')) * 100)
	return {
		id,
		slug: str(b, 'slug', 80) || slugify(tr.uk?.name ?? ''),
		priceMinor: Number.isFinite(price) && price >= 0 ? price : 0,
		currency: ['UAH', 'EUR', 'USD'].includes(b.currency ?? '') ? b.currency! : 'UAH',
		imageUrl: str(b, 'image_url', 500),
		active: b.active === '1',
		sort: Number.parseInt(b.sort ?? '0', 10) || 0,
		tr,
	}
}

adminRoutes.get('/products/new', async (c) =>
	c.html(
		<ProductEditor
			ctx={await viewCtx(c)}
			form={{ id: null, slug: '', priceMinor: 0, currency: 'UAH', imageUrl: '', active: false, sort: 0, tr: {} }}
		/>,
	),
)

adminRoutes.get('/products/:id{[0-9]+}', async (c) => {
	const id = Number(c.req.param('id'))
	const [p] = await db.select().from(products).where(eq(products.id, id))
	if (!p) return c.notFound()
	const tr = await db.select().from(productTranslations).where(eq(productTranslations.productId, id))
	const { ctx, flash } = await ctxWithFlash(c)
	const f: ProductForm = {
		id,
		slug: p.slug,
		priceMinor: p.priceMinor,
		currency: p.currency,
		imageUrl: p.imageUrl ?? '',
		active: p.active,
		sort: p.sort,
		tr: Object.fromEntries(tr.map((x) => [x.lang, { name: x.name, descriptionMd: x.descriptionMd }])),
	}
	return c.html(<ProductEditor ctx={ctx} form={f} flash={flash} />)
})

async function saveProduct(c: Context, id: number | null) {
	const f = productFromBody(await form(c), id)
	const ctx = await viewCtx(c)
	const fail = (text: string) => c.html(<ProductEditor ctx={ctx} form={f} flash={{ kind: 'error', text }} />, 400)
	if (!f.tr.uk?.name) return fail(ctx.t('admin.errorTitle'))
	if (!validSlug(f.slug)) return fail(ctx.t('admin.errorSlug'))
	const clash = await db.select({ id: products.id }).from(products).where(eq(products.slug, f.slug))
	if (clash.some((x) => x.id !== id)) return fail(ctx.t('admin.errorSlug'))
	const values = {
		slug: f.slug,
		priceMinor: f.priceMinor,
		currency: f.currency,
		imageUrl: /^https?:\/\//i.test(f.imageUrl) ? f.imageUrl : null,
		active: f.active,
		sort: f.sort,
		updatedAt: new Date(),
	}
	const savedId = await db.transaction(async (tx) => {
		let pid = id
		if (pid) await tx.update(products).set(values).where(eq(products.id, pid))
		else [{ id: pid }] = (await tx.insert(products).values(values).returning({ id: products.id })) as [{ id: number }]
		for (const l of langs) {
			const t = f.tr[l]
			if (!t || (l !== 'uk' && !t.name && !t.descriptionMd)) {
				await tx.delete(productTranslations).where(and(eq(productTranslations.productId, pid!), eq(productTranslations.lang, l)))
				continue
			}
			const name = t.name || f.tr.uk!.name
			await tx
				.insert(productTranslations)
				.values({ productId: pid!, lang: l, name, descriptionMd: t.descriptionMd })
				.onConflictDoUpdate({
					target: [productTranslations.productId, productTranslations.lang],
					set: { name, descriptionMd: t.descriptionMd },
				})
		}
		return pid!
	})
	await audit(c, id ? 'update' : 'create', 'product', savedId)
	return c.redirect(`/admin/products/${savedId}?saved=1`)
}

adminRoutes.post('/products/new', (c) => saveProduct(c, null))
adminRoutes.post('/products/:id{[0-9]+}', (c) => saveProduct(c, Number(c.req.param('id'))))
adminRoutes.post('/products/:id{[0-9]+}/delete', async (c) => {
	const id = Number(c.req.param('id'))
	await db.delete(products).where(eq(products.id, id))
	await audit(c, 'delete', 'product', id)
	return c.redirect('/admin/products?deleted=1')
})

// ---------------- links ----------------

adminRoutes.get('/links', async (c) => {
	const { ctx, flash } = await ctxWithFlash(c)
	const rows = await db.select().from(links).orderBy(links.sort, links.id)
	return c.html(<LinksEditor ctx={ctx} rows={rows} flash={flash} />)
})

async function saveLink(c: Context, id: number | null) {
	const b = await form(c)
	const target = url(b, 'url') ?? (/^mailto:\S+@\S+$/i.test(str(b, 'url', 300)) ? str(b, 'url', 300) : null)
	const label = str(b, 'label', 60)
	if (!target || !label) {
		const ctx = await viewCtx(c)
		const rows = await db.select().from(links).orderBy(links.sort, links.id)
		return c.html(<LinksEditor ctx={ctx} rows={rows} flash={{ kind: 'error', text: ctx.t('admin.errorGeneric', { error: 'URL' }) }} />, 400)
	}
	const values = {
		kind: (linkKinds as readonly string[]).includes(b.kind ?? '') ? b.kind! : 'other',
		label,
		url: target,
		sort: Number.parseInt(b.sort ?? '0', 10) || 0,
		inFooter: b.in_footer === '1',
	}
	let savedId = id
	if (id) await db.update(links).set(values).where(eq(links.id, id))
	else [{ id: savedId }] = (await db.insert(links).values(values).returning({ id: links.id })) as [{ id: number }]
	dropLinksCache()
	await audit(c, id ? 'update' : 'create', 'link', savedId)
	return c.redirect('/admin/links?saved=1')
}

adminRoutes.post('/links/new', (c) => saveLink(c, null))
adminRoutes.post('/links/:id{[0-9]+}', (c) => saveLink(c, Number(c.req.param('id'))))
adminRoutes.post('/links/:id{[0-9]+}/delete', async (c) => {
	const id = Number(c.req.param('id'))
	await db.delete(links).where(eq(links.id, id))
	dropLinksCache()
	await audit(c, 'delete', 'link', id)
	return c.redirect('/admin/links?deleted=1')
})

export type { Lang }
