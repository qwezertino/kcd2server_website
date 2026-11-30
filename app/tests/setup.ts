// Pure-logic tests need no database; env.ts only wants a value to parse.
process.env.DATABASE_URL ??= 'postgres://test:test@127.0.0.1:1/test'
process.env.ADMIN_ROLE_IDS ??= '111111,222222'
