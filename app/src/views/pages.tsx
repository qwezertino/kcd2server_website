import { avatarUrl } from '../auth/session'
import { formatDate, formatDateTime, formatPrice } from '../i18n'
import type { PostView } from '../lib/content'
import { excerpt, renderMarkdown } from '../lib/markdown'
import { pickName, type GameProfile } from '../lib/profile'
import { renderRules } from '../lib/rules'
import { Layout, Logo, Ornament, SocialIcon, type ViewCtx } from './layout'

function Markdown({ md }: { md: string }) {
	return <div class="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
}

function FallbackNote({ ctx, show }: { ctx: ViewCtx; show: boolean }) {
	return show ? <p class="note">{ctx.t('common.notTranslated')}</p> : null
}

function SectionTitle({ children, sub }: { children: string; sub?: string }) {
	return (
		<div class="section-title">
			<h1>{children}</h1>
			{sub && <p>{sub}</p>}
			<Ornament />
		</div>
	)
}

function PostCard({ ctx, post }: { ctx: ViewCtx; post: PostView }) {
	const base = post.kind === 'news' ? 'news' : 'changelog'
	const href = `/${ctx.lang}/${base}/${post.slug}`
	return (
		<article class="card post-card">
			{post.coverUrl && (
				<a href={href} class="post-cover">
					<img src={post.coverUrl} alt="" loading="lazy" />
				</a>
			)}
			<div class="post-card-body">
				<div class="post-meta">
					<time datetime={post.publishedAt?.toISOString()}>{formatDate(post.publishedAt, ctx.lang)}</time>
					{post.version && <span class="badge">{post.version}</span>}
				</div>
				<h2>
					<a href={href}>{post.title}</a>
				</h2>
				<p>{post.summary || excerpt(post.bodyMd)}</p>
				<a class="read-more" href={href}>
					{ctx.t('common.readMore')} →
				</a>
			</div>
		</article>
	)
}

function Empty({ ctx }: { ctx: ViewCtx }) {
	return <p class="empty">{ctx.t('common.empty')}</p>
}

export function HomePage(props: {
	ctx: ViewCtx
	intro: { title: string; bodyMd: string; fallback: boolean } | null
	news: PostView[]
	changelog: PostView[]
}) {
	const { ctx } = props
	const { t, lang } = ctx
	return (
		<Layout ctx={ctx} wide>
			<section class="hero">
				<div class="hero-inner">
					<Logo size={150} />
					<h1>{props.intro?.title || t('site.name')}</h1>
					<p class="hero-tagline">{t('site.tagline')}</p>
					{props.intro?.bodyMd && (
						<div class="hero-text">
							<Markdown md={props.intro.bodyMd} />
						</div>
					)}
					<div class="hero-actions">
						<a class="btn btn-primary" href={`/${lang}/rules`}>
							{t('nav.rules')}
						</a>
						<a class="btn" href={`/${lang}/about`}>
							{t('nav.about')}
						</a>
					</div>
				</div>
			</section>
			<div class="home-grid">
				<section>
					<h2 class="block-title">{t('home.latestNews')}</h2>
					{props.news.length === 0 ? <Empty ctx={ctx} /> : props.news.map((p) => <PostCard ctx={ctx} post={p} />)}
					<a class="more-link" href={`/${lang}/news`}>
						{t('common.allNews')} →
					</a>
				</section>
				<aside>
					<h2 class="block-title">{t('home.latestChangelog')}</h2>
					<div class="card changelog-mini">
						{props.changelog.length === 0 ? (
							<Empty ctx={ctx} />
						) : (
							<ul>
								{props.changelog.map((p) => (
									<li>
										<a href={`/${lang}/changelog/${p.slug}`}>{p.title}</a>
										<span>
											{p.version ? `${p.version} · ` : ''}
											{formatDate(p.publishedAt, lang)}
										</span>
									</li>
								))}
							</ul>
						)}
					</div>
					<a class="more-link" href={`/${lang}/changelog`}>
						{t('common.allChangelog')} →
					</a>
				</aside>
			</div>
		</Layout>
	)
}

