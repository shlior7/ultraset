import { neon, Pool, type PoolClient } from "@neondatabase/serverless";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import pg from "pg";

import { env } from "./env";
import { configureLocalProxy, isLocalProxy } from "./local-proxy";
import * as schema from "./schema";

config({ path: ".env", quiet: true });

// node-postgres emits a dropped connection as an "error" event; with no listener it
// crashes the process. The pending query or transaction still rejects with it.
// Log the message only: the error object holds the whole client.
const logConnectionError = (error: unknown) =>
	console.warn(
		"[db] pooled connection error",
		error instanceof Error ? error.message : String(error),
	);

function createNeonClients() {
	if (isLocalProxy(env.DATABASE_URL)) {
		configureLocalProxy();
	}

	const db = drizzle({
		client: neon(env.DATABASE_URL),
		schema,
		casing: "snake_case",
	});

	const pool = new Pool({ connectionString: env.DATABASE_URL });
	pool.on("error", logConnectionError);
	pool.on("connect", (client: PoolClient) =>
		client.on("error", logConnectionError),
	);

	const dbWs = drizzleWs({ client: pool, schema, casing: "snake_case" });
	return { db, dbWs };
}

type DbClients = ReturnType<typeof createNeonClients>;

/**
 * A plain Postgres server (Cloud SQL, self-hosted) has no Neon HTTP or
 * WebSocket endpoint, so both clients share one node-postgres pool. The query
 * builder API is the same; node-postgres also supports interactive
 * transactions, which is a superset of what neon-http offers.
 */
function createPgClients(): DbClients {
	const pool = new pg.Pool({
		connectionString: env.DATABASE_URL,
		max: env.DATABASE_POOL_MAX,
	});
	pool.on("error", logConnectionError);
	pool.on("connect", (client) => client.on("error", logConnectionError));

	const client = drizzlePg({ client: pool, schema, casing: "snake_case" });
	return {
		db: client as unknown as DbClients["db"],
		dbWs: client as unknown as DbClients["dbWs"],
	};
}

const clients =
	env.DATABASE_DRIVER === "pg" ? createPgClients() : createNeonClients();

export const db = clients.db;
export const dbWs = clients.dbWs;
