ALTER TABLE "agents" DROP CONSTRAINT "agents_project_id_v2_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "project_id" SET DATA TYPE text;