export function PostListPage(props: { ctx: ViewCtx; kind: 'news' | 'changelog'; posts: PostView[] }) {
	const { ctx } = props
	const title = ctx.t(props.kind === 'news' ? 'nav.news' : 'nav.changelog')
	return (
		<Layout ctx={ctx} title={title}>
			<SectionTitle>{title}</SectionTitle>
			{props.posts.length === 0 ? (
				<Empty ctx={ctx} />
			) : props.kind === 'news' ? (
				<div class="post-list">
					{props.posts.map((p) => (
						<PostCard ctx={ctx} post={p} />
					))}
				</div>
			) : (
				<div class="changelog">
					{props.posts.map((p) => (
						<article class="card changelog-entry" id={p.slug}>
							<div class="post-meta">
								{p.version && <span class="badge">{p.version}</span>}
								<time datetime={p.publishedAt?.toISOString()}>{formatDate(p.publishedAt, ctx.lang)}</time>
							</div>
							<h2>
								<a href={`/${ctx.lang}/changelog/${p.slug}`}>{p.title}</a>
							</h2>
							<FallbackNote ctx={ctx} show={p.fallback} />
							<Markdown md={p.bodyMd} />
						</article>
					))}
				</div>
			)}
		</Layout>
	)
}

export function PostPage(props: { ctx: ViewCtx; post: PostView }) {
	const { ctx, post } = props
	const back = post.kind === 'news' ? 'news' : 'changelog'
	return (
		<Layout ctx={ctx} title={post.title} description={post.summary || excerpt(post.bodyMd, 160)}>
			<article class="card article">
				<a class="back" href={`/${ctx.lang}/${back}`}>
					← {ctx.t(post.kind === 'news' ? 'nav.news' : 'nav.changelog')}
				</a>
				<div class="post-meta">
					<time datetime={post.publishedAt?.toISOString()}>{formatDate(post.publishedAt, ctx.lang)}</time>
					{post.version && <span class="badge">{post.version}</span>}
				</div>
				<h1>{post.title}</h1>
				<FallbackNote ctx={ctx} show={post.fallback} />
				{post.coverUrl && <img class="article-cover" src={post.coverUrl} alt="" />}
				<Markdown md={post.bodyMd} />
			</article>
		</Layout>
	)
}

export function TextPage(props: {
	ctx: ViewCtx
	title: string
	page: { title: string; bodyMd: string; fallback: boolean } | null
	after?: unknown
}) {
	const { ctx, page } = props
	const title = page?.title || props.title
	return (
		<Layout ctx={ctx} title={title}>
			<SectionTitle>{title}</SectionTitle>
			<article class="card article">
				{page ? (
					<>
						<FallbackNote ctx={ctx} show={page.fallback} />
						<Markdown md={page.bodyMd} />
					</>
				) : (
					<p class="empty">{ctx.t('page.notFilled')}</p>
				)}
			</article>
			{props.after as never}
		</Layout>
	)
}

// The rules: contents of the sections, then the text with an anchor on every rule (#rule-2-1).
export function RulesPage(props: { ctx: ViewCtx; page: { title: string; bodyMd: string; fallback: boolean } | null }) {
	const { ctx, page } = props
	const title = page?.title || ctx.t('nav.rules')
	const rules = page ? renderRules(page.bodyMd) : null
	return (
		<Layout ctx={ctx} title={title}>
			<SectionTitle>{title}</SectionTitle>
			{rules && rules.toc.length > 1 && (
				<nav class="card rules-toc" aria-label={ctx.t('rules.contents')}>
					<h2 class="card-title">{ctx.t('rules.contents')}</h2>
					<ol>
						{rules.toc.map((s) => (
							<li>
								<a href={`#${s.id}`}>{s.title}</a>
							</li>
						))}
					</ol>
				</nav>
			)}
			<article class="card article rules">
				{page && rules ? (
					<>
						<FallbackNote ctx={ctx} show={page.fallback} />
						<div class="prose" dangerouslySetInnerHTML={{ __html: rules.html }} />
					</>
				) : (
					<p class="empty">{ctx.t('page.notFilled')}</p>
				)}
			</article>
		</Layout>
	)
}

export function AboutLinks(props: { ctx: ViewCtx; links: { kind: string; label: string; url: string }[] }) {
	if (props.links.length === 0) return null
	return (
		<section class="about-links">
			<h2 class="block-title">{props.ctx.t('about.links')}</h2>
			<div class="link-grid">
				{props.links.map((l) => (
					<a class={`card link-card link-${l.kind}`} href={l.url} target="_blank" rel="noopener noreferrer">
						<SocialIcon kind={l.kind} />
						<span>{l.label}</span>
					</a>
				))}
			</div>
		</section>
	)
}

