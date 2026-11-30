COMPOSE ?= docker compose

.PHONY: up down reload logs ps test cf-ips deploy

up:            ## start or update the containers
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

reload:        ## check nginx config and reload without downtime
	$(COMPOSE) exec -T nginx nginx -t
	$(COMPOSE) exec -T nginx nginx -s reload

test:          ## nginx config check only
	$(COMPOSE) exec -T nginx nginx -t

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

cf-ips:        ## refresh Cloudflare ranges (nginx real_ip + ufw 80/443)
	./scripts/update-cloudflare-ips.sh

deploy:        ## on the server: latest main, containers up, nginx reloaded
	git pull --ff-only
	$(COMPOSE) up -d
	$(MAKE) reload
