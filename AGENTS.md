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
| `tunnel/Dockerfile` | образ `game-tunnel`: SSH-туннель к мосту профилей игры (раздел «Профиль игрока») |
| `app/src/index.tsx` | Hono-приложение: заголовки безопасности (CSP и др.), статика `/static`, маршруты, ошибки, миграции при старте |
| `app/src/env.ts` | переменные окружения (zod), падает при старте, если чего-то нет |
| `app/src/db/schema.ts` | схема Drizzle; `app/drizzle/` - сгенерированные SQL-миграции (в git) |
| `app/src/i18n/` | `uk.ts` (основной), `en.ts` (тип требует те же ключи), `index.ts` (выбор языка, даты, цены) |
| `app/src/auth/` | `discord.ts` (OAuth, роли через бота), `session.ts` (сессии, middleware, `isAdmin`) |
| `app/src/routes/` | `public.tsx` (`/uk/*`, `/en/*`), `auth.ts` (`/auth/*`), `admin.tsx` (`/admin/*`), `ctx.ts` (общий контекст страниц) |
| `app/src/views/` | `layout.tsx` (шапка, меню, язык, профиль, подвал), `pages.tsx` (публичные страницы), `admin.tsx` (админка) |
| `app/src/lib/` | `content.ts` (запросы контента с откатом на uk), `markdown.ts` (marked + sanitize-html), `rules.ts` (правила: Google-док → Markdown, Markdown → текст для бота, якоря и оглавление), `discord-import.ts` (сообщения Discord → посты), `profile.ts` (формат профиля из игры), `slug.ts`, `time.ts` (киевское время в формах) |
| `app/scripts/import-content.ts` | импорт контента: `discord` (каналы → новости и оновлення), `rules` (Google-док → страница правил), раздел «Импорт контента» |
| `app/public/media/discord/` | картинки постов из Discord (WebP, имя = хэш исходника), в git |
| `app/public/img/` | герб проекта (корона над готической «C» со львом, исходник от владельца 2000×2000 с прозрачным фоном): `logo-160.png`, `logo-400.png` (компонент `Logo` в `views/layout.tsx`), `favicon-64.png`, `apple-touch-icon.png`, `og.png` (превью ссылок 1200×630) |
| `app/public/` | `css/site.css` (тема), `css/admin.css`, `js/site.js` (закрытие выпадашек), `js/admin.js` (вкладки языков, предпросмотр Markdown, подтверждения), `favicon.svg` (старый, больше не подключён); `fonts/` генерируется |
| `app/tests/` | логические тесты (`bun test`) |

### Страницы

- `/` → `/uk` или `/en` (cookie `lang`, затем `Accept-Language`, по умолчанию uk). Переключатель языка в шапке ведёт на
  ту же страницу на другом языке.
