-- Every Discord-linked player of a game database as the site's GameProfile JSON (app/src/lib/profile.ts).
-- Read-only; run by scripts/game-profile-sync.sh against the game's PostgreSQL.
WITH linked AS (
	SELECT l.discord_id, p.id AS pid, p.char_name, p.nickname
	FROM player_discord_links l
	JOIN players p ON p.id = l.player_id
	WHERE l.discord_id ~ '^\d{5,25}$'
),
faction AS (
	SELECT m.player_id AS pid, m.group_id, g.name, g.leader_id,
		COALESCE(bs.kind, 'society') AS kind, m.role_key, r.names AS role_names, t.title AS role_title
	FROM domain_members m
	JOIN domain_groups g ON g.id = m.group_id
	LEFT JOIN bandit_societies bs ON bs.group_id = g.id
	LEFT JOIN domain_roles r ON r.key = m.role_key
	LEFT JOIN domain_role_titles t ON t.group_id = m.group_id AND t.role_key = m.role_key
),
holdings AS (
	SELECT h.player_id AS pid, 'horse' AS kind, to_jsonb(COALESCE(h.name, '')) AS name, count(*)::int AS n
		FROM player_horses h WHERE h.player_id IS NOT NULL GROUP BY 1, 3
	UNION ALL
	SELECT c.owner_id, c.kind, to_jsonb(''::text), count(*)::int
		FROM player_carts c WHERE c.owner_id IS NOT NULL AND c.kind IN ('cart', 'wagon') GROUP BY 1, 2
	UNION ALL
	SELECT t.player_id, 'house', COALESCE(pr.names, to_jsonb(pr.key)), 1
		FROM premise_tenants t JOIN premises pr ON pr.key = t.premise_key
	UNION ALL
	SELECT r.player_id, 'residence', COALESCE(s.names, to_jsonb(s.key)), 1
		FROM domain_residence r JOIN domain_sites s ON s.key = r.site_key
	UNION ALL
	SELECT b.owner_id, 'business', COALESCE(bp.names, bt.names, to_jsonb(bp.key)), 1
		FROM private_businesses b JOIN business_points bp ON bp.key = b.point_key
		LEFT JOIN business_types bt ON bt.key = bp.type_key
		WHERE b.closed_at IS NULL
	UNION ALL
	SELECT w.player_id, 'workshop', to_jsonb(w.type_key), count(*)::int
		FROM domain_workshop_leases w WHERE w.expires_at > now() GROUP BY 1, 3
	UNION ALL
	SELECT f.pid, 'site', COALESCE(s.names, to_jsonb(s.key)), 1
		FROM faction f JOIN domain_state st ON st.owner_group_id = f.group_id JOIN domain_sites s ON s.key = st.site_key
)
SELECT COALESCE(json_agg(json_build_object(
	'discord_id', l.discord_id,
	'character', CASE WHEN l.char_name IS NULL OR l.char_name = '' THEN NULL
		ELSE json_build_object('name', l.char_name, 'nickname', NULLIF(l.nickname, '')) END,
	'faction', (SELECT json_build_object('name', f.name, 'kind', f.kind, 'role_key', f.role_key, 'role', f.role_names,
			'role_title', NULLIF(f.role_title, ''), 'is_leader', f.leader_id = l.pid)
		FROM faction f WHERE f.pid = l.pid),
	'holdings', COALESCE((SELECT json_agg(json_build_object('kind', h.kind, 'name', h.name, 'n', h.n) ORDER BY h.kind)
		FROM holdings h WHERE h.pid = l.pid), '[]'::json),
	'money', json_build_object(
		'purse', COALESCE((SELECT ea.balance_tenths / 10.0 FROM economy_accounts ea WHERE ea.kind = 'player' AND ea.player_id = l.pid LIMIT 1), 0),
		'stash', COALESCE((SELECT sm.amount_tenths / 10.0 FROM player_stash_money sm WHERE sm.player_id = l.pid), 0))
)), '[]'::json)
FROM linked l;
