import { describe, expect, test } from 'bun:test'
import { discordToMarkdown, messagesToPosts, type DiscordMessage } from '../src/lib/discord-import'
import { renderRules, rulesFromDocText, rulesPlainText } from '../src/lib/rules'

const DOC = `﻿Правила проєкту



Преамбула


Проєкт створений ентузіастами.


Основні положення


0. Пояснення покарань:
- Попередження знімаються після 30 днів.
1. Усі спірні ситуації розглядаються адміністрацією.
1.1. Події відбуваються в Богемії 1403 року.
1.7. Заборонено використання бан-вордів.
УВАГА!!! біля вас стрімер.
Покарання: бан від 7 днів
4.0.4 Не вміння читати не звільняє від знання правил.
Покарання: кармьожка


2.12. Вимоги до РПК:
* Жертва має розуміти, що її життя в небезпеці
Важливо: помста є поважною причиною


Правила затримань
6.1. Не більше 20 хвилин.
Покарання: обмеження доступу


Рекомендації щодо спірних ситуацій

Війна та політика
1.1. Війна оголошується так:
   * Опоненти служать різним сюзеренам;
2.3.Задля атмосфери підбирайте обладунки.
`

describe('rules', () => {
	const { title, md } = rulesFromDocText(DOC)

	test('the document becomes Markdown with sections and numbered rules', () => {
		expect(title).toBe('Правила проєкту')
		expect(md).toContain('## Основні положення')
		expect(md).toContain('## Правила затримань')
		expect(md).toContain('## Рекомендації щодо спірних ситуацій')
		expect(md).toContain('### Війна та політика')
		expect(md).toContain('**1.7.** Заборонено використання бан-вордів.\n**УВАГА!!!** біля вас стрімер.\n**Покарання:** бан від 7 днів')
		expect(md).toContain('**4.0.4** Не вміння')
		expect(md).toContain('**2.3.** Задля')
		expect(md).toContain('**0.** Пояснення покарань:\n\n- Попередження')
	})

	test('the plain text keeps what the bot reads: rules, their lines, punishments, sections', () => {
		const text = rulesPlainText(title, md)
		expect(text.startsWith('Правила проєкту\n\nПреамбула\n\n')).toBe(true)
		expect(text).toContain('\n\nОсновні положення\n\n0. Пояснення покарань:\n- Попередження знімаються після 30 днів.\n1. Усі')
		expect(text).toContain('1.7. Заборонено використання бан-вордів.\nУВАГА!!! біля вас стрімер.\nПокарання: бан від 7 днів\n4.0.4 Не')
		expect(text).toContain('2.12. Вимоги до РПК:\n* Жертва має розуміти, що її життя в небезпеці\nВажливо: помста')
		expect(text).toContain('\n\nПравила затримань\n\n6.1. Не більше 20 хвилин.\nПокарання: обмеження доступу\n\nРекомендації')
		expect(text).not.toContain('**')
	})

	test('the page has anchors on rules, a marked punishment and contents', () => {
		const { html, toc } = renderRules(md)
		expect(toc.map((s) => s.title)).toEqual([
			'Преамбула',
			'Основні положення',
			'Правила затримань',
			'Рекомендації щодо спірних ситуацій',
		])
		expect(html).toContain('<p class="rule" id="rule-1-7"><a class="rule-code" href="#rule-1-7">1.7.</a>')
		expect(html).toContain('id="rule-4-0-4"')
		expect(html).toContain('<span class="rule-penalty"><strong>Покарання:</strong> бан від 7 днів</span>')
		// the recommendations number their points again: their anchors do not clash with the rules
		expect(html).toContain('id="rec-1-1"')
		expect(html).toContain('id="rule-1-1"')
	})
})

const ctx = {
	guildId: '1',
	channelName: (id: string) => ({ '10': 'тікети', '20': 'правила' })[id],
	roleName: (id: string) => ({ '7': 'Орден ЗБТ' })[id],
}
const user = { id: '5', username: 'rubaka', global_name: 'Рубака' }
const msg = (id: string, content: string, at: string, extra: Partial<DiscordMessage> = {}): DiscordMessage => ({
	id,
	type: 0,
	content,
	timestamp: at,
	author: user,
	...extra,
})

describe('Discord messages', () => {
	test('pings and emoji go, channels, users and roles become names, time becomes Kyiv time', () => {
		const md = discordToMarkdown(
			msg(
				'1',
				'# <:logo:123> Реліз 🙂\nПишіть у <#10> або https://discord.com/channels/1/20/99\nДякуємо <@42>, роль <@&7>\nЗбір <t:1791734400:R>\n**Нове**\n||<@&3>||\n@everyone',
				'2026-11-09T17:00:00Z',
				{ mentions: [{ id: '42', username: 'x', global_name: 'Ася' }] },
			),
			ctx,
		)
		expect(md).toBe(
			'## Реліз\nПишіть у [#тікети](https://discord.com/channels/1/10) або [#правила](https://discord.com/channels/1/20/99)\nДякуємо @Ася, роль «Орден ЗБТ»\nЗбір 11.10.2026 19:00\n### Нове',
		)
	})

	test('parts of one post join, a lone ping or a repeated link joins the post before', () => {
		const posts = messagesToPosts(
			'news',
			[
				msg('100', '# Реліз\nДивіться https://youtu.be/x', '2026-11-09T17:22:00Z'),
				msg('101', 'https://youtu.be/x', '2026-11-09T17:23:00Z'),
				msg('102', '<@&3>', '2026-11-09T17:30:00Z'),
				msg('103', 'Маленьке оголошення\n\nПравила додано.', '2026-11-11T16:21:00Z'),
				msg('104', 'Сервер ліг, запуститься зранку', '2026-11-30T23:00:00Z'),
			],
			ctx,
			{ '104': 'Нічний перезапуск' },
		)
		expect(posts.map((p) => [p.slug, p.title, p.bodyMd])).toEqual([
			['2026-11-09-reliz', 'Реліз', 'Дивіться https://youtu.be/x'],
			['2026-11-11-malenke-oholoshennia', 'Маленьке оголошення', 'Правила додано.'],
			['2026-12-01-nichnyi-perezapusk', 'Нічний перезапуск', 'Сервер ліг, запуститься зранку'],
		])
		expect(posts[0]!.ids).toEqual(['100', '101', '102'])
	})

	test('a dev-log without its own title is named by its day', () => {
		const [post] = messagesToPosts('changelog', [msg('200', '<@&3>\nДевлог.\n- Нові квести', '2026-10-16T15:17:00Z')], ctx)
		expect(post!.title).toBe('Девлог 16.10.2026')
		expect(post!.slug).toBe('2026-10-16-devloh')
		expect(post!.bodyMd).toBe('Девлог.\n- Нові квести')
	})
})