export function ShopPage(props: {
	ctx: ViewCtx
	products: { id: number; slug: string; name: string; descriptionMd: string; priceMinor: number; currency: string; imageUrl: string | null }[]
}) {
	const { ctx } = props
	const title = ctx.t('nav.shop')
	return (
		<Layout ctx={ctx} title={title}>
			<SectionTitle sub={ctx.t('shop.notice')}>{title}</SectionTitle>
			{props.products.length === 0 ? (
				<p class="empty">{ctx.t('shop.empty')}</p>
			) : (
				<div class="product-grid">
					{props.products.map((p) => (
						<article class="card product" id={p.slug}>
							{p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" />}
							<h2>{p.name}</h2>
							<Markdown md={p.descriptionMd} />
							<div class="product-foot">
								<span class="price">{formatPrice(p.priceMinor, p.currency, ctx.lang)}</span>
								<button class="btn btn-primary" type="button" disabled>
									{ctx.t('shop.soon')}
								</button>
							</div>
						</article>
					))}
				</div>
			)}
		</Layout>
	)
}

export function ProfilePage(props: { ctx: ViewCtx; game: { profile: GameProfile; updatedAt: Date; live: boolean } | null }) {
	const { ctx } = props
	const { t, lang } = ctx
	const user = ctx.auth.user!
	const p = props.game?.profile
	const faction = p?.faction
	const role = faction ? faction.role_title || pickName(faction.role, lang) || faction.role_key || '' : ''
	return (
		<Layout ctx={ctx} title={t('profile.title')}>
			<SectionTitle>{t('profile.title')}</SectionTitle>
			<div class="profile">
				<section class="card profile-head">
					<img class="avatar avatar-lg" src={avatarUrl(user, 128)} alt="" width="96" height="96" />
					<div>
						<div class="label">{t('profile.discord')}</div>
						<div class="value">{user.globalName || user.username}</div>
						<div class="muted">@{user.username}</div>
					</div>
				</section>
				{!props.game ? (
					<section class="card">
						<p class="empty">{t('profile.noData')}</p>
					</section>
				) : !p?.character ? (
					<section class="card">
						<p class="empty">{t('profile.noCharacter')}</p>
					</section>
				) : (
					<>
						<section class="card profile-facts">
							<dl>
								<dt>{t('profile.character')}</dt>
								<dd class="character-name">
									{p.character.name}
									{p.character.nickname && <span class="nickname"> «{p.character.nickname}»</span>}
								</dd>
								<dt>{t('profile.faction')}</dt>
								<dd>
									{faction ? (
										<>
											{faction.name} <span class="badge">{t(`faction.${faction.kind}`)}</span>
										</>
									) : (
										<span class="muted">{t('profile.none')}</span>
									)}
								</dd>
								<dt>{t('profile.role')}</dt>
								<dd>{role || <span class="muted">{t('profile.none')}</span>}</dd>
								{p.money && (
									<>
										<dt>{t('profile.money')}</dt>
										<dd>{t('profile.groschen', { n: Math.floor(p.money.purse + p.money.stash).toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-GB') })}</dd>
									</>
								)}
							</dl>
						</section>
						<section class="card">
							<h2 class="card-title">{t('profile.holdings')}</h2>
							{p.holdings.length === 0 ? (
								<p class="muted">{t('profile.none')}</p>
							) : (
								<ul class="holdings">
									{p.holdings.map((h) => (
										<li>
											<span class="holding-kind">{t(`holding.${h.kind}`)}</span>
											<span>
												{pickName(h.name, lang)}
												{h.n > 1 && ` × ${h.n}`}
											</span>
										</li>
									))}
								</ul>
							)}
						</section>
					</>
				)}
				{props.game && (
					<p class="muted small">
						{t(props.game.live ? 'profile.updated' : 'profile.stale', { date: formatDateTime(new Date(props.game.updatedAt), lang) })}
					</p>
				)}
			</div>
		</Layout>
	)
}

export function ErrorPage(props: { ctx: ViewCtx; code: 403 | 404 | 500 }) {
	const { ctx } = props
	const k = props.code
	return (
		<Layout ctx={ctx} title={ctx.t(`error.${k}.title`)}>
			<section class="card error-card">
				<div class="error-code">{k}</div>
				<h1>{ctx.t(`error.${k}.title`)}</h1>
				<p>{ctx.t(`error.${k}.text`)}</p>
				<a class="btn" href={`/${ctx.lang}`}>
					{ctx.t('nav.home')}
				</a>
			</section>
		</Layout>
	)
}
