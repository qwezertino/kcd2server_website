# iron-crown-rp.com — сайт Iron Crown RP

Сайт проекта: новости, девлоги, позже донат-магазин и вход в админку через Discord.
Игровой сервер и его база живут отдельно, на прод-VPS (репозиторий `kcd2server`); сайт — на dev-VPS `77.216.140.20`.

## Как устроено

```
посетитель ─► Cloudflare (прокси, SSL Full strict) ─► ufw: 80/443 только с адресов Cloudflare ─► nginx (Docker)
```

| Что | Где |
| --- | --- |
| `compose.yaml` | nginx 1.28 в Docker, сеть хоста (`network_mode: host`): опубликованные Docker-порты обходят ufw, а так 80/443 закрывает файрвол |
| `nginx/nginx.conf` | общие настройки: настоящий IP из `CF-Connecting-IP`, лимиты запросов, TLS |
| `nginx/conf.d/site.conf` | `iron-crown-rp.com`; `www` и `http` → `https://iron-crown-rp.com`; чужие имена и голый IP отбрасываются |
| `html/` | статические файлы сайта (сейчас заглушка) |
| `scripts/update-cloudflare-ips.sh` | диапазоны Cloudflare → `nginx/cloudflare-realip.conf` и правила ufw; cron раз в неделю |
| `certs/` | Cloudflare Origin Certificate (`origin.pem`, `origin.key`, до 2041). **Не в git**, только на сервере |
| `logs/` | логи nginx, не в git |

Будущие сервисы (бэкенд магазина, вход через Discord) — отдельные контейнеры в этом же `compose.yaml`, порт публикуется
только на `127.0.0.1`, nginx проксирует на него (`proxy_pass http://127.0.0.1:<порт>`).

## Сервер

- Каталог: `/home/site` на `77.216.140.20` (ssh-алиас `contabo_root_dev`), рабочая копия этого репозитория.
- Файрвол ufw: 22/tcp, 7777/udp (dev-сервер игры), 80/443 только Cloudflare. Панель игры — только `127.0.0.1:47831`.
- Cron: `/etc/cron.d/iron-crown-site` — `scripts/update-cloudflare-ips.sh` по понедельникам 05:17.

Обновление сайта на сервере: `make deploy` (pull, `up -d`, проверка и reload nginx без простоя).

Первая установка на чистый сервер: клонировать в `/home/site`, положить сертификат в `certs/` (права 600),
`ufw allow 22/tcp`, `ufw allow 7777/udp`, `make cf-ips`, `ufw enable`, `make up`, добавить cron.

## Cloudflare

- DNS: `A @ → 77.216.140.20` и `CNAME www → iron-crown-rp.com`, оба через прокси (оранжевое облако).
- SSL/TLS: Full (strict); Edge Certificates: Always Use HTTPS, минимум TLS 1.2.
