import { expect, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { db, dbWs } from "@superset/db/client";
import * as schema from "@superset/db/schema";
import { distinctBotAvatar } from "@superset/shared/bot-avatar-distinct";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import {
	getTableConfig,
	isPgEnum,
	isPgSchema,
	type PgTable,
} from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";
import { stub } from "../../../test/stub";
import * as agentsChanged from "./agents-changed";
import {
	BOT_DESIGNER_KEY,
	BOT_DESIGNER_ROUTINES,
	ensureBotDesigner,
} from "./bot-designer";
import * as directMessage from "./direct-message";

const ORG = "a0000000-0000-4000-8000-000000000001";
const MAYA = "b0000000-0000-4000-8000-000000000001";
const SAM = "b0000000-0000-4000-8000-000000000002";
const DM = "c0000000-0000-4000-8000-000000000001";

const client = new PGlite();
const local = drizzle({ client, schema, casing: "snake_case" });
stub(db, {
	select: local.select.bind(local),
	insert: local.insert.bind(local),
	update: local.update.bind(local),
});
stub(dbWs, { transaction: local.transaction.bind(local) });
stub(agentsChanged, { announceAgentChanged: () => {} });
stub(directMessage, {
	ensureDirectMessage: async () => ({ sessionId: "s", channelId: DM }),
});

async function createTables() {
	const tables = new Set<PgTable>();
	const withParents = (table: PgTable) => {
		if (tables.has(table)) return;
		tables.add(table);
		for (const key of getTableConfig(table).foreignKeys) {
			withParents(key.reference().foreignTable);
		}
	};
	withParents(schema.agentRoutines);
	const types = Object.values(schema).filter(
		(value) => isPgEnum(value) || isPgSchema(value),
	);
	const ddl = await generateMigration(
		generateDrizzleJson({}),
		generateDrizzleJson(
			Object.fromEntries([...types, ...tables].map((value, i) => [i, value])),
			undefined,
			undefined,
			"snake_case",
		),
	);
	await client.exec(ddl.join(";\n"));
	await local
		.insert(schema.organizations)
		.values({ id: ORG, name: "Northwind", slug: "northwind" });
	await local.insert(schema.users).values([
		{ id: MAYA, name: "Maya", email: "maya@example.com" },
		{ id: SAM, name: "Sam", email: "sam@example.com" },
	]);
	await local.insert(schema.channels).values({
		id: DM,
		organizationId: ORG,
		name: "dm",
		kind: "dm",
		createdByUserId: MAYA,
	});
}

test("one designer per organization, each person gets the healthchecks once, paused", async () => {
	await createTables();
	const avatar = async () => distinctBotAvatar("seed", []);

	const [first, again, forSam] = [
		await ensureBotDesigner({
			organizationId: ORG,
			userId: MAYA,
			botAvatar: avatar,
		}),
		await ensureBotDesigner({
			organizationId: ORG,
			userId: MAYA,
			botAvatar: avatar,
		}),
		await ensureBotDesigner({
			organizationId: ORG,
			userId: SAM,
			botAvatar: avatar,
		}),
	];

	expect(again.id).toBe(first.id);
	expect(forSam.id).toBe(first.id);
	expect(first.builtinKey).toBe(BOT_DESIGNER_KEY);
	const routines = await local.select().from(schema.agentRoutines);
	expect(routines).toHaveLength(BOT_DESIGNER_ROUTINES.length * 2);
	expect(routines.every((routine) => !routine.enabled)).toBe(true);
	expect(routines.every((routine) => routine.nextRunAt === null)).toBe(true);
});
