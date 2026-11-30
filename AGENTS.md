# kcd2server_website - инструкции для агентов

Сайт **iron-crown-rp.com** ролевого сервера Iron Crown RP (Kingdom Come: Deliverance II, KCD:MP). Этот файл -
единственный источник контекста для новой сессии: что есть, как устроено, где сервер, какие правила владельца, что
дальше. Обновляй его, когда меняешь устройство.

## Правила владельца (обязательно)

- Общаться с владельцем **по-русски**.
- **Не коммитить и не пушить** без явной просьбы («коммить», «пушь»). Каждая задача - в своей ветке, по готовности
  слияние в `main`. Без строк `Co-Authored-By` и упоминаний ИИ в коммитах.
- Тексты для игроков (страницы, новости, подписи интерфейса) - **только украинский или английский** и только с разрешения
  владельца. Подписи интерфейса в `app/src/i18n/{uk,en}.ts` написаны агентом при создании каркаса - владелец может их
  поправить.
- Секреты (`.env`, сертификаты, токены) в git не попадают и не печатаются в вывод.
- **Прод-VPS игры `89.117.62.251` не трогать** без прямой просьбы: там живой сервер и его база. На dev-VPS рядом с сайтом
  работает dev-сервер игры (`/home/kcd2server-dev`) - его тоже не трогать без запроса.
- Тесты: только логические (`bun test`), браузерные (Playwright и т. п.) не запускать - интерфейс владелец смотрит сам.
  Запускать только тесты своей задачи.
- Большие задачи из независимых частей можно раздавать субагентам (модель `haiku`), анализ и итоговую проверку делать самому.
- **Без длинных тире и лишних эмодзи** во всех текстах (сайт, админка, документы, ответы владельцу): вместо длинного тире обычный дефис `-`.
- Дизайн свой, «средневековый в духе» официального kcd-mp.com, но без копирования его вёрстки, картинок и текстов.

## Стек и устройство

```
посетитель → Cloudflare (прокси, SSL Full strict) → ufw: 80/443 только с адресов Cloudflare
  → nginx (Docker, сеть хоста) → app: Bun + Hono (127.0.0.1:3000) → db: PostgreSQL 17 (только внутри compose)
```