- `/{lang}` главная (вступление = страница `home` из админки, последние новости и обновления), `/{lang}/news`,
  `/{lang}/news/:slug`, `/{lang}/changelog`, `/{lang}/changelog/:slug`, `/{lang}/rules` (оглавление, якорь у каждого
  правила `#rule-2-1`), `/{lang}/rules.txt` (правила простым текстом для бота), `/{lang}/shop` (каталог, покупки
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

Игровая БД на сайт не открывается. Профиль запрашивается у игры в момент открытия страницы:

1. В репозитории игры сервис `site-bridge` (`docker/site_bridge/bridge.py` + `profile.sql`, описание и включение -
   `../kcd2server/docs/systems/site-bridge.md`): `GET /profile/<discord_id>` с `Authorization: Bearer`, один SELECT в
   сессии только для чтения, порт только на `127.0.0.1:47900` хоста игры.
2. Сайт ходит к нему через контейнер `game-tunnel` (`tunnel/Dockerfile`, compose-профиль `game-tunnel`): SSH-туннель
   под пользователем `sitebridge`, ключ ограничен `restrict,port-forwarding,permitopen="127.0.0.1:47900"`. Ключ и
   `known_hosts` - в `/home/site/secrets/game-tunnel/` (не в git). В `.env` сайта: `COMPOSE_PROFILES=game-tunnel`,
   `GAME_TUNNEL_TARGET=sitebridge@<хост игры>`, `GAME_BRIDGE_URL=http://game-tunnel:47900`,
   `GAME_BRIDGE_TOKEN` (= `SITE_BRIDGE_TOKEN` игры).
3. `app/src/lib/game-bridge.ts`: таймаут 2,5 с, кэш ответа 60 с (при недоступной игре 15 с), удачный ответ сохраняется в
   `game_profiles`; игра недоступна → последняя копия с пометкой «Сервер гри зараз недоступний»; игрок отвязан → копия
   удаляется. Без `GAME_BRIDGE_URL` показывается то, что лежит в `game_profiles`.
4. Работает на проде с 30.11.2026: мост на прод-VPS (`/home/kcd2server`, `COMPOSE_PROFILES=discord-bot,site-bridge`),
   пользователь `sitebridge` (ключ только с `77.216.140.20`, `/etc/ssh/sshd_config.d/70-sitebridge.conf`), туннель на
   dev-VPS (`/home/site/secrets/game-tunnel/`). Проверка: `docker compose logs game-tunnel` (пусто = соединение есть).

Локальная проверка: мост из worktree игры запускается рядом с локальной БД игры
(`docker run --network kcd2server_default ... kcd2server-server /opt/site_bridge/bridge.py`, порт `127.0.0.1:47900`),
сайт - с `GAME_BRIDGE_URL=http://127.0.0.1:47900`.

Карта игровой БД (репозиторий `../kcd2server`, `migrations/*.sql`): `player_discord_links` (discord_id ↔ player_id, 1:1),
`players` (`char_name`, `nickname`; аккаунт = персонаж, `char_name` NULL = персонаж не создан), `domain_members`
(`player_id`, `group_id`, `role_key`) → `domain_groups` (фракция/товариство, `name`, `leader_id`), `bandit_societies`
(`kind` bandits/cumans = банда), `domain_roles.names` {uk,en} (подписи ролей), `domain_role_titles` (своё звание роли в
фракции), владения: `player_horses`, `player_carts` (`kind` cart/wagon), `premise_tenants`→`premises` (жильё в аренде),
`domain_residence`→`domain_sites` (место проживания), `private_businesses`→`business_points`/`business_types`,
`domain_workshop_leases`, `domain_state.owner_group_id` (сёла/замки фракции), деньги: `economy_accounts`
(`kind='player'`, `balance_tenths`/10 = гроши) + `player_stash_money.amount_tenths`.

### Правила и бот игры

Правила - страница `rules` в админке (Markdown). Бот модерации игры (`../kcd2server/docker/discord_bot/rules.py`) читал
текстовый экспорт Google-дока; `/uk/rules.txt` отдаёт правила в том же виде (`rulesPlainText` в `lib/rules.ts`), его
парсер находит те же 67 правил, что и в доке (проверено 03.12.2026). Чтобы бот брал правила с сайта, в игре
`discord_moderation_config.rules_url` = `https://iron-crown-rp.com/uk/rules.txt` (ещё не переключено). Формат при правке:

- `## Раздел` - заголовок раздела; бот читает от «Основні положення» до «Рекомендації ...»;
- правило - абзац `**2.1.** Текст`, его следующие строки идут без пустой строки; строка `**Покарання:** ...` сразу под
  правилом - наказание, которое предложит бот;
- пустые строки только между правилами и вокруг заголовков: бот считает названием раздела строку после пустой, если это
  не правило и не пункт списка.

### Импорт контента

`bun scripts/import-content.ts discord|rules [--dry] [--force]` (из `app/`, нужны `DATABASE_URL`, для `discord` -
`DISCORD_BOT_TOKEN`). `discord`: каналы «оголошення» `1557052971450105997` → новости, «dev-log» `1557052916072841216`
→ оновлення; части одного сообщения склеиваются, пинги и эмодзи убираются, упоминания → имена, картинки скачиваются в
`public/media/discord/`. Пост с тем же slug не трогается без `--force`, повторный запуск добавляет только новые
сообщения. Заголовки для сообщений без своего - словарь `TITLES` в скрипте. `rules`: заменяет украинский текст
страницы правил текстом Google-дока. Порядок для прода: запуск локально (новые картинки в git), коммит, `make deploy`,
затем на сервере `docker compose exec app bun scripts/import-content.ts discord` (и `rules` при необходимости).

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
2. `/home/site/.env` из `.env.example` (`chmod 600`): `POSTGRES_PASSWORD` - `openssl rand -hex 32`;
   `DISCORD_BOT_TOKEN` - тот же, что в `/home/kcd2server-dev/.env` (скопировать файлом, не печатая);
   `DISCORD_CLIENT_ID` = id приложения бота (`1565031329429725204`, уточнить в Developer Portal) и `DISCORD_CLIENT_SECRET`
   - **даёт владелец** (Developer Portal → OAuth2 → Client Secret) и добавляет там Redirect
   `https://iron-crown-rp.com/auth/discord/callback`. Без них сайт работает, вход отвечает 503.
3. `make up` (сборка, миграции при старте), затем проверить `https://iron-crown-rp.com`.
4. Профили: мост `site-bridge` на хосте игры и туннель `game-tunnel` (раздел «Профиль игрока»).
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

1. Владелец наполняет тексты: главная, правила, «Про нас», ссылки, первые новости.
2. Загрузка картинок в админке (сейчас только URL) - хранить на сервере, отдавать через `/static/uploads` или nginx.
3. Магазин: решения владельца - платёжка (plata by mono / LiqPay / WayForPay, нужен ФОП), что продаём, правила KCD:MP и
   Warhorse о монетизации. Схема выдачи: заказ «к выдаче» на сайте → прод-сервер игры сам забирает оплаченные заказы по
   HTTPS с токеном (`/api/game/orders`), выдаёт в памяти, подтверждает; повторная выдача невозможна; на проде не
   открываются порты.
4. Админка игры через Discord (вместо пароля панели) - через сайт и защищённый канал к игре.
5. SEO: `sitemap.xml`, RSS новостей и обновлений, Open Graph картинки.
