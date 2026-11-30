# iron-crown-rp.com - сайт Iron Crown RP

Новости, оновлення (ченжлог), правила, крамниця, «Про нас», профиль игрока через вход Discord, админка для команды.
Украинский и английский. Игровой сервер и его база живут отдельно (репозиторий `kcd2server`); сайт - на dev-VPS
`77.216.140.20` в `/home/site`.

```
посетитель → Cloudflare (Full strict) → ufw (80/443 только Cloudflare) → nginx → app (Bun + Hono) → PostgreSQL
```

- Код приложения: `app/` (Bun, Hono JSX, Drizzle ORM, zod). Тесты: `cd app && bun test`.
- Запуск на сервере: `.env` из `.env.example`, `make up`; обновление: `make deploy`.
- Сертификат Cloudflare Origin в `certs/` и `.env` - только на сервере, не в git.
- Cloudflare: `A @ → 77.216.140.20`, `CNAME www`, оба через прокси; SSL Full (strict), Always Use HTTPS, TLS ≥ 1.2.

Подробно (устройство, база, вход, синхронизация профилей из игры, сервер, локальная разработка, план) - в
[AGENTS.md](AGENTS.md).
