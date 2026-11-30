import type { Child } from 'hono/jsx'
import { avatarUrl, type AuthState } from '../auth/session'
import { env } from '../env'
import { langs, switchLangPath, type Lang, type T } from '../i18n'

export type ViewCtx = {
	lang: Lang
	t: T
	path: string
	auth: AuthState
	footerLinks: { kind: string; label: string; url: string }[]
	assetVersion: string
}

export const navItems = [
	{ key: 'nav.news', href: 'news' },
	{ key: 'nav.changelog', href: 'changelog' },
	{ key: 'nav.rules', href: 'rules' },
	{ key: 'nav.shop', href: 'shop' },
	{ key: 'nav.about', href: 'about' },
] as const

// The project's crest (crown over the gothic "C" with the lion). Sources: public/img/logo-{160,400}.png (139x160 ratio).
export function Logo(props: { size?: number; eager?: boolean }) {
	const h = props.size ?? 44
	const w = Math.round((h * 139) / 160)
	return (
		<img
			class="logo"
			src={h > 80 ? '/static/img/logo-400.png' : '/static/img/logo-160.png'}
			srcset={h > 80 ? undefined : '/static/img/logo-160.png 1x, /static/img/logo-400.png 2.5x'}
			width={w}
			height={h}
			alt=""
			decoding="async"
			loading={props.eager === false ? 'lazy' : 'eager'}
		/>
	)
}

export function Ornament() {
	return (
		<div class="ornament" aria-hidden="true">
			<span />
			<svg width="22" height="22" viewBox="0 0 24 24">
				<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="currentColor" />
			</svg>
			<span />
		</div>
	)
}

function ProfileMenu({ ctx }: { ctx: ViewCtx }) {
	const { auth, t, lang, path } = ctx
	if (!auth.user) {
		return (
			<a class="btn btn-discord" href={`/auth/discord?next=${encodeURIComponent(path)}`}>
				<DiscordIcon />
				<span>{t('auth.login')}</span>
			</a>
		)
	}
	const name = auth.user.globalName || auth.user.username
	return (
		<details class="menu profile-menu">
			<summary>
				<img class="avatar" src={avatarUrl(auth.user)} alt="" width="32" height="32" />
				<span class="profile-name">{name}</span>
			</summary>
			<div class="menu-panel">
				<a href={`/${lang}/profile`}>{t('auth.profile')}</a>
				{auth.isAdmin && <a href="/admin">{t('auth.admin')}</a>}
				<form method="post" action="/auth/logout">
					<button type="submit">{t('auth.logout')}</button>
				</form>
			</div>
		</details>
	)
}

export function DiscordIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
			<path
				fill="currentColor"
				d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.4C.6 9 .1 13.5.3 18a19.8 19.8 0 0 0 6 3l1.3-2a12.7 12.7 0 0 1-2-1l.5-.4a14 14 0 0 0 11.8 0l.5.4-2 1 1.3 2a19.7 19.7 0 0 0 6-3c.4-5.2-.8-9.7-3.4-13.6zM8.5 15.3c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.2 1 2.1 2.3c0 1.2-.9 2.3-2.1 2.3zm7 0c-1.2 0-2.1-1-2.1-2.3s.9-2.3 2.1-2.3 2.2 1 2.1 2.3c0 1.2-.9 2.3-2.1 2.3z"
			/>
		</svg>
	)
}

// Icons of the link kinds (schema linkKinds): the footer and the About page.
export function SocialIcon({ kind }: { kind: string }) {
	if (kind === 'discord') return <DiscordIcon />
	const filled: Record<string, string> = {
		youtube:
			'M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15V9l5.7 3z',
		tiktok:
			'M16.6 2h-3.3v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9a6.3 6.3 0 1 0 5.3 6.2V8.6A7.9 7.9 0 0 0 21 10V6.7a4.5 4.5 0 0 1-4.4-4.7z',
		telegram:
			'M21.5 3.5 2.6 10.8c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.9 5.7c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.2-15c.3-1.3-.5-1.9-1.4-1.5zM9.3 14.2l8.9-5.6c.4-.3.8-.1.5.2l-7.3 6.6-.3 3.3z',
		twitch: 'M4 2 2.5 6v14h5v3h3l3-3h4l5-5V2zm16 12-3 3h-5l-3 3v-3H5V4h15zM15 7h2v6h-2zm-5 0h2v6h-2z',
		x: 'M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z',
	}
	if (filled[kind]) {
		return (
			<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
				<path fill="currentColor" fill-rule="evenodd" d={filled[kind]} />
			</svg>
		)
	}
	return (
		<svg
			width="20"
			height="20"
			viewBox="0 0 24 24"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			{kind === 'instagram' ? (
				<>
					<rect x="3" y="3" width="18" height="18" rx="5" />
					<circle cx="12" cy="12" r="4" />
					<circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
				</>
			) : kind === 'email' ? (
				<>
					<rect x="3" y="5" width="18" height="14" rx="2" />
					<path d="m3 7 9 6 9-6" />
				</>
			) : (
				<>
					<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
					<path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
				</>
			)}
		</svg>
	)
}