| Путь | Что |
| --- | --- |
| `compose.yaml` | `nginx` (host network - иначе опубликованные Docker-порты обходят ufw), `app`, `db` (volume `site-db`) |
| `Dockerfile` | образ `app`: `oven/bun:1.3.12-alpine`, prod-зависимости, шрифты копируются при сборке |
| `nginx/` | `nginx.conf` (real IP из `CF-Connecting-IP`, лимиты), `conf.d/site.conf` (www/http → https://iron-crown-rp.com, чужие имена и голый IP отбрасываются, всё проксируется в app) |
| `scripts/update-cloudflare-ips.sh` | диапазоны Cloudflare → `nginx/cloudflare-realip.conf` + правила ufw 80/443; cron раз в неделю |
| `scripts/game-profiles.sql`, `scripts/game-profile-sync.sh` | выгрузка профилей игроков из БД игры → `POST /api/game/profiles` |
| `app/src/index.tsx` | Hono-приложение: заголовки безопасности (CSP и др.), статика `/static`, маршруты, ошибки, миграции при старте |
| `app/src/env.ts` | переменные окружения (zod), падает при старте, если чего-то нет |
| `app/src/db/schema.ts` | схема Drizzle; `app/drizzle/` - сгенерированные SQL-миграции (в git) |
| `app/src/i18n/` | `uk.ts` (основной), `en.ts` (тип требует те же ключи), `index.ts` (выбор языка, даты, цены) |
| `app/src/auth/` | `discord.ts` (OAuth, роли через бота), `session.ts` (сессии, middleware, `isAdmin`) |
| `app/src/routes/` | `public.tsx` (`/uk/*`, `/en/*`), `auth.ts` (`/auth/*`), `admin.tsx` (`/admin/*`), `game.ts` (`/api/game/*`), `ctx.ts` (общий контекст страниц) |
| `app/src/views/` | `layout.tsx` (шапка, меню, язык, профиль, подвал), `pages.tsx` (публичные страницы), `admin.tsx` (админка) |
| `app/src/lib/` | `content.ts` (запросы контента с откатом на uk), `markdown.ts` (marked + sanitize-html), `profile.ts` (формат профиля из игры), `slug.ts`, `time.ts` (киевское время в формах) |
| `app/public/img/` | герб проекта (корона над готической «C» со львом, исходник от владельца 2000×2000 с прозрачным фоном): `logo-160.png`, `logo-400.png` (компонент `Logo` в `views/layout.tsx`), `favicon-64.png`, `apple-touch-icon.png`, `og.png` (превью ссылок 1200×630) |
| `app/public/` | `css/site.css` (тема), `css/admin.css`, `js/site.js` (закрытие выпадашек), `js/admin.js` (вкладки языков, предпросмотр Markdown, подтверждения), `favicon.svg` (старый, больше не подключён); `fonts/` генерируется |
| `app/tests/` | логические тесты (`bun test`) |

### Страницы

- `/` → `/uk` или `/en` (cookie `lang`, затем `Accept-Language`, по умолчанию uk). Переключатель языка в шапке ведёт на
  ту же страницу на другом языке.
- `/{lang}` главная (вступление = страница `home` из админки, последние новости и обновления), `/{lang}/news`,
  `/{lang}/news/:slug`, `/{lang}/changelog`, `/{lang}/changelog/:slug`, `/{lang}/rules`, `/{lang}/shop` (каталог, покупки
  пока выключены, кнопка «Скоро»), `/{lang}/about` (страница `about` + ссылки на соцсети), `/{lang}/profile` (после входа).
- Справа вверху: выбор языка и кнопка «Увійти через Discord» или меню профиля (Профіль, Адмін-панель для админов, Вийти).
- Текст на английском не заполнен → показывается украинский с пометкой.

### Многоязычность

- Подписи интерфейса - словари `app/src/i18n/uk.ts` / `en.ts`. Новый ключ добавлять в оба (тип и тест это проверяют).
- Контент - таблицы `*_translations` с колонкой `lang` (enum `uk`, `en`). Новый язык = значение в enum (миграция),
  словарь, `langs` в `i18n/index.ts`.

### База сайта (своя, не игровая)

`users` (Discord-аккаунты), `sessions` (sha256 токена, кэш ролей Discord), `posts` + `post_translations` (новости и
оновлення: `kind`, `slug`, `version`, `published`, `published_at`), `pages` + `page_translations` (`home`, `rules`,
`about`), `products` + `product_translations` (цена в копейках/центах, `active`), `links` (соцсети/контакты, `in_footer`),
`game_profiles` (JSON профиля из игры по `discord_id`), `admin_audit` (кто что менял в админке).

Миграции: правка `app/src/db/schema.ts` → `cd app && bun x drizzle-kit generate --name <что>` → файлы в `app/drizzle/`
коммитятся → применяются автоматически при старте `app` (`prepareDatabase` в `db/client.ts`). Применённые миграции не
переписывать.

### Вход и права

- Discord OAuth, scope только `identify` (библиотека `arctic`). Redirect URI: `https://iron-crown-rp.com/auth/discord/callback`.
- Роли на сервере Discord (guild `1557028856018247760`) читает **бот игры** (`DISCORD_BOT_TOKEN`) при входе и затем раз в
  10 минут; снятая роль закрывает админку в течение 10 минут.
- Админка открыта ролям из `ADMIN_ROLE_IDS`. Задумано: «Команда проєкту» `1557042320803766332`, «Тех. адмін»
  `1557042329229983845`, «Адміністратор» `1557755742625333352` (это решение агента - уточнить у владельца).
- Сессия: cookie `sid` (HttpOnly, Secure, SameSite=Lax), 30 дней; в БД только sha256 токена.
- Админка - серверный рендер (Hono JSX), формы. Защита: роль, проверка `Origin` == `PUBLIC_URL` (hono `csrf`), Lax-cookie.
  Каждое сохранение/удаление пишется в `admin_audit`.
- Markdown из админки всегда проходит `sanitize-html` (без скриптов, обработчиков, `javascript:`).

### Профиль игрока (данные из игры)

Игровая БД на сайт не открывается. Хост игры сам отправляет профили:

1. `scripts/game-profiles.sql` - один SELECT по игровой базе: все игроки с привязанным Discord → JSON
   (`character`, `faction` + роль, `holdings`, `money`). Формат и проверка - `app/src/lib/profile.ts`.
2. `scripts/game-profile-sync.sh` (`GAME_DIR`, `SITE_URL`, `GAME_SYNC_TOKEN` или `SITE_ENV`) выполняет его через
   `docker compose exec db psql` в каталоге игры и шлёт `POST /api/game/profiles` с `Authorization: Bearer
   GAME_SYNC_TOKEN` и `prune: true` (профили, которых больше нет в выгрузке, удаляются).
3. Сейчас задумано: cron на dev-VPS каждые 5 минут от **dev-игры** (`make sync-profiles`). Это копия прода на 30.11.2026,
   не живые данные. Для живых данных скрипт должен работать на прод-VPS с `SITE_URL=https://iron-crown-rp.com` -
   только с разрешения владельца.

Карта игровой БД (репозиторий `../kcd2server`, `migrations/*.sql`): `player_discord_links` (discord_id ↔ player_id, 1:1),
`players` (`char_name`, `nickname`; аккаунт = персонаж, `char_name` NULL = персонаж не создан), `domain_members`
(`player_id`, `group_id`, `role_key`) → `domain_groups` (фракция/товариство, `name`, `leader_id`), `bandit_societies`
(`kind` bandits/cumans = банда), `domain_roles.names` {uk,en} (подписи ролей), `domain_role_titles` (своё звание роли в
фракции), владения: `player_horses`, `player_carts` (`kind` cart/wagon), `premise_tenants`→`premises` (жильё в аренде),
`domain_residence`→`domain_sites` (место проживания), `private_businesses`→`business_points`/`business_types`,
`domain_workshop_leases`, `domain_state.owner_group_id` (сёла/замки фракции), деньги: `economy_accounts`
(`kind='player'`, `balance_tenths`/10 = гроши) + `player_stash_money.amount_tenths`.

## Инфраструктура

- **Dev-VPS `77.216.140.20`**, Ubuntu 24.04. С машины владельца: `ssh contabo_root_dev` (root, ключ
  `~/.ssh/contabo_root2_ed25519`).
- Сайт: **`/home/site`** - рабочая копия этого репозитория (`origin` = `git@github-website:qwezertino/kcd2server_website.git`,
  read-only deploy key `/root/.ssh/id_ed25519_website`, алиас `github-website` в `/root/.ssh/config`).
- Там же, не в git: `/home/site/.env` (секреты), `/home/site/certs/origin.{pem,key}` (Cloudflare Origin Certificate до
  2041, права 600), `logs/`, `.cf-applied`, `nginx/cloudflare-realip.conf`.
- ufw: 22/tcp, 7777/udp (dev-игра), 80/443 только Cloudflare. Панель dev-игры только на `127.0.0.1:47831`.
- Cron: `/etc/cron.d/iron-crown-site` - `scripts/update-cloudflare-ips.sh` по понедельникам 05:17.
- Cloudflare (аккаунт владельца): `A @ → 77.216.140.20` и `CNAME www`, оба через прокси; SSL Full (strict).
- Старая заглушка до перехода на git: `/root/site.before-git-20261130` (можно удалить).

### Первый запуск каркаса на сервере (ещё не сделан на 30.11.2026)

1. Ветка с каркасом в `main`, на сервере `cd /home/site && git pull --ff-only`.
2. `/home/site/.env` из `.env.example` (`chmod 600`): `POSTGRES_PASSWORD` и `GAME_SYNC_TOKEN` - `openssl rand -hex 32`;
   `DISCORD_BOT_TOKEN` - тот же, что в `/home/kcd2server-dev/.env` (скопировать файлом, не печатая);
   `DISCORD_CLIENT_ID` = id приложения бота (`1565031329429725204`, уточнить в Developer Portal) и `DISCORD_CLIENT_SECRET`
   - **даёт владелец** (Developer Portal → OAuth2 → Client Secret) и добавляет там Redirect
   `https://iron-crown-rp.com/auth/discord/callback`. Без них сайт работает, вход отвечает 503.
3. `make up` (сборка, миграции при старте), затем проверить `https://iron-crown-rp.com`.
4. Синхронизация профилей с dev-игры: `make sync-profiles`, затем cron
   `*/5 * * * * root cd /home/site && make -s sync-profiles >> /var/log/iron-crown-profile-sync.log 2>&1`.
5. Обновление потом: `make deploy` (pull, пересборка, миграции при старте, reload nginx).

## Локальная разработка

```sh
cd app
bun install
docker run -d --rm --name site-test-db -e POSTGRES_USER=site -e POSTGRES_PASSWORD=site -e POSTGRES_DB=site \
  -p 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data --memory 256m postgres:17-alpine
cat > .env.local <<'EOF'
NODE_ENV=development
PORT=3311
PUBLIC_URL=http://localhost:3311
DATABASE_URL=postgres://site:site@127.0.0.1:55432/site
ADMIN_ROLE_IDS=111111
GAME_SYNC_TOKEN=test-token-123
EOF
bun run build:assets            # шрифты в public/fonts
set -a; . ./.env.local; set +a; bun --watch src/index.tsx
bun test                        # логические тесты
bun x tsc --noEmit              # типы
```

Вход в админку локально без Discord: вставить в `users` пользователя и в `sessions` строку с `id` = sha256 своего токена
и `roles = '{111111}'`, затем cookie `sid=<токен>`. В WSL мало памяти - тестовую БД держать маленькой (tmpfs, 256 МБ) и
останавливать после работы.

## Что дальше

1. Запуск каркаса на сервере (раздел выше), Discord OAuth от владельца.
2. Владелец наполняет тексты: главная, правила, «Про нас», ссылки, первые новости.
3. Загрузка картинок в админке (сейчас только URL) - хранить на сервере, отдавать через `/static/uploads` или nginx.
4. Профили с прода - только с разрешения (скрипт на прод-VPS или модуль игры).
5. Магазин: решения владельца - платёжка (plata by mono / LiqPay / WayForPay, нужен ФОП), что продаём, правила KCD:MP и
   Warhorse о монетизации. Схема выдачи: заказ «к выдаче» на сайте → прод-сервер игры сам забирает оплаченные заказы по
   HTTPS с токеном (`/api/game/orders`), выдаёт в памяти, подтверждает; повторная выдача невозможна; на проде не
   открываются порты.
6. Админка игры через Discord (вместо пароля панели) - через сайт и защищённый канал к игре.
7. SEO: `sitemap.xml`, RSS новостей и обновлений, Open Graph картинки.
8. Папку `html/` (старая заглушка) удалить из репозитория - она больше не используется.
