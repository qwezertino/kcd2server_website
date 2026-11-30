COMPOSE ?= docker compose

.PHONY: up down reload logs ps test cf-ips deploy build sync-profiles

up:            ## build if needed and start everything
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

build:
	$(COMPOSE) build app

reload:        ## check nginx config and reload without downtime
	$(COMPOSE) exec -T nginx nginx -t
	$(COMPOSE) exec -T nginx nginx -s reload

test:          ## nginx config check only
	$(COMPOSE) exec -T nginx nginx -t

logs:
	$(COMPOSE) logs -f --tail=100 app nginx

ps:
	$(COMPOSE) ps

cf-ips:        ## refresh Cloudflare ranges (nginx real_ip + ufw 80/443)
	./scripts/update-cloudflare-ips.sh

sync-profiles: ## one profile sync from the dev game on this host (cron runs it every 5 min)
	GAME_DIR=/home/kcd2server-dev SITE_URL=http://127.0.0.1:3000 SITE_ENV=$(CURDIR)/.env ./scripts/game-profile-sync.sh

deploy:        ## on the server: latest main, app rebuilt (migrations run at its start), nginx reloaded
	git pull --ff-only
	$(COMPOSE) up -d --build
	$(MAKE) reload