export function Layout(props: { ctx: ViewCtx; title?: string; description?: string; children: Child; wide?: boolean }) {
	const { ctx } = props
	const { t, lang, path } = ctx
	const title = props.title ? `${props.title} · ${t('site.name')}` : `${t('site.name')} · ${t('site.tagline')}`
	const section = path.split('/')[2] ?? ''
	return (
		<html lang={lang}>
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<title>{title}</title>
				<meta name="description" content={props.description ?? t('site.tagline')} />
				<meta property="og:title" content={props.title ?? t('site.name')} />
				<meta property="og:site_name" content={t('site.name')} />
				{langs.map((l) => (
					<link rel="alternate" hreflang={l} href={switchLangPath(path, l)} />
				))}
				<link rel="icon" href="/static/img/favicon-64.png" type="image/png" />
				<link rel="apple-touch-icon" href="/static/img/apple-touch-icon.png" />
				<meta property="og:image" content={`${env.PUBLIC_URL}/static/img/og.png`} />
				<link rel="stylesheet" href={`/static/css/site.css?v=${ctx.assetVersion}`} />
				<script src={`/static/js/site.js?v=${ctx.assetVersion}`} defer></script>
			</head>
			<body>
				<header class="topbar">
					<div class="topbar-inner">
						<a class="brand" href={`/${lang}`}>
							<Logo />
							<span>{t('site.name')}</span>
						</a>
						<nav class="nav nav-desktop">
							{navItems.map((n) => (
								<a href={`/${lang}/${n.href}`} class={section === n.href ? 'active' : ''}>
									{t(n.key)}
								</a>
							))}
						</nav>
						<div class="topbar-right">
							<div class="lang-switch" aria-label={t('lang.switch')}>
								{langs.map((l) => (
									<a href={switchLangPath(path, l)} class={l === lang ? 'active' : ''} hreflang={l} lang={l}>
										{l.toUpperCase()}
									</a>
								))}
							</div>
							<ProfileMenu ctx={ctx} />
							<details class="menu nav-mobile">
								<summary aria-label={t('nav.menu')}>☰</summary>
								<nav class="menu-panel">
									{navItems.map((n) => (
										<a href={`/${lang}/${n.href}`} class={section === n.href ? 'active' : ''}>
											{t(n.key)}
										</a>
									))}
								</nav>
							</details>
						</div>
					</div>
				</header>
				<main class={props.wide ? 'main main-wide' : 'main'}>{props.children}</main>
				<footer class="footer">
					<Ornament />
					<div class="footer-inner">
						{ctx.footerLinks.length > 0 && (
							<nav class="footer-contacts" aria-label={t('footer.contacts')}>
								{ctx.footerLinks.map((l) => (
									<a class={`contact contact-${l.kind}`} href={l.url} target="_blank" rel="noopener noreferrer">
										<SocialIcon kind={l.kind} />
										<span>{l.label}</span>
									</a>
								))}
							</nav>
						)}
						<a class="brand" href={`/${lang}`}>
							<Logo size={56} eager={false} />
							<span>{t('site.name')}</span>
						</a>
						<nav class="footer-nav">
							{navItems.map((n) => (
								<a href={`/${lang}/${n.href}`}>{t(n.key)}</a>
							))}
						</nav>
						<p class="disclaimer">{t('footer.disclaimer')}</p>
						<p class="copyright">© {new Date().getFullYear()} {t('site.name')}</p>
					</div>
				</footer>
			</body>
		</html>
	)
}
