import { Hono } from 'hono'
import { getPage, listLinks, listPosts, listProducts, getPost } from '../lib/content'
import { gameProfileFor } from '../lib/game-bridge'
import { rulesPlainText } from '../lib/rules'
import {
	AboutLinks,
	ErrorPage,
	HomePage,
	PostListPage,
	PostPage,
	ProfilePage,
	RulesPage,
	ShopPage,
	TextPage,
} from '../views/pages'
import { rememberLang, viewCtx } from './ctx'

// Everything under /uk/... and /en/...
export const publicRoutes = new Hono()

publicRoutes.use('*', async (c, next) => {
	rememberLang(c, c.req.param('lang') === 'en' ? 'en' : 'uk')
	await next()
})

publicRoutes.get('/', async (c) => {
	const ctx = await viewCtx(c)
	const [intro, news, changelog] = await Promise.all([
		getPage('home', ctx.lang),
		listPosts('news', ctx.lang, 4),
		listPosts('changelog', ctx.lang, 6),
	])
	return c.html(<HomePage ctx={ctx} intro={intro} news={news} changelog={changelog} />)
})

for (const kind of ['news', 'changelog'] as const) {
	publicRoutes.get(`/${kind}`, async (c) => {
		const ctx = await viewCtx(c)
		return c.html(<PostListPage ctx={ctx} kind={kind} posts={await listPosts(kind, ctx.lang, 50)} />)
	})
	publicRoutes.get(`/${kind}/:slug`, async (c) => {
		const ctx = await viewCtx(c)
		const post = await getPost(kind, c.req.param('slug'), ctx.lang)
		if (!post) return c.html(<ErrorPage ctx={ctx} code={404} />, 404)
		return c.html(<PostPage ctx={ctx} post={post} />)
	})
}

publicRoutes.get('/rules', async (c) => {
	const ctx = await viewCtx(c)
	return c.html(<RulesPage ctx={ctx} page={await getPage('rules', ctx.lang)} />)
})

// The rules as plain text for the game's Discord bot (src/lib/rules.ts): /uk/rules.txt
publicRoutes.get('/rules.txt', async (c) => {
	const page = await getPage('rules', c.req.param('lang') === 'en' ? 'en' : 'uk')
	if (!page) return c.text('', 404)
	c.header('Cache-Control', 'public, max-age=300')
	return c.text(rulesPlainText(page.title, page.bodyMd))
})

publicRoutes.get('/about', async (c) => {
	const ctx = await viewCtx(c)
	const [page, links] = await Promise.all([getPage('about', ctx.lang), listLinks()])
	return c.html(
		<TextPage ctx={ctx} title={ctx.t('nav.about')} page={page} after={<AboutLinks ctx={ctx} links={links} />} />,
	)
})

publicRoutes.get('/shop', async (c) => {
	const ctx = await viewCtx(c)
	return c.html(<ShopPage ctx={ctx} products={await listProducts(ctx.lang)} />)
})

publicRoutes.get('/profile', async (c) => {
	const ctx = await viewCtx(c)
	if (!ctx.auth.user) return c.redirect(`/auth/discord?next=${encodeURIComponent(ctx.path)}`)
	c.header('Cache-Control', 'private, no-store')
	return c.html(<ProfilePage ctx={ctx} game={await gameProfileFor(ctx.auth.user.discordId)} />)
})
