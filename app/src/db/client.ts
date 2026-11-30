import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { env } from '../env'
import * as schema from './schema'

export const sql = postgres(env.DATABASE_URL, { max: 10, idle_timeout: 30, connect_timeout: 10, onnotice: () => {} })
export const db = drizzle(sql, { schema })
export type Db = typeof db

// Migrations from ./drizzle (drizzle-kit generate) at every start, then the fixed pages exist.
export async function prepareDatabase(folder = new URL('../../drizzle', import.meta.url).pathname) {
	await migrate(db, { migrationsFolder: folder })
	for (const key of schema.pageKeys) {
		await db.insert(schema.pages).values({ key }).onConflictDoNothing()
	}
}